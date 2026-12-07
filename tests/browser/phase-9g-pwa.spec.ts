import {expect, test, type Page} from '@playwright/test';
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {extname, resolve, sep} from 'node:path';
import {emptyTutorialProgress} from '../../backend/src/modules/member/tutorial-progress-types.ts';
import {fixtureCatalog} from './memberFixture';

const preview = process.env.PHASE9G_PREVIEW_URL;
const engine = process.env.PHASE9G_BROWSER;
const evidence = '.artifacts/phase-9g' + (engine ? '/responsive/' + engine : '');
const buildDir = resolve('dist');
const mime: Record<string,string> = {
  '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json',
  '.webmanifest':'application/manifest+json', '.png':'image/png', '.webp':'image/webp',
  '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.woff2':'font/woff2',
};
const session = {id:'pwa-test', name:'Anggota Uji', must_change_password:0, csrfToken:'fixture-pwa'};
const memberContent: Record<string, unknown> = {
  '/api/v1/auth/me': session,
  '/api/v1/member/bootstrap': {
    profile: {name:session.name,region:'Bandung',email:'pwa@example.test',phoneNumber:'',careFocus:['tanaman'],
      soundEnabled:false,reminderEnabled:false,textSize:'medium',language:'Indonesia',avatarUrl:'/assets/generated/avatar-penyuluh.png',isLoggedIn:true},
    cultivations:[], selectedCultivations:{tunas:null,koki:null,kuning:null}, activePetType:'tunas',
    schedules:[], careRecords:[], journalTotal:0, journalHasMore:false, multiPetReady:true, bulkCareMaxPets:50,
    totalCareCount:0,
  },
  '/api/v1/member/chat/conversations': [],
  '/api/v1/member/chat/capabilities': {externalEnabled:false,imageAnalysis:false,connectionVerified:false,localFallback:true},
  '/api/v1/member/weather/location': {enabled:false,location:null,skyMode:'device',onboardingDismissed:false},
  '/api/v1/member/push/config': {enabled:false,ready:false,remindersEnabled:false,workerStatus:'stopped'},
  '/api/v1/member/push/subscriptions': {items:[]},
  '/api/v1/member/tutorial/progress': {...emptyTutorialProgress(),invitationDismissed:true},
};

async function productionOrigin(signedIn = false) {
  const original = await readFile(resolve(buildDir,'service-worker.js'),'utf8');
  const first = original.match(/__PWA_RELEASE__='([0-9a-f]{16})'/)?.[1];
  if (!first) throw new Error('Build the current Phase 9G service worker before starting browser tests.');
  const replacement = first === '0123456789abcdef' ? 'fedcba9876543210' : '0123456789abcdef';
  let secondRelease = false;
  let registrationPosts = 0;
  const server = createServer(async (request, response) => {
    const {pathname:path,searchParams} = new URL(request.url ?? '/', 'http://fixture.test');
    if (path === '/service-worker.js') {
      response.writeHead(200, {'Content-Type':'text/javascript', 'Cache-Control':'no-cache'});
      response.end(searchParams.has('v') ? (secondRelease ? original.replace(first,replacement) : original) : '// Old cached worker.');
      return;
    }
    if (path.startsWith('/api/v1/')) {
      if (path === '/api/v1/auth/register' && request.method === 'POST') {
        registrationPosts++;
        response.writeHead(422, {'Content-Type':'application/json','Cache-Control':'no-store'});
        response.end(JSON.stringify({success:false,error:{code:'VALIDATION_ERROR',message:'Uji pendaftaran.'}}));
        return;
      }
      const signedOut = path === '/api/v1/auth/me' && !signedIn;
      const data = path === '/api/v1/catalog' ? fixtureCatalog :
        signedIn ? memberContent[path] : {fixture:'PRIVATE_BROWSER_TEST'};
      response.writeHead(signedOut ? 401 : data === undefined ? 404 : 200,
        {'Content-Type':'application/json','Cache-Control':'public, max-age=7200'});
      response.end(JSON.stringify(signedOut ? {success:false,error:{code:'AUTH_REQUIRED',message:'Fixture'}} : {
        success:data !== undefined, data,
      }));
      return;
    }
    if (path === '/assets/generated/lele.webp') {
      response.writeHead(200, {'Content-Type':'image/webp'});
      response.end('synthetic unexpected response body');
      return;
    }
    const page = ['/', '/login', '/register', '/forgot-password', '/change-password'].includes(path) || path.startsWith('/admin');
    const file = resolve(buildDir, page ? 'index.html' : '.' + path);
    try {
      if (!file.startsWith(buildDir + sep)) { response.writeHead(404).end(); return; }
      const body = await readFile(file);
      if(extname(file)==='.html'){
        response.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});
        response.end(body.toString('utf8').replace('</head>','<meta name="proxy-rewritten" content="true"></head>'));
        return;
      }
      if(extname(file)==='.webmanifest'){
        response.writeHead(200,{'Content-Type':'application/octet-stream'});
        response.end(body);
        return;
      }
      response.writeHead(200, {'Content-Type':mime[extname(file)] || 'application/octet-stream'});
      response.end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise<void>(done => { server.listen(0,'127.0.0.1',done); });
  return {
    url:'http://127.0.0.1:' + (server.address() as AddressInfo).port, first, replacement,
    registrationPosts: () => registrationPosts,
    publish: () => { secondRelease = true; },
    close: () => { server.closeAllConnections(); server.close(); },
  };
}

async function waitForController(page: Page) {
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, undefined, {timeout: 15_000});
}

