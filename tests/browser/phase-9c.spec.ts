import {expect,test,type Locator,type Page} from '@playwright/test';
import {memberFixture,fixturePet} from './memberFixture';

const evidence='.artifacts/phase-9c';
const suffix=process.env.PHASE9C_BROWSER_SUFFIX;
const signedInFixture='http://127.0.0.1:3111';
const careDay='2026-12-01';

test.use({serviceWorkers:'block'});

async function connect(page:Page) {
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url());
    const response=await route.fetch({url:signedInFixture+url.pathname+url.search});
    await route.fulfill({response});
  });
}
async function advance(page:Page,utc:string) {
  const response=await page.request.post(signedInFixture+'/fixture-clock',{
    headers:{'x-fixture-id':suffix!},data:{at:`${careDay}T${utc}:00Z`},
  });
  expect(response.ok()).toBe(true);
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
}
async function confirmFixtureMutation(page:Page,control:Locator,path:RegExp) {
  const [response]=await Promise.all([
    fixtureResponse(page,'POST',path),
    control.click(),
  ]);
  expect(response.ok()).toBe(true);
}
function fixtureResponse(page:Page,method:'POST'|'GET',path:RegExp) {
  return page.waitForResponse(response=>response.request().method()===method&&path.test(new URL(response.url()).pathname),{timeout:15_000});
}
async function closeSheet(page:Page) {
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('button',{name:/^Tutup /}).last()).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
}
async function api<T>(page:Page,path:string,body?:unknown) {
  return page.evaluate(async ({path,body})=>{
    const session=body===undefined?null:await (await fetch('/api/v1/auth/me')).json();
    const response=await fetch('/api/v1/member'+path,body===undefined?undefined:{
      method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':session.data.csrfToken},body:JSON.stringify(body),
    });
    if(!response.ok)throw Error(`Fixture API returned ${response.status}`);
    return (await response.json()).data as T;
  },{path,body});
}

