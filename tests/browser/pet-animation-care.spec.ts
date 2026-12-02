import {expect,test,type Page} from '@playwright/test';
import {fixtureCatalog,fixturePet,memberFixture} from './memberFixture';

const rig = 'svg[data-pet-clip]';
const home = '.gh-subject';
const texturePreflightTimeout = 12000;
const reviewPath = '.artifacts/pet-animation/petelur-v1.2/browser';
test.use({reducedMotion:'no-preference'});

async function setup(page:Page) {
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:fixtureCatalog}}));
  return memberFixture(page);
}

test('keyboard petting is decorative and confirmed individual care uses the semantic action', async ({page}) => {
  const fixture = await setup(page);
  const data = fixture.states.a;
  data.activePetType = 'kuning';
  const hen = data.cultivations[2];
  hen.visualState = 'sick';
  const [feed, drink, clean] = hen.species.careActions;
  feed.slot = 'action3';
  clean.slot = 'action1';
  feed.label = 'Isi pakan';

  let fail = true;
  const ids: string[] = [];
  await page.route('**/api/v1/member/cultivations/3/care-actions',async route => {
    const payload = route.request().postDataJSON();
    ids.push(payload.client_event_id);
    if (fail) {
      fail = false;
      return route.fulfill({status:503,json:{error:{message:'Penyimpanan belum berhasil.'}}});
    }
    return route.fallback();
  });

  await page.setViewportSize({width:390,height:844});
  await page.goto('/?screen=beranda');
  const habitatHen = page.locator(home).locator(rig);
  await expect(habitatHen).toHaveAttribute('data-pet-clip','needs-care',{timeout:texturePreflightTimeout});
  await page.screenshot({path:`${reviewPath}/member-needs-care-390x844.png`});
  const petting = page.getByRole('button',{name:/^Elus /});
  await petting.focus();
  await page.keyboard.press('Enter');
  await expect(habitatHen).toHaveAttribute('data-pet-clip','petting');
  await expect(petting).toBeDisabled();
  await page.screenshot({path:`${reviewPath}/member-petting-390x844.png`});
  await page.keyboard.press('Enter');
  expect(ids).toEqual([]);
  expect(data.totalCareCount).toBe(0);
  expect(data.totalPoints).toBe(0);

  await page.getByRole('button',{name:'Lihat detail Ayam petelur',exact:true}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator(rig)).toHaveAttribute('data-pet-clip','needs-care');
  await expect(dialog.getByRole('button',{name:'Jeda animasi',exact:true})).toBeVisible();
  await expect(habitatHen).toHaveAttribute('data-pet-motion','paused');
  await dialog.getByRole('button',{name:'Rawat',exact:true}).click();
  const reaction = dialog.locator(rig);
  const feedButton = dialog.getByRole('button',{name:/Sudah isi pakan/});
  await feedButton.click();
  await expect(dialog.getByRole('alert')).toHaveText('Penyimpanan belum berhasil.');
  await expect(reaction).toHaveAttribute('data-pet-clip','needs-care');
  await expect(dialog.getByText('Isi pakan berhasil dicatat.')).toHaveCount(0);
  expect(data.totalCareCount).toBe(0);
  await feedButton.click();
  await expect(reaction).toHaveAttribute('data-pet-clip','feed');
  await expect(dialog.getByText('Isi pakan berhasil dicatat.')).toBeVisible();
  expect(ids[0]).toBe(ids[1]);
  expect(data.careRecords).toHaveLength(1);
  expect(data.careRecords[0].entries[0].slot).toBe('action3');
  await expect(reaction).toHaveAttribute('data-pet-clip','needs-care');

  for (const [label,clip] of [[drink.label,'drink'],[clean.label,'clean']]) {
    await dialog.getByRole('button',{name:'Catat kegiatan baru'}).click();
    await dialog.getByRole('button',{name:new RegExp(`Sudah ${label.toLowerCase()}`)}).click();
    await expect(reaction).toHaveAttribute('data-pet-clip',clip);
  }
  expect(data.careRecords).toHaveLength(3);
  expect(data.careRecords.every((activity:any)=>activity.entries[0].cultivationId==='3')).toBe(true);
});

