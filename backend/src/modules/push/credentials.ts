import {createCipheriv, createDecipheriv, createHash, randomBytes} from 'node:crypto';
import {canonicalPushEndpoint} from './endpoint-policy.js';
import {pushKey,pushPublicKey} from './config.js';

export interface PushCredentials { endpoint:string;keys:{p256dh:string;auth:string} }
export const credentialVersion=1;
const nonceSize=12;
const tagSize=16;

export const hashPushEndpoint=(endpoint:string)=>createHash('sha256').update(endpoint).digest();

export function validatePushCredentials(credentials:PushCredentials):PushCredentials {
  const endpoint=canonicalPushEndpoint(credentials.endpoint);
  pushPublicKey(credentials.keys.p256dh);
  pushKey(credentials.keys.auth,16);
  return {endpoint,keys:{p256dh:credentials.keys.p256dh,auth:credentials.keys.auth}};
}

function credentialContext(endpointHash:Buffer) {
  return Buffer.concat([Buffer.from('dewi-sri:push-subscription:v1:'),endpointHash]);
}

export function protectCredentials(credentials:PushCredentials,key:Buffer,endpointHash:Buffer) {
  const nonce=randomBytes(nonceSize);
  const cipher=createCipheriv('aes-256-gcm',key,nonce);
  cipher.setAAD(credentialContext(endpointHash));
  const data=Buffer.concat([cipher.update(JSON.stringify(credentials),'utf8'),cipher.final()]);
  return Buffer.concat([nonce,cipher.getAuthTag(),data]);
}

export function unprotectCredentials(bytes:Buffer,key:Buffer,endpointHash:Buffer,version:number):PushCredentials {
  if (version!==credentialVersion || !Buffer.isBuffer(bytes) || bytes.length<=nonceSize+tagSize || bytes.length>8192) {
    throw new Error('Invalid push credential envelope');
  }
  const decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,nonceSize));
  decipher.setAAD(credentialContext(endpointHash));
  decipher.setAuthTag(bytes.subarray(nonceSize,nonceSize+tagSize));
  const decoded=Buffer.concat([decipher.update(bytes.subarray(nonceSize+tagSize)),decipher.final()]).toString('utf8');
  let credentials:PushCredentials;
  try { credentials=validatePushCredentials(JSON.parse(decoded)); }
  catch { throw new Error('Invalid protected push credentials'); }
  if (!hashPushEndpoint(credentials.endpoint).equals(endpointHash)) throw new Error('Push credential hash mismatch');
  return credentials;
}
