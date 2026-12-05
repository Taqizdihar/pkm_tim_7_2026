import {test, expect, type Page} from '@playwright/test';
import {writeFile, mkdir} from 'node:fs/promises';
import {fixtureCatalog, fixturePet, memberFixture} from './memberFixture';
import {TUTORIAL_TARGETS, tutorialTargetSelector} from '../../src/features/tutorial/targets';

const artifacts = '.artifacts/ui-refinement/phase-9a';
const slugs = ['petelur', 'lele', 'nila', 'mas', 'sorgum', 'kangkung', 'sawi', 'selada', 'melon', 'semangka', 'cabai'];
const sizes = [[320,568], [341,760], [360,800], [390,844], [430,932], [768,1024], [1024,768], [1366,768], [1440,900], [1920,1080]];
test.use({timezoneId: 'Asia/Jakarta', reducedMotion: 'no-preference'});

async function setup(page: Page, empty = false) {
  const fixture = await memberFixture(page, true, {empty});
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {success: true, data: fixtureCatalog}}));
  return fixture;
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}

for (const [width, height] of sizes) test(`adaptive Home and semantic targets at ${width}×${height}`, async ({page}) => {
  const fixture = await setup(page);
  fixture.states.a.profile.textSize = width === 320 || width === 341 || width === 1440 ? 'large' : 'medium';
  await page.clock.setFixedTime(new Date('2026-09-30T10:00:00+07:00'));
  await page.setViewportSize({width, height});
  await page.goto('/?screen=beranda');
  const header = page.locator(tutorialTargetSelector('home.header'));
  const date = header.locator('h1');
  const guide = header.getByRole('button', {name: 'Panduan Aplikasi'});
  await expect(date).toHaveText('Rabu, 30 September');
  await expect(guide).toBeVisible();
  const greetingBox = (await header.locator('.gh-greeting p').boundingBox())!;
  const dateBox = (await date.boundingBox())!;
  const guideBox = (await guide.boundingBox())!;
  const headerBox = (await header.boundingBox())!;
  const contentBox = (await page.locator('.gh-columns').boundingBox())!;
  expect(dateBox.y - (greetingBox.y + greetingBox.height)).toBeCloseTo(4, 0);
  expect(guideBox.x).toBeGreaterThan(dateBox.x + dateBox.width);
  expect(dateBox.y + dateBox.height).toBeCloseTo(guideBox.y + guideBox.height, 0);
  expect(guideBox.height).toBeGreaterThanOrEqual(44);
  expect(contentBox.y).toBeGreaterThan(headerBox.y + headerBox.height);
  await expect(page.getByRole('heading', {name: 'Kebun hari ini'})).toHaveCount(0);
  await expect(page.locator('[data-tour="home.category-navigation"] button')).toHaveCount(3);
  await expect(page.locator(tutorialTargetSelector('home.select-pet'))).toHaveCount(0);
  const elements = await page.locator('[data-tour]').evaluateAll(nodes => nodes.map(node => ({
    id: node.getAttribute('data-tour')!, visible: node.getBoundingClientRect().width > 0,
  })));
  expect(elements.every(element => TUTORIAL_TARGETS.includes(element.id as typeof TUTORIAL_TARGETS[number]))).toBe(true);
  const visibleIds = elements.filter(element => element.visible).map(element => element.id);
  expect(new Set(visibleIds).size).toBe(visibleIds.length);
  const status = page.locator(tutorialTargetSelector('home.pet-information'));
  await expect(status).toContainText('Terawat');
  expect((await status.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  if(width < 768) {
    const order = await page.evaluate(() => ['home.focused-pet', 'home.care', 'home.today-agenda', 'home.cultivation-guide'].map(id => document.querySelector(`[data-tour="${id}"]`)!.getBoundingClientRect().top));
    expect(order).toEqual([...order].sort((a,b) => a-b));
  }
  await noOverflow(page);
  await page.screenshot({path: `${artifacts}/responsive/home-${width}.png`, fullPage: true});
});

for (const [phase, time] of [['morning','06:00'], ['daytime','11:00'], ['afternoon','16:00'], ['sunset','18:00'], ['night','21:00']]) {
  test(`sky ${phase} uses local time and retains light cards`, async ({page}) => {
    await page.clock.install({time: new Date(`2026-12-02T${time}:00+07:00`)});
    await setup(page);
    await page.setViewportSize({width:390,height:844});
    const skyRequests: string[] = [];
    page.on('request', request => {if(/environment\/sky|sky-morning/.test(request.url())) skyRequests.push(request.url());});
    await page.goto('/?screen=beranda');
    await expect(page.locator('.pet-home')).toHaveAttribute('data-sky-phase', phase);
    await expect(page.locator('[data-tour="home.header"] h1')).toContainText('Rabu, 2 Desember');
    await expect(page.locator('[data-tour="home.pet-information"]')).toBeVisible();
    await expect.poll(() => page.locator('.environment-sky img').count()).toBeGreaterThan(0);
    await page.locator('.environment-sky img').last().evaluate(async (image: HTMLImageElement) => image.decode());
    await page.locator('.gh-profile img').evaluate((image:HTMLImageElement)=>image.decode());
    expect(new Set(skyRequests).size).toBe(1);
    await page.screenshot({path: `${artifacts}/sky/${phase}.png`,fullPage:true});
  });
}

test('empty and single category ownership, picker and archived focus recover safely', async ({page}) => {
  const fixture = await setup(page, true);
  await page.goto('/?screen=beranda');
  await expect(page.getByRole('heading',{name:'Belum ada Pet',exact:true})).toBeVisible();
  await expect(page.locator('[data-tour="home.category-navigation"]')).toHaveCount(0);
  await page.screenshot({path:`${artifacts}/home/empty.png`,fullPage:true});
  await page.locator('[data-tour="home.add-pet-empty-state"]').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  fixture.states.a.cultivations = [fixturePet('one','lele')];
  fixture.states.a.selectedCultivations = {tunas:'foreign',koki:'one',kuning:null};
  fixture.states.a.activePetType = 'tunas';
  await page.reload();
  await expect(page.getByRole('heading',{name:'Lele',exact:true})).toBeVisible();
  await expect(page.locator('[data-tour="home.category-navigation"]')).toHaveCount(0);
  await expect(page.locator('[data-tour="home.select-pet"]')).toHaveCount(0);
  await page.screenshot({path:`${artifacts}/home/single-category.png`,fullPage:true});
  fixture.states.a.cultivations.push(fixturePet('two','lele',{nickname:'Kolam belakang'}));
  await page.reload();
  await page.locator('[data-tour="home.select-pet"]').click();
  await expect(page.getByRole('dialog').locator('svg[data-pet-clip]')).toHaveCount(0);
  await page.getByRole('dialog').getByRole('button',{name:/Kolam belakang/}).click();
  await expect(page.getByRole('heading',{name:'Kolam belakang',exact:true})).toBeVisible();
  fixture.states.a.cultivations[1].status = 'archived';
  await page.reload();
  await expect(page.getByRole('heading',{name:'Lele',exact:true})).toBeVisible();
  await expect(page.locator('[data-tour="home.select-pet"]')).toHaveCount(0);
  fixture.states.a.cultivations.push(fixturePet('plant','sawi'));
  fixture.states.a.activePetType = 'tunas';
  fixture.states.a.selectedCultivations.koki = 'stale-id';
  await page.reload();
  await expect(page.locator('[data-tour="home.category-navigation"] button')).toHaveText(['Tanaman','Ikan']);
  await page.getByRole('button',{name:'Ikan',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Lele',exact:true})).toBeVisible();
  expect(fixture.states.a.selectedCultivations.koki).toBe('one');
  fixture.states.a.cultivations[0].status = 'archived';
  await page.reload();
  await expect(page.locator('[data-tour="home.category-navigation"]')).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Sawi',exact:true})).toBeVisible();
});

test('phase boundary, midnight and a changed device timezone preserve cultivation settings', async ({page}) => {
  await page.clock.install({time:new Date('2026-12-02T17:29:00+07:00')});
  const fixture = await setup(page);
  fixture.states.a.profile.timezone = 'Asia/Jakarta';
  const mutations:string[]=[];
  page.on('request',request=>{if(request.method()!=='GET')mutations.push(request.url());});
  await page.goto('/?screen=beranda');
  await expect(page.locator('.pet-home')).toHaveAttribute('data-sky-phase','afternoon');
  await page.clock.setSystemTime(new Date('2026-12-02T17:29:59+07:00'));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.clock.runFor(1100);
  await expect(page.locator('.pet-home')).toHaveAttribute('data-sky-phase','sunset');
  await page.clock.setSystemTime(new Date('2026-12-02T23:59:59+07:00'));
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await page.clock.runFor(1100);
  await expect(page.locator('[data-tour="home.header"] h1')).toContainText('Kamis, 3 Desember');
  await page.evaluate(() => {
    const Original = Intl.DateTimeFormat;
    const deviceFormat = function(locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      return new Original(locales, {...options, timeZone: options?.timeZone || 'America/New_York'});
    };
    Object.setPrototypeOf(deviceFormat, Original);
    Intl.DateTimeFormat = deviceFormat as typeof Intl.DateTimeFormat;
  });
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect(page.locator('.pet-home')).toHaveAttribute('data-sky-phase','daytime');
  await expect(page.locator('[data-tour="home.header"] h1')).toContainText('Rabu, 2 Desember');
  expect(fixture.states.a.profile.timezone).toBe('Asia/Jakarta');
  expect(mutations).toEqual([]);
});

test('ambient expression scheduler suspends offscreen and behind a modal', async ({page}) => {
  await page.clock.install({time:new Date('2026-12-02T08:00:00+07:00')});
  await page.addInitScript(()=>{Math.random=()=>0;});
  await setup(page);
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?screen=beranda');
  await expect(page.locator('.gh-subject svg')).toHaveAttribute('data-pet-motion','playing',{timeout:12000});
  await page.clock.runFor(18010);
  await expect(page.locator('[data-expression="normal"]')).toBeVisible();
  await page.screenshot({path:`${artifacts}/expressions/normal-ambient.png`});
  await page.locator('[data-tour="home.pet-information"]').click();
  await expect(page.locator('[data-expression]')).toHaveCount(0);
  await page.clock.runFor(30000);
  await expect(page.locator('[data-expression]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.evaluate(()=>scrollTo(0,0));
  await expect(page.locator('.gh-subject svg')).toHaveAttribute('data-pet-motion','playing');
  await page.evaluate(() => {
    (window as any).phase9aHidden = true;
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>(window as any).phase9aHidden});
    Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>(window as any).phase9aHidden?'hidden':'visible'});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('.gh-subject svg')).toHaveAttribute('data-pet-motion','paused');
  await page.clock.runFor(30000);
  await expect(page.locator('[data-expression]')).toHaveCount(0);
  await page.evaluate(()=>{(window as any).phase9aHidden=false;document.dispatchEvent(new Event('visibilitychange'));});
  await expect(page.locator('.gh-subject svg')).toHaveAttribute('data-pet-motion','playing');
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
  await expect(page.locator('.gh-subject svg')).toHaveAttribute('data-pet-motion','paused');
  await page.clock.runFor(30000);
  await expect(page.locator('[data-expression]')).toHaveCount(0);
});

test('tutorial targets identify visible form, detail and schedule controls across layouts', async ({page}) => {
  await setup(page);
  for(const width of [390,1440]) {
    await page.setViewportSize({width,height:900});
    await page.goto('/?screen=pet_saya');
    await page.locator(tutorialTargetSelector('pet-list.add-pet')).click();
    for(const target of ['add-pet.category','add-pet.species','add-pet.preview','add-pet.name','add-pet.representation','add-pet.submit'] as const) {
      await expect(page.locator(tutorialTargetSelector(target))).toHaveCount(1);
    }
    await page.getByRole('radio',{name:'Kelompok tanaman',exact:true}).check();
    await expect(page.locator(tutorialTargetSelector('add-pet.quantity'))).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.locator('[data-tour="pet-list.pet-item"][data-pet-id="1"]').click();
    for(const target of ['pet-detail.condition','pet-detail.care','pet-detail.animation-control'] as const) {
      await expect(page.locator(tutorialTargetSelector(target))).toHaveCount(1);
    }
    await page.keyboard.press('Escape');
    await page.locator(tutorialTargetSelector('navigation.schedule')).click();
    for(const target of ['schedule.add','schedule.pet-filter','schedule.status-filter','schedule.activity-list'] as const) {
      await expect(page.locator(tutorialTargetSelector(target))).toBeVisible();
    }
    await expect(page.locator('[data-tour="schedule.add"]')).toHaveCount(1);
    await noOverflow(page);
    await page.screenshot({path:`${artifacts}/schedule/filters-${width}.png`,fullPage:true});
  }
});

test('a failed animation package retains its original image and usable detail actions', async ({page}) => {
  await setup(page);
  await page.route('**/assets/pets/sorgum/**/manifest.json',route=>route.abort());
  await page.goto('/?screen=beranda');
  await expect(page.locator('.gh-subject [data-pet-visual]')).toHaveAttribute('data-pet-visual','failed');
  await expect(page.locator('.gh-subject img')).toHaveAttribute('src','/assets/generated/sorgum.webp');
  await page.locator('[data-tour="home.pet-information"]').click();
  await expect(page.getByRole('dialog').getByRole('button',{name:'Rawat',exact:true})).toBeVisible();
  await expect(page.locator('[data-tour="pet-detail.animation-control"]')).toHaveCount(0);
});

for (const slug of slugs) test(`production ${slug} retains normal, needs-care, petting and care playback`, async ({page}) => {
  const fixture = await setup(page, true);
  const pet = fixturePet('focused', slug);
  fixture.states.a.cultivations = [pet];
  fixture.states.a.selectedCultivations[pet.species.type] = pet.id;
  fixture.states.a.activePetType = pet.species.type;
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?screen=beranda');
  const scene = page.locator('[data-tour="home.pet-interaction"] svg[data-pet-clip]');
  await expect(scene).toHaveAttribute('data-pet-motion','playing',{timeout:12000});
  await page.screenshot({path:`${artifacts}/habitats/${slug}-normal.png`,fullPage:true});
  const interaction = page.locator('[data-tour="home.pet-interaction"]');
  await interaction.focus();
  await page.keyboard.press('Enter');
  await expect(scene).toHaveAttribute('data-pet-clip',/petting/);
  await expect(page.locator('[data-expression="petting"]')).toBeVisible();
  expect(fixture.states.a.totalCareCount).toBe(0);
  expect(fixture.states.a.careRecords).toHaveLength(0);
  await page.screenshot({path:`${artifacts}/expressions/${slug}-petting.png`});
  await page.locator('[data-tour="home.pet-information"]').click();
  const dialog = page.getByRole('dialog');
  await expect(scene).toHaveAttribute('data-pet-motion','paused');
  await dialog.locator('[data-tour="pet-detail.animation-control"]').click();
  await page.keyboard.press('Escape');
  await expect(scene).toHaveAttribute('data-pet-motion','paused');
  await page.locator('[data-tour="home.pet-information"]').click();
  await dialog.locator('[data-tour="pet-detail.animation-control"]').click();
  await page.keyboard.press('Escape');
  pet.visualState = pet.species.type === 'tunas' ? 'wilted' : 'sick';
  await page.reload();
  await expect(page.locator('[data-tour="home.pet-information"]')).toContainText('Perlu dirawat');
  await expect(scene).toHaveAttribute('data-pet-motion','playing',{timeout:12000});
  await interaction.click();
  await expect(scene).toHaveAttribute('data-pet-clip',/petting/);
  await page.locator('[data-tour="home.care"]').click();
  await dialog.getByRole('button',{name:/Sudah /}).first().click();
  await expect(dialog.locator('svg[data-pet-clip]')).toHaveAttribute('data-pet-clip', /feed|water|fertili|siram/);
  expect(fixture.states.a.careRecords).toHaveLength(1);
  await page.screenshot({path:`${artifacts}/habitats/${slug}-care.png`});
  await dialog.getByRole('button',{name:'Selesai',exact:true}).click();
  await expect(page.locator('[data-expression="care-success"]')).toBeVisible();
  await expect(page.locator('[data-tour="home.pet-information"]')).toContainText('Perlu dirawat');
});

test('Home and preview resource observations', async ({page}) => {
  await setup(page);
  await page.setViewportSize({width:390,height:844});
  const requests: string[] = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  await page.addInitScript(() => {
    (window as any).layoutShiftScore = 0;
    (window as any).layoutShifts = [];
    new PerformanceObserver(list => list.getEntries().forEach((entry: any) => {
      if (!entry.hadRecentInput) {
        (window as any).layoutShiftScore += entry.value;
        (window as any).layoutShifts.push({time:entry.startTime, value:entry.value, sources:entry.sources.map((source:any)=>source.node?.outerHTML.slice(0,180))});
      }
    })).observe({type:'layout-shift',buffered:true});
  });
  await page.goto('/?screen=beranda');
  await expect(page.locator('.gh-subject svg')).toHaveAttribute('data-pet-motion','playing',{timeout:12000});
  const initialRequests = [...requests];
  const frameTimes = await page.evaluate(() => new Promise<number[]>(resolve => {
    const samples:number[]=[];
    let last=performance.now();
    const sample=(now:number)=>{samples.push(now-last);last=now;if(samples.length===60)resolve(samples);else requestAnimationFrame(sample);};
    requestAnimationFrame(sample);
  }));
  await page.locator('[data-tour="home.my-pets"]').click();
  await page.locator('[data-tour="pet-list.add-pet"]').click();
  await expect(page.locator('[data-tour="add-pet.preview"] svg')).toHaveAttribute('data-pet-motion','playing');
  await page.getByRole('radio',{name:'Ikan',exact:true}).check();
  await expect(page.locator('[data-tour="add-pet.preview"] svg')).toHaveAttribute('data-pet-species','lele',{timeout:12000});
  const observation = {initialRequests, requests, frameIntervalsMs:frameTimes, rendererCount:await page.locator('svg[data-pet-clip]').count(), layoutShiftScore:await page.evaluate(()=>(window as any).layoutShiftScore), layoutShifts:await page.evaluate(()=>(window as any).layoutShifts), environment:'Playwright desktop Chromium emulating a 390×844 viewport'};
  await mkdir(`${artifacts}/test-results`,{recursive:true});
  await writeFile(`${artifacts}/test-results/performance.json`,JSON.stringify(observation,null,2));
  await page.screenshot({path:`${artifacts}/add-pet/animated-preview.png`,fullPage:true});
});
