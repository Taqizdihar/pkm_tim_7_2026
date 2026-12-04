import {expect,test,type Locator,type Page} from '@playwright/test';
import {memberFixture,fixtureCatalog} from './memberFixture';
import {chapterProgress} from '../../backend/src/modules/member/tutorial-progress-types.ts';

const browser=process.env.PHASE9F_BROWSER;
test.use({timezoneId:'Asia/Jakarta',reducedMotion:'reduce'});
test.describe.configure({timeout:120_000});
const artifacts=browser?'.artifacts/phase-9f/responsive/'+browser:'.artifacts/phase-9f';
const target=(page:Page,id:string)=>page.locator('[data-tour="'+id+'"]').first();
const stage=(page:Page)=>page.locator('[data-tutorial-stage]');
const bubble=(page:Page)=>page.locator('[data-tutorial-bubble]');
const shot=(page:Page,name:string)=>page.screenshot({path:artifacts+'/'+name+'.png',animations:'disabled'});
const now='2026-12-02T02:00:00.000Z';
const viewports=[[320,568],[341,760],[360,800],[390,844],[430,932],[740,375],
  [768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]] as const;

async function mockMember(page:Page,empty=false,invite=false) {
  const {states}=await memberFixture(page,true,{empty,inviteTutorial:invite});
  Object.assign(states.a,{conditionEngineReady:true,conditionEngineStatus:'ready',evaluatedAt:now,careOccurrences:[],
    notificationSummary:{status:'ready',unreadCount:1,remindersEnabled:true}});
  Object.assign(states.a.profile,{cultivationTimezone:'Asia/Jakarta',cultivationTimezoneConfirmed:true});
  const traffic:string[]=[];
  let gps=0;
  await page.exposeFunction('monitorTutorialLocation',()=>{gps++;});
  await page.addInitScript(()=>{
    navigator.geolocation.getCurrentPosition=()=>{void (window as any).monitorTutorialLocation();};
  });
  page.on('request',req=>{
    const path=new URL(req.url()).pathname;
    if(req.method()!=='GET'&&path.startsWith('/api/v1/'))traffic.push(req.method()+' '+path);
  });
  const ok=(data:unknown)=>({json:{success:true,data}});
  await page.route('**/api/v1/catalog',route=>route.fulfill(ok(fixtureCatalog)));
  await page.route('**/member/weather/location',route=>route.fulfill(ok({enabled:true,location:null,skyMode:'device',onboardingDismissed:false})));
  await page.route('**/member/weather',route=>route.fulfill(ok({status:'location-required'})));
  await page.route('**/member/notifications?*',route=>route.fulfill(ok({...states.a.notificationSummary,items:[{
    id:'7',occurrenceId:'1',cultivationId:'1',petName:'Sorgum',kind:'care_due',priority:'routine',
    title:'Waktunya merawat Sorgum',body:'Periksa media tanam.',triggeredAt:now,createdAt:now,actionable:true,
    target:{type:'care-occurrence',occurrenceId:'1',cultivationId:'1',localDate:'2026-12-02'},
  }]})));
  return {states,traffic, gpsCalls:()=>gps};
}

async function step(page:Page,id:string,ready=true) {
  await expect(stage(page)).toHaveAttribute('data-tutorial-step',id,{timeout:10_000});
  if(ready)await expect(stage(page)).toHaveAttribute('data-tutorial-status','ready',{timeout:8_000});
}

async function advance(page:Page,skip=false) {
  const previous=await stage(page).getAttribute('data-tutorial-step');
  await target(page,skip?'tutorial.skip':'tutorial.next').click();
  await expect(stage(page)).not.toHaveAttribute('data-tutorial-step',previous??'');
}

async function seek(page:Page,id:string) {
  for(let i=0;i<24;i++){
    if(await stage(page).getAttribute('data-tutorial-step')===id)return;
    await advance(page);
  }
  throw new Error('Panduan tidak mencapai '+id);
}

async function chapter(page:Page,title:string) {
  await target(page,'home.tutorial').click();
  await page.getByRole('button',{name:'Pilih panduan fitur'}).click();
  await page.getByRole('button',{name:'Mulai '+title,exact:true}).click();
  await expect(stage(page)).toBeVisible();
}

async function exit(page:Page) {
  await target(page,'tutorial.exit').click();
  await expect(bubble(page).getByRole('heading',{name:'Hentikan panduan?'})).toBeVisible();
  await bubble(page).getByRole('button',{name:'Keluar dari panduan',exact:true}).click();
  await expect(stage(page)).toHaveCount(0);
  await expect(page.locator('[data-tour-controlled]')).toHaveCount(0);
}