test('Bulk Care shows one representative only when the visible hen is affected', async ({page}) => {
  const fixture = await setup(page);
  const data = fixture.states.a;
  data.activePetType = 'kuning';
  Object.assign(data.cultivations[2],{petMode:'group',quantity:12,nickname:'Kandang belakang'});
  data.cultivations.push(fixturePet('8','petelur',{nickname:'Ayam terpisah'}));
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?screen=beranda');
  const habitatHen = page.locator(home).locator(rig);
  await expect(habitatHen).toHaveCount(1,{timeout:texturePreflightTimeout});
  await page.getByRole('button',{name:'Lihat detail Kandang belakang',exact:true}).click();
  await expect(page.getByRole('dialog')).toContainText('Kelompok budidaya · 12 ekor');
  await page.keyboard.press('Escape');

  const open = page.getByRole('button',{name:'Rawat Bersama',exact:true});
  const dialog = page.getByRole('dialog');
  const confirm = async () => {
    await dialog.getByLabel(/Saya sudah melakukan beri makan/).check();
    await dialog.getByRole('button',{name:'Catat beri makan bersama'}).click();
  };
  await open.click();
  await dialog.locator('.pet-bulk-choice').filter({hasText:'Ayam terpisah'}).getByRole('checkbox').check();
  await expect(dialog.locator(rig)).toHaveCount(0);
  await confirm();
  await expect(dialog.getByRole('status')).toContainText('1 Pet, mewakili 1 ekor');
  await expect(dialog.locator(rig)).toHaveCount(0);
  await expect(habitatHen).not.toHaveAttribute('data-pet-clip','feed');
  await dialog.getByRole('button',{name:'Selesai',exact:true}).click();

  await open.click();
  await dialog.getByRole('button',{name:'Pilih semua jenis ini'}).click();
  await confirm();
  await expect(dialog.getByRole('status')).toContainText('2 Pet, mewakili 13 ekor');
  await expect(dialog.locator(rig)).toHaveCount(1);
  await expect(dialog.locator(rig)).toHaveAttribute('data-pet-clip','feed');
  await expect(habitatHen).toHaveAttribute('data-pet-motion','paused');
  await page.screenshot({path:`${reviewPath}/member-bulk-390x844.png`});
  expect(data.totalCareCount).toBe(2);
  expect(data.careRecords[0].entries.map((entry:any)=>entry.cultivationId)).toEqual(['3','8']);

  await dialog.getByRole('button',{name:'Selesai',exact:true}).click();
  await page.getByRole('button',{name:/Pet Saya/}).click();
  await expect(page.locator('.pet-card-grid img')).toHaveCount(4);
  await expect(page.locator(rig)).toHaveCount(0);
});

