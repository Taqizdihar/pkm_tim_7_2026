import {expect, test, type Locator, type Page} from '@playwright/test';
import {fixtureCatalog, fixturePet, memberFixture} from './memberFixture.ts';

test.use({viewport: {width: 390, height: 844}, reducedMotion: 'no-preference'});

const slugs = ['sorgum', 'kangkung', 'sawi', 'selada', 'melon', 'semangka', 'cabai'] as const;
type Plant = typeof slugs[number];
type State = 'normal' | 'wilted';
const notice = (dialog: Locator) => dialog.getByRole('button', {name: 'Catat kegiatan baru', exact: true});
const svg = (slug: Plant) => `svg[data-pet-species="${slug}"]`;
const directory = (slug: Plant) => slug === 'sorgum' || slug === 'kangkung' ? 'v1.1' : 'v1';
const fallback = {
  sorgum: '/assets/generated/sorgum-wilted.webp', kangkung: '/assets/pets/kangkung/v1.1/wilted.webp',
  sawi: '/assets/pets/sawi/v1/wilted.webp', selada: '/assets/pets/selada/v1/wilted.webp', melon: '/assets/pets/melon/v1/wilted.webp',
  semangka: '/assets/pets/semangka/v1/wilted.webp', cabai: '/assets/pets/cabai/v1/wilted.webp',
};

function plant(slug: Plant, state: State, id = '7', extra: Record<string, unknown> = {}) {
  const pet = fixturePet(id, slug, {visualState: state, ...extra});
  pet.species.careActions[2] = {...pet.species.careActions[2], code: 'cek_cahaya', label: 'Cek cahaya'};
  if (slug === 'sorgum') Object.assign(pet.species.images, {wilted: fallback.sorgum});
  return pet;
}

async function setup(page: Page, slug: Plant, state: State, extra?: Record<string, unknown>) {
  const {states} = await memberFixture(page);
  const member = states.a;
  const pet = plant(slug, state, '7', extra);
  const species = [...fixtureCatalog.species.filter(entry => entry.slug !== slug), {
    slug, name: pet.species.name, categoryId: '1', shortNote: '',
    media: Object.entries(pet.species.images).map(([stateKey, storagePath]) => ({stateKey, storagePath})), careActions: [],
  }];
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {data: {...fixtureCatalog, species}}}));
  member.cultivations.push(pet);
  member.selectedCultivations.tunas = pet.id;
  return {member, pet};
}

async function freeze(page: Page) {
  const time = Date.now();
  await page.clock.install({time});
  await page.clock.pauseAt(time + 1000);
}

async function wiltAmount(visual: Locator) {
  return visual.locator('[data-rig-layer$="-wilted"]').evaluateAll(overlays => {
    const opacity = overlays.map(node => Number(node.getAttribute('opacity') ?? 1));
    return opacity.length ? opacity.reduce((total, value) => total + value, 0) / opacity.length : -1;
  });
}

async function openCare(page: Page, slug: Plant) {
  await page.goto('/?screen=beranda', {waitUntil: 'domcontentloaded'});
  await page.getByRole('button', {name: 'Rawat', exact: true}).click();
  const dialog = page.getByRole('dialog');
  const visual = dialog.locator(svg(slug));
  await expect(visual).toHaveAttribute('data-pet-motion', 'playing', {timeout: 12_000});
  return {dialog, visual};
}

