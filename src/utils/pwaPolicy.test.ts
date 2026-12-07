import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {cacheRoute, publicResponseCanBeCached} from '../pwa/cachePolicy.ts';
import {isNotificationId, notificationDestination, preparePushNotification} from '../pwa/pushPayload.ts';
import {memberApi} from '../api/memberApi.ts';

const origin = 'https://dewi.example';
const core = new Set(['/index.html', '/assets/index-aa813952.js', '/api/v1/member/profile']);
const media = new Set(['/assets/generated/sorgum.webp']);
const classify = (path: string, options: Partial<Pick<Request,'method'|'mode'|'headers'|'referrer'>> = {}) =>
  cacheRoute({url: new URL(path, origin).href, method: 'GET', mode: 'cors', referrer: origin + '/', headers: new Headers(), ...options},
    origin, core, media);

test('offline member mutations fail before network or optimistic success',async()=>{
  const navigatorDescriptor=Object.getOwnPropertyDescriptor(globalThis,'navigator');
  const originalFetch=globalThis.fetch;
  let calls=0;
  try{
    Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:false}});
    globalThis.fetch=async()=>{calls++;throw new Error('Unexpected network');};
    await assert.rejects(memberApi('/auth/register','POST',{}),{code:'OFFLINE'});
    await assert.rejects(memberApi('/member/profile','PATCH',{name:'Anggota'}),{code:'OFFLINE'});
    await assert.rejects(memberApi('/member/preferences','PATCH',{reminderEnabled:true}),{code:'OFFLINE'});
    assert.equal(calls,0);
  }finally{
    globalThis.fetch=originalFetch;
    if(navigatorDescriptor)Object.defineProperty(globalThis,'navigator',navigatorDescriptor);
    else Reflect.deleteProperty(globalThis,'navigator');
  }
});

test('worker caches only allowed public requests and member navigation fallbacks', () => {
  assert.equal(classify('/?notification=7', {mode:'navigate'}), 'navigation');
  assert.equal(classify('/login', {mode:'navigate'}), 'navigation');
  assert.equal(classify('/register', {mode:'navigate'}), 'navigation');
  assert.equal(classify('/api/v1/auth/register',{method:'POST'}),undefined);
  assert.equal(classify('/assets/index-aa813952.js'), 'core');
  assert.equal(classify('/assets/generated/sorgum.webp'), 'public');
  const uncached = ['/api/v1/member/profile', '/api/v1/member/chat/conversations', '/member-assets/secret.png',
    '/assets/generated/sorgum.webp?member=7', '/assets/generated/sawi.webp', 'https://example.net/index.html'];
  for (const path of uncached) assert.equal(classify(path), undefined, path);
  assert.equal(classify('/admin', {mode:'navigate'}), undefined);
  assert.equal(classify('/admin/pets', {mode:'navigate'}), undefined);
  assert.equal(classify('/api/v1/admin/auth/me', {mode:'navigate'}), undefined);
  assert.equal(classify('/assets/index-aa813952.js', {referrer: origin + '/admin/pets'}), undefined);
  assert.equal(classify('/assets/index-aa813952.js', {headers: new Headers({Authorization:'test'})}), undefined);
  assert.equal(classify('/assets/index-aa813952.js', {headers: new Headers({Range:'bytes=0-15'})}), undefined);
  assert.equal(classify('/assets/index-aa813952.js', {method:'POST'}), undefined);
});

test('response policy verifies type, completeness and cache controls', () => {
  const path = '/assets/e.png';
  const response = (headers: Record<string,string>, status = 200) => new Response('asset', {status, headers});
  assert.equal(publicResponseCanBeCached(response({'Content-Type':'image/png'}), path), true);
  assert.equal(publicResponseCanBeCached(response({'Content-Type':'text/html'}), path), false);
  assert.equal(publicResponseCanBeCached(response({'Content-Type':'image/png','Cache-Control':'max-age=600, private'}), path), false);
  assert.equal(publicResponseCanBeCached(response({'Content-Type':'image/png','Cache-Control':'no-store'}), path), false);
  assert.equal(publicResponseCanBeCached(response({'Content-Type':'image/png'}, 206), path), false);
  assert.equal(publicResponseCanBeCached(Response.redirect(origin + '/login'), path), false);
});

test('push text is local and typed notification destinations are internal', () => {
  const valid = preparePushNotification(JSON.stringify({version:1,type:'care-reminder',kind:'care_due',notificationId:'42'}));
  assert.deepEqual(valid, {title:'Dewi Sri · Waktunya merawat',body:'Ada jadwal perawatan yang perlu Anda periksa.',
    tag:'dewi-sri-care-42',notificationId:'42'});
  assert.equal(notificationDestination('42'), '/?notification=42');
  assert.equal(notificationDestination('https://example.net/'), '/?screen=beranda');
  assert.equal(notificationDestination('/admin'), '/?screen=beranda');
  assert.equal(isNotificationId('18446744073709551615'), true);
  assert.equal(isNotificationId('18446744073709551616'), false);
  const invalid = [
    '{', 'x'.repeat(1025), '{"type":"test","version":2}', '{"type":"test","version":1,"body":"Private Species"}',
    '{"type":"care-reminder","version":1,"kind":"care_due","notificationId":"//admin"}',
  ];
  for (const raw of invalid) {
    const fallback = preparePushNotification(raw);
    assert.equal(fallback.tag, 'dewi-sri-reminder');
    assert.equal('notificationId' in fallback, false);
  }
  assert.equal(preparePushNotification('{"type":"test","version":1}').tag, 'dewi-sri-test');
});

test('manifest contains a standalone, origin-root entry and sized icon files', async () => {
  const folder = new URL('../../public/', import.meta.url);
  const manifest = JSON.parse(await readFile(new URL('manifest.webmanifest', folder), 'utf8'));
  assert.deepEqual([manifest.id, manifest.start_url, manifest.scope, manifest.display, manifest.lang],
    ['/', '/', '/', 'standalone', 'id']);
  for (const purpose of ['any','maskable']) {
    assert.deepEqual(manifest.icons.filter((icon: {purpose:string}) => icon.purpose === purpose)
      .map((icon: {sizes:string}) => icon.sizes), ['192x192','512x512']);
  }
  const icons = [
    ...manifest.icons.map((icon:{src:string,sizes:string}) => [icon.src, Number(icon.sizes.split('x')[0])]),
    ['/icons/apple-touch-icon-180.png', 180], ['/icons/notification-icon-192.png', 192], ['/icons/notification-badge-96.png', 96],
  ];
  for (const [path, size] of icons) {
    const png = await readFile(new URL(String(path).slice(1), folder));
    assert.deepEqual([...png.subarray(0, 8)], [137,80,78,71,13,10,26,10]);
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
    assert.ok(png.length < 32_768);
  }
});
