import {createHash} from 'node:crypto';
import {expect,test,type Page} from '@playwright/test';
import {fixtureCatalog,memberFixture} from './memberFixture';
import type {MemberNotification} from '../../src/api/notificationTypes.ts';

test.skip(!process.env.PHASE9G_PREVIEW_URL,'Requires npm run build and npm run preview:pwa.');
test.use({reducedMotion:'reduce',timezoneId:'Asia/Jakarta'});
test.describe.configure({timeout:90_000});
const evidence='.artifacts/phase-9g';
const endpoint='https://fcm.googleapis.com/fcm/send/synthetic-dewi-sri-browser-fixture';
const fingerprint=createHash('sha256').update(endpoint).digest('hex');
const vapid=Buffer.concat([Buffer.from([4]),Buffer.alloc(64,7)]).toString('base64url');
const target=(page:Page,id:string)=>page.locator(`[data-tour="${id}"]`).first();
const ok=(data:unknown)=>({json:{success:true,data}});
const picture=(page:Page,filename:string)=>page.screenshot({path:`${evidence}/${filename}.png`,animations:'disabled'});

async function pushBrowser(page:Page, outcome:'granted'|'denied'='granted') {
  await page.addInitScript(({endpoint,outcome})=>{
    let permission:NotificationPermission='default';
    let subscribed=false;
    const counters={permission:0,subscribe:0,unsubscribe:0,install:0};
    Object.assign(window,{dewiPushCounters:counters});
    Object.defineProperty(Notification,'permission',{configurable:true,get:()=>permission});
    Notification.requestPermission=async()=>{counters.permission++;permission=outcome;return permission;};
    const subscription={endpoint,expirationTime:null,
      toJSON:()=>({endpoint,expirationTime:null,keys:{p256dh:'fixture',auth:'fixture'}}),
      unsubscribe:async()=>{counters.unsubscribe++;subscribed=false;return true;}};
    PushManager.prototype.getSubscription=async()=>subscribed?subscription as unknown as PushSubscription:null;
    PushManager.prototype.subscribe=async()=>{counters.subscribe++;subscribed=true;return subscription as unknown as PushSubscription;};
  },{endpoint,outcome});
}

async function pushApi(page:Page,workerStatus:'running'|'stopped'='running') {
  const {states}=await memberFixture(page);
  await page.route('**/api/v1/catalog',route=>route.fulfill(ok(fixtureCatalog)));
  states.a.profile.reminderEnabled=true;
  const other={id:'42',label:'Laptop fixture',platform:'Windows',browser:'Edge',active:true,current:false,
    activatedAt:'2026-12-02T01:00:00Z',lastConfirmedAt:'2026-12-02T02:00:00Z'};
  let current=false;
  let currentLabel:string|null=null;
  let remote=true;
  const changes:string[]=[];
  await page.route('**/api/v1/member/push/**',async route=>{
    const request=route.request(),url=new URL(request.url()),path=url.pathname.split('/push/')[1];
    if(path==='config')return route.fulfill(ok({enabled:true,ready:true,status:'ready',vapidPublicKey:vapid,
      vapidKeyId:'synthetic',remindersEnabled:states.a.profile.reminderEnabled,workerStatus,testNotificationsEnabled:true}));
    if(path==='subscriptions'&&request.method()==='GET')return route.fulfill(ok({
      items:[...(remote?[other]:[]),...(current?[{...other,id:'41',current:true,label:currentLabel}]:[])],
      ...(current?{currentSubscriptionId:'41',currentEndpointHash:fingerprint}:{}),
    }));
    changes.push(`${request.method()} ${path}`);
    if(path==='subscriptions'&&request.method()==='POST'){
      expect(request.postDataJSON().installationId).toMatch(/^[\da-f-]{36}$/i);
      currentLabel=request.postDataJSON().label??null;
      current=true;
      return route.fulfill(ok({...other,id:'41',current:true}));
    }
    if(path==='subscriptions/41/test')return route.fulfill(ok({accepted:true}));
    if(path==='subscriptions/41'&&request.method()==='DELETE'){current=false;return route.fulfill(ok({revoked:true}));}
    if(path==='subscriptions/42'&&request.method()==='DELETE'){remote=false;return route.fulfill(ok({revoked:true}));}
    throw new Error('Unexpected member push action');
  });
  return {states,changes};
}

