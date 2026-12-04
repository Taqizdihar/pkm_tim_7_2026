import {expect,test,type Page} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
import {fixturePet,memberFixture} from './memberFixture';

const evidence='.artifacts/phase-9d';
const suffix=process.env.PHASE9D_BROWSER_SUFFIX;
const fixtureOrigin='http://127.0.0.1:3112';
const today='2026-12-01';

async function connect(page:Page){
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url());
    await route.fulfill({response:await route.fetch({url:fixtureOrigin+url.pathname+url.search})});
  });
}
async function advance(page:Page,utc:string){
  const response=await page.request.post(fixtureOrigin+'/fixture-clock',{
    headers:{'x-fixture-id':suffix!},data:{at:`${today}T${utc}:00Z`},
  });
  expect(response.ok()).toBe(true);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
}

test('real agenda and inbox share care events, persist lifecycle, and navigate to the selected activity',async({page})=>{
  test.skip(!suffix,'Requires the isolated Phase 9D browser service.');
  test.setTimeout(180_000);
  page.setDefaultTimeout(15_000);
  await connect(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/login');
  await page.getByLabel('Nomor HP, email, atau username').fill(`phase9c-member-${suffix}@example.test`);
  await page.getByLabel('Kata sandi',{exact:true}).fill('synthetic Phase 9C browser fixture');
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  const bell=page.locator('[data-tour="notifications.bell"]');
  await expect(bell).toHaveAccessibleName('Buka notifikasi');
  await page.locator('[data-tour="home.pet-information"]').click();
  await page.locator('[data-tour="pet-detail.care-plan"]').click();
  await page.getByRole('checkbox',{name:/Gunakan versi/}).check();
  await page.locator('[data-tour="pet-detail.accept-plan"]').click();
  await expect(page.getByRole('heading',{name:/Jadwal bawaan · Versi/})).toBeVisible();
  await page.getByRole('button',{name:/Tutup rencana perawatan/}).click();
  await page.locator('[data-tour="pet-detail.care-plan"]').waitFor();
  await page.keyboard.press('Escape');

  await advance(page,'00:00');
  await expect(bell).toHaveAccessibleName(/1 pengingat aktif belum dibaca/);
  await page.screenshot({path:`${evidence}/notification-bell/unread.png`});
  await bell.click();
  let inbox=page.getByRole('dialog',{name:'Notifikasi'});
  await expect(inbox.getByRole('heading',{name:'Waktunya merawat Pekok'})).toBeVisible();
  await page.screenshot({path:`${evidence}/notification-inbox/due.png`});
  await inbox.getByRole('button',{name:'Tandai sudah dibaca',exact:true}).click();
  await expect(inbox.locator('[data-tour="notifications.unread"]')).toHaveCount(0);
  await page.screenshot({path:`${evidence}/notification-lifecycle/read.png`});
  await inbox.getByRole('button',{name:'Tutup notifikasi'}).click();
  await expect(bell).toHaveAccessibleName('Buka notifikasi');

  await advance(page,'01:05');
  await expect(bell).toHaveAccessibleName(/2 pengingat aktif belum dibaca/);
  await bell.click();
  const overdue=inbox.locator('article').filter({has:page.getByRole('heading',{name:'Perawatan belum tercatat',exact:true})});
  await expect(overdue).toContainText('Pakan pagi');
  await expect(inbox).toContainText('Digantikan pengingat baru');
  await page.screenshot({path:`${evidence}/notification-lifecycle/overdue.png`});
  await overdue.getByRole('button',{name:'Lihat kegiatan'}).click();
  let activity=page.getByRole('dialog',{name:'Pakan pagi'});
  await expect(activity).toBeVisible();
  await expect(page.locator('[data-tour="schedule.selected-date"]')).toHaveAttribute('data-date',today);
  await activity.getByLabel('Waktu perawatan').selectOption('past');
  await activity.getByLabel('Tanggal kegiatan').fill(today);
  await activity.getByLabel('Jam setempat').fill('07:15');
  await activity.getByRole('checkbox',{name:/sudah melakukan perawatan/}).check();
  await activity.getByRole('button',{name:'Sudah, catat perawatan'}).click();
  await expect(activity.getByText('Perawatan tercatat.',{exact:true})).toBeVisible();
  await activity.getByRole('button',{name:'Selesai',exact:true}).click();

  const timeline=page.locator('[data-tour="schedule.timeline"]');
  const water=timeline.locator('article').filter({has:page.getByRole('heading',{name:'Pemeriksaan air · Pekok',exact:true})});
  await water.getByRole('button',{name:'Catat pemeriksaan'}).click();
  activity=page.getByRole('dialog',{name:'Pemeriksaan air'});
  await activity.getByRole('radio',{name:'Perlu perhatian',exact:true}).check();
  await activity.getByLabel('Catatan (opsional)').fill('Tinjau wadah pada uji ini.');
  await activity.getByRole('checkbox',{name:/sudah melakukan pemeriksaan/}).check();
  await activity.getByRole('button',{name:'Catat pemeriksaan',exact:true}).click();
  await expect(activity.getByText('Hasil pemeriksaan dan perhatian tercatat.')).toBeVisible();
  await activity.getByRole('button',{name:'Selesai',exact:true}).click();
  await expect(page.locator('[data-tour="schedule.progress"]')).toContainText('2 dari 4 kegiatan selesai');
  await page.screenshot({path:`${evidence}/timeline/progress.png`,fullPage:true});

  await page.locator('[data-tour="navigation.home"]').click();
  await expect(bell).toHaveAccessibleName(/1 pengingat aktif belum dibaca/);
  await bell.click();
  const concern=inbox.locator('article').filter({hasText:'Ada hal yang perlu diperhatikan'});
  await expect(concern).toBeVisible();
  await expect(concern).not.toContainText('Tinjau wadah pada uji ini.');
  await page.screenshot({path:`${evidence}/notification-lifecycle/concern.png`});
  await concern.getByRole('button',{name:'Lihat kegiatan'}).click();
  activity=page.getByRole('dialog',{name:'Pemeriksaan air'});
  await activity.getByRole('checkbox',{name:/sudah menangani/}).check();
  await activity.getByRole('button',{name:'Tandai sudah ditangani'}).click();
  await expect(activity.getByText('Laporan ditandai sudah ditangani.')).toBeVisible();
  await activity.getByRole('button',{name:'Selesai',exact:true}).click();

  await page.getByRole('button',{name:'Buka kalender bulanan'}).click();
  const calendar=page.getByRole('dialog',{name:'Pilih tanggal'});
  await calendar.locator('[data-date="2026-12-02"]').click();
  await calendar.getByRole('button',{name:'Pilih tanggal',exact:true}).click();
  await expect(page.locator('[data-tour="schedule.selected-date"]')).toHaveAttribute('data-date','2026-12-02');
  await expect(timeline.locator('article[data-occurrence-status="upcoming"]')).toHaveCount(4);
  await page.locator('[data-tour="schedule.manage-definitions"]').locator('summary').click();
  await expect(page.getByRole('heading',{name:'Pakan pagi · Pekok',exact:true})).toHaveCount(2);
  await page.screenshot({path:`${evidence}/schedule-management/definition-list.png`,fullPage:true});
  await page.locator('[data-tour="navigation.home"]').click();
  await bell.click();
  await expect(inbox).toContainText('Laporan sudah ditangani');
  await page.screenshot({path:`${evidence}/notification-lifecycle/resolved.png`});
  await concern.getByRole('button',{name:'Tutup pengingat'}).click();
  await expect(concern).toHaveCount(0);

  await inbox.getByRole('button',{name:'Tutup notifikasi'}).click();
  await page.getByRole('button',{name:'Buka profil'}).click();
  const preference=page.getByRole('switch',{name:'Pengingat perawatan'});
  await preference.click();
  await expect(preference).toHaveAttribute('aria-checked','false');
  await page.screenshot({path:`${evidence}/notification-lifecycle/reminder-preference.png`});
  await page.locator('[data-tour="navigation.home"]').click();
  await bell.click();
  await expect(inbox).toContainText('Pengingat sedang dinonaktifkan');
  await expect(inbox).toContainText('Kegiatan selesai');
  await page.unrouteAll({behavior:'wait'});
});

test('the agenda discards a slow old Pet response and offers a retry after a fetch fails',async({page})=>{
  const {states}=await memberFixture(page,true,{empty:true});
  const state=states.a,evaluatedAt='2026-12-02T02:30:00.000Z';
  const pets=[fixturePet('1','petelur',{nickname:'Kandang utara'}),fixturePet('2','sorgum',{nickname:'Kebun barat'})];
  Object.assign(state,{cultivations:pets,conditionEngineReady:true,conditionEngineStatus:'ready',evaluatedAt});
  const activity={id:'3',cultivationId:'2',localDate:'2026-12-02',time:'09:00',timezone:'Asia/Jakarta',
    dueAt:'2026-12-02T02:00:00Z',label:'Kegiatan tanggal terpilih',nickname:'Kebun barat',state:'open',
    taskKind:'direct',status:'due',source:'custom',isToday:true,canComplete:true};
  let release!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;});
  let retries=0;
  await page.route('**/member/care-occurrences?*',async route=>{
    const pet=new URL(route.request().url()).searchParams.get('cultivationId');
    if(!pet)await gate;
    if(pet==='2'&&++retries===1){await route.fulfill({status:503,json:{error:{message:'Fixture jaringan'}}});return;}
    await route.fulfill({json:{success:true,data:{items:[pet?activity:{...activity,label:'Hasil Pet lama'}],evaluatedAt,historyIncomplete:false}}});
  });
  await page.goto('/?screen=jadwal');
  const petFilter=page.getByRole('combobox',{name:'Pet',exact:true});
  try{
    await expect(page.getByText('Memuat kegiatan…')).toBeVisible();
    await petFilter.selectOption('2');
    await expect(page.getByRole('alert')).toContainText('Jadwal belum dapat dimuat');
    await page.getByRole('button',{name:'Coba lagi'}).click();
    await expect(page.getByRole('heading',{name:/Kegiatan tanggal terpilih/})).toBeVisible();
    const stale=page.waitForResponse(response=>response.url().includes('care-occurrences?')&&!response.url().includes('cultivationId='));
    release();await stale;
    await expect(page.getByRole('heading',{name:/Kegiatan tanggal terpilih/})).toBeVisible();
    await expect(page.getByRole('heading',{name:/Hasil Pet lama/})).toHaveCount(0);
  }finally{release();await page.unrouteAll({behavior:'wait'});}
});

