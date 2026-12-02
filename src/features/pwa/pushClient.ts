import {isTutorialMutationGuardActive, memberApi, MemberApiError} from '../../api/memberApi.ts';
import {isNotificationId} from '../../pwa/pushPayload.ts';

export interface PushConfiguration {
  enabled: boolean;
  ready: boolean;
  status: 'disabled' | 'invalid-config' | 'schema-not-ready' | 'ready';
  vapidPublicKey?: string;
  vapidKeyId?: string;
  remindersEnabled: boolean;
  workerStatus: 'running' | 'stopped' | 'unknown' | 'degraded';
  testNotificationsEnabled: boolean;
}

export interface PushDevice {
  id: string;
  label?: string | null;
  platform?: string | null;
  browser?: string | null;
  active: boolean;
  current: boolean;
  activatedAt: string;
  lastConfirmedAt: string;
}

export interface PushDevices {
  items: PushDevice[];
  currentSubscriptionId?: string;
  currentEndpointHash?: string;
}

const installationKey = 'dewi-sri-pwa-installation';
const pendingLogoutKey = 'dewi-sri-pending-logout';
const pendingRevocationsKey = 'dewi-sri-push-revocations';
const ownerKey = 'dewi-sri-push-owner';
export const memberLogoutSignalKey = 'dewi-sri-member-signed-out';
let ephemeralInstallation: string | undefined;
let browserCleanup: Promise<void> | undefined;

function stored(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function remember(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* Some browsers restrict storage in private mode. */ }
}

export function installationId() {
  const saved = stored(installationKey);
  if (saved && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(saved)) return saved;
  if (!crypto.randomUUID) return undefined;
  ephemeralInstallation ??= crypto.randomUUID();
  remember(installationKey, ephemeralInstallation);
  return ephemeralInstallation;
}

export function listPushDevices(installation: string) {
  return memberApi<PushDevices>(`/member/push/subscriptions?installationId=${encodeURIComponent(installation)}`);
}

export function decodeVapidKey(key: string) {
  const value = atob(key.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4-key.length%4)%4));
  return Uint8Array.from(value, character => character.charCodeAt(0));
}

export async function subscriptionHash(subscription: PushSubscription) {
  const endpoint = new URL(subscription.endpoint).href;
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
}

export function pushDeviceHints(agent = navigator.userAgent) {
  const platform = /iPad|iPhone|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1) ? 'iOS / iPadOS'
    : /Android/.test(agent) ? 'Android' : /Windows/.test(agent) ? 'Windows'
    : /Macintosh/.test(agent) ? 'macOS' : /Linux/.test(agent) ? 'Linux' : undefined;
  const browser = /Edg(?:A|iOS)?\//.test(agent) ? 'Edge' : /(?:FxiOS|Firefox)\//.test(agent) ? 'Firefox'
    : /(?:Chrome|CriOS)\//.test(agent) ? 'Chrome' : /Safari\//.test(agent) ? 'Safari' : undefined;
  return {platform,browser};
}

export function rememberPushOwner(memberId: string) { remember(ownerKey, memberId); }

export function clearBrowserPush(memberId?: string) {
  const owner = stored(ownerKey);
  if (owner && memberId && owner !== memberId) return Promise.resolve();
  if (browserCleanup) return browserCleanup;
  remember(ownerKey, null);
  if (!('serviceWorker' in navigator)) return Promise.resolve();
  browserCleanup = (async () => {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!registration) return;
    const close = async () => (await registration.getNotifications?.())?.forEach(item => item.close());
    const unsubscribe = async () => (await registration.pushManager?.getSubscription())?.unsubscribe();
    await Promise.allSettled([close(), unsubscribe()]);
  })().catch(() => {}).finally(() => { browserCleanup = undefined; });
  return browserCleanup;
}

export function assertPushActionAllowed() {
  if (isTutorialMutationGuardActive()) throw new Error('Keluar dari panduan sebelum mengubah notifikasi perangkat.');
  if (browserCleanup) throw new Error('Perangkat sedang keluar dari akun. Coba lagi sebentar.');
}

export function notificationFromLocation() {
  const value=new URLSearchParams(location.search).get('notification');
  return isNotificationId(value)?value:null;
}

interface PendingRevocation { memberId: string; installationId?: string }

function pendingRevocations(): PendingRevocation[] {
  try {
    const values = JSON.parse(stored(pendingRevocationsKey) ?? '[]');
    return Array.isArray(values) ? values.filter(value => typeof value?.memberId === 'string') : [];
  } catch { return []; }
}

export function pendingLocalLogout() { return stored(pendingLogoutKey); }

export function broadcastMemberLogout(memberId:string) {
  remember(memberLogoutSignalKey,memberId);
  remember(memberLogoutSignalKey,null);
}

export function queueLocalLogout(memberId: string) {
  const pending = pendingRevocations().filter(entry => entry.memberId !== memberId);
  remember(pendingRevocationsKey, JSON.stringify([...pending.slice(-15), {memberId, installationId:installationId()}]));
  remember(pendingLogoutKey, memberId);
}

export function completeLocalLogout(memberId?: string) {
  remember(pendingLogoutKey, null);
  if (memberId) remember(pendingRevocationsKey, JSON.stringify(pendingRevocations().filter(entry => entry.memberId !== memberId)));
}

export async function revokePendingDevice(memberId: string) {
  const pending = pendingRevocations().find(entry => entry.memberId === memberId);
  if (!pending) return false;
  if (pending.installationId) {
    const list = await listPushDevices(pending.installationId);
    const id = list.currentSubscriptionId ?? list.items.find(device=>device.current)?.id;
    if (id) {
      try { await memberApi(`/member/push/subscriptions/${encodeURIComponent(id)}`, 'DELETE'); }
      catch (error) { if (!(error instanceof MemberApiError && error.status === 404)) throw error; }
    }
  }
  remember(pendingRevocationsKey, JSON.stringify(pendingRevocations().filter(entry => entry.memberId !== memberId)));
  return true;
}
