import {expect, test, type Page} from '@playwright/test';
import {fixtureCatalog, fixturePet, memberFixture} from './memberFixture';

test.use({reducedMotion:'no-preference'});

async function openHome(page: Page) {
  await page.route('**/api/v1/catalog', route => route.fulfill({json:{success:true,data:fixtureCatalog}}));
  const fixture = await memberFixture(page);
  const member = fixture.states.a;
  member.activePetType = 'kuning';
  member.profile.soundEnabled = true;
  member.cultivations.push(fixturePet('7','petelur',{nickname:'Ayam kedua'}));
  await page.goto('/?screen=beranda');
  const rig = page.locator('.gh-subject .layered-pet');
  await expect(rig).toHaveAttribute('data-pet-version','1.2.0');
  await expect(rig).toHaveAttribute('data-pet-motion','playing');
  return {rig,member};
}

test('production plays every fixed ambient segment and suspends inactive time without audio or care records', async ({page}) => {
  test.setTimeout(120000);
  await page.addInitScript(() => {
    const createGain = AudioContext.prototype.createGain;
    AudioContext.prototype.createGain = function () {
      document.documentElement.dataset.petVoice = 'true';
      return createGain.call(this);
    };
  });
  await page.setViewportSize({width:390,height:844});
  const now = new Date();
  await page.clock.install({time:now});
  await page.clock.pauseAt(new Date(now.getTime()+500));
  const {rig,member} = await openHome(page);
  await page.clock.runFor(200);
  const variations = await page.request.get('/assets/pets/petelur/v1.2/manifest.json').then(r => r.json()).then(data => data.ambient.idle.variations.map(({clip}:{clip:string})=>clip) as string[]);
  expect(new Set(variations)).toEqual(new Set(['look-around','idle-scratch','wing-flap','idle-peck','preening','idle-feather-settle','small-step','tail-sway','wing-stretch']));
  for (const clip of variations) {
    await expect(rig).toHaveAttribute('data-pet-clip','idle');
    await page.clock.runFor(5000);
    await expect(rig).toHaveAttribute('data-pet-clip',clip);
    await page.clock.runFor(5000);
  }
  await expect(rig).toHaveAttribute('data-pet-clip','idle');
  expect(await page.locator('html').getAttribute('data-pet-voice')).toBeNull();
  expect(member.careRecords).toHaveLength(0);
  expect(member.totalPoints).toBe(0);

  const head=rig.locator('[data-rig-layer="head"]');
  await page.evaluate(() => {
    Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const paused = await head.getAttribute('transform');
  await expect(rig).toHaveAttribute('data-pet-motion','paused');
  await page.clock.runFor(20000);
  await expect(head).toHaveAttribute('transform',paused!);
  await page.evaluate(() => {
    Reflect.deleteProperty(document,'visibilityState');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(400);
  await expect(rig).toHaveAttribute('data-pet-clip','idle');
  await expect(head).not.toHaveAttribute('transform',paused!);

  await page.getByRole('button',{name:'Pilih Pet',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:/Ayam kedua/}).click();
  await expect(page.getByRole('heading',{name:'Ayam kedua',exact:true})).toBeVisible();
  await expect(rig).toHaveCount(1);
  await expect(rig).toHaveAttribute('data-pet-clip','idle');
});

for (const [width,height] of [[320,568],[341,760],[360,800],[390,844],[430,932],[768,1024],[1366,768],[1440,900]]) {
  test(`production hen fits the habitat at ${width}×${height}`, async ({page}) => {
    await page.setViewportSize({width,height});
    const {rig}=await openHome(page);
    const [drawing,habitat]=await Promise.all([rig.boundingBox(),page.locator('.gh-habitat').boundingBox()]);
    expect(drawing).not.toBeNull();
    expect(habitat).not.toBeNull();
    expect(drawing!.height).toBeGreaterThanOrEqual(211);
    expect(drawing!.x).toBeGreaterThanOrEqual(habitat!.x);
    expect(drawing!.x+drawing!.width).toBeLessThanOrEqual(habitat!.x+habitat!.width+.2);
    expect(drawing!.y+drawing!.height).toBeLessThanOrEqual(habitat!.y+habitat!.height+.2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  });
}