const counters=(page:Page)=>page.evaluate(()=> (window as unknown as {dewiPushCounters:Record<string,number>}).dewiPushCounters);

test('installed Android app is visible and connects from the device sheet after consent',async({page})=>{
  await page.setViewportSize({width:360,height:800});
  await pushBrowser(page);
  const {changes,states}=await pushApi(page);
  states.a.profile.reminderEnabled=false;
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (Linux; Android 15) Chrome/135.0 Mobile'});
    const original=window.matchMedia.bind(window);
    window.matchMedia=query=>{
      const result=original(query);
      if(query==='(display-mode: standalone)')Object.defineProperty(result,'matches',{value:true});
      return result;
    };
  });
  await page.goto('/?screen=pengaturan');
  await target(page,'profile.push-devices').click();
  const list=page.getByRole('dialog',{name:'Perangkat terhubung'});
  await expect(list.getByText('Dewi Sri terpasang',{exact:true})).toBeVisible();
  expect(await counters(page)).toEqual({permission:0,subscribe:0,unsubscribe:0,install:0});
  await list.getByRole('button',{name:'Aktifkan pengingat perawatan'}).click();
  await list.getByRole('button',{name:'Aktifkan notifikasi perangkat'}).click();
  await expect(list.getByText('Dewi Sri terpasang',{exact:true})).toHaveCount(0);
  await expect(list.getByRole('button',{name:'Nonaktifkan perangkat ini',exact:true})).toBeVisible();
  expect((await counters(page)).permission).toBe(1);
  expect(changes).toEqual(['POST subscriptions']);
});

test('device setup asks only after activation and supports test, pause, and separate device revocation',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await pushBrowser(page);
  const {changes}=await pushApi(page);
  await page.goto('/?screen=pengaturan');
  await expect(target(page,'push.activate')).toBeVisible();
  expect(await counters(page)).toEqual({permission:0,subscribe:0,unsubscribe:0,install:0});
  await page.getByText('Beri nama perangkat (opsional)',{exact:true}).click();
  await page.getByLabel('Nama perangkat',{exact:true}).fill('Ponsel kebun fixture');
  await target(page,'profile.device-notifications').scrollIntoViewIfNeeded();
  await picture(page,'push-settings/activation');
  await target(page,'push.activate').click();
  await expect(target(page,'push.status')).toHaveText('Aktif di perangkat ini');
  expect((await counters(page)).permission).toBe(1);
  expect(changes).toEqual(['POST subscriptions']);
  await target(page,'push.test-notification').click();
  await expect(page.getByText('Permintaan uji diterima layanan push.')).toBeVisible();
  await page.getByRole('switch',{name:'Pengingat perawatan'}).click();
  await expect(target(page,'push.status')).toContainText('pengingat dijeda');
  await target(page,'profile.push-devices').click();
  const list=page.getByRole('dialog',{name:'Perangkat terhubung'});
  await expect(list.getByText('Perangkat ini',{exact:true})).toBeVisible();
  await expect(list.getByText('Ponsel kebun fixture',{exact:true})).toBeVisible();
  await picture(page,'subscriptions/device-list');
  await list.getByRole('button',{name:'Nonaktifkan Laptop fixture'}).click();
  await list.getByRole('button',{name:'Hentikan pengiriman'}).click();
  await expect(list.getByText('Laptop fixture',{exact:true})).toHaveCount(0);
  await list.getByRole('button',{name:'Tutup daftar perangkat'}).click();
  await expect(target(page,'push.deactivate')).toBeVisible();
  await target(page,'push.deactivate').click();
  await expect(target(page,'push.deactivate')).toHaveCount(0);
  expect((await counters(page)).unsubscribe).toBe(1);
  expect(changes).toEqual(['POST subscriptions','POST subscriptions/41/test','DELETE subscriptions/42','DELETE subscriptions/41']);
});

test('permission denial offers browser settings without requesting permission again',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  await pushBrowser(page,'denied');
  const {changes,states}=await pushApi(page,'stopped');
  states.a.profile.textSize='large';
  await page.goto('/?screen=pengaturan');
  await target(page,'push.activate').click();
  await expect(target(page,'push.status')).toHaveText('Izin notifikasi ditolak');
  await expect(target(page,'push.permission')).toHaveText(/pengaturan browser/);
  await expect(target(page,'push.activate')).toHaveCount(0);
  expect((await counters(page)).permission).toBe(1);
  expect(changes).toEqual([]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await target(page,'profile.device-notifications').scrollIntoViewIfNeeded();
  await picture(page,'push-settings/denied-large-text');
});