test.describe('production service worker', () => {
  test.skip(!preview,'Set PHASE9G_PREVIEW_URL after building the production application.');
  test.describe.configure({timeout:engine==='webkit'?180_000:90_000});
  test.beforeEach(async ({context}) => {
    await context.route(url => url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com',
      route => route.abort());
  });

  test('offline shell, content allowlist and administrator separation', async ({page, context, browser}) => {
    const server = await productionOrigin();
    try {
      const cold = await browser.newContext({offline:true});
      const coldPage = await cold.newPage();
      await expect(coldPage.goto(server.url + '/')).rejects.toThrow();
      await cold.close();
      const worker = await context.request.get(server.url + '/service-worker.js');
      expect(worker.headers()['content-type']).toContain('javascript');
      expect(worker.headers()['cache-control']).toBe('no-cache');
      await page.goto(server.url + '/', {waitUntil:'domcontentloaded'});
      await waitForController(page);
      expect(await page.evaluate(()=>new URL(navigator.serviceWorker.controller!.scriptURL).searchParams.get('v'))).toBe(server.first);
      await expect(page.locator('meta[name="proxy-rewritten"]')).toHaveCount(1);
      await page.evaluate(async () => {
        const paths = [
          '/api/v1/member/profile', '/api/v1/member/journal', '/api/v1/member/chat/conversations',
          '/api/v1/member/media/synthetic.jpg', '/api/v1/admin/auth/me', '/assets/generated/sorgum.webp',
          '/assets/generated/lele.webp',
        ];
        for (const path of paths) { await (await fetch(path, {cache:'no-store'})).arrayBuffer(); }
      });
      const keys = () => page.evaluate(async () => {
        const names = await caches.keys();
        const inventory: Record<string,string[]> = {};
        for (const name of names) inventory[name] = (await (await caches.open(name)).keys()).map(request => new URL(request.url).pathname);
        return inventory;
      });
      await expect.poll(async () => Object.values(await keys()).flat()).toContain('/assets/generated/sorgum.webp');
      const inventory = await keys();
      const cachedUrls = Object.values(inventory).flat();
      expect(cachedUrls).toContain('/index.html');
      expect(cachedUrls).toContain('/offline.html');
      expect(cachedUrls).toContain('/manifest.webmanifest');
      expect(cachedUrls).toContain(await page.locator('link[rel="manifest"]').getAttribute('href'));
      expect(cachedUrls).not.toContain('/assets/generated/lele.webp');
      expect(cachedUrls.some(path => path.startsWith('/api/') || path.startsWith('/admin'))).toBe(false);
      expect(cachedUrls.some(path => /^\/assets\/AdminApp-/.test(path))).toBe(false);
      expect(await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)).toBe(server.url + '/');
      await test.info().attach('public-cache-inventory', {body:JSON.stringify(inventory,null,2), contentType:'application/json'});
      await mkdir(evidence+'/cache-security',{recursive:true});
      await writeFile(evidence+'/cache-security/cache-inventory.json',JSON.stringify(inventory,null,2));

      await context.setOffline(true);
      await page.reload({waitUntil:'domcontentloaded'});
      await expect(page.getByRole('heading',{name:'Tidak ada koneksi internet'})).toBeVisible();
      await expect(page.locator('meta[name="proxy-rewritten"]')).toHaveCount(0);
      expect(await page.evaluate(async () => {
        try { await fetch('/api/v1/member/profile',{cache:'no-store'}); return true; }
        catch { return false; }
      })).toBe(false);
      await page.screenshot({path:evidence+'/offline/member-shell.png', animations:'disabled'});
      await expect(page.goto(server.url + '/admin/members')).rejects.toThrow();
      await context.setOffline(false);
      await page.goto(server.url + '/', {waitUntil:'domcontentloaded'});
      await expect(page.getByRole('heading',{name:'Tidak ada koneksi internet'})).toHaveCount(0);
    } finally { server.close(); }
  });

  test('registration remains reachable after a PWA update and offline requests do not replay', async ({page,context}) => {
    const server = await productionOrigin();
    try {
      await page.addInitScript(()=>{
        const count=Number(sessionStorage.getItem('registration-test-loads')||0);
        sessionStorage.setItem('registration-test-loads',String(count+1));
      });
      await page.goto(server.url+'/login',{waitUntil:'domcontentloaded'});
      await waitForController(page);
      await page.getByRole('link',{name:'Daftar',exact:true}).click();
      await expect(page).toHaveURL(server.url+'/register');
      await page.reload({waitUntil:'domcontentloaded'});
      await expect(page.getByRole('heading',{name:'Buat akun baru'})).toBeVisible();
      const post=()=>page.evaluate(async()=>{
        try { return (await fetch('/api/v1/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status; }
        catch { return null; }
      });
      expect(await post()).toBe(422);
      await context.setOffline(true);
      await page.reload({waitUntil:'domcontentloaded'});
      await expect(page.getByText('Sambungkan perangkat ke internet untuk mendaftar.')).toBeVisible();
      await expect(page.getByRole('button',{name:'Daftar',exact:true})).toBeDisabled();
      expect(await post()).toBeNull();
      await context.setOffline(false);
      await expect(page.getByRole('button',{name:'Daftar',exact:true})).toBeEnabled();
      const loads=await page.evaluate(()=>Number(sessionStorage.getItem('registration-test-loads')));
      server.publish();
      await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update();});
      await Promise.all([
        page.waitForEvent('framenavigated',{predicate:frame=>frame===page.mainFrame()}),
        page.getByRole('button',{name:'Perbarui sekarang'}).click(),
      ]);
      await expect(page.getByRole('heading',{name:'Buat akun baru'})).toBeVisible();
      expect(await page.evaluate(()=>Number(sessionStorage.getItem('registration-test-loads')))).toBeGreaterThan(loads);
      await expect(page).toHaveURL(server.url+'/register');
      expect(server.registrationPosts()).toBe(1);
      expect(await page.evaluate(async()=>!!(await caches.match('/api/v1/auth/register')))).toBe(false);
    } finally { server.close(); }
  });

  test('update waits, respects a draft and reloads only the opting-in tab', async ({page,context}) => {
    const server = await productionOrigin(true);
    try {
      await page.addInitScript(() => {
        const previous = Number(sessionStorage.getItem('test-document-count') || 0);
        sessionStorage.setItem('test-document-count', String(previous + 1));
      });
      await page.goto(server.url + '/?screen=chat_ai', {waitUntil:'domcontentloaded'});
      await waitForController(page);
      await expect(page.locator('#consultation-question')).toBeVisible();
      const other = await context.newPage();
      await other.goto(server.url + '/?screen=chat_ai', {waitUntil:'domcontentloaded'});
      await waitForController(other);
      await other.bringToFront();
      await other.locator('#consultation-question').fill('Draf pada tab lain.');
      await page.bringToFront();
      await page.evaluate(async () => {
        await caches.open('another-app-cache');
        await caches.open('dewi-sri-assets-v1-aaaaaaaaaaaaaaaa');
      });

      server.publish();
      await page.evaluate(async () => { await (await navigator.serviceWorker.ready).update(); });
      const update = page.getByRole('complementary',{name:'Pembaruan Dewi Sri'});
      await expect(update).toBeVisible();
      await update.getByRole('button',{name:'Nanti'}).click();
      await expect(update).toHaveCount(0);
      expect(await page.evaluate(() => sessionStorage.getItem('test-document-count'))).toBe('1');
      await page.reload({waitUntil:'domcontentloaded'});
      await page.locator('[data-tour="navigation.home"]').click();
      await page.locator('[data-tour="home.tutorial"]').click();
      await page.locator('[data-tour="tutorial.start"]').click();
      await expect(page.locator('[data-tutorial-stage]')).toBeVisible();
      await expect(update).toHaveCount(0);
      expect(await page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting)).toBe(true);
      await page.locator('[data-tour="tutorial.exit"]').click();
      await page.getByRole('button',{name:'Keluar dari panduan',exact:true}).click();
      await page.locator('[data-tour="navigation.tanya-tani"]').click();
      const draft = page.locator('#consultation-question');
      await draft.fill('Draf yang masih saya tulis.');
      await expect(update).toBeVisible();
      await update.getByRole('button',{name:'Perbarui sekarang'}).click();
      await expect(update).toContainText('Selesaikan pekerjaan Anda');
      await expect(draft).toHaveValue('Draf yang masih saya tulis.');
      expect(await page.evaluate(() => sessionStorage.getItem('test-document-count'))).toBe('2');
      await page.screenshot({path:evidence+'/updates/waiting-for-draft.png', animations:'disabled'});

      await draft.fill('');
      const reload = page.waitForEvent('framenavigated', {predicate: frame => frame === page.mainFrame()});
      await update.getByRole('button',{name:'Perbarui sekarang'}).click();
      await reload;
      await expect.poll(() => page.evaluate(() => sessionStorage.getItem('test-document-count')).catch(() => null)).toBe('3');
      await expect(page).toHaveURL(/\?screen=chat_ai/);
      await expect(update).toHaveCount(0);
      await other.bringToFront();
      await expect(other.locator('#consultation-question')).toHaveValue('Draf pada tab lain.');
      const cacheNames = await page.evaluate(() => caches.keys());
      expect(cacheNames).toContain('another-app-cache');
      expect(cacheNames).toContain('dewi-sri-shell-v1-' + server.first);
      expect(cacheNames).toContain('dewi-sri-shell-v1-' + server.replacement);
      expect(cacheNames).not.toContain('dewi-sri-assets-v1-aaaaaaaaaaaaaaaa');
      await other.close();
    } finally { server.close(); }
  });

  test('installation dialog requires explicit consent and consumes a mocked browser prompt', async ({page}) => {
    const server = await productionOrigin(true);
    try {
      await page.setViewportSize({width:390,height:844});
      await page.goto(server.url + '/?screen=pengaturan', {waitUntil:'domcontentloaded'});
      const opener = page.locator('[data-tour="profile.install-app"]');
      await expect(opener).toBeVisible({timeout:15_000});
      await opener.focus({timeout:10_000});
      await page.keyboard.press('Enter');
      const dialog = page.getByRole('dialog',{name:'Pasang Dewi Sri'});
      await expect(dialog).toBeVisible();
      await page.evaluate(() => {
        (window as any).installRequests = 0;
        const event = Object.assign(new Event('beforeinstallprompt',{cancelable:true}), {
          prompt: async () => { (window as any).installRequests++; },
          userChoice: Promise.resolve({outcome:'dismissed'}),
        });
        window.dispatchEvent(event);
      });
      await expect(dialog.getByRole('button',{name:'Pasang sekarang'})).toBeVisible();
      expect(await page.evaluate(() => (window as any).installRequests)).toBe(0);
      await page.screenshot({path:evidence+'/installation/desktop-prompt-control.png', animations:'disabled'});
      await dialog.getByRole('button',{name:'Pasang sekarang'}).click();
      await expect(dialog).toContainText('Anda dapat mencoba lagi dari menu browser.');
      await expect(dialog.getByRole('button',{name:'Pasang sekarang'})).toHaveCount(0);
      expect(await page.evaluate(() => (window as any).installRequests)).toBe(1);
      await page.evaluate(() => {
        const event = Object.assign(new Event('beforeinstallprompt',{cancelable:true}), {
          prompt: async () => { (window as any).installRequests++; },
          userChoice: Promise.resolve({outcome:'accepted'}),
        });
        window.dispatchEvent(event);
      });
      await dialog.getByRole('button',{name:'Pasang sekarang'}).click();
      await expect(dialog).toContainText('setelah pemasangan selesai');
      await expect(dialog).not.toContainText('Dewi Sri sedang dibuka sebagai aplikasi.');
      expect(await page.evaluate(() => (window as any).installRequests)).toBe(2);
      await page.keyboard.press('Escape');
      await expect(opener).toBeFocused();
    } finally { server.close(); }
  });

  test('manual iPhone guidance and a simulated standalone window', async ({page}) => {
    const server = await productionOrigin(true);
    try {
      await page.setViewportSize({width:320,height:568});
      await page.addInitScript(() => {
        Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Version/26.0 Mobile Safari'});
        Object.defineProperty(navigator,'standalone',{get:() => location.search.includes('standalone-test=1')});
        window.addEventListener('beforeinstallprompt', event => event.stopImmediatePropagation(), {capture:true});
      });
      await page.goto(server.url + '/?screen=pengaturan', {waitUntil:'domcontentloaded'});
      const opener = page.locator('[data-tour="profile.install-app"]');
      await expect(opener).toBeVisible({timeout:15_000});
      await opener.click();
      const dialog = page.getByRole('dialog',{name:'Pasang Dewi Sri'});
      await expect(dialog).toContainText('Tambah ke Layar Utama');
      await expect(dialog.getByRole('button',{name:'Pasang sekarang'})).toHaveCount(0);
      await page.screenshot({path:evidence+'/installation/iphone-manual-emulation.png', animations:'disabled'});
      await page.goto(server.url + '/?screen=pengaturan&standalone-test=1', {waitUntil:'domcontentloaded'});
      await expect(page.locator('html')).toHaveAttribute('data-pwa-standalone','true');
      await opener.click();
      await expect(dialog).toContainText('sedang dibuka sebagai aplikasi.');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({path:evidence+'/standalone/profile-emulation.png', animations:'disabled'});
    } finally { server.close(); }
  });

  test('Chromium delivers injected push events to the production worker with safe wording', async ({page,context,browserName}) => {
    test.skip(browserName!=='chromium','This receiver check uses Chromium DevTools push injection.');
    const server = await productionOrigin();
    const devTools = await context.newCDPSession(page);
    try {
      await context.grantPermissions(['notifications'],{origin:server.url});
      let registrationId = '';
      devTools.on('ServiceWorker.workerRegistrationUpdated', ({registrations}) => {
        const found = registrations.find(item => item.scopeURL===server.url+'/');
        if (found) registrationId=found.registrationId;
      });
      await devTools.send('ServiceWorker.enable');
      await page.goto(server.url + '/', {waitUntil:'domcontentloaded'});
      await waitForController(page);
      await expect.poll(() => registrationId).not.toBe('');
      const deliver = (data:string) => devTools.send('ServiceWorker.deliverPushMessage',
        {origin:server.url,registrationId,data});
      const notices = () => page.evaluate(async () => {
        const registration = await navigator.serviceWorker.ready;
        return (await registration.getNotifications()).map(notice => ({
          title:notice.title,body:notice.body,tag:notice.tag,id:notice.data?.notificationId,
        }));
      });
      await deliver(JSON.stringify({version:1,type:'care-reminder',notificationId:'123',kind:'care_due'}));
      await expect.poll(notices).toContainEqual({
        title:'Dewi Sri · Waktunya merawat', body:'Ada jadwal perawatan yang perlu Anda periksa.',
        tag:'dewi-sri-care-123',id:'123',
      });
      await deliver(JSON.stringify({version:1,type:'care-reminder',notificationId:'123',kind:'care_due',body:'Private fixture text'}));
      await expect.poll(async () => (await notices()).map(notice => notice.tag)).toContain('dewi-sri-reminder');
      expect(JSON.stringify(await notices())).not.toContain('Private fixture text');
      await page.evaluate(async () => {
        for (const notice of await (await navigator.serviceWorker.ready).getNotifications()) notice.close();
      });
    } finally {
      await devTools.detach();
      server.close();
    }
  });
});