async function tabTo(page:Page,control:Locator) {
  for(let i=0;i<12&&!await control.evaluate(element=>document.activeElement===element);i++) {
    await page.keyboard.press('Tab');
  }
  await expect(control).toBeFocused();
}

function expectOnlyProgress(traffic:string[]) {
  expect(traffic.filter(request=>request!=='PATCH /api/v1/member/tutorial/progress')).toEqual([]);
}

test('first-use invitation, native Add Pet, checkpoint after exit, resume and completion',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const {states,traffic}=await mockMember(page,true,true);
  await page.goto('/?screen=beranda');
  const invite=page.getByRole('complementary',{name:'Undangan panduan'});
  await expect(invite).toBeVisible({timeout:15_000});
  await shot(page,'launcher/invitation');
  await invite.getByRole('button',{name:'Nanti saja'}).click();
  await expect(invite).toHaveCount(0);
  await expect.poll(()=>states.a.tutorialProgress?.invitationDismissed).toBe(true);
  await expect(stage(page)).toHaveCount(0);
  await shot(page,'launcher/home');
  await target(page,'home.tutorial').click();
  await expect(page.getByRole('dialog',{name:'Mari mengenal Dewi Sri'})).toBeVisible();
  await shot(page,'start-confirmation/start');
  await target(page,'tutorial.start').click();
  await step(page,'welcome');
  await expect(stage(page).locator('[data-tutorial-cutout]')).toBeVisible();
  await shot(page,'introductory-tour/home');
  await seek(page,'pet.library');
  await step(page,'pet.library');
  await shot(page,'pet-management/library');
  await target(page,'home.my-pets').click();
  await step(page,'pet.add');
  await shot(page,'pet-management/add');
  await target(page,'pet-list.add-pet').click();
  await step(page,'pet.category');
  const form=page.locator('dialog[open] .pet-form');
  await expect(form).toBeVisible();
  await expect(page.locator('dialog[open] [data-tutorial-stage]')).toHaveCount(1);
  await shot(page,'native-dialogs/add-bottom-sheet');
  await seek(page,'pet.save');
  await step(page,'pet.save');
  await expect(stage(page).locator('[data-tutorial-cutout]')).toBeVisible();
  await shot(page,'pet-management/lower-form');
  const blocked=await form.evaluate(node=>!node.dispatchEvent(new SubmitEvent('submit',{bubbles:true,cancelable:true})));
  expect(blocked).toBe(true);
  await page.keyboard.press('Enter');
  await expect(stage(page)).toHaveAttribute('data-tutorial-step','pet.save');
  expect(states.a.cultivations).toHaveLength(0);
  await target(page,'tutorial.previous').click();
  await step(page,'pet.mode');
  for(const id of ['pet.name','pet.species','pet.category','pet.add','pet.library']){
    await target(page,'tutorial.previous').click();
    await step(page,id);
  }
  await exit(page);
  await expect(target(page,'home.tutorial')).toBeFocused();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await expect.poll(()=>states.a.tutorialProgress?.intro?.lastStepId).toBe('pet.library');
  await shot(page,'mutation-safety/restored');
  await page.reload();
  await expect(invite).toHaveCount(0);
  await target(page,'home.tutorial').click();
  await expect(page.getByRole('dialog',{name:'Lanjutkan panduan?'})).toBeVisible();
  await shot(page,'persistence/resume');
  await target(page,'tutorial.start').click();
  await step(page,'pet.library');
  await seek(page,'profile.guide');
  await step(page,'profile.guide');
  await target(page,'tutorial.finish').click();
  await expect(page.getByRole('dialog',{name:'Panduan selesai!'})).toBeVisible();
  await shot(page,'introductory-tour/completed');
  await expect.poll(()=>states.a.tutorialProgress?.intro?.status).toBe('completed');
  await page.getByRole('button',{name:'Pelajari fitur lain'}).click();
  await expect(target(page,'tutorial.chapter-list').locator('li')).toHaveCount(12);
  await expect(page.getByRole('button',{name:'Mulai Belajar Tutorial Budidaya',exact:true})).toBeVisible();
  await shot(page,'profile/hub');
  expectOnlyProgress(traffic);
});