for (const slug of slugs) {
  for (const [before, after, expected] of [
    ['wilted', 'normal', 'water-recover'], ['wilted', 'wilted', 'water-wilted'], ['normal', 'normal', 'water'],
  ] as const) {
    test(`${slug} watering keeps ${before} until confirmation and resolves to ${after}`, async ({page}) => {
      await freeze(page);
      const {member, pet} = await setup(page, slug, before);
      let release: () => void;
      const pending = new Promise<void>(resolve => {release = resolve;});
      await page.route('**/api/v1/member/cultivations/7/care-actions', async route => {
        await pending;
        pet.visualState = after;
        await route.fallback();
      });
      await page.addInitScript(() => {
        const Original = window.AudioContext;
        Object.assign(window, {plantAudioContexts: 0});
        if (Original) window.AudioContext = class extends Original {
          constructor() {
            super();
            (window as unknown as {plantAudioContexts: number}).plantAudioContexts++;
          }
        };
      });
      const {dialog, visual} = await openCare(page, slug);
      const record = dialog.getByRole('button', {name: /^Sudah siram/i});
      const initialClip = before === 'wilted' ? 'needs-care' : 'idle';
      await expect(visual).toHaveAttribute('data-pet-clip', initialClip);
      expect(await wiltAmount(visual)).toBeCloseTo(before === 'wilted' ? 1 : 0, 2);
      await record.click();
      await expect(record).toBeDisabled();
      expect(member.careRecords).toHaveLength(0);
      expect(await wiltAmount(visual)).toBeCloseTo(before === 'wilted' ? 1 : 0, 2);
      release!();
      await expect(visual).toHaveAttribute('data-pet-clip', expected);
      expect(await wiltAmount(visual)).toBeCloseTo(before === 'wilted' ? 1 : 0, 2);
      await page.clock.runFor(416);
      expect(await wiltAmount(visual)).toBeCloseTo(before === 'wilted' ? 1 : 0, 2);
      if (expected === 'water-recover') {
        await page.clock.runFor(2208);
        const recovering = await wiltAmount(visual);
        expect(recovering).toBeGreaterThan(0);
        expect(recovering).toBeLessThan(1);
      }
      await page.clock.runFor(4512);
      await expect(visual).toHaveAttribute('data-pet-clip', after === 'wilted' ? 'needs-care' : 'idle');
      expect(await wiltAmount(visual)).toBeCloseTo(after === 'wilted' ? 1 : 0, 2);
      expect(member.careRecords).toHaveLength(1);
      expect(pet.visualState).toBe(after);
      expect(await page.evaluate(() => (window as unknown as {plantAudioContexts: number}).plantAudioContexts)).toBe(0);
    });
  }

  test(`${slug} remains wilted during loading and texture failure`, async ({page}) => {
    await setup(page, slug, 'wilted');
    let allow: () => void;
    const waiting = new Promise<void>(resolve => {allow = resolve;});
    await page.route(`**/assets/pets/${slug}/${directory(slug)}/manifest.json`, async route => {
      await waiting;
      await route.continue();
    });
    await page.route(`**/assets/pets/${slug}/${directory(slug)}/layers/*.webp`, route => route.fulfill({status: 404}));
    await page.goto('/?screen=beranda');
    const subject = page.locator('.gh-subject');
    await expect(subject.locator('[data-pet-visual]')).toHaveAttribute('data-pet-visual', 'loading');
    await expect(subject.locator('img')).toHaveAttribute('src', fallback[slug]);
    allow!();
    await expect(subject.locator('[data-pet-visual]')).toHaveAttribute('data-pet-visual', 'failed');
    await expect(subject.locator('img')).toHaveAttribute('src', fallback[slug]);
  });

  test(`${slug} preserves the wilted still when the active SVG loses a texture`, async ({page}) => {
    await setup(page, slug, 'wilted');
    await page.goto('/?screen=beranda');
    const subject = page.locator('.gh-subject');
    const scene = subject.locator(svg(slug));
    await expect(scene).toHaveAttribute('data-pet-motion', 'playing');
    await scene.locator('image').first().dispatchEvent('error');
    await expect(subject.locator('[data-pet-visual]')).toHaveAttribute('data-pet-visual', 'failed');
    await expect(subject.locator('img')).toHaveAttribute('src', fallback[slug]);
  });

  test(`${slug} reduced motion retains the wilted pose and then shows the authoritative recovery`, async ({page}) => {
    await page.emulateMedia({reducedMotion: 'reduce'});
    const {pet} = await setup(page, slug, 'wilted');
    await page.route('**/api/v1/member/cultivations/7/care-actions', route => {
      pet.visualState = 'normal';
      return route.fallback();
    });
    await page.goto('/?screen=beranda');
    const visual = page.locator('.gh-subject').locator(svg(slug));
    await expect(visual).toHaveAttribute('data-pet-motion', 'static', {timeout: 12_000});
    await expect(visual).toHaveAttribute('data-pet-clip', 'needs-care');
    expect(await wiltAmount(visual)).toBeCloseTo(1, 2);
    await page.getByRole('button', {name: 'Rawat', exact: true}).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', {name: /^Sudah siram/i}).click();
    const care = dialog.locator(svg(slug));
    await expect(care).toHaveAttribute('data-pet-clip', 'idle');
    await expect(care).toHaveAttribute('data-pet-motion', 'static');
    expect(await wiltAmount(care)).toBeCloseTo(0, 2);
  });
}

