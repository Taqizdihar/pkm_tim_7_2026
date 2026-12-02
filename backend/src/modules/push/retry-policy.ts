import {PushTransportError,type PushTransportResponse} from './transport.js';

export interface DeliveryResult {
  state:'accepted'|'retry'|'failed'|'skipped';
  code?:string;
  httpStatus?:number;
  retryAt?:Date;
  revoke?:boolean;
}

function providerRetryAfter(header:string|undefined,now:number){
  const value=header?.trim();
  if(!value||value.length>80)return 0;
  if(/^\d{1,12}$/.test(value))return Number(value)*1000;
  if(!/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), [0-9]{2} [A-Z][a-z]{2} [0-9]{4} [0-9:]{8} GMT$/.test(value))return 0;
  return Math.max(0,Date.parse(value)-now)||0;
}

export function deliveryOutcome(provider:PushTransportResponse|PushTransportError,attempt:number,maxAttempts:number,
  now:Date,expiresAt:Date,jitter:()=>number=Math.random):DeliveryResult {
  const status=provider instanceof PushTransportError?undefined:provider.statusCode;
  const httpStatus=status!==undefined&&status>=100&&status<=599?status:undefined;
  if(status!==undefined&&status>=200&&status<300)return {state:'accepted',httpStatus};
  if(status===404||status===410)return {state:'failed',code:'providerGone',httpStatus,revoke:true};
  if(status===401||status===403)return {state:'failed',code:'providerUnauthorized',httpStatus};
  const retryable=provider instanceof PushTransportError?provider.retryable:
    status===0||status===408||status===429||status!==undefined&&status>=500;
  if(!retryable) return {state:'failed',code:provider instanceof PushTransportError?provider.reason:'providerRejected',httpStatus};
  if(attempt>=maxAttempts)return {state:'failed',code:'attemptLimit',httpStatus};
  const interval=[30,60,120,240][Math.min(3,Math.max(0,attempt-1))]*1000;
  const retryAfter=provider instanceof PushTransportError?0:providerRetryAfter(provider.retryAfter,now.getTime());
  const next=now.getTime()+Math.max(interval+Math.floor(interval*.15*jitter()),retryAfter);
  if(next>=expiresAt.getTime())return {state:'skipped',code:'retryDeadline',httpStatus};
  return {state:'retry',code:provider instanceof PushTransportError?provider.reason:status===429?'providerRateLimited':'providerTemporary',
    httpStatus,retryAt:new Date(next)};
}
