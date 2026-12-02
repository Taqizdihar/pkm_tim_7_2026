import {lookup} from 'node:dns/promises';
import {Agent} from 'node:https';
import {BlockList, isIP} from 'node:net';

const exactProviders=new Set(['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com']);
const providerSuffixes=['.push.apple.com','.notify.windows.com'];
const blocked=new BlockList();
const globalV6=new BlockList();
globalV6.addSubnet('2000::',3,'ipv6');

for (const [network,prefix] of [
  ['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],
  ['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.88.99.0',24],['192.168.0.0',16],
  ['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',3],
] as const) blocked.addSubnet(network,prefix,'ipv4');
for (const [network,prefix] of [['2001::',23],['2001:db8::',32],['2002::',16],['3fff::',20]] as const) {
  blocked.addSubnet(network,prefix,'ipv6');
}

export class PushEndpointError extends Error {
  constructor(public code:'PUSH_ENDPOINT_INVALID'|'PUSH_ENDPOINT_UNSAFE'|'PUSH_DNS_FAILED'|'PUSH_DNS_TIMEOUT') {
    super(code);
  }
}

export function canonicalPushEndpoint(input:string) {
  const authority=typeof input==='string'?/^https:\/\/([^/?#]+)/i.exec(input)?.[1]:undefined;
  if (!authority || authority.includes('@') || input.length>2048 || /[\s#\\]/u.test(input)) {
    throw new PushEndpointError('PUSH_ENDPOINT_INVALID');
  }
  let url:URL;
  try { url=new URL(input); } catch { throw new PushEndpointError('PUSH_ENDPOINT_INVALID'); }
  if (url.protocol!=='https:' || url.port || url.username || url.password || url.pathname==='/' || url.href.length>2048) {
    throw new PushEndpointError('PUSH_ENDPOINT_INVALID');
  }
  if (!exactProviders.has(url.hostname) && !providerSuffixes.some(suffix=>url.hostname.endsWith(suffix))) {
    throw new PushEndpointError('PUSH_ENDPOINT_UNSAFE');
  }
  return url.href;
}

export function isPublicPushAddress(address:string, family:number) {
  if (isIP(address)!==family) return false;
  if (family===4) return !blocked.check(address,'ipv4');
  return family===6 && globalV6.check(address,'ipv6') && !blocked.check(address,'ipv6');
}

type Address={address:string;family:number};
type Resolver=(hostname:string)=>Promise<Address[]>;
const resolve:Resolver=hostname=>lookup(hostname,{all:true,verbatim:true});

export async function createPinnedPushAgent(endpoint:string,timeoutMs:number,resolver:Resolver=resolve) {
  const {hostname}=new URL(canonicalPushEndpoint(endpoint));
  let timer:ReturnType<typeof setTimeout>|undefined;
  const timeout=new Promise<never>((_resolve,reject)=>{
    timer=setTimeout(()=>reject(new PushEndpointError('PUSH_DNS_TIMEOUT')),timeoutMs);
  });
  let addresses:Address[];
  try { addresses=await Promise.race([resolver(hostname),timeout]); }
  catch (error) {
    if (error instanceof PushEndpointError) throw error;
    throw new PushEndpointError('PUSH_DNS_FAILED');
  } finally { clearTimeout(timer); }
  if (!addresses.length || addresses.some(({address,family})=>!isPublicPushAddress(address,family))) {
    throw new PushEndpointError('PUSH_ENDPOINT_UNSAFE');
  }
  return new Agent({
    keepAlive:false,
    lookup(requested,options,callback) {
      const optionsFamily=options.family==='IPv4'?4:options.family==='IPv6'?6:options.family;
      const allowed=addresses.filter(item=>!optionsFamily||item.family===optionsFamily);
      if (requested!==hostname || !allowed.length) {
        callback(new PushEndpointError('PUSH_ENDPOINT_UNSAFE'),'',undefined);
      } else if (options.all) {
        callback(null,allowed,undefined);
      } else {
        const [record]=allowed;
        callback(null,record.address,record.family);
      }
    },
  });
}