test('schedule completion previews only the completed hen and hydration stays static', async ({page}) => {
  const fixture = await setup(page);
  const data = fixture.states.a;
  data.schedules.push({
    id:'1',cultivationId:'3',nickname:'Ayam petelur',speciesName:'Ayam petelur',quantity:1,
    petStatus:'active',ownershipConfirmed:true,actionLabel:'Beri minum',slot:'action2',time:'07:00',enabled:true,
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?screen=jadwal');
  await expect(page.locator(rig)).toHaveCount(0);
  await page.getByRole('button',{name:'Sudah dirawat'}).click();
  const dialog = page.getByRole('dialog',{name:'Perawatan jadwal tercatat'});
  await expect(dialog.locator(rig)).toHaveAttribute('data-pet-clip','drink');
  await expect(dialog).toContainText('Ayam petelur');
  await page.screenshot({path:`${reviewPath}/member-schedule-390x844.png`});
  await dialog.getByRole('button',{name:'Selesai',exact:true}).click();
  const completed = page.getByRole('article').getByRole('button',{name:'Selesai',exact:true});
  await expect(completed).toBeDisabled();
  expect(data.careRecords[0].entries[0]).toMatchObject({cultivationId:'3',scheduleId:'1'});
  await page.reload();
  await expect(completed).toBeDisabled();
  await expect(page.locator(rig)).toHaveCount(0);
  expect(data.totalCareCount).toBe(1);
});

test('mobile habitat moves continuously, rests, and shows contact in the real care dialog', async ({page}) => {
  const fixture = await setup(page);
  const data = fixture.states.a;
  data.activePetType = 'kuning';
  data.profile.soundEnabled = true;
  await page.addInitScript(() => {
    const createGain = AudioContext.prototype.createGain;
    AudioContext.prototype.createGain = function () {
      document.documentElement.dataset.audioActivated = 'true';
      return createGain.call(this);
    };
  });
  await page.setViewportSize({width:390,height:844});
  await page.clock.install();
  await page.goto('/?screen=beranda');
  const hen = page.locator(home).locator(rig);
  await expect(hen).toHaveAttribute('data-pet-motion','playing');
  const head = hen.locator('[data-rig-layer="head"]');
  const upright = await head.getAttribute('transform');
  await page.clock.runFor(880);
  await expect(head).not.toHaveAttribute('transform',upright!);
  await page.screenshot({path:`${reviewPath}/mobile-idle.png`});

  await hen.evaluate(svg => {
    const observer = new MutationObserver(() => {
      const clip = svg.getAttribute('data-pet-clip');
      if (!clip || clip === 'idle') return;
      svg.setAttribute('data-ambient-observed', clip);
      observer.disconnect();
    });
    observer.observe(svg, {attributes:true, attributeFilter:['data-pet-clip']});
  });
  await page.clock.runFor(25000);
  await expect(hen).toHaveAttribute('data-ambient-observed', /.+/);
  expect(await page.locator('html').getAttribute('data-audio-activated')).toBeNull();
  expect(data.careRecords).toHaveLength(0);

  data.cultivations[2].visualState = 'resting';
  await page.reload();
  await expect(hen).toHaveAttribute('data-pet-clip','rest');
  await page.clock.runFor(250);
  await page.screenshot({path:`${reviewPath}/mobile-settling.png`});
  await page.clock.runFor(1100);
  await page.screenshot({path:`${reviewPath}/mobile-rest.png`});

  await page.getByRole('button',{name:'Rawat',exact:true}).click();
  const dialog = page.getByRole('dialog');
  const scene = dialog.locator(rig);
  await expect(dialog.getByRole('button',{name:'Jeda animasi',exact:true})).toHaveCount(0);
  for (const [label, clip, point] of [['beri makan', 'feed', [728, 627]], ['beri minum', 'drink', [736, 611]]] as const) {
    await dialog.getByRole('button',{name:`Sudah ${label}`}).click();
    await expect(scene).toHaveAttribute('data-pet-clip',clip);
    await expect(scene).toHaveAttribute('data-pet-motion','playing');
    await scene.evaluate((svg, [targetX, targetY]) => new Promise<void>((resolve, reject) => {
      const head = svg.querySelector<SVGGElement>('[data-rig-layer="head"]')!;
      const start = performance.now();
      const frame = (now: number) => {
        const matrix = head.transform.baseVal.getItem(0).matrix;
        const beak = new DOMPoint(613, 105).matrixTransform(matrix);
        if (Math.hypot(beak.x - targetX, beak.y - targetY) < 12) {
          Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});
          document.dispatchEvent(new Event('visibilitychange'));
          resolve();
        } else if (now - start > 2600) reject(new Error('Beak did not reach the vessel'));
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    }), point);
    await expect(scene).toHaveAttribute('data-pet-motion','paused');
    await page.screenshot({path:`${reviewPath}/mobile-${clip}-contact.png`});
    await page.evaluate(() => {
      Reflect.deleteProperty(document,'visibilityState');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await dialog.getByRole('button',{name:'Catat kegiatan baru'}).click();
  }
  expect(data.careRecords).toHaveLength(2);
});

for (const [width,height] of [[320,568],[360,800],[390,844],[430,932],[768,1024],[1366,768],[1440,900]]) {
  test(`individual care keeps the hen and controls in view at ${width}×${height}`, async ({page}) => {
    const fixture = await setup(page);
    fixture.states.a.activePetType = 'kuning';
    await page.setViewportSize({width,height});
    await page.goto('/?screen=beranda');
    await page.getByRole('button',{name:'Rawat',exact:true}).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator(rig)).toBeVisible();
    await expect(dialog.getByRole('button',{name:/Sudah beri makan/})).toBeVisible();
    expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    await dialog.getByRole('button',{name:/Sudah beri makan/}).click();
    await expect(dialog.locator(rig)).toHaveAttribute('data-pet-clip','feed');
    await expect(dialog.getByRole('status')).toContainText('Beri makan berhasil dicatat.');
    await page.screenshot({path:`${reviewPath}/member-care-${width}x${height}.png`});
  });
}
