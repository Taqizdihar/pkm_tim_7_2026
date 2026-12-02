import {createECDH, createHash, ECDH} from 'node:crypto';
import {isIP} from 'node:net';
import {z} from 'zod';

export function pushKey(value:string, size:number) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid push key encoding');
  const bytes=Buffer.from(value,'base64url');
  if (bytes.length!==size || bytes.toString('base64url')!==value) throw new Error('Invalid push key size');
  return bytes;
}

export function pushPublicKey(value:string) {
  const bytes=pushKey(value,65);
  if (bytes[0]!==4) throw new Error('Invalid push public key');
  ECDH.convertKey(bytes,'prime256v1');
  return bytes;
}

const flag=z.enum(['true','false']).default('false').transform(value=>value==='true');
const range=(initial:number,min:number,max:number)=>z.coerce.number().int().min(min).max(max).default(initial);
const fields=z.object({
  WEB_PUSH_ENABLED:flag,
  VAPID_SUBJECT:z.string().trim().max(256).default(''),
  VAPID_PUBLIC_KEY:z.string().trim().max(128).default(''),
  VAPID_PRIVATE_KEY:z.string().trim().max(64).default(''),
  PUSH_SUBSCRIPTION_ENCRYPTION_KEY:z.string().trim().max(64).default(''),
  PUSH_WORKER_ENABLED:flag,
  PUSH_WORKER_INTERVAL_MS:range(60000,1000,600000),
  PUSH_MEMBER_BATCH_SIZE:range(25,1,100),
  PUSH_DELIVERY_BATCH_SIZE:range(25,1,100),
  PUSH_DELIVERY_CONCURRENCY:range(5,1,10),
  PUSH_REQUEST_TIMEOUT_MS:range(10000,1000,30000),
  PUSH_MAX_ATTEMPTS:range(5,1,8),
  PUSH_DELIVERY_TTL_SECONDS:range(900,60,3600),
  PUSH_EVENT_MAX_AGE_SECONDS:range(1800,60,7200),
  PUSH_LEASE_SECONDS:range(120,10,600),
  PUSH_MAX_SUBSCRIPTIONS_PER_MEMBER:range(5,1,20),
  PUSH_TEST_NOTIFICATIONS_ENABLED:flag,
});

type Fields=z.infer<typeof fields>;
const limits=(value:Fields)=>({
  workerEnabled:value.PUSH_WORKER_ENABLED,
  intervalMs:value.PUSH_WORKER_INTERVAL_MS,
  memberBatchSize:value.PUSH_MEMBER_BATCH_SIZE,
  deliveryBatchSize:value.PUSH_DELIVERY_BATCH_SIZE,
  deliveryConcurrency:value.PUSH_DELIVERY_CONCURRENCY,
  requestTimeoutMs:value.PUSH_REQUEST_TIMEOUT_MS,
  maxAttempts:value.PUSH_MAX_ATTEMPTS,
  deliveryTtlSeconds:value.PUSH_DELIVERY_TTL_SECONDS,
  eventMaxAgeSeconds:value.PUSH_EVENT_MAX_AGE_SECONDS,
  leaseSeconds:value.PUSH_LEASE_SECONDS,
  maxSubscriptionsPerMember:value.PUSH_MAX_SUBSCRIPTIONS_PER_MEMBER,
  testEnabled:value.PUSH_TEST_NOTIFICATIONS_ENABLED,
});

export interface PushConfig extends ReturnType<typeof limits> {
  enabled:boolean;
  status:'disabled'|'invalid-config'|'configured';
  invalidFields?:string[];
  vapid?:{subject:string;publicKey:string;privateKey:string;keyId:string};
  encryptionKey?:Buffer;
}

function validSubject(value:string) {
  if (/^mailto:[^\s@?&#]+@[^\s@?&#]+\.[^\s@?&#]+$/i.test(value)) return true;
  try {
    const url=new URL(value);
    return url.protocol==='https:' && url.hostname.includes('.') && !url.hostname.endsWith('.localhost') &&
      !isIP(url.hostname) && !url.username && !url.password && !url.hash;
  } catch { return false; }
}

export function loadPushConfig(env:NodeJS.ProcessEnv=process.env):PushConfig {
  const disabled:PushConfig={...limits(fields.parse({})),enabled:false,status:'disabled'};
  if (!env.WEB_PUSH_ENABLED || env.WEB_PUSH_ENABLED==='false') return disabled;
  const parsed=fields.safeParse(env);
  if (!parsed.success) {
    return {...disabled,enabled:true,status:'invalid-config',invalidFields:parsed.error.issues.map(issue=>issue.path.join('.'))};
  }

  const value=parsed.data;
  const config:PushConfig={...limits(value),enabled:true,status:'invalid-config'};
  const invalidFields:string[]=[];
  if (!validSubject(value.VAPID_SUBJECT)) invalidFields.push('VAPID_SUBJECT');
  let publicKey:Buffer|undefined;
  let encryptionKey:Buffer|undefined;
  try { publicKey=pushPublicKey(value.VAPID_PUBLIC_KEY); } catch { invalidFields.push('VAPID_PUBLIC_KEY'); }
  try {
    const pair=createECDH('prime256v1');
    pair.setPrivateKey(pushKey(value.VAPID_PRIVATE_KEY,32));
    if (publicKey && !pair.getPublicKey().equals(publicKey)) invalidFields.push('VAPID_PRIVATE_KEY');
  } catch { invalidFields.push('VAPID_PRIVATE_KEY'); }
  try { encryptionKey=pushKey(value.PUSH_SUBSCRIPTION_ENCRYPTION_KEY,32); }
  catch { invalidFields.push('PUSH_SUBSCRIPTION_ENCRYPTION_KEY'); }
  if (config.leaseSeconds*1000<=config.requestTimeoutMs+1000) invalidFields.push('PUSH_LEASE_SECONDS');
  if (config.eventMaxAgeSeconds<config.deliveryTtlSeconds) invalidFields.push('PUSH_EVENT_MAX_AGE_SECONDS');
  if (invalidFields.length || !publicKey || !encryptionKey) return {...config,invalidFields};

  return {...config,status:'configured',encryptionKey,vapid:{
    subject:value.VAPID_SUBJECT,publicKey:value.VAPID_PUBLIC_KEY,privateKey:value.VAPID_PRIVATE_KEY,
    keyId:createHash('sha256').update(publicKey).digest('hex'),
  }};
}
