import type {ResultSetHeader, RowDataPacket} from 'mysql2/promise';
import {z} from 'zod';
import {HttpError} from '../../utils/http.js';
import {sqlUtc} from '../care-condition/policy.js';
import {rows,type DB} from '../member/shared.js';
import type {PushConfig} from './config.js';
import {credentialVersion,hashPushEndpoint,protectCredentials,validatePushCredentials} from './credentials.js';
import {inspectPushStorage} from './schema.js';

export const installationId=z.uuid().transform(value=>value.toLowerCase());
const hint=z.string().trim().min(1).max(32).regex(/^[\p{L}\p{M}\d ._-]+$/u);
export const subscriptionInput=z.object({
  installationId,
  endpoint:z.string().min(1).max(2048),
  expirationTime:z.number().int().positive().max(4102444800000).nullable().optional(),
  keys:z.object({p256dh:z.string().length(87),auth:z.string().length(22)}).strict(),
  label:z.string().trim().min(1).max(80).refine(value=>!/[\p{C}\p{Zl}\p{Zp}]/u.test(value)).optional(),
  platform:hint.optional(),
  browser:hint.optional(),
}).strict();
type SubscriptionInput=z.infer<typeof subscriptionInput>;

const validConsent=`(u.password_changed_at IS NULL OR s.activated_at>=u.password_changed_at)
  AND NOT EXISTS(SELECT 1 FROM member_sessions ms WHERE ms.token_hash=s.session_hash AND ms.user_id=u.id AND ms.revoked_at IS NOT NULL)`;
const publicFields=`s.id,s.installation_id,s.device_label,s.platform_hint,s.browser_hint,s.vapid_key_id,s.endpoint_hash,
  DATE_FORMAT(s.activated_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS activated,
  DATE_FORMAT(s.last_confirmed_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS confirmed,
  ((s.expires_at IS NULL OR s.expires_at>?) AND ${validConsent}) AS current_consent`;

function summary(row:RowDataPacket,keyId:string|undefined,installation?:string) {
  return {id:String(row.id),label:String(row.device_label),platform:row.platform_hint as string|null,
    browser:row.browser_hint as string|null,active:!!keyId&&row.vapid_key_id===keyId&&Number(row.current_consent)===1,
    activatedAt:String(row.activated),lastConfirmedAt:String(row.confirmed),current:row.installation_id===installation};
}

export async function listSubscriptions(db:DB,user:string,keyId:string|undefined,now:Date,installation?:string) {
  const devices=await rows(db,`SELECT ${publicFields} FROM member_push_subscriptions s JOIN users u ON u.id=s.user_id
    WHERE s.user_id=? AND s.revoked_at IS NULL ORDER BY s.activated_at DESC,s.id DESC`,[sqlUtc(now),user]);
  const current=installation?devices.find(row=>row.installation_id===installation):undefined;
  return {items:devices.map(row=>summary(row,keyId,installation)),...(current?{
    currentSubscriptionId:String(current.id),currentEndpointHash:(current.endpoint_hash as Buffer).toString('hex'),
  }:{})};
}

export async function revokeSubscription(db:DB,id:string,reason:string,deliveriesReady=true) {
  await db.execute(`UPDATE member_push_subscriptions
    SET revoked_at=UTC_TIMESTAMP(3), revocation_reason=?, credentials=NULL, session_hash=NULL
    WHERE id=? AND revoked_at IS NULL`,[reason,id]);
  if (deliveriesReady) await db.execute(`UPDATE member_push_deliveries
    SET state='skipped', lease_owner=NULL, lease_expires_at=NULL, last_failure_code='subscription_revoked'
    WHERE subscription_id=? AND state IN ('queued','retry','processing')`,[id]);
}

export async function revokeOwnedSubscription(db:DB,user:string,id:string,reason='member_revoked',deliveriesReady=true) {
  const [record]=await rows(db,'SELECT id,revoked_at FROM member_push_subscriptions WHERE user_id=? AND id=?',[user,id]);
  if (!record) throw new HttpError(404,'Perangkat tidak ditemukan.','PUSH_DEVICE_NOT_FOUND');
  if (!record.revoked_at) await revokeSubscription(db,id,reason,deliveriesReady);
}

export type ConsentRevoker=(db:DB,user:string,reason:string,binding?:{sessionHash:string;installationId?:string})=>Promise<void>;

export const revokePushConsent:ConsentRevoker=async(db,user,reason,binding)=>{
  const storage=await inspectPushStorage(db);
  if (!storage.subscriptionsReady) return;
  const bound=binding?(binding.installationId?' AND (session_hash=? OR installation_id=?)':' AND session_hash=?'):'';
  const params=binding?[binding.sessionHash,...(binding.installationId?[binding.installationId]:[])]:[];
  const devices=await rows(db,`SELECT id FROM member_push_subscriptions WHERE user_id=? AND revoked_at IS NULL${bound} ORDER BY id`,[user,...params]);
  for (const item of devices) await revokeSubscription(db,String(item.id),reason,storage.deliveriesReady);
};