const viewports=[[320,568],[341,760],[360,800],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]];
for(const [width,height] of viewports)test(`calendar, timeline and picker fit and work by keyboard at ${width}×${height}`,async({page})=>{
  const {states}=await memberFixture(page,true,{empty:true});
  const state=states.a,evaluatedAt='2026-12-02T02:30:00.000Z';
  const pet=fixturePet('1','petelur',{nickname:'Kandang belakang dekat kebun kelompok Dewi Sri'});
  const second=fixturePet('2','sorgum',{nickname:'Sorgum barat'});
  const base={source:'default',cultivationId:'1',label:'Pemeriksaan ketersediaan air minum',state:'open',
    sourceKey:'default:1',revisionId:'1',speciesCareActionId:'2',actionCode:'beri_minum',taskKind:'check',priority:'important',
    timezone:'Asia/Jakarta',nickname:pet.nickname,isToday:true,isActionable:true,canComplete:true,canResolveConcern:false};
  Object.assign(state,{profile:{...state.profile,textSize:width===341||width===1440?'large':'medium'},cultivations:[pet,second],
    selectedCultivations:{kuning:'1',tunas:'2'},activePetType:'kuning',conditionEngineReady:true,carePlanningReady:true,
    conditionEngineStatus:'ready',earliestTrackingDate:'2026-12-01',evaluatedAt,careOccurrences:[
      {...base,id:'1',localDate:'2026-12-02',time:'07:00',dueAt:'2026-12-02T00:00:00Z',state:'completed',
        status:'completed-on-time',outcome:'checked-ok',performedAt:'2026-12-02T00:11:00Z',canComplete:false},
      {...base,id:'2',localDate:'2026-12-02',time:'09:00',dueAt:'2026-12-02T02:00:00Z',status:'due'},
      {...base,id:'3',localDate:'2026-12-02',label:'Periksa media tanam',cultivationId:'2',taskKind:'direct',
        nickname:second.nickname,time:'09:00',dueAt:'2026-12-02T01:00:00Z',status:'overdue',timezone:'Asia/Makassar'},
      {...base,id:'7',localDate:'2026-12-02',time:'09:00',dueAt:'2026-12-02T02:00:00Z',status:'due',label:'Periksa wadah pakan'},
      {...base,id:'4',localDate:'2026-12-01',time:'08:00',dueAt:'2026-12-01T01:00:00Z',status:'missed',isToday:false,isActionable:false},
      {...base,id:'5',localDate:'2026-12-01',time:'08:30',dueAt:'2026-12-01T01:30:00Z',status:'cancelled',state:'cancelled',
        isToday:false,isActionable:false,canComplete:false},
      {...base,id:'6',localDate:'2026-12-03',time:'10:00',dueAt:'2026-12-03T03:00:00Z',status:'upcoming',isToday:false,isActionable:false,canComplete:false},
    ]});
  await page.setViewportSize({width,height});
  const activityRequests:string[]=[];
  page.on('request',request=>{const url=new URL(request.url());if(url.pathname.endsWith('/care-occurrences'))activityRequests.push(url.search);});
  await page.goto('/?screen=jadwal');
  const fit=()=>page.evaluate(()=>({
    pageFits:document.documentElement.scrollWidth<=innerWidth+1,
    overflow:[...document.querySelectorAll<HTMLElement>('#page-content *, [role="dialog"] *')]
      .filter(element=>element.getBoundingClientRect().right>innerWidth+1&&!element.closest('.agenda-week-strip'))
      .slice(0,8).map(element=>({tag:element.tagName,className:element.className,right:element.getBoundingClientRect().right})),
  }));
  const strip=page.locator('[data-tour="schedule.week-strip"]'),selected=page.locator('[data-tour="schedule.selected-date"]');
  const timeline=page.locator('[data-tour="schedule.timeline"]');
  await expect(timeline.locator('article')).toHaveCount(4);
  await expect(timeline.locator('article').nth(1)).toContainText('WITA');
  await expect(timeline.getByRole('group',{name:'09:00 WIB, 2 kegiatan'}).locator('article')).toHaveCount(2);
  await expect(page.locator('[data-tour="schedule.progress"]')).toContainText('1 dari 4 kegiatan selesai');
  expect(await fit()).toEqual({pageFits:true,overflow:[]});
  await page.screenshot({path:`${evidence}/responsive/agenda-${width}.png`,fullPage:true});
  if(width===390)await strip.screenshot({path:`${evidence}/weekly-date-strip/selected.png`});
  const status=page.getByRole('combobox',{name:'Status kegiatan'});
  await status.selectOption('completed');
  await expect(timeline.locator('article')).toHaveCount(1);
  await status.selectOption('all');
  await selected.focus();
  await page.keyboard.press('ArrowLeft');
  await expect(selected).toHaveAttribute('data-date','2026-12-01');
  expect(activityRequests).toHaveLength(1);
  await expect(timeline.locator('article[data-occurrence-status="missed"]')).toBeVisible();
  await expect(timeline.locator('article[data-occurrence-status="cancelled"]')).toBeVisible();
  if(width===390)await page.screenshot({path:`${evidence}/timeline/historical.png`,fullPage:true});
  await page.locator('[data-tour="schedule.previous-week"]').click();
  await expect(page.locator('[data-tour="schedule.progress"]')).toContainText('Riwayat jadwal belum tersedia');
  await page.locator('[data-tour="schedule.next-week"]').click();
  await expect(selected).toHaveAttribute('data-date','2026-12-01');
  await page.locator('[data-tour="schedule.today"]').click();
  await expect(selected).toHaveAttribute('data-date','2026-12-02');
  const picker=page.getByRole('button',{name:'Buka kalender bulanan'});
  await picker.click();
  const dialog=page.getByRole('dialog',{name:'Pilih tanggal'});
  await expect(dialog.locator('button[data-date]')).toHaveCount(35);
  expect(await fit()).toEqual({pageFits:true,overflow:[]});
  await dialog.screenshot({path:`${evidence}/monthly-calendar/picker-${width}.png`});
  await page.keyboard.press('Escape');
  await expect(picker).toBeFocused();
  await picker.click();
  await dialog.locator('[data-date="2026-12-03"]').click();
  await dialog.getByRole('button',{name:'Pilih tanggal',exact:true}).click();
  await expect(selected).toHaveAttribute('data-date','2026-12-03');
  await expect(timeline.locator('article[data-occurrence-status="upcoming"]')).toHaveCount(1);
  if(width===390)await page.screenshot({path:`${evidence}/calendar/selected-future-date.png`,fullPage:true});
  await page.getByRole('combobox',{name:'Pet',exact:true}).selectOption('2');
  await expect(page.locator('[data-tour="schedule.progress"]')).toContainText('Tidak ada jadwal pada tanggal ini');
  await expect(selected).toHaveAttribute('data-date','2026-12-03');
  if(width===390){
    const results=`${evidence}/test-results`;
    await mkdir(results,{recursive:true});
    await writeFile(`${results}/agenda-requests.json`,JSON.stringify(activityRequests,null,2));
  }
});
