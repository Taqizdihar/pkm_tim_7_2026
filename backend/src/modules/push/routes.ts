import {Router} from 'express';
import type {Pool} from 'mysql2/promise';
import {z} from 'zod';
import {HttpError} from '../../utils/http.js';
import {digest} from '../auth/service.js';
import {rows} from '../member/shared.js';
import {lockMember,type MemberAuth} from '../member-auth/service.js';
import {id} from '../member-auth/validation.js';
import {transaction} from '../admin/provision.js';
import type {PushConfig} from './config.js';
import {unprotectCredentials} from './credentials.js';
import {inspectPushSchema,inspectPushStorage} from './schema.js';
import {activeTestDevice,installationId,listSubscriptions,reservePushTest,revokeOwnedSubscription,saveSubscription,
  subscriptionInput} from './subscriptions.js';
import {sendWebPush,type PushTransport} from './transport.js';
import {readPushWorkerHealth} from './worker-health.js';

const deviceQuery=z.object({installationId:installationId.optional()}).strict();
const testInput=z.object({installationId}).strict();

export async function pushReadiness(pool:Pool,config:PushConfig,clock:()=>Date,includeCounts=true) {
  const schemaReady=config.status==='configured'&&(await inspectPushSchema(pool)).ready;
  const ready=config.status==='configured'&&schemaReady;
  const status=config.status==='configured'?(ready?'ready':'schema-not-ready'):config.status;
  const worker=ready?await readPushWorkerHealth(pool,config,clock(),{verifiedSchema:true,includeCounts})
    :{workerStatus:'unknown' as const,degraded:false};
  return {ready,status,worker};
}

function unavailable() {
  return new HttpError(503,'Notifikasi perangkat belum siap.','PUSH_UNAVAILABLE');
}

export function pushRouter(pool:Pool,auth:MemberAuth,config:PushConfig,clock=()=>new Date(),transport:PushTransport=sendWebPush) {
  const router=Router();
  router.use((_req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    if (!res.locals.member) throw new HttpError(401,'Silakan masuk sebagai anggota KWT.','AUTH_REQUIRED');
    next();
  });
  router.get('/config',async(_req,res)=>{
    const [preference]=await rows(pool,'SELECT reminder_enabled FROM user_preferences WHERE user_id=?',[res.locals.member.id]);
    const {status,ready,worker}=await pushReadiness(pool,config,clock,false);
    res.json({success:true,data:{
      enabled:config.enabled,status,ready,remindersEnabled:Number(preference?.reminder_enabled)===1,
      workerStatus:worker.workerStatus==='running'&&worker.degraded?'degraded':worker.workerStatus,
      testNotificationsEnabled:ready&&config.testEnabled,
      ...(ready?{vapidPublicKey:config.vapid!.publicKey,vapidKeyId:config.vapid!.keyId}:{}),
    }});
  });
  router.get('/subscriptions',async(req,res)=>{
    const query=deviceQuery.parse(req.query);
    const storage=await inspectPushStorage(pool);
    const data=storage.subscriptionsReady
      ?await listSubscriptions(pool,res.locals.member.id,config.vapid?.keyId,clock(),query.installationId)
      :{items:[]};
    res.json({success:true,data});
  });
  router.post('/subscriptions',async(req,res)=>{
    if (Buffer.byteLength(JSON.stringify(req.body??null))>4096) {
      throw new HttpError(413,'Data langganan perangkat terlalu besar.','PUSH_PAYLOAD_TOO_LARGE');
    }
    const body=subscriptionInput.parse(req.body);
    if (config.status!=='configured'||!(await inspectPushSchema(pool)).ready) throw unavailable();
    const user=String(res.locals.member.id), token=String(res.locals.memberToken);
    const data=await auth.mutate(user,token,db=>saveSubscription(db,user,digest(token),body,config,clock()));
    res.json({success:true,data});
  });
  router.delete('/subscriptions/:id',async(req,res)=>{
    const key=id.parse(req.params.id),user=String(res.locals.member.id);
    const storage=await inspectPushStorage(pool);
    if (!storage.subscriptionsReady) throw unavailable();
    await auth.mutate(user,res.locals.memberToken,db=>revokeOwnedSubscription(db,user,key,'member_revoked',storage.deliveriesReady));
    res.json({success:true,data:{revoked:true}});
  });
  router.post('/subscriptions/:id/test',async(req,res)=>{
    const key=id.parse(req.params.id),body=testInput.parse(req.body),user=String(res.locals.member.id);
    const {vapid,encryptionKey}=config;
    if (!config.testEnabled||!vapid||!encryptionKey||!(await inspectPushSchema(pool)).ready) throw unavailable();
    await auth.mutate(user,res.locals.memberToken,db=>reservePushTest(db,user,key,body.installationId,vapid.keyId,clock()));
    const device=await activeTestDevice(pool,user,key,body.installationId,vapid.keyId,clock());
    let status:number;
    try {
      const credentials=unprotectCredentials(device.credentials,encryptionKey,device.endpoint_hash,Number(device.credential_version));
      const result=await transport(credentials,{version:1,type:'test'},{vapid,timeoutMs:config.requestTimeoutMs,ttlSeconds:60});
      status=result.statusCode;
    } catch {
      throw new HttpError(503,'Uji belum diterima layanan push. Periksa perangkat dan coba lagi.','PUSH_TEST_FAILED');
    }
    if (status===404||status===410) {
      await transaction(pool,async db=>{
        await lockMember(db,user);
        await revokeOwnedSubscription(db,user,key,'provider_expired');
      });
      throw new HttpError(409,'Langganan browser berakhir. Aktifkan kembali perangkat ini.','PUSH_SUBSCRIPTION_EXPIRED');
    }
    if (status<200||status>=300) throw new HttpError(503,'Uji belum diterima layanan push. Coba lagi nanti.','PUSH_TEST_FAILED');
    res.json({success:true,data:{accepted:true}});
  });
  return router;
}