export async function saveSubscription(
  db:DB,user:string,sessionHash:string,input:SubscriptionInput,config:PushConfig,now:Date,
) {
  if (!config.vapid||!config.encryptionKey) throw new HttpError(503,'Notifikasi perangkat belum siap.','PUSH_UNAVAILABLE');
  const expiry=input.expirationTime?new Date(input.expirationTime):null;
  if (expiry && expiry<=now) throw new HttpError(422,'Langganan perangkat sudah kedaluwarsa.','PUSH_SUBSCRIPTION_EXPIRED');
  let credentials;
  try { credentials=validatePushCredentials(input); }
  catch { throw new HttpError(422,'Langganan browser tidak didukung atau tidak valid.','PUSH_SUBSCRIPTION_INVALID'); }
  const endpointHash=hashPushEndpoint(credentials.endpoint);
  const protectedBytes=protectCredentials(credentials,config.encryptionKey,endpointHash);
  const currentTime=sqlUtc(now);
  const [existing]=await rows(db,'SELECT id,user_id FROM member_push_subscriptions WHERE active_endpoint_hash=?',[endpointHash]);
  if (existing && String(existing.user_id)!==user) {
    throw new HttpError(409,'Perangkat ini sudah terhubung. Nonaktifkan langganan lama sebelum mengaktifkan kembali.','PUSH_ENDPOINT_CONFLICT');
  }
  const stale=await rows(db,`SELECT s.id FROM member_push_subscriptions s JOIN users u ON u.id=s.user_id
    WHERE s.user_id=? AND s.revoked_at IS NULL AND (s.vapid_key_id<>? OR s.expires_at<=? OR NOT (${validConsent})) ORDER BY s.id`,
  [user,config.vapid.keyId,currentTime]);
  for (const record of stale) await revokeSubscription(db,String(record.id),'subscription_invalidated');
  const reusable=existing&&!stale.some(record=>String(record.id)===String(existing.id));
  const [current]=await rows(db,`SELECT id FROM member_push_subscriptions WHERE user_id=? AND active_installation_id=?`,[user,input.installationId]);
  if (current&&String(current.id)!==String(existing?.id)) await revokeSubscription(db,String(current.id),'subscription_replaced');
  const details=[protectedBytes,credentialVersion,config.vapid.keyId,sessionHash,input.installationId,
    input.label??'Perangkat ini',input.platform??null,input.browser??null,expiry?sqlUtc(expiry):null,currentTime];
  let id:string;
  try {
    if (reusable) {
      id=String(existing.id);
      await db.execute(`UPDATE member_push_subscriptions
        SET credentials=?,credential_version=?,vapid_key_id=?,session_hash=?,installation_id=?,device_label=?,
          platform_hint=?,browser_hint=?,expires_at=?,last_confirmed_at=GREATEST(last_confirmed_at,?)
        WHERE id=? AND user_id=? AND revoked_at IS NULL`,[...details,id,user]);
    } else {
      const [count]=await rows(db,'SELECT COUNT(*) n FROM member_push_subscriptions WHERE user_id=? AND revoked_at IS NULL',[user]);
      if (Number(count?.n)>=config.maxSubscriptionsPerMember) {
        throw new HttpError(409,'Batas perangkat tercapai. Nonaktifkan salah satu perangkat dahulu.','PUSH_DEVICE_LIMIT');
      }
      const [result]=await db.execute<ResultSetHeader>(`INSERT INTO member_push_subscriptions
        (user_id,endpoint_hash,credentials,credential_version,vapid_key_id,session_hash,installation_id,device_label,
          platform_hint,browser_hint,expires_at,last_confirmed_at,activated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,[user,endpointHash,...details,currentTime]);
      id=String(result.insertId);
    }
  } catch (error) {
    if ((error as {code?:string}).code==='ER_DUP_ENTRY') {
      throw new HttpError(409,'Langganan perangkat sudah terhubung. Muat ulang pengaturan dan coba lagi.','PUSH_ENDPOINT_CONFLICT');
    }
    throw error;
  }
  const [record]=await rows(db,`SELECT ${publicFields} FROM member_push_subscriptions s JOIN users u ON u.id=s.user_id
    WHERE s.id=? AND s.user_id=?`,[currentTime,id,user]);
  return summary(record,config.vapid.keyId,input.installationId);
}

export async function activeTestDevice(db:DB,user:string,id:string,installation:string,keyId:string,now:Date) {
  const [row]=await rows(db,`SELECT s.id,s.credentials,s.credential_version,s.endpoint_hash,s.last_test_at
    FROM member_push_subscriptions s
    JOIN users u ON u.id=s.user_id
    WHERE s.user_id=? AND s.id=? AND s.installation_id=? AND s.revoked_at IS NULL AND s.vapid_key_id=?
      AND u.status='active' AND u.must_change_password=0
      AND ${validConsent}
      AND (s.expires_at IS NULL OR s.expires_at>?)`,[user,id,installation,keyId,sqlUtc(now)]);
  if (!row) throw new HttpError(404,'Langganan aktif untuk perangkat ini tidak ditemukan.','PUSH_DEVICE_NOT_FOUND');
  return row;
}

export async function reservePushTest(db:DB,user:string,id:string,installation:string,keyId:string,now:Date) {
  await activeTestDevice(db,user,id,installation,keyId,now);
  const [result]=await db.execute<ResultSetHeader>(`UPDATE member_push_subscriptions SET last_test_at=?
    WHERE user_id=? AND id=? AND (last_test_at IS NULL OR last_test_at<=?)`,
  [sqlUtc(now),user,id,sqlUtc(new Date(now.getTime()-60000))]);
  if (!result.affectedRows) throw new HttpError(429,'Tunggu satu menit sebelum mengirim uji berikutnya.','RATE_LIMIT');
}
