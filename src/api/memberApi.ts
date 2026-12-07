import type {CareOccurrence} from './careConditionTypes.ts';
import type {MemberNotification,NotificationFilter,NotificationPage,NotificationSummary} from './notificationTypes.ts';
import {TUTORIAL_PROGRESS_PATH} from '../../backend/src/modules/member/tutorial-progress-types.ts';
import {beginAppMutation} from '../pwa/updateSafety.ts';

let csrf = '';
let generation = 0;
let controller = new AbortController();
const tutorialGuards = new Set<symbol>();
const tutorialReads = new Set([
  '/auth/me', '/catalog', '/member/bootstrap', '/member/profile', '/member/preferences',
  '/member/cultivations', '/member/schedules', '/member/journal', '/member/progress',
  '/member/care-occurrences', '/member/care-inspections', '/member/notifications',
  '/member/notifications/unread-count', '/member/weather', '/member/weather/location',
  '/member/chat/capabilities', '/member/chat/conversations', TUTORIAL_PROGRESS_PATH,
  '/member/push/config', '/member/push/subscriptions',
]);

export class MemberApiError extends Error {
  constructor(public status: number,public code: string,message: string,public retryAfterSeconds?: number) {super(message);}
}

export function activateTutorialMutationGuard() {
  const owner = Symbol();
  tutorialGuards.add(owner);
  return () => { tutorialGuards.delete(owner); };
}

export function isTutorialMutationGuardActive() {
  return tutorialGuards.size > 0;
}

function assertTutorialRequest(path: string, method: string) {
  if (!isTutorialMutationGuardActive()) return;
  const route = path.split('?')[0];
  if ((method === 'GET' || method === 'HEAD') && (
    tutorialReads.has(route) ||
    /^\/member\/cultivations\/\d+(?:\/(?:care-plan|effective-schedules|condition))?$/.test(route) ||
    /^\/member\/chat\/conversations\/\d+$/.test(route)
  )) return;
  if (method === 'PATCH' && route === TUTORIAL_PROGRESS_PATH) return;
  if (method === 'POST' && (route === '/auth/logout' || route === '/member/weather/location/search')) return;
  throw new MemberApiError(409, 'TUTORIAL_MUTATION_BLOCKED', 'Keluar dari panduan untuk melakukan tindakan ini.');
}

export function clearMemberMemory(nextCsrf = '') {
  generation++;
  controller.abort();
  controller = new AbortController();
  csrf = nextCsrf;
  tutorialGuards.clear();
}

export function memberSessionGeneration() { return generation; }

export async function memberApi<T = any>(path: string,method='GET',body?: unknown,signal?: AbortSignal): Promise<T> {
  method = method.toUpperCase();
  assertTutorialRequest(path, method);
  const mutation=method!=='GET'&&method!=='HEAD';
  if(mutation&&typeof navigator!=='undefined'&&navigator.onLine===false)
    throw new MemberApiError(503,'OFFLINE','Sambungkan perangkat ke internet sebelum menyimpan perubahan.');
  const release=mutation?beginAppMutation():undefined;
  const requestSignal=signal&&AbortSignal.any?AbortSignal.any([controller.signal,signal]):controller.signal;
  try {return await requestMemberApi<T>(path,method,body,requestSignal);}
  finally{release?.();}
}

async function requestMemberApi<T>(path:string,method:string,body:unknown,signal:AbortSignal):Promise<T>{
  const epoch=generation,form=body instanceof FormData;
  let response:Response;
  try {response=await fetch(`/api/v1${path}`,{method,credentials:'same-origin',cache:'no-store',signal,
    headers:{...(body&&!form?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{'X-CSRF-Token':csrf}:{})},
    body:body?form?body:JSON.stringify(body):undefined});}
  catch(e) {if((e as Error).name==='AbortError')throw e;throw new MemberApiError(0,'NETWORK','Server belum dapat dihubungi. Periksa koneksi lalu coba lagi.');}
  let result:any;
  try {result=await response.json();}catch {throw new Error('Server belum dapat memproses permintaan. Coba lagi nanti.');}
  if(epoch!==generation) throw new DOMException('Sesi telah berubah.','AbortError');
  if(!response.ok) {
    const retryHeader = response.headers.get('Retry-After');
    const retrySeconds = retryHeader && /^\d+$/.test(retryHeader) ? Math.min(86400, Number(retryHeader)) : undefined;
    const error=new MemberApiError(response.status,result.error?.code,result.error?.message||'Permintaan belum berhasil. Coba lagi.',retrySeconds);
    if(!['/auth/login','/auth/register','/auth/me'].includes(path)&&(error.status===401||error.code==='PASSWORD_CHANGE_REQUIRED')) window.dispatchEvent(new CustomEvent('member-auth-change',{detail:error.code}));
    throw error;
  }
  if(result.data?.csrfToken) csrf=result.data.csrfToken;
  return result.data;
}
export async function uploadDataImage(url:string,endpoint:string,fields?:Record<string,string>) {
  assertTutorialRequest(endpoint, 'POST');
  const epoch = generation;
  const blob=await (await fetch(url)).blob(),form=new FormData();form.set('image',blob,'foto.jpg');
  for(const [key,value] of Object.entries(fields??{})) form.set(key,value);
  if (epoch !== generation) throw new DOMException('Sesi telah berubah.', 'AbortError');
  return memberApi(endpoint,'POST',form);
}

export function getCareOccurrences({from,to,cultivationId}:{from:string;to:string;cultivationId?:string}){
  const query=new URLSearchParams({from,to});
  if(cultivationId)query.set('cultivationId',cultivationId);
  return memberApi<{items:CareOccurrence[];evaluatedAt:string;nextEvaluationAt?:string;historyIncomplete:boolean;
    earliestTrackingDate?:string}>(`/member/care-occurrences?${query}`);
}

export function getNotifications(filter:NotificationFilter,cursor?:string){
  const query=new URLSearchParams({filter});
  if(cursor)query.set('cursor',cursor);
  return memberApi<NotificationPage>(`/member/notifications?${query}`);
}

export function getNotification(id:string){
  return memberApi<MemberNotification>(`/member/notifications/${encodeURIComponent(id)}`);
}

export function updateNotification(action:'read'|'dismiss'|'read-all',id?:string){
  return action==='read-all'?memberApi<NotificationSummary>('/member/notifications/read-all','POST'):
    memberApi<NotificationSummary>(`/member/notifications/${encodeURIComponent(id!)}/${action}`,'PATCH');
}
