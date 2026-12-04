import {expect,test,type Page} from '@playwright/test';
import {cultivationProgressPath} from '../../backend/src/content/cultivation.ts';
import {emptyTutorialProgress} from '../../backend/src/modules/member/tutorial-progress-types.ts';
import {fixtureCatalog,fixturePet,memberFixture} from './memberFixture.ts';

test.describe.configure({timeout:90_000});

const stage=(page:Page)=>page.locator('[data-tutorial-stage]');
const target=(page:Page,id:string)=>page.locator(`[data-tour="${id}"]`).first();
const onlyGuidedWrites=(writes:string[])=>expect(writes.filter(write=>write!=='PATCH /api/v1/member/tutorial/progress')).toEqual([]);

async function fixture(page:Page,empty=false) {
  const {states}=await memberFixture(page,true,{empty});
  const writes:string[]=[];
  const learning:string[]=[];
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:fixtureCatalog}}));
  page.on('request',request=>{
    const path=new URL(request.url()).pathname;
    if(path==='/api/v1'+cultivationProgressPath) learning.push(request.method());
    if(path.startsWith('/api/v1/')&&request.method()!=='GET') writes.push(`${request.method()} ${path}`);
  });
  return {states,writes,learning};
}

async function chapter(page:Page,title:string) {
  await target(page,'home.tutorial').click();
  await page.getByRole('button',{name:'Pilih panduan fitur'}).click();
  await page.getByRole('button',{name:`Mulai ${title}`,exact:true}).click();
}

async function shown(page:Page,id:string) {
  await expect(stage(page)).toHaveAttribute('data-tutorial-step',id);
  await expect(stage(page)).toHaveAttribute('data-tutorial-status','ready');
}

async function next(page:Page,id:string) {
  await target(page,'tutorial.next').click();
  await shown(page,id);
}

async function seek(page:Page,id:string) {
  for(let count=0;count<22;count++){
    if(await stage(page).getAttribute('data-tutorial-step')===id){await shown(page,id);return;}
    await target(page,'tutorial.next').click();
  }
  throw new Error(`Langkah ${id} tidak ditemukan.`);
}

async function exit(page:Page) {
  await page.keyboard.press('Escape');
  await stage(page).getByRole('button',{name:'Keluar dari panduan',exact:true}).click();
  await expect(stage(page)).toHaveCount(0);
  await expect(target(page,'home.tutorial')).toBeFocused();
}

test('cultivation chapter preserves old completion and runs actual playback without touching saved lessons',async({page})=>{
  await page.setViewportSize({width:1024,height:768});
  const {states,writes,learning}=await fixture(page,true);
  const previous={
    status:'completed' as const,contentVersion:'9g-v1',lastStepId:'profile.guide',
    runId:'05f5197f-5524-4c61-8dc5-846c150f7210',sequence:5,updatedAt:'2026-12-03T00:00:00.000Z',
    completedAt:'2026-12-03T00:00:00.000Z',completedContentVersion:'9g-v1',
  };
  states.a.tutorialProgress={...emptyTutorialProgress(),contentVersion:'9g-v1',invitationDismissed:true,intro:previous};
  await page.goto('/?screen=beranda');
  await chapter(page,'Belajar Tutorial Budidaya');
  await shown(page,'cultivation.open');
  await target(page,'home.cultivation-guide').click();
  await shown(page,'cultivation.library');
  await next(page,'cultivation.select');
  await target(page,'cultivation.species').click();
  await shown(page,'cultivation.intro');
  await next(page,'cultivation.play');
  const clip=page.locator('.cultivation-scene svg[data-pet-clip]');
  await expect(clip).toHaveAttribute('data-pet-motion','paused');
  await target(page,'cultivation.playback').click();
  await shown(page,'cultivation.pause');
  await expect(clip).toHaveAttribute('data-pet-motion','playing');
  await target(page,'cultivation.pause').click();
  await shown(page,'cultivation.replay');
  await expect(clip).toHaveAttribute('data-pet-motion','paused');
  await target(page,'cultivation.replay').click();
  await shown(page,'cultivation.instructions');
  await expect(clip).toHaveAttribute('data-pet-motion','playing');
  await next(page,'cultivation.next');
  await target(page,'cultivation.next').click();
  await shown(page,'cultivation.progress');
  await expect(target(page,'cultivation.progress')).toContainText('Langkah 2 dari 6');
  await next(page,'cultivation.finish');
  await target(page,'cultivation.finish').click();
  await shown(page,'cultivation.complete');
  await next(page,'cultivation.actions');
  await target(page,'cultivation.actions').getByRole('button',{name:'Tanya Tani'}).dispatchEvent('click');
  await target(page,'cultivation.actions').getByRole('button',{name:'Tambah Pet'}).dispatchEvent('click');
  await next(page,'cultivation.back');
  await target(page,'cultivation.back').click();
  await shown(page,'cultivation.home');
  await target(page,'cultivation.home').click();
  await shown(page,'cultivation.return');
  await target(page,'tutorial.finish').click();
  await expect(page.getByRole('heading',{name:'Panduan selesai!'})).toBeVisible();
  await expect.poll(()=>states.a.tutorialProgress?.chapters['cultivation-tutorial']?.status).toBe('completed');
  expect(states.a.tutorialProgress?.intro).toEqual(previous);
  expect(states.a.cultivations).toHaveLength(0);
  expect(states.a.chats).toHaveLength(0);
  expect(learning).toEqual([]);
  onlyGuidedWrites(writes);
});