test('keyboard, native calendar, date changes, visual viewport and browser Back',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const {traffic}=await mockMember(page);
  await page.goto('/?screen=beranda');
  await chapter(page,'Menggunakan jadwal');
  await step(page,'schedule.open');
  await expect(bubble(page).getByRole('heading')).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(target(page,'navigation.schedule')).toBeFocused();
  await page.keyboard.press('Enter');
  await step(page,'schedule.week');
  await advance(page);
  await step(page,'schedule.previous-week');
  await target(page,'schedule.previous-week').click();
  await step(page,'schedule.month');
  await expect(target(page,'schedule.selected-date')).toHaveAttribute('data-date','2026-11-25');
  await target(page,'schedule.calendar-picker').click();
  await step(page,'schedule.calendar');
  await expect(page.locator('dialog[open] [data-tutorial-bubble]')).toHaveCount(1);
  await shot(page,'schedule/month-calendar');
  for(const [width,height] of viewports){
    const size={width,height};
    await page.setViewportSize(size);
    await expect.poll(async()=>{
      const rect=await bubble(page).boundingBox();
      return !!rect&&rect.x>=0&&rect.y>=0&&rect.x+rect.width<=size.width+1&&rect.y+rect.height<=size.height+1;
    }).toBe(true);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if([320,740,768,1440].includes(width))await shot(page,'responsive/calendar-'+size.width);
  }
  await advance(page);
  await step(page,'schedule.choose-date');
  await expect(target(page,'schedule.tutorial-date')).toHaveAttribute('data-date','2026-11-26');
  await target(page,'schedule.tutorial-date').click();
  await step(page,'schedule.today');
  await expect(target(page,'schedule.selected-date')).toHaveAttribute('data-date','2026-11-26');
  await target(page,'tutorial.previous').click();
  await step(page,'schedule.choose-date');
  await page.evaluate(()=>history.back());
  await expect(bubble(page).getByRole('heading',{name:'Hentikan panduan?'})).toBeVisible();
  await bubble(page).getByRole('button',{name:'Lanjut belajar'}).click();
  await step(page,'schedule.choose-date');
  await page.keyboard.press('Escape');
  await expect(bubble(page).getByRole('heading',{name:'Hentikan panduan?'})).toBeVisible();
  await bubble(page).getByRole('button',{name:'Keluar dari panduan',exact:true}).click();
  await expect(target(page,'home.tutorial')).toBeFocused();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await target(page,'navigation.profile').click();
  await page.goBack();
  await expect(page.locator('[data-screen="beranda"]')).toBeVisible();
  expectOnlyProgress(traffic);
});

test('member chapters demonstrate condition, care, reminders, weather, chat and profile without writes',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const {states,traffic,gpsCalls}=await mockMember(page);
  states.a.profile.textSize='large';
  await page.goto('/?screen=beranda');
  await chapter(page,'Merawat Pet');
  await seek(page,'care.record');
  await step(page,'care.record');
  await target(page,'home.care').click();
  await step(page,'care.actions');
  await advance(page);
  await step(page,'care.confirmation');
  await shot(page,'care/confirmation');
  await seek(page,'pet.condition');
  await step(page,'pet.condition');
  await shot(page,'spotlight/pet-condition');
  await exit(page);

  await chapter(page,'Melihat pengingat');
  await step(page,'notifications.open');
  await target(page,'notifications.bell').click();
  await step(page,'notifications.inbox');
  await shot(page,'notifications/inbox');
  await seek(page,'notifications.activity');
  await step(page,'notifications.activity');
  await target(page,'notifications.open-activity').dispatchEvent('click');
  await step(page,'notifications.activity');
  await expect(target(page,'notifications.unread')).toContainText('Belum dibaca');
  await exit(page);

  await chapter(page,'Melihat cuaca kebun');
  await step(page,'weather.open');
  await target(page,'home.weather').click();
  await step(page,'weather.location');
  await advance(page);
  await step(page,'weather.picker');
  await target(page,'weather.change-location').click();
  await step(page,'weather.device');
  await target(page,'location.device').dispatchEvent('click');
  await expect.poll(gpsCalls).toBe(0);
  await shot(page,'weather/location');
  await seek(page,'weather.current');
  await expect(stage(page)).toHaveAttribute('data-tutorial-status','missing',{timeout:8_000});
  await shot(page,'weather/missing-target');
  await advance(page,true);
  await step(page,'weather.hourly',false);
  await exit(page);

  await chapter(page,'Bertanya kepada Tanya Tani');
  await seek(page,'chat.question');
  await step(page,'chat.question');
  await shot(page,'consultation/question');
  await advance(page);
  await step(page,'chat.photo');
  await target(page,'chat.photo').click();
  await step(page,'chat.photo-options');
  await expect(page.locator('dialog[open] [data-tutorial-bubble]')).toHaveCount(1);
  await shot(page,'consultation/photo-options');
  await exit(page);

  await target(page,'navigation.profile').click();
  await target(page,'profile.tutorial').click();
  await page.getByText('Panduan tertulis',{exact:true}).click();
  await expect(page.getByText('Tambahkan Pet Anda.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Pilih panduan fitur'}).click();
  await page.getByRole('button',{name:'Mulai Mengatur aplikasi',exact:true}).click();
  await seek(page,'profile.text');
  await step(page,'profile.text');
  await shot(page,'accessibility/large-text');
  await exit(page);
  await expect(target(page,'profile.tutorial')).toBeFocused();
  expect(states.a.profile.textSize).toBe('large');
  expect(states.a.careRecords).toHaveLength(0);
  expect(states.a.chats).toHaveLength(0);
  expectOnlyProgress(traffic);
});

