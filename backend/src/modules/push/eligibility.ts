import type {Pool,PoolConnection} from 'mysql2/promise';
import {sqlUtc} from '../care-condition/policy.js';
import {ordinaryMember} from '../member-auth/service.js';
import {rows,type DB} from '../member/shared.js';

export const eligibleAccount=`u.status='active' AND u.must_change_password=0 AND p.reminder_enabled=1 AND ${ordinaryMember}`;

// Explicit revocation ends consent. An ordinarily expired session may still own an enrolled device.
export const eligibleSubscription=`s.revoked_at IS NULL AND s.credentials IS NOT NULL AND s.vapid_key_id=?
  AND (s.expires_at IS NULL OR s.expires_at>?)
  AND (u.password_changed_at IS NULL OR s.activated_at>=u.password_changed_at)
  AND NOT EXISTS (SELECT 1 FROM member_sessions ms
    WHERE ms.token_hash=s.session_hash AND ms.user_id=u.id AND ms.revoked_at IS NOT NULL)`;

export async function eligibleMemberBatch(db:Pool,cursor:string,keyId:string,now:Date,limit:number) {
  const candidates=await rows(db,`SELECT DISTINCT s.user_id AS id FROM member_push_subscriptions s
    JOIN users u ON u.id=s.user_id JOIN user_preferences p ON p.user_id=u.id
    WHERE s.user_id>? AND ${eligibleAccount} AND ${eligibleSubscription}
    ORDER BY s.user_id LIMIT ?`,[cursor,keyId,sqlUtc(now),limit+1]);
  const members=candidates.slice(0,limit).map(row=>String(row.id));
  return {members,nextCursor:candidates.length>limit?members.at(-1)!:'0'};
}

export async function eligibleMember(db:DB,user:string,keyId:string,now:Date) {
  const [record]=await rows(db,`SELECT u.id FROM users u JOIN user_preferences p ON p.user_id=u.id
    WHERE u.id=? AND ${eligibleAccount} AND EXISTS (
      SELECT 1 FROM member_push_subscriptions s WHERE s.user_id=u.id AND ${eligibleSubscription})`,[user,keyId,sqlUtc(now)]);
  return Boolean(record);
}

export async function enqueueMemberDeliveries(db:PoolConnection,user:string,keyId:string,now:Date,ttl:number,eventMaxAge:number) {
  const queued=sqlUtc(now),deliveryDeadline=sqlUtc(new Date(now.getTime()+ttl*1000));
  const freshAfter=sqlUtc(new Date(now.getTime()-eventMaxAge*1000));
  await db.execute(`INSERT INTO member_push_deliveries (notification_id,subscription_id,state,queued_at,next_attempt_at,expires_at)
    SELECT n.id,s.id,'queued',?,?,LEAST(?,TIMESTAMPADD(SECOND,?,n.triggered_at_utc),COALESCE(s.expires_at,?),
      CASE WHEN n.notification_kind='care_due' THEN o.grace_deadline_utc ELSE ? END)
    FROM member_notifications n JOIN care_schedule_occurrences o ON o.id=n.occurrence_id
    JOIN user_cultivations c ON c.id=o.user_cultivation_id AND c.user_id=n.user_id
    JOIN users u ON u.id=n.user_id JOIN user_preferences p ON p.user_id=u.id
    JOIN member_push_subscriptions s ON s.user_id=u.id
    WHERE n.user_id=? AND ${eligibleAccount} AND ${eligibleSubscription}
      AND n.triggered_at_utc>? AND n.triggered_at_utc<=? AND n.triggered_at_utc>=s.activated_at
      AND n.read_at_utc IS NULL AND n.dismissed_at_utc IS NULL AND n.resolved_at_utc IS NULL
      AND (n.notification_kind<>'care_overdue' OR n.priority<>'routine')
      AND (n.notification_kind<>'care_due' OR o.grace_deadline_utc>?)
    ON DUPLICATE KEY UPDATE id=member_push_deliveries.id`,
  [queued,queued,deliveryDeadline,eventMaxAge,deliveryDeadline,deliveryDeadline,user,keyId,queued,freshAfter,queued,queued]);
}
