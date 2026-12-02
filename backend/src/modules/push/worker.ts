import type {Pool} from 'mysql2/promise';
import {transaction} from '../admin/provision.js';
import {parseUtc} from '../care-condition/policy.js';
import {loadMemberConditions} from '../care-condition/reader.js';
import {lockMember} from '../member-auth/service.js';
import {notificationCandidates} from '../notifications/candidate-resolver.js';
import {reconcileNotifications} from '../notifications/reconciliation.js';
import {HttpError} from '../../utils/http.js';
import type {PushConfig} from './config.js';
import {unprotectCredentials} from './credentials.js';
import {claimDeliveries,currentDelivery,finalizeDelivery,markDeliveryAttempt,type ClaimedDelivery} from './delivery-repository.js';
import {eligibleMember,eligibleMemberBatch,enqueueMemberDeliveries} from './eligibility.js';
import {carePushPayload,pushTopic} from './payload.js';
import {deliveryOutcome,type DeliveryResult} from './retry-policy.js';
import {pushSchemaStatus} from './schema.js';
import {revokeSubscription} from './subscriptions.js';
import {PushTransportError,sendWebPush,type PushCredentials,type PushTransport,type PushTransportResponse} from './transport.js';
import {readWorkerCursor,writeWorkerHeartbeat} from './worker-health.js';

export interface PushWorkerOptions {
  clock?:()=>Date;
  transport?:PushTransport;
  jitter?:()=>number;
}

type ActiveConfig=PushConfig&{vapid:NonNullable<PushConfig['vapid']>;encryptionKey:Buffer};
type Sendable={credentials:PushCredentials;notificationId:string;kind:'care_due'|'care_overdue'|'care_concern';
  priority:string;attempt:number;expiresAt:Date;subscriptionId:string};
type Preparation={outcome:DeliveryResult}|Sendable;

const skip=(code:string):Preparation=>({outcome:{state:'skipped',code}});
const accountRemoved=(error:unknown)=>error instanceof HttpError&&error.status===404;

async function evaluateMember(pool:Pool,user:string,config:ActiveConfig,clock:()=>Date) {
  try {
    return await transaction(pool,async db=>{
      await lockMember(db,user);
      const at=clock();
      if(!await eligibleMember(db,user,config.vapid.keyId,at))return false;
      const conditions=await loadMemberConditions(db,user,at,{schemaStatus:'ready'});
      if(!conditions.conditionEngineReady)return false;
      const summary=await reconcileNotifications(db,user,conditions);
      if(summary.remindersEnabled)await enqueueMemberDeliveries(db,user,config.vapid.keyId,at,
        config.deliveryTtlSeconds,config.eventMaxAgeSeconds);
      return true;
    });
  } catch(error) {
    if(accountRemoved(error))return false;
    throw error;
  }
}

async function prepareDelivery(pool:Pool,claim:ClaimedDelivery,config:ActiveConfig,clock:()=>Date):Promise<Preparation> {
  try {
    return await transaction(pool,async db=>{
      await lockMember(db,claim.userId);
      const at=clock();
      const delivery=await currentDelivery(db,claim,config.vapid.keyId,at);
      if(!delivery)return skip('ownershipOrLeaseChanged');
      if(!Number(delivery.accountEligible)||!Number(delivery.subscriptionEligible))return skip('deviceUnavailable');
      const expiresAt=new Date(Math.min(parseUtc(delivery.deliveryExpiry).getTime(),
        delivery.subscriptionExpiry?parseUtc(delivery.subscriptionExpiry).getTime():Infinity));
      if(expiresAt<=at)return skip('expired');
      const attempt=Number(delivery.attempt_count)+1;
      if(attempt>config.maxAttempts)return {outcome:{state:'failed',code:'attemptLimit'}};
      if(delivery.read_at_utc||delivery.dismissed_at_utc||delivery.resolved_at_utc)return skip('notificationInactive');
      if(delivery.notification_kind==='care_overdue'&&delivery.priority==='routine')return skip('routineOverdue');
      const triggeredAt=parseUtc(delivery.triggeredAt).getTime();
      if(triggeredAt>at.getTime()||triggeredAt<parseUtc(delivery.activatedAt).getTime()||
        triggeredAt<=at.getTime()-config.eventMaxAgeSeconds*1000)return skip('notificationStale');

      const conditions=await loadMemberConditions(db,claim.userId,at,{schemaStatus:'ready'});
      const candidate=conditions.conditionEngineReady&&notificationCandidates(conditions).find(item=>
        item.occurrenceId===String(delivery.occurrence_id)&&item.kind===delivery.notification_kind);
      if(!candidate)return skip('careNoLongerActionable');
      let credentials:PushCredentials;
      try {
        credentials=unprotectCredentials(delivery.credentials,config.encryptionKey,delivery.endpoint_hash,delivery.credential_version);
      } catch { return {outcome:{state:'failed',code:'storedCredentialsUnreadable'}}; }

      const readyAt=clock();
      if(expiresAt.getTime()-readyAt.getTime()<1000)return skip('expired');
      if(!await markDeliveryAttempt(db,claim,readyAt,config.leaseSeconds))return skip('leaseExpired');
      return {credentials,notificationId:String(delivery.notification_id),kind:candidate.kind,priority:candidate.priority,
        attempt,expiresAt,subscriptionId:String(delivery.subscription_id)};
    });
  } catch(error) {
    if(accountRemoved(error))return skip('memberUnavailable');
    throw error;
  }
}