test('real MySQL browser workflow follows tracked expectations through inspection, retrospective completion and concern resolution',async({page,browser})=>{
  test.skip(!suffix,'Requires the isolated Phase 9C browser service.');
  test.setTimeout(180_000);
  page.setDefaultTimeout(12_000);
  await connect(page);
  await page.clock.install({time:new Date('2026-12-01T00:00:00Z')});
  await page.addInitScript(()=>{Math.random=()=>0;});
  await page.setViewportSize({width:390,height:844});
  await page.goto('/login');
  await page.getByLabel('Nomor HP, email, atau username').fill(`phase9c-member-${suffix}@example.test`);
  await page.getByLabel('Kata sandi',{exact:true}).fill('synthetic Phase 9C browser fixture');
  await confirmFixtureMutation(page,page.getByRole('button',{name:'Masuk',exact:true}),/\/auth\/login$/);

  const summary=page.locator('[data-tour="home.pet-condition"]');
  const rig=page.locator('.gh-subject svg.layered-pet');
  await expect(summary).toContainText('Kondisi belum diketahui');
  await expect(rig).toHaveAttribute('data-pet-motion','playing',{timeout:12000});
  await page.screenshot({path:`${evidence}/condition-engine/unknown.png`,fullPage:true});

  const acceptCurrent=async()=>{
    await page.locator('[data-tour="home.pet-information"]').click();
    await page.locator('[data-tour="pet-detail.care-plan"]').click();
    await page.getByRole('checkbox',{name:/Gunakan versi/}).check();
    await confirmFixtureMutation(page,page.locator('[data-tour="pet-detail.accept-plan"]'),/\/care-plan\/accept$/);
    await expect(page.getByRole('heading',{name:/Jadwal bawaan · Versi/})).toBeVisible();
    await expect(page.getByRole('button',{name:/Tutup rencana perawatan/})).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-tour="pet-detail.care-plan"]')).toBeVisible();
    await closeSheet(page);
  };
  await acceptCurrent();
  await page.locator('[data-tour="home.select-pet"]').click();
  await page.getByRole('button',{name:/Kandang Timur/}).click();
  await acceptCurrent();
  await page.locator('[data-tour="home.select-pet"]').click();
  await page.getByRole('button',{name:/Pekok/}).click();

  await advance(page,'00:00');
  await expect(summary).toContainText('Waktunya merawat');
  await page.screenshot({path:`${evidence}/condition-engine/due.png`,fullPage:true});

  await advance(page,'01:10');
  await expect(summary).toContainText('Perlu dirawat');
  await expect(summary).toContainText('Pakan pagi');
  await expect(rig).toHaveAttribute('data-pet-clip',/needs|sick/i);
  await page.screenshot({path:`${evidence}/condition-engine/needs-care.png`,fullPage:true});
  await page.clock.runFor(18_500);
  const expression=page.locator('[data-expression="condition-reason"]');
  await expect(expression).toContainText('🍽️');
  await page.screenshot({path:`${evidence}/expressions/feed-overdue.png`});

  await page.locator('[data-tour="navigation.schedule"]').click();
  const petFilter=page.getByRole('combobox',{name:'Pet',exact:true});
  const pekokId=(await petFilter.getByRole('option',{name:/^Pekok ·/}).getAttribute('value'))!;
  await petFilter.selectOption(pekokId);
  const agenda=page.locator('[data-tour="schedule.occurrence-list"]');
  await expect(agenda).toBeVisible();
  await page.screenshot({path:`${evidence}/occurrences/today.png`,fullPage:true});
  const openTask=(name:RegExp)=>agenda.locator('article').filter({has:page.getByRole('heading',{name})}).getByRole('button').click();

  await openTask(/^Pemeriksaan air · Pekok$/);
  let dialog=page.getByRole('dialog');
  await dialog.getByRole('radio',{name:'Air bersih masih tersedia'}).check();
  await dialog.getByRole('checkbox',{name:/sudah melakukan pemeriksaan/}).check();
  await page.screenshot({path:`${evidence}/inspection/checked-ok-form.png`});
  await confirmFixtureMutation(page,dialog.getByRole('button',{name:'Catat pemeriksaan',exact:true}),/\/care-occurrences\/\d+\/complete$/);
  await expect(dialog.getByText('Pemeriksaan tercatat.',{exact:true})).toBeVisible();
  await expect(dialog.locator('svg.layered-pet')).toHaveCount(0);
  await dialog.getByRole('button',{name:'Selesai',exact:true}).click();
  const afterCheck=await api<{journalTotal:number;totalCareCount:number}>(page,'/bootstrap');
  expect(afterCheck.journalTotal).toBe(0);
  expect(afterCheck.totalCareCount).toBe(0);

  await openTask(/^Pakan pagi · Pekok$/);
  dialog=page.getByRole('dialog');
  await dialog.getByRole('combobox',{name:'Waktu perawatan'}).selectOption('past');
  await dialog.getByLabel('Tanggal kegiatan').fill(careDay);
  await dialog.getByLabel('Jam setempat').fill('07:10');
  await dialog.getByRole('checkbox',{name:/sudah melakukan perawatan/}).check();
  await page.screenshot({path:`${evidence}/individual-care/retrospective-form.png`});
  await confirmFixtureMutation(page,dialog.getByRole('button',{name:'Sudah, catat perawatan'}),/\/care-occurrences\/\d+\/complete$/);
  await expect(dialog.getByText('Perawatan tercatat.',{exact:true})).toBeVisible();
  await expect(dialog.locator('svg.layered-pet')).toHaveAttribute('data-pet-clip',/feed/i,{timeout:12000});
  await page.screenshot({path:`${evidence}/animation/feeding.png`});
  await dialog.getByRole('button',{name:'Selesai',exact:true}).click();
  await page.locator('[data-tour="navigation.home"]').click();
  await expect(summary).toContainText('Terawat');
  await page.screenshot({path:`${evidence}/condition-engine/up-to-date.png`,fullPage:true});

  await advance(page,'09:45');
  await expect(summary).toContainText('Perlu dirawat');
  await page.locator('[data-tour="navigation.schedule"]').click();
  await petFilter.selectOption(pekokId);
  await openTask(/^Pemeriksaan air sore · Pekok$/);
  dialog=page.getByRole('dialog');
  await dialog.getByRole('radio',{name:'Perlu perhatian',exact:true}).check();
  await dialog.getByLabel('Catatan (opsional)').fill('Wadah air perlu diperiksa kembali.');
  await dialog.getByRole('checkbox',{name:/sudah melakukan pemeriksaan/}).check();
  await confirmFixtureMutation(page,dialog.getByRole('button',{name:'Catat pemeriksaan',exact:true}),/\/care-occurrences\/\d+\/complete$/);
  await expect(dialog.getByText('Hasil pemeriksaan dan perhatian tercatat.',{exact:true})).toBeVisible();
  await dialog.getByRole('button',{name:'Selesai',exact:true}).click();
  await page.locator('[data-tour="navigation.home"]').click();
  await expect(summary).toContainText('Perlu perhatian');
  await page.screenshot({path:`${evidence}/condition-engine/needs-attention.png`,fullPage:true});
  await page.locator('[data-tour="home.pet-information"]').click();
  await page.locator('[data-tour="pet-detail.adherence"]').locator('summary').click();
  await expect(page.locator('[data-tour="pet-detail.adherence"]')).toContainText('3 kegiatan terjadwal');
  await page.screenshot({path:`${evidence}/adherence/pet-details.png`});
  await page.getByRole('button',{name:'Tinjau laporan',exact:true}).click();
  dialog=page.getByRole('dialog');
  await dialog.getByRole('checkbox',{name:/sudah menangani/}).check();
  await confirmFixtureMutation(page,dialog.getByRole('button',{name:'Tandai sudah ditangani'}),/\/resolve-concern$/);
  await expect(dialog.getByText('Laporan ditandai sudah ditangani.',{exact:true})).toBeVisible();
  await page.screenshot({path:`${evidence}/inspection/concern-resolved.png`});
  await dialog.getByRole('button',{name:'Selesai',exact:true}).click();
  await closeSheet(page);

  await advance(page,'10:00');
  await page.locator('[data-tour="home.bulk-care"]').click();
  dialog=page.getByRole('dialog');
  await dialog.getByRole('button',{name:'Pilih semua jenis ini'}).click();
  await dialog.getByRole('checkbox',{name:/sudah melakukan/}).check();
  const bulkRequest=page.waitForRequest(request=>request.method()==='POST'&&request.url().endsWith('/cultivations/bulk-care'));
  await confirmFixtureMutation(page,dialog.getByRole('button',{name:/Catat beri makan bersama/}),/\/cultivations\/bulk-care$/);
  await expect(dialog.getByText(/2 kegiatan terjadwal selesai/)).toBeVisible();
  await page.screenshot({path:`${evidence}/bulk-care/matched.png`});
  await dialog.getByRole('button',{name:'Selesai',exact:true}).click();
  const beforeRetry=await api<{journalTotal:number;totalCareCount:number}>(page,'/bootstrap');
  const replay=await api<{journalTotal:number;totalCareCount:number;careResult:{completedOccurrenceCount:number}}>(
    page,'/cultivations/bulk-care',(await bulkRequest).postDataJSON());
  expect(replay.journalTotal).toBe(beforeRetry.journalTotal);
  expect(replay.totalCareCount).toBe(beforeRetry.totalCareCount);
  expect(replay.careResult.completedOccurrenceCount).toBe(2);
  await page.locator('[data-tour="home.care-journal"]').click();
  await expect(page.locator('[data-tour="journal.inspection-records"]')).toContainText('Sudah ditangani');
  await page.screenshot({path:`${evidence}/inspection/journal.png`,fullPage:true});

  const future=await api<{items:{timezone:string;status:string;localDate:string}[]}>(page,'/care-occurrences?from=2026-12-02&to=2026-12-02');
  expect(future.items.length).toBeGreaterThan(0);
  expect(future.items.every(item=>item.timezone==='Asia/Jakarta'&&item.status==='upcoming'&&item.localDate==='2026-12-02')).toBe(true);

  const historyPath=`/care-occurrences?from=${careDay}&to=${careDay}&cultivationId=${pekokId}`;
  const nextDayPath=`/care-occurrences?from=2026-12-02&to=2026-12-02&cultivationId=${pekokId}`;
  type RecordRow={id:string;source:string;label:string;time:string;state:string;status:string;careLogId?:string};
  const history=await api<{items:RecordRow[]}>(page,historyPath);
  const morning=history.items.find(item=>item.label==='Pakan pagi')!;
  expect(morning).toMatchObject({time:'07:00',state:'completed',status:'completed-on-time'});
  await api(page,'/schedules',{cultivation_id:pekokId,slot:'action1',time:'18:30',enabled:true,
    rule:{label:'Pakan jadwal sendiri',taskKind:'direct',recurrence:'daily',priority:'important'}});
  const afterOverride=await api<{items:RecordRow[]}>(page,historyPath);
  expect(afterOverride.items.find(item=>item.id===morning.id)).toMatchObject({time:morning.time,careLogId:morning.careLogId,state:'completed'});
  expect((await api<{items:RecordRow[]}>(page,nextDayPath)).items).toEqual(expect.arrayContaining([
    expect.objectContaining({source:'custom',time:'18:30',state:'open'}),
    expect.objectContaining({label:'Pemeriksaan air',state:'open'}),
  ]));
  await api(page,`/cultivations/${pekokId}/archive`,{reason:'sold'});
  expect((await api<{items:RecordRow[]}>(page,nextDayPath)).items.every(item=>item.state==='cancelled')).toBe(true);
  await api(page,`/cultivations/${pekokId}/restore`,{});
  expect((await api<{items:RecordRow[]}>(page,nextDayPath)).items).toEqual(expect.arrayContaining([
    expect.objectContaining({label:'Pemeriksaan air',state:'open'}),
    expect.objectContaining({label:'Pemeriksaan air',state:'cancelled'}),
  ]));

  const travel=await browser.newContext({timezoneId:'America/New_York',serviceWorkers:'block',storageState:await page.context().storageState()});
  const other=await travel.newPage();
  try{
    await connect(other);
    const [response]=await Promise.all([
      fixtureResponse(other,'GET',/\/care-occurrences$/),
      other.goto(new URL('/?screen=jadwal',page.url()).href),
    ]);
    expect(response.ok()).toBe(true);
    await expect(other.locator('[data-tour="schedule.occurrence-list"]').getByText('WIB',{exact:true}).first()).toBeVisible();
  }finally{
    await other.unrouteAll({behavior:'wait'});await travel.close();await page.unrouteAll({behavior:'wait'});
  }
});

