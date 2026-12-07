/// <reference lib="webworker" />

import {
  cacheRoute, coreCachePrefix, isMemberNavigationPath, publicCachePrefix, publicResponseCanBeCached,
  releaseMetaName, runtimeAgeMs, runtimeByteLimit, runtimeEntryLimit, type BuildAsset,
} from './cachePolicy.ts';
import {
  isNotificationId, notificationDestination, notificationOpenType, preparePushNotification,
} from './pushPayload.ts';

declare const __PWA_RELEASE__: string;
declare const __PWA_CORE__: BuildAsset[];
declare const __PWA_PUBLIC__: BuildAsset[];
declare const __PWA_DOCUMENTS__: {path: string; body: string; type: string}[];

const worker = globalThis as unknown as ServiceWorkerGlobalScope;
const origin = worker.location.origin;
const coreName = coreCachePrefix + __PWA_RELEASE__;
const publicName = publicCachePrefix + __PWA_RELEASE__;
const coreAssets = new Map(__PWA_CORE__.map(asset => [asset.path, asset]));
const publicAssets = new Map(__PWA_PUBLIC__.map(asset => [asset.path, asset]));
const corePaths = new Set([...coreAssets.keys(), ...__PWA_DOCUMENTS__.map(document => document.path)]);
const publicPaths = new Set(publicAssets.keys());

const storedAt = 'x-dewi-sri-cached-at';
const storedBytes = 'x-dewi-sri-cached-bytes';
type CachedMedia = { bytes: number; at: number };
let publicIndex: Map<string, CachedMedia> | undefined;
let publicWrites = Promise.resolve();

function fetchPublic(path: string) {
  return fetch(new URL(path, origin), {credentials: 'omit', redirect: 'error', cache: 'no-store'});
}

async function verifiedBody(response: Response, asset: BuildAsset) {
  if (!publicResponseCanBeCached(response, asset.path)) return;
  const declared = Number(response.headers.get('content-length'));
  if (!response.headers.has('content-encoding') && declared > asset.bytes) return;
  const body = await response.arrayBuffer();
  if (body.byteLength !== asset.bytes) return;
  const hash = await crypto.subtle.digest('SHA-256', body);
  const digest = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  return asset.digest === digest ? body : undefined;
}

async function install() {
  const responses = await Promise.all([...coreAssets.values()].map(async asset => {
    const response = await fetchPublic(asset.path);
    if (!await verifiedBody(response.clone(), asset)) throw new Error('Invalid public shell asset: ' + asset.path);
    return [asset.path, response] as const;
  }));
  // These public documents come from the build, before hosting proxies can rewrite them.
  for (const {path, body, type} of __PWA_DOCUMENTS__) {
    const text = path === '/index.html'
      ? body.replace('</head>', `  <meta name="${releaseMetaName}" content="${__PWA_RELEASE__}" />\n</head>`)
      : body;
    responses.push([path, new Response(text, {headers: {'Content-Type': type, 'Cache-Control': 'no-cache'}})]);
  }
  const cache = await caches.open(coreName);
  await Promise.all(responses.map(([path, response]) => cache.put(path, response)));
}

const isReleaseCache = (key: string, prefix: string) => key.startsWith(prefix) && /^[0-9a-f]{16}$/.test(key.slice(prefix.length));

async function activate() {
  const keys = await caches.keys();
  const previousCoreKey = keys.filter(key => isReleaseCache(key, coreCachePrefix) && key !== coreName).at(-1);
  await Promise.all(keys.filter(key => {
    if (isReleaseCache(key, publicCachePrefix)) return key !== publicName;
    return isReleaseCache(key, coreCachePrefix) && key !== coreName && key !== previousCoreKey;
  }).map(key => caches.delete(key)));
  await worker.clients.claim();
}

async function navigate(request: Request) {
  try { return await fetch(request, {cache: 'no-store'}); } catch {
    const shell = await caches.match('/index.html', {cacheName: coreName}).catch(() => undefined);
    return shell ?? await caches.match('/offline.html', {cacheName: coreName}).catch(() => undefined) ??
      new Response('Dewi Sri belum dapat dibuka. Sambungkan perangkat ke internet, lalu coba lagi.', {
        status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'},
      });
  }
}

async function cachedCore(path: string) {
  return await caches.match(path, {cacheName: coreName}).catch(() => undefined) ?? fetchPublic(path);
}