test('failed and already handled requests leave the wilted pose and recorded count intact', async ({page}) => {
  const {member} = await setup(page, 'sorgum', 'wilted');
  const ids: string[] = [];
  await page.route('**/api/v1/member/cultivations/7/care-actions', async route => {
    ids.push(route.request().postDataJSON().client_event_id);
    if (ids.length === 1) return route.fulfill({status: 503, json: {error: {message: 'Perawatan belum tercatat.'}}});
    if (ids.length === 2) return route.fallback();
    const careResult = {actionCode: 'siram', affectedPetCount: 0, updatedCultivationIds: [], alreadyCompleted: true};
    return route.fulfill({json: {data: {...member, careResult}}});
  });
  await freeze(page);
  const {dialog, visual} = await openCare(page, 'sorgum');
  const record = dialog.getByRole('button', {name: /^Sudah siram/i});
  await record.click();
  await expect(dialog.getByText('Perawatan belum tercatat.')).toBeVisible();
  await expect(visual).toHaveAttribute('data-pet-clip', 'needs-care');
  await record.click();
  await expect(visual).toHaveAttribute('data-pet-clip', 'water-wilted');
  await page.clock.runFor(4656);
  await notice(dialog).click();
  await record.click();
  await expect(notice(dialog)).toBeVisible();
  await expect(visual).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(ids[0]).toBe(ids[1]);
  expect(member.careRecords).toHaveLength(1);
});

for (const slug of ['kangkung', 'selada', 'melon', 'semangka', 'cabai'] as const) test(`${slug} confirmed fertilizer and light recover from wilted ambient motion and switching Pet drops the old scene`, async ({page}) => {
  test.setTimeout(60_000);
  await freeze(page);
  const {member, pet} = await setup(page, slug, 'wilted');
  member.cultivations.push(plant('sorgum', 'wilted', '8', {nickname: 'Sorgum tetangga'}));
  await page.route('**/api/v1/member/cultivations/7/care-actions', route => {
    pet.visualState = 'normal';
    return route.fallback();
  });
  for (const [label, expected] of [['beri pupuk', 'fertilize-recover'], ['cek cahaya', 'sunlight-recover']]) {
    pet.visualState = 'wilted';
    const {dialog, visual} = await openCare(page, slug);
    await page.clock.runFor(5136);
    await expect(visual).toHaveAttribute('data-pet-clip', 'wilted-breeze');
    await dialog.getByRole('button', {name: new RegExp(`^Sudah ${label}`, 'i')}).click();
    await expect(visual).toHaveAttribute('data-pet-clip', expected);
    expect(await wiltAmount(visual)).toBeCloseTo(1, 2);
    await page.clock.runFor(4000);
    await expect(visual).toHaveAttribute('data-pet-clip', 'idle');
    expect(await wiltAmount(visual)).toBeCloseTo(0, 2);
    await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();
  }
  await page.getByRole('button', {name: 'Pilih Pet', exact: true}).click();
  await page.getByRole('dialog').getByRole('button', {name: /Sorgum tetangga/}).click();
  await expect(page.locator(svg(slug))).toHaveCount(0);
  await expect(page.locator(svg('sorgum'))).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(member.careRecords).toHaveLength(2);
});

for (const slug of ['sawi', 'selada', 'melon', 'semangka', 'cabai'] as const) test(`${slug} Bulk Care and schedule completion use one affected group representative with its prior condition`, async ({page}) => {
  test.setTimeout(60_000);
  await freeze(page);
  const {pet, member} = await setup(page, slug, 'wilted', {nickname: 'Tanaman depan', petMode: 'group', quantity: 80});
  const other = plant(slug, 'wilted', '8', {nickname: 'Tanaman belakang'});
  member.cultivations.push(other);
  await page.route('**/api/v1/member/cultivations/bulk-care', route => {
    if (route.request().postDataJSON().cultivation_ids.includes('7')) pet.visualState = 'normal';
    return route.fallback();
  });
  await page.goto('/?screen=beranda');
  const bulk = page.getByRole('button', {name: 'Rawat Bersama', exact: true});
  const dialog = page.getByRole('dialog');
  for (const targets of [['Tanaman belakang'], ['Tanaman depan', 'Tanaman belakang']]) {
    await bulk.click();
    for (const name of targets) await dialog.locator('.pet-bulk-choice').filter({hasText: name}).getByRole('checkbox').check();
    await dialog.getByLabel(/Saya sudah melakukan siram/).check();
    await dialog.getByRole('button', {name: 'Catat siram bersama'}).click();
    const representation = dialog.locator(svg(slug));
    await expect(representation).toHaveCount(targets.length - 1);
    if (targets.length > 1) {
      await expect(representation).toHaveAttribute('data-pet-clip', 'water-recover');
      expect(await wiltAmount(representation)).toBeCloseTo(1, 2);
      await expect(dialog.getByRole('status')).toContainText('81 tanaman');
    }
    await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();
  }
  member.schedules.push({id: '19', cultivationId: '8', nickname: other.nickname, speciesName: other.species.name, quantity: 1,
    petStatus: 'active', ownershipConfirmed: true, actionLabel: 'Siram', slot: 'action1', time: '07:00', enabled: true});
  await page.route('**/api/v1/member/schedules/19/complete', route => {
    other.visualState = 'normal';
    return route.fallback();
  });
  await page.goto('/?screen=jadwal');
  await page.getByRole('button', {name: 'Sudah dirawat'}).click();
  const scheduled = dialog.locator(svg(slug));
  await expect(scheduled).toHaveAttribute('data-pet-clip', 'water-recover', {timeout: 12_000});
  expect(await wiltAmount(scheduled)).toBeCloseTo(1, 2);
});