async function processDelivery(pool:Pool,claim:ClaimedDelivery,config:ActiveConfig,
  clock:()=>Date,transport:PushTransport,jitter?:()=>number){
  const preparation=await prepareDelivery(pool,claim,config,clock);
  if('outcome'in preparation){
    await finalizeDelivery(pool,claim,preparation.outcome,clock());
    return preparation.outcome.state;
  }
  const {credentials,notificationId,kind,priority,attempt,expiresAt,subscriptionId}=preparation;
  const ttlSeconds=Math.min(config.deliveryTtlSeconds,Math.floor((expiresAt.getTime()-clock().getTime())/1000));
  if(ttlSeconds<1) {
    await finalizeDelivery(pool,claim,{state:'skipped',code:'expired'},clock());
    return 'skipped';
  }
  let provider:PushTransportResponse|PushTransportError;
  try {
    provider=await transport(credentials,carePushPayload(notificationId,kind),{vapid:config.vapid,
      timeoutMs:Math.min(config.requestTimeoutMs,ttlSeconds*1000),
      ttlSeconds,urgency:priority==='essential'?'high':'normal',topic:pushTopic(claim.id)});
  } catch(error) {
    provider=error instanceof PushTransportError?error:new PushTransportError('networkError',true);
  }
  const now=clock();
  const result=deliveryOutcome(provider,attempt,config.maxAttempts,now,expiresAt,jitter);
  if(result.revoke){
    await transaction(pool,async db=>{
      await lockMember(db,claim.userId);
      if(await finalizeDelivery(db,claim,result,now))await revokeSubscription(db,subscriptionId,'providerGone');
    });
  } else await finalizeDelivery(pool,claim,result,now);
  return result.state;
}

export function createPushWorker(pool:Pool,config:PushConfig,options:PushWorkerOptions={}) {
  const clock=options.clock??(()=>new Date()),transport=options.transport??sendWebPush;
  let active=false,cursor:string|undefined;
  return {
    async cycle(signal?:AbortSignal){
      if(active)return {status:'busy' as const};
      if(!config.workerEnabled||config.status!=='configured'||!config.vapid||!config.encryptionKey)
        return {status:'disabled' as const};
      if(signal?.aborted)return {status:'stopped' as const};
      active=true;
      try {
        const schema=await pushSchemaStatus(pool);
        if(schema!=='ready')return {status:'schema-not-ready' as const,schema};
        const ready:ActiveConfig={...config,vapid:config.vapid,encryptionKey:config.encryptionKey};
        cursor??=await readWorkerCursor(pool,ready.vapid.keyId);
        const scan=await eligibleMemberBatch(pool,cursor,ready.vapid.keyId,clock(),config.memberBatchSize);
        let evaluated=0,evaluationErrors=0,deliveryErrors=0,processed=0;
        const outcomes={accepted:0,retry:0,skipped:0,failed:0};
        for(const member of scan.members){
          if(signal?.aborted)break;
          try { if(await evaluateMember(pool,member,ready,clock))evaluated++; }
          catch { evaluationErrors++; }
          cursor=member;
        }
        if(!signal?.aborted)cursor=scan.nextCursor;
        const evaluationAt=clock().toISOString();
        while(processed<config.deliveryBatchSize&&!signal?.aborted){
          const budget=Math.min(config.deliveryConcurrency,config.deliveryBatchSize-processed);
          const claims=await claimDeliveries(pool,clock(),config.leaseSeconds,budget);
          if(!claims.length)break;
          processed+=claims.length;
          await Promise.all(claims.map(async claim=>{
            try { outcomes[await processDelivery(pool,claim,ready,clock,transport,options.jitter)]++; }
            catch { deliveryErrors++; }
          }));
        }
        const finished=clock().toISOString();
        const degraded=Boolean(evaluationErrors||deliveryErrors||outcomes.retry||outcomes.failed);
        await writeWorkerHeartbeat(pool,{at:finished,cursor,degraded,vapidKeyId:ready.vapid.keyId,
          lastSuccessfulEvaluation:evaluationErrors?undefined:evaluationAt,
          lastSuccessfulDelivery:deliveryErrors||outcomes.retry||outcomes.failed?undefined:finished});
        return {status:'ready' as const,evaluated,evaluationErrors,deliveryErrors,processed,...outcomes};
      } finally { active=false; }
    },
  };
}