test('the new spotlight stays within the viewport from 320 through 1440 px and resumes in reduced motion',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  const {states,writes,learning}=await fixture(page,true);
  await page.goto('/?screen=beranda');
  await chapter(page,'Belajar Tutorial Budidaya');
  await shown(page,'cultivation.open');
  await seek(page,'cultivation.play');
  await expect(target(page,'cultivation.playback')).toContainText('Ilustrasi diam');

  for(const [width,height] of [[320,568],[360,800],[390,844],[430,932],[768,1024],[1024,768],[1440,900],[740,375]]){
    await page.setViewportSize({width,height});
    await expect.poll(async()=>{
      const bubble=await page.locator('[data-tutorial-bubble]').boundingBox();
      const cutout=await page.locator('[data-tutorial-cutout]').boundingBox();
      const anchor=await target(page,'cultivation.playback').boundingBox();
      return Boolean(bubble&&cutout&&anchor&&bubble.x>=0&&bubble.y>=0&&bubble.x+bubble.width<=width+1
        &&bubble.y+bubble.height<=height+1&&cutout.x<=anchor.x+2&&cutout.y<=anchor.y+2
        &&cutout.x+cutout.width>=anchor.x+anchor.width-2&&cutout.y+cutout.height>=anchor.y+anchor.height-2);
    },{message:`Spotlight mengikuti viewport ${width} × ${height}`}).toBe(true);
  }
  await exit(page);
  await expect.poll(()=>states.a.tutorialProgress?.chapters['cultivation-tutorial']?.lastStepId).toBe('cultivation.play');
  await target(page,'home.tutorial').click();
  await page.getByRole('button',{name:'Pilih panduan fitur'}).click();
  await page.getByRole('button',{name:'Lanjutkan Belajar Tutorial Budidaya'}).click();
  await shown(page,'cultivation.play');
  await next(page,'cultivation.pause');
  await target(page,'tutorial.skip').click();
  await shown(page,'cultivation.replay');
  await target(page,'tutorial.previous').click();
  await shown(page,'cultivation.pause');
  expect(learning).toEqual([]);
  onlyGuidedWrites(writes);
});

test('supporting lessons open familiar screens while guarding account, Pet, photo and point actions',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const {states,writes}=await fixture(page);
  states.a.cultivations.push(fixturePet('12','sawi',{status:'archived'}));
  const before=JSON.stringify([states.a.cultivations,states.a.profile,states.a.totalPoints]);
  await page.goto('/?screen=beranda');
  await chapter(page,'Menambah dan mengelola Pet');
  await seek(page,'pet.manage-active');
  await target(page,'pet-list.tutorial-item').click();
  await shown(page,'pet.edit');
  await target(page,'pet-detail.edit').click();
  await shown(page,'pet.edit-fields');
  await page.locator('dialog[open] .pet-form').dispatchEvent('submit');
  await next(page,'pet.archive');
  await target(page,'pet-detail.archive').click();
  await shown(page,'pet.archive-review');
  await target(page,'pet-archive.review').dispatchEvent('submit');
  await next(page,'pet.archived');
  await target(page,'pet-list.archived').click();
  await shown(page,'pet.archived-item');
  await target(page,'pet-list.tutorial-item').click();
  await shown(page,'pet.restore');
  await target(page,'pet-detail.restore').dispatchEvent('click');
  await exit(page);

  await chapter(page,'Merawat Pet');
  await seek(page,'journal.open');
  await target(page,'home.care-journal').click();
  await shown(page,'journal.records');
  await next(page,'journey.open');
  await target(page,'home.farm-journey').click();
  await shown(page,'journey.rank');
  await next(page,'journey.points');
  await target(page,'journey.points').locator('button').dispatchEvent('click');
  await exit(page);

  await chapter(page,'Mengatur aplikasi');
  await seek(page,'profile.edit');
  await target(page,'profile.edit').click();
  await shown(page,'profile.edit-fields');
  await next(page,'profile.avatar');
  await target(page,'profile.avatar').locator('button').dispatchEvent('click');
  await page.locator('.sc-profile-form').dispatchEvent('submit');
  await next(page,'profile.password');
  await target(page,'profile.password').dispatchEvent('click');
  await expect(page).not.toHaveURL(/change-password/);
  await exit(page);
  expect(JSON.stringify([states.a.cultivations,states.a.profile,states.a.totalPoints])).toBe(before);
  onlyGuidedWrites(writes);
});