test('planning chapter previews recurring rule fields and prevents a schedule submission',async({page})=>{
  await page.setViewportSize({width:820,height:1180});
  const {states,traffic}=await mockMember(page);
  states.a.carePlanningReady=true;
  await page.route('**/member/cultivations/1/care-plan',route=>route.fulfill({json:{success:true,data:{
    timezone:'Asia/Jakarta',actions:[],defaults:[],effective:[],accepted:null,recommendation:null,
  }}}));
  await page.goto('/?screen=beranda');
  await chapter(page,'Mengatur rencana perawatan');
  await step(page,'plan.open');
  await target(page,'pet-detail.care-plan').click();
  await seek(page,'plan.schedule');
  await step(page,'plan.schedule');
  await target(page,'schedule.add').click();
  await step(page,'plan.recurrence');
  await shot(page,'care-planning/recurrence');
  await advance(page);
  await step(page,'plan.weekdays');
  await advance(page);
  await step(page,'plan.interval');
  await advance(page);
  await step(page,'plan.timezone');
  await shot(page,'care-planning/timezone');
  await seek(page,'plan.save');
  await step(page,'plan.save');
  await target(page,'schedule.submit').dispatchEvent('click');
  await step(page,'plan.save');
  await exit(page);
  expect(states.a.schedules).toHaveLength(0);
  expectOnlyProgress(traffic);
});

test('invalid session removes the active tutorial and isolates progress from the next member',async({page})=>{
  const {states}=await mockMember(page);
  await page.goto('/?screen=beranda');
  await chapter(page,'Menambah dan mengelola Pet');
  await step(page,'pet.library');
  await expect.poll(()=>states.a.tutorialProgress&&chapterProgress(states.a.tutorialProgress,'pet-management')?.status).toBe('in-progress');
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('member-auth-change',{detail:'AUTH_REQUIRED'})));
  await expect(page).toHaveURL(/login/);
  await expect(stage(page)).toHaveCount(0);
  await page.getByLabel('Nomor HP, username, atau email').fill('anggota.b@example.test');
  await page.getByLabel('Kata sandi',{exact:true}).fill('fixture');
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await target(page,'home.tutorial').click();
  await page.getByRole('button',{name:'Pilih panduan fitur'}).click();
  await expect(page.getByRole('button',{name:'Mulai Menambah dan mengelola Pet',exact:true})).toBeVisible();
  expect(states.b.tutorialProgress).toBeUndefined();
});

test('a chapter can be started and completed using the keyboard',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const {states,traffic}=await mockMember(page,true);
  await page.goto('/?screen=beranda');
  await target(page,'home.tutorial').focus();
  await page.keyboard.press('Enter');
  await tabTo(page,page.getByRole('button',{name:'Pilih panduan fitur'}));
  await page.keyboard.press('Enter');
  await tabTo(page,page.getByRole('button',{name:'Mulai Mengenal Dewi Sri',exact:true}));
  await page.keyboard.press('Enter');
  await step(page,'welcome');
  await expect(bubble(page)).toHaveCSS('animation-name','none');
  while(await target(page,'tutorial.next').count()){
    const previous=await stage(page).getAttribute('data-tutorial-step');
    const next=target(page,'tutorial.next');
    await tabTo(page,next);
    expect(await next.evaluate(element=>getComputedStyle(element).outlineStyle)).not.toBe('none');
    await page.keyboard.press('Enter');
    await expect(stage(page)).not.toHaveAttribute('data-tutorial-step',previous??'');
  }
  await tabTo(page,target(page,'tutorial.finish'));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog',{name:'Panduan selesai!'})).toBeVisible();
  await tabTo(page,page.getByRole('button',{name:'Kembali ke Beranda'}));
  await page.keyboard.press('Enter');
  await expect(target(page,'home.tutorial')).toBeFocused();
  await expect.poll(()=>states.a.tutorialProgress?.chapters.introduction?.status).toBe('completed');
  expectOnlyProgress(traffic);
});
