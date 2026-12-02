import {randomUUID} from 'node:crypto';
import type {Pool,PoolConnection,ResultSetHeader} from 'mysql2/promise';
import {transaction} from '../admin/provision.js';
import {sqlUtc} from '../care-condition/policy.js';
import {rows,type DB} from '../member/shared.js';
import {eligibleAccount,eligibleSubscription} from './eligibility.js';
import type {DeliveryResult} from './retry-policy.js';

export interface ClaimedDelivery {id:string;lease:string;userId:string}

export function claimDeliveries(pool:Pool,now:Date,seconds:number,limit:number) {
  return transaction(pool,async db=>{
    const utc=sqlUtc(now);
    const records=await rows(db,`SELECT d.id,s.user_id FROM member_push_deliveries d
      JOIN member_push_subscriptions s ON s.id=d.subscription_id
      WHERE (d.state IN ('queued','retry') AND (d.next_attempt_at<=? OR d.expires_at<=?))
         OR (d.state='processing' AND d.lease_expires_at<=?)
      ORDER BY d.next_attempt_at,d.id LIMIT ? FOR UPDATE OF d SKIP LOCKED`,[utc,utc,utc,limit]);
    if(!records.length)return [];
    const lease=randomUUID(),ids=records.map(record=>String(record.id));
    const end=sqlUtc(new Date(now.getTime()+seconds*1000));
    await db.query(`UPDATE member_push_deliveries SET state='processing',lease_owner=?,lease_expires_at=?
      WHERE id IN (?)`,[lease,end,ids]);
    return records.map(record=>({id:String(record.id),lease,userId:String(record.user_id)}));
  });
}

export async function currentDelivery(db:PoolConnection,claim:ClaimedDelivery,keyId:string,now:Date){
  const [record]=await rows(db,`SELECT d.id,d.notification_id,d.subscription_id,d.attempt_count,
    DATE_FORMAT(d.expires_at,'%Y-%m-%d %H:%i:%s.%f') AS deliveryExpiry,
    DATE_FORMAT(s.expires_at,'%Y-%m-%d %H:%i:%s.%f') AS subscriptionExpiry,
    DATE_FORMAT(n.triggered_at_utc,'%Y-%m-%d %H:%i:%s.%f') AS triggeredAt,
    DATE_FORMAT(s.activated_at,'%Y-%m-%d %H:%i:%s.%f') AS activatedAt,
    s.endpoint_hash,s.credentials,s.credential_version,n.occurrence_id,n.notification_kind,n.priority,
    n.read_at_utc,n.dismissed_at_utc,n.resolved_at_utc,
    (${eligibleAccount}) AS accountEligible,(${eligibleSubscription}) AS subscriptionEligible
    FROM member_push_deliveries d JOIN member_push_subscriptions s ON s.id=d.subscription_id
    JOIN users u ON u.id=s.user_id LEFT JOIN user_preferences p ON p.user_id=u.id
    JOIN member_notifications n ON n.id=d.notification_id AND n.user_id=u.id
    WHERE d.id=? AND s.user_id=? AND d.state='processing' AND d.lease_owner=? AND d.lease_expires_at>?`,
  [keyId,sqlUtc(now),claim.id,claim.userId,claim.lease,sqlUtc(now)]);
  return record;
}

export async function markDeliveryAttempt(db:PoolConnection,claim:ClaimedDelivery,now:Date,leaseSeconds:number) {
  const utc=sqlUtc(now);
  const [result]=await db.execute<ResultSetHeader>(`UPDATE member_push_deliveries
    SET attempt_count=attempt_count+1,last_attempt_at=?,lease_expires_at=?
    WHERE id=? AND lease_owner=? AND state='processing' AND lease_expires_at>? AND expires_at>?`,
  [utc,sqlUtc(new Date(now.getTime()+leaseSeconds*1000)),claim.id,claim.lease,utc,utc]);
  return result.affectedRows===1;
}

export async function finalizeDelivery(db:DB,claim:ClaimedDelivery,result:DeliveryResult,now:Date) {
  const utc=sqlUtc(now);
  const [write]=await db.execute<ResultSetHeader>(`UPDATE member_push_deliveries
    SET state=?,next_attempt_at=COALESCE(?,next_attempt_at),accepted_at=?,last_http_status=?,last_failure_code=?,
      lease_owner=NULL,lease_expires_at=NULL WHERE id=? AND state='processing' AND lease_owner=? AND lease_expires_at>?`,
  [result.state,result.retryAt?sqlUtc(result.retryAt):null,result.state==='accepted'?utc:null,
    result.httpStatus??null,result.code??null,claim.id,claim.lease,utc]);
  return write.affectedRows===1;
}