const viewports=[[320,568],[341,760],[360,800],[390,844],[430,932],[768,1024],[1366,768],[1440,900],[1920,1080]];
for (const [width,height] of viewports) test(`Phase 9C condition and agenda adapt at ${width}×${height}`,async({page})=>{
  const fixture=await memberFixture(page,true,{empty:true});
  const state=fixture.states.a;
  const evaluatedAt='2026-12-02T02:15:00.000Z';
  const pet=fixturePet('1','petelur',{nickname:'Kandang belakang dekat kebun kelompok Dewi Sri',visualState:'sick',condition:{
    status:'needs-care',visualState:'sick',evaluatedAt,trackingStartedAt:'2026-12-01T00:00:00.000Z',policyVersion:'9c-v1',timezone:'Asia/Jakarta',
    reasons:[{code:'food-needed',kind:'overdue',message:'Pemberian pakan pagi belum tercatat.',occurrenceId:'10',taskKind:'direct',priority:'important'},
      {code:'water-check',kind:'due',message:'Pemeriksaan air minum berikutnya sudah waktunya.',occurrenceId:'11',taskKind:'check',priority:'essential'}],
    summary:{dueCount:1,overdueCount:1,nextActivity:{id:'12',label:'Periksa kandang',time:'17:00',timezone:'Asia/Jakarta',dueAt:'2026-12-02T10:00:00.000Z'}},
    adherence:{stat1:67,stat2:100,stat3:null,overall:79,windowDays:14,sampleSize:6},
  }});
  const base={revisionId:'2',cultivationId:pet.id,speciesCareActionId:'1',source:'default',sourceKey:'default:1:2',
    actionCode:'beri_makan',slot:'action1',nickname:pet.nickname,localDate:'2026-12-02',time:'07:00',timezone:'Asia/Jakarta',
    dueAt:'2026-12-02T00:00:00.000Z',graceDeadlineAt:'2026-12-02T01:00:00.000Z',label:'Perawatan pakan pagi',
    taskKind:'direct',priority:'important',state:'open',status:'overdue',isToday:true,isActionable:true,canComplete:true,canResolveConcern:false};
  Object.assign(state,{cultivations:[pet],activePetType:'kuning',selectedCultivations:{tunas:null,koki:null,kuning:'1'},
    carePlanningReady:true,conditionEngineReady:true,conditionEngineStatus:'ready',evaluatedAt,
    careOccurrences:[{...base,id:'10'},{...base,id:'11',speciesCareActionId:'2',actionCode:'beri_minum',taskKind:'check',
      label:'Pemeriksaan rutin ketersediaan air minum di kandang bagian belakang',status:'due',time:'09:00'}]});
  state.profile.textSize=width===341||width===1440?'large':'medium';
  await page.setViewportSize({width,height});
  await page.goto('/?screen=beranda');
  await expect(page.locator('[data-tour="home.pet-condition"]')).toContainText('Perlu dirawat');
  await expect(page.locator('[data-tour="home.condition-reason"]')).toContainText('1 lainnya');
  const fits=()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1);
  expect(await fits()).toBe(true);
  await page.locator('[data-tour="home.pet-information"]').click();
  await expect(page.locator('[data-tour="pet-detail.condition-reasons"] li')).toHaveCount(2);
  await closeSheet(page);
  await page.locator('[data-tour="navigation.schedule"]').click();
  const list=page.locator('[data-tour="schedule.occurrence-list"]');
  await expect(list.locator('article')).toHaveCount(2);
  expect(await fits()).toBe(true);
  await page.screenshot({path:`${evidence}/responsive/schedule-${width}.png`,fullPage:true});
  await list.getByRole('button',{name:'Catat pemeriksaan',exact:true}).focus();
  await page.keyboard.press('Enter');
  const dialog=page.getByRole('dialog');
  await expect(dialog.locator('[data-tour="care.inspection-outcome"]')).toBeVisible();
  await dialog.getByRole('combobox',{name:'Waktu pemeriksaan'}).selectOption('past');
  await expect(dialog.getByLabel('Tanggal kegiatan')).toBeVisible();
  expect(await fits()).toBe(true);
  await page.screenshot({path:`${evidence}/responsive/check-form-${width}.png`});
  await closeSheet(page);
});

