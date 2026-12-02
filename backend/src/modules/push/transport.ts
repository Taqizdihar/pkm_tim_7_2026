import {request} from 'node:https';
import {generateRequestDetails} from 'web-push';
import type {PushConfig} from './config.js';
import type {unprotectCredentials} from './credentials.js';
import {canonicalPushEndpoint,createPinnedPushAgent,PushEndpointError} from './endpoint-policy.js';
import type {PushPayload} from './payload.js';

export type PushCredentials = ReturnType<typeof unprotectCredentials>;
interface TransportOptions {
  vapid:NonNullable<PushConfig['vapid']>;
  timeoutMs:number;
  ttlSeconds:number;
  urgency?:'low'|'normal'|'high';
  topic?:string;
}
export interface PushTransportResponse {statusCode:number;retryAfter?:string}
export type PushTransport = (credentials:PushCredentials,payload:PushPayload,options:TransportOptions)=>Promise<PushTransportResponse>;

export class PushTransportError extends Error {
  constructor(public reason:string,public retryable:boolean){super(reason);}
}

export const sendWebPush:PushTransport = async (credentials,payload,options)=>{
  const deadline=Date.now()+options.timeoutMs;
  let endpoint:string;
  try { endpoint=canonicalPushEndpoint(credentials.endpoint); }
  catch { throw new PushTransportError('endpointRejected',false); }
  const body=JSON.stringify(payload);
  if(Buffer.byteLength(body)>1024)throw new PushTransportError('payloadTooLarge',false);
  let details:ReturnType<typeof generateRequestDetails>;
  try {
    const {subject,publicKey,privateKey}=options.vapid;
    details=generateRequestDetails({...credentials,endpoint},body,{vapidDetails:{subject,publicKey,privateKey},
      contentEncoding:'aes128gcm',TTL:options.ttlSeconds,urgency:options.urgency??'normal',topic:options.topic});
  } catch { throw new PushTransportError('invalidCredentials',false); }
  const agent=await createPinnedPushAgent(endpoint,Math.max(1,deadline-Date.now())).catch((error:unknown)=>{
    if(error instanceof PushEndpointError) {
      if(error.code==='PUSH_ENDPOINT_UNSAFE'||error.code==='PUSH_ENDPOINT_INVALID')
        throw new PushTransportError('endpointRejected',false);
      if(error.code==='PUSH_DNS_TIMEOUT')throw new PushTransportError('requestTimeout',true);
    }
    throw new PushTransportError('endpointResolution',true);
  });
  try {
    const remaining=deadline-Date.now();
    if(remaining<=0)throw new PushTransportError('requestTimeout',true);
    return await new Promise<PushTransportResponse>((resolve,reject)=>{
      const signal=AbortSignal.timeout(remaining);
      const outbound=request(endpoint,{method:details.method,headers:details.headers,agent,signal},response=>{
        const statusCode=response.statusCode??0;
        const retryAfter=response.headers['retry-after'];
        resolve({statusCode,retryAfter});
        response.destroy();
      });
      outbound.once('error',()=>{
        reject(new PushTransportError(signal.aborted?'requestTimeout':'networkError',true));
      });
      outbound.end(details.body);
    });
  } finally { agent.destroy(); }
};