test('a registered browser reports the stopped delivery worker without claiming active delivery',async({page})=>{
  await pushBrowser(page);
  await pushApi(page,'stopped');
  await page.goto('/?screen=pengaturan');
  await target(page,'push.activate').click();
  await expect(target(page,'push.status')).toHaveText('Perangkat terhubung · pengiriman belum tersedia');
  await picture(page,'worker/stopped-profile');
});

test('installation and device-notification tutorials allow safe help without prompting or writes',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await pushBrowser(page);
  const {changes}=await pushApi(page);
  await page.goto('/?screen=pengaturan');
  await expect(target(page,'push.activate')).toBeVisible();
  await page.evaluate(()=>{
    const event=Object.assign(new Event('beforeinstallprompt',{cancelable:true}),{
      prompt:async()=>{(window as unknown as {dewiPushCounters:{install:number}}).dewiPushCounters.install++;},
      userChoice:Promise.resolve({outcome:'accepted'}),
    });
    window.dispatchEvent(event);
  });

  async function start(name:string) {
    await target(page,'profile.tutorial').click();
    await page.getByRole('button',{name:'Pilih panduan fitur'}).click();
    await page.getByRole('button',{name:`Mulai ${name}`,exact:true}).click();
  }
  async function stage(id:string) {
    await expect(page.locator('[data-tutorial-stage]')).toHaveAttribute('data-tutorial-step',id);
    await expect(page.locator('[data-tutorial-stage]')).toHaveAttribute('data-tutorial-status','ready');
  }
  async function leave() {
    await target(page,'tutorial.exit').click();
    await page.locator('[data-tutorial-bubble]').getByRole('button',{name:'Keluar dari panduan',exact:true}).click();
    await expect(page.locator('[data-tutorial-stage]')).toHaveCount(0);
  }
  await start('Memasang Dewi Sri');
  await stage('install.entry');
  await target(page,'profile.install-app').click();
  await stage('install.icon');
  await expect(page.locator('dialog[open] [data-tutorial-stage]')).toHaveCount(1);
  await target(page,'tutorial.next').click();
  await stage('install.instructions');
  await target(page,'tutorial.next').click();
  await stage('install.action');
  await target(page,'pwa.install-action').dispatchEvent('click');
  expect((await counters(page)).install).toBe(0);
  await picture(page,'tutorial/installation');
  await leave();

  await start('Mengaktifkan notifikasi perangkat');
  await stage('push.master');
  await target(page,'tutorial.next').click();
  await stage('push.status');
  await target(page,'tutorial.next').click();
  await stage('push.permission');
  await target(page,'push.activate').dispatchEvent('click');
  expect((await counters(page)).permission).toBe(0);
  await target(page,'tutorial.next').click();
  await stage('push.manage');
  await target(page,'profile.push-devices').click();
  await stage('push.devices');
  await picture(page,'tutorial/devices');
  await leave();
  expect(changes).toEqual([]);
});

test('the empty notification sheet shows its normal empty state',async({page})=>{
  await memberFixture(page);
  await page.setViewportSize({width:360,height:800});
  await page.route('**/api/v1/member/notifications?*',route=>route.fulfill(ok({
    status:'ready',items:[],unreadCount:0,remindersEnabled:true,
  })));
  await page.goto('/?screen=beranda');
  await page.getByRole('button',{name:'Buka notifikasi',exact:true}).click();
  const inbox=page.getByRole('dialog',{name:'Notifikasi',exact:true});
  await expect(inbox.getByRole('heading',{name:'Belum ada notifikasi'})).toBeVisible();
  await expect(inbox.getByRole('alert')).toHaveCount(0);
});