async function indexPublicCache(cache: Cache) {
  if (publicIndex) return publicIndex;
  const entries = new Map<string, CachedMedia>();
  for (const request of await cache.keys()) {
    const response = await cache.match(request);
    const at = Number(response?.headers.get(storedAt));
    const bytes = Number(response?.headers.get(storedBytes));
    if (!Number.isSafeInteger(at) || at <= 0 || !Number.isSafeInteger(bytes) || bytes <= 0) {
      await cache.delete(request);
      continue;
    }
    entries.set(new URL(request.url).pathname, {at, bytes});
  }
  return publicIndex = entries;
}

async function storePublic(path: string, response: Response, asset: BuildAsset) {
  const body = await verifiedBody(response, asset);
  if (!body) return;
  const write = publicWrites.then(async () => {
    const cache = await caches.open(publicName);
    const index = await indexPublicCache(cache);
    const at = Date.now();
    const headers = new Headers(response.headers);
    headers.delete('content-encoding');
    headers.set('content-length', String(asset.bytes));
    headers.set(storedAt, String(at));
    headers.set(storedBytes, String(asset.bytes));
    index.set(path, {at, bytes: asset.bytes});
    const entries = [...index.entries()].sort(([, a], [, b]) => a.at - b.at);
    let total = entries.reduce((amount, [, entry]) => amount + entry.bytes, 0);
    for (const [key, entry] of entries) {
      const expired = !entry.at || !entry.bytes || at - entry.at >= runtimeAgeMs;
      if (expired || index.size > runtimeEntryLimit || total > runtimeByteLimit) {
        await cache.delete(key);
        index.delete(key);
        total -= entry.bytes;
      }
    }
    if (index.has(path)) {
      try { await cache.put(path, new Response(body, {headers})); }
      catch (error) { index.delete(path); throw error; }
    }
  });
  publicWrites = write.catch(() => {});
  await write;
}

async function publicAsset(path: string, waitUntil: (operation: Promise<unknown>) => void) {
  const cached = await caches.match(path, {cacheName: publicName}).catch(() => undefined);
  const at = Number(cached?.headers.get(storedAt));
  if (cached && at > 0 && Date.now() - at < runtimeAgeMs) return cached;
  const response = await fetchPublic(path);
  const asset = publicAssets.get(path)!;
  const cacheCopy = response.clone();
  waitUntil(storePublic(path, cacheCopy, asset).catch(() => {}));
  return response;
}

function memberWindow(value: string) {
  const url = new URL(value);
  return url.origin === origin && isMemberNavigationPath(url.pathname);
}

worker.addEventListener('install', event => { event.waitUntil(install()); });
worker.addEventListener('activate', event => { event.waitUntil(activate()); });
worker.addEventListener('message', event => {
  const source = event.source;
  if (!source || !('url' in source) || !memberWindow(source.url)) return;
  if (event.data?.type === 'DEWI_SRI_ACTIVATE_UPDATE') event.waitUntil(worker.skipWaiting());
  if (event.data?.type === 'DEWI_SRI_RELEASE') event.ports[0]?.postMessage({version: __PWA_RELEASE__});
});
worker.addEventListener('fetch', event => {
  const route = cacheRoute(event.request, origin, corePaths, publicPaths);
  if (route === 'navigation') { event.respondWith(navigate(event.request)); return; }
  if (!route) return;
  const path = new URL(event.request.url).pathname;
  if (route === 'core') { event.respondWith(cachedCore(path)); return; }
  event.respondWith(publicAsset(path, operation => event.waitUntil(operation)));
});
worker.addEventListener('push', event => {
  event.waitUntil((async () => {
    const notice = preparePushNotification(event.data?.text() ?? '');
    await worker.registration.showNotification(notice.title, {
      body: notice.body, tag: notice.tag, icon: '/icons/notification-icon-192.png',
      badge: '/icons/notification-badge-96.png',
      data: {notificationId: 'notificationId' in notice ? notice.notificationId : undefined},
    });
  })());
});
worker.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const value = event.notification.data?.notificationId;
    const notificationId = isNotificationId(value) ? value : undefined;
    const windows = await worker.clients.matchAll({type: 'window', includeUncontrolled: true});
    for (const client of windows.filter(window => memberWindow(window.url))) {
      try {
        await client.focus();
        client.postMessage({type: notificationOpenType, notificationId});
        return;
      } catch { /* A tab can close before it receives focus. */ }
    }
    await worker.clients.openWindow(notificationDestination(notificationId));
  })());
});