test('Bulk Care from Pet Saya animates one selected botanical representative', async ({page}) => {
  await freeze(page);
  const {pet, member} = await setup(page, 'kangkung', 'wilted', {nickname: 'Rumpun depan', petMode: 'group', quantity: 80});
  const selected = plant('kangkung', 'wilted', '8', {nickname: 'Rumpun belakang', petMode: 'group', quantity: 12});
  member.cultivations.push(selected);
  await page.route('**/api/v1/member/cultivations/bulk-care', route => {
    expect(route.request().postDataJSON().cultivation_ids).toEqual([selected.id]);
    selected.visualState = 'normal';
    return route.fallback();
  });

  await page.goto('/?screen=pet_saya');
  await page.getByRole('button', {name: 'Rawat Bersama', exact: true}).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel(/Rumpun belakang/).check();
  await dialog.getByLabel(/Saya sudah melakukan siram/).check();
  await dialog.getByRole('button', {name: 'Catat siram bersama'}).click();

  const representation = dialog.locator(svg('kangkung'));
  await expect(representation).toHaveCount(1);
  await expect(representation).toHaveAttribute('data-pet-clip', 'water-recover');
  expect(await wiltAmount(representation)).toBeCloseTo(1, 2);
  await expect(dialog.getByText('Rumpun belakang', {exact: true})).toBeVisible();
  await expect(dialog.getByRole('status')).toContainText('12 tanaman');
  expect(pet.visualState).toBe('wilted');
});

for (const slug of ['kangkung', 'selada', 'melon', 'semangka', 'cabai'] as const) test(`${slug} incompatible replacement art remains static without downloading the old wilted package`, async ({page}) => {
  const {pet} = await setup(page, slug, 'wilted');
  pet.species.images.normal = '/assets/generated/sawi.webp';
  const assets: string[] = [];
  page.on('request', request => {if (request.url().includes(`/pets/${slug}/`)) assets.push(request.url());});
  await page.goto('/?screen=beranda');
  const subject = page.locator('.gh-subject');
  await expect(subject.locator('img')).toHaveAttribute('src', '/assets/generated/sawi.webp');
  await expect(subject.locator(svg(slug))).toHaveCount(0);
  expect(assets).toEqual([]);
});

for (const slug of ['kangkung', 'selada', 'melon', 'semangka', 'cabai'] as const) test(`${slug} invalid botanical manifest falls back to the correct wilted still`, async ({page}) => {
  await setup(page, slug, 'wilted');
  await page.route(`**/assets/pets/${slug}/${directory(slug)}/manifest.json`, route => route.fulfill({json: {schemaVersion: 2}}));
  await page.goto('/?screen=beranda');
  const subject = page.locator('.gh-subject');
  await expect(subject.locator('[data-pet-visual]')).toHaveAttribute('data-pet-visual', 'failed');
  await expect(subject.locator('img')).toHaveAttribute('src', fallback[slug]);
});

for (const slug of ['sawi', 'selada', 'melon', 'semangka', 'cabai'] as const) test(`${slug} automatic wind and keyboard petting on a group never submit care records`, async ({page}) => {
  await freeze(page);
  const nickname = `${slug.charAt(0).toUpperCase()}${slug.slice(1)} halaman`;
  const {member} = await setup(page, slug, 'wilted', {nickname, petMode: 'group', quantity: 90});
  await page.goto('/?screen=beranda');
  const habitat = page.locator('.gh-habitat');
  const visual = habitat.locator(svg(slug));
  await expect(visual).toHaveCount(1, {timeout: 12_000});
  await expect(visual).toHaveAttribute('data-pet-motion', 'playing');
  await page.clock.runFor(5136);
  await expect(visual).toHaveAttribute('data-pet-clip', 'wilted-breeze');
  const elus = habitat.getByRole('button', {name: `Elus ${nickname}`});
  await elus.focus();
  await page.keyboard.press('Enter');
  await expect(visual).toHaveAttribute('data-pet-clip', 'petting-wilted');
  await page.clock.runFor(2416);
  await expect(visual).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(member.careRecords).toHaveLength(0);
  expect(member.totalPoints).toBe(0);
  await page.getByRole('button', {name: `Lihat detail ${nickname}`, exact: true}).click();
  await expect(page.getByRole('dialog')).toContainText('Kelompok budidaya · 90 tanaman');
});