test('notification URL survives login and shows authoritative completed or missing state',async({page})=>{
  await memberFixture(page,false);
  const item:MemberNotification={id:'7',occurrenceId:'12',cultivationId:'1',petName:'Pet fixture',kind:'care_due',priority:'routine',
    title:'Judul lama',body:'Isi lama',triggeredAt:'2026-12-02T02:00:00Z',createdAt:'2026-12-02T02:00:00Z',
    resolvedAt:'2026-12-02T02:02:00Z',resolutionReason:'completed',actionable:false,
    target:{type:'care-occurrence',occurrenceId:'12',cultivationId:'1',localDate:'2026-12-02'}};
  await page.route('**/member/notifications/7',route=>route.fulfill(ok(item)));
  await page.route('**/member/notifications/8',route=>route.fulfill({status:404,json:{success:false,error:{code:'NOT_FOUND',message:'Tidak tersedia'}}}));
  await page.goto('/?notification=7');
  await expect(page).toHaveURL(/\/login\?notification=7/);
  await page.getByLabel('Nomor HP, email, atau username').fill('anggota.a@example.test');
  await page.getByLabel('Kata sandi',{exact:true}).fill('fixture');
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('Kegiatan ini sudah tercatat.');
  await expect(page.getByText('Isi lama')).toHaveCount(0);
  await picture(page,'notification-click/completed');
  await page.goto('/?notification=8');
  await expect(page.getByRole('dialog')).toContainText('Pengingat ini sudah tidak tersedia.');
  await page.goto('/?notification=https%3A%2F%2Fexample.invalid');
  await target(page,'home.tutorial').waitFor();
  await page.evaluate(()=>window.postMessage({type:'DEWI_SRI_NOTIFICATION_OPEN',notificationId:'7'},location.origin));
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('offline logout hides member data and replays authenticated revocation after reconnect',async({page,context})=>{
  await memberFixture(page);
  const signouts:unknown[]=[];
  await page.route('**/api/v1/auth/logout',async route=>{
    signouts.push(route.request().postDataJSON());
    await route.fallback();
  });
  await page.goto('/?screen=pengaturan');
  await expect(page.getByRole('heading',{name:'Profil',exact:true})).toBeVisible();
  const secondTab=await context.newPage();
  await memberFixture(secondTab);
  await secondTab.goto('/?screen=pengaturan');
  await expect(secondTab.getByRole('heading',{name:'Profil',exact:true})).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button',{name:'Keluar ke layar awal',exact:true}).click();
  await page.getByRole('button',{name:'Ya, keluar',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Tidak ada koneksi internet'})).toBeVisible();
  await expect(page.getByRole('heading',{name:'Profil',exact:true})).toHaveCount(0);
  await expect(secondTab.getByRole('heading',{name:'Tidak ada koneksi internet'})).toBeVisible();
  await expect(secondTab.getByRole('heading',{name:'Profil',exact:true})).toHaveCount(0);
  await secondTab.close();
  expect(signouts).toEqual([]);
  await context.setOffline(false);
  await expect(page.getByLabel('Kata sandi',{exact:true})).toBeVisible();
  await expect.poll(()=>signouts.length).toBe(1);
  expect(signouts[0]).toEqual({installationId:expect.stringMatching(/^[\da-f-]{36}$/i)});
});

test('profile and installation help reflow at narrow, tablet, desktop and landscape widths',async({page})=>{
  await memberFixture(page);
  await page.goto('/?screen=pengaturan');
  const entry=target(page,'profile.install-app');
  const sizes=[[320,568],[341,760],[360,800],[390,844],[430,932],[740,375],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]];
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await entry.click();
    const dialog=page.getByRole('dialog',{name:'Pasang Dewi Sri'});
    await expect(dialog).toBeVisible();
    const rect=await dialog.boundingBox();
    expect(rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1).toBeTruthy();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if([320,740,768,1440].includes(width))await picture(page,`responsive/install-${width}`);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(entry).toBeFocused();
  }
});

test('iOS guidance identifies installation and the home-screen requirement in a regular tab',async({page})=>{
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1'});
  });
  await page.setViewportSize({width:390,height:844});
  await memberFixture(page);
  await page.goto('/?screen=pengaturan');
  await expect(target(page,'push.status')).toContainText('Pasang ke Layar Utama');
  await target(page,'profile.install-app').click();
  const dialog=page.getByRole('dialog',{name:'Pasang Dewi Sri'});
  await expect(dialog).toContainText('Tambah ke Layar Utama');
  await expect(dialog).toContainText('Safari');
  await picture(page,'installation/ios-guidance');
});