for(const slug of ['petelur','lele','nila','mas','sorgum','kangkung','sawi','selada','melon','semangka','cabai']){
  test(`authoritative condition switches the production ${slug} pose without regenerating assets`,async({page})=>{
    const fixture=await memberFixture(page,true,{empty:true});
    const state=fixture.states.a;
    const pet=fixturePet('focus',slug);
    Object.assign(state,{cultivations:[pet],activePetType:pet.species.type,conditionEngineReady:true,
      conditionEngineStatus:'ready',careOccurrences:[],evaluatedAt:'2026-12-02T03:00:00Z'});
    const condition={
      status:'due',visualState:'normal',evaluatedAt:state.evaluatedAt,trackingStartedAt:'2026-12-01T00:00:00Z',
      policyVersion:'9c-v1',reasons:[],summary:{dueCount:1,overdueCount:0},
      adherence:{stat1:null,stat2:null,stat3:null,overall:null,windowDays:14,sampleSize:0},
    };
    Object.assign(pet,{condition});
    await page.setViewportSize({width:390,height:844});
    await page.goto('/?screen=beranda');
    const svg=page.locator('.gh-subject svg.layered-pet');
    await expect(page.locator('[data-tour="home.pet-condition"]')).toContainText('Waktunya merawat');
    await expect(svg).toHaveAttribute('data-pet-motion','playing',{timeout:12000});
    const version=slug==='petelur'?'v1.2':slug==='sorgum'||slug==='kangkung'?'v1.1':'v1';
    const response=await page.request.get(`/assets/pets/${slug}/${version}/manifest.json`);
    const {states}=await response.json();
    expect(states.needsCare).toBeTruthy();
    const visualState=pet.species.type==='tunas'?'wilted':'sick';
    Object.assign(condition,{status:'needs-care',visualState,evaluatedAt:'2026-12-02T04:30:00Z'});
    Object.assign(pet,{visualState});
    state.evaluatedAt=condition.evaluatedAt;
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expect(page.locator('[data-tour="home.pet-condition"]')).toContainText('Perlu dirawat');
    await expect(svg).toHaveAttribute('data-pet-clip',states.needsCare);
    await page.screenshot({path:`${evidence}/animation/species/${slug}.png`});
  });
}
