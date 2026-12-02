import {readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test, type Locator, type Page} from '@playwright/test';
import type {PetAnimationManifest, Point} from '../../src/features/pets/animation/types.ts';
import {fixtureCatalog, fixturePet, memberFixture} from './memberFixture.ts';

test.use({reducedMotion: 'no-preference'});

const manifest: PetAnimationManifest = JSON.parse(readFileSync(
  new URL('../../public/assets/pets/nila/v1/manifest.json', import.meta.url), 'utf8'));
const landmarks: {mouthContact: Point; tailTip: Point} = JSON.parse(readFileSync(
  new URL('../../scripts/nila-v1-layers.json', import.meta.url), 'utf8'));
const preview = '/admin/pet-animation-preview?species=nila';
const source = '/assets/generated/nila.webp';
const replacement = '/assets/generated/ikan-mas.webp';
const fish = 'svg[data-pet-species="nila"]';
const version = '1.0.0';
const evidence = '.artifacts/pet-animation/nila-v1/parity';
const activeHabitat = (page: Page) => page.locator('.gh-subject').locator(fish);
const productionPreview = (page: Page) => page.locator('.admin-animation-canvas-production').locator(fish);

async function adminFixture(page: Page, image = source) {
  const nila = {
    id: '14', name: 'Nila', slug: 'nila', category_id: '2', status: 'published',
    sort_order: 0, actions: [], media: [{id: '32', state_key: 'normal', storage_path: image}],
  };
  const data: Record<string, unknown> = {
    'auth/me': {name: 'Admin pengujian', csrfToken: 'test-csrf'},
    species: [nila],
    'species/14': nila,
    categories: [{id: '2', name: 'Ikan', habitat_key: 'kolam'}],
    'care-actions': [],
  };
  await page.route('**/api/v1/admin/**', async route => {
    const resource = new URL(route.request().url()).pathname.split('/admin/')[1];
    if (route.request().method() !== 'GET' || !(resource in data)) {
      throw new Error(`Unexpected admin request: ${route.request().method()} ${resource}`);
    }
    await route.fulfill({json: {data: data[resource]}});
  });
}

async function nilaFixture(page: Page, extra: Record<string, unknown> = {}) {
  const nila = fixturePet('7', 'nila', extra);
  const catalog = {...fixtureCatalog, species: [...fixtureCatalog.species, {
    slug: 'nila', name: 'Nila', categoryId: '2', shortNote: '',
    media: [{stateKey: 'normal', storagePath: nila.species.images.normal}], careActions: [],
  }]};
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {success: true, data: catalog}}));
  const {states} = await memberFixture(page);
  states.a.activePetType = 'koki';
  states.a.cultivations.push(nila);
  states.a.selectedCultivations.koki = nila.id;
  return states.a;
}

async function freezeClock(page: Page) {
  const origin = Date.now();
  await page.clock.install({time: origin});
  await page.clock.pauseAt(origin + 1000);
}

async function seek(page: Page, time: number) {
  const timeline = page.getByRole('slider', {name: 'Posisi klip'});
  await timeline.evaluate((input: HTMLInputElement, ms) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(ms));
    input.dispatchEvent(new Event('input', {bubbles: true}));
  }, time);
  await expect(timeline).toHaveValue(String(time));
}

async function sample(visual: Locator) {
  return visual.evaluate(svg => ({
    clip: svg.getAttribute('data-pet-clip'),
    layers: [...svg.querySelectorAll('[data-rig-layer]')].map(layer => ({
      id: layer.getAttribute('data-rig-layer'),
      transform: layer.getAttribute('transform'),
      opacity: layer.getAttribute('opacity'),
      texture: layer.querySelector('image')?.getAttribute('href'),
      strips: [...layer.querySelectorAll('[data-rig-strip]')].map(strip => strip.getAttribute('transform')),
    })),
  }));
}

async function samplePlayback(page: Page, visual: Locator, steps: number[]) {
  await expect(visual).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
  await visual.scrollIntoViewIfNeeded();
  await expect(visual).toHaveAttribute('data-pet-motion', 'playing');
  const poses = [];
  for (const step of steps) {
    await page.clock.runFor(step);
    poses.push(await sample(visual));
  }
  return poses;
}

test('Nila V1.0 inspection shows all clips and displays its measured aquatic contact and motion guides', async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 390, height: 844});
  await adminFixture(page);
  await freezeClock(page);
  await page.goto(preview);
  const species = page.getByRole('combobox', {name: 'Jenis Pet'});
  await expect(species).toHaveValue('nila');
  await expect(species.locator('option')).toHaveText(['Ayam Petelur', 'Lele', 'Nila', 'Ikan Mas', 'Sorgum', 'Kangkung', 'Sawi', 'Selada', 'Melon', 'Semangka', 'Cabai']);
  await page.getByRole('button', {name: 'Inspeksi Animasi', exact: true}).click();
  const animated = page.getByRole('img', {name: 'Nila saat dianimasikan'});
  await expect(animated).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
  await expect(animated).toHaveAttribute('viewBox', `0 0 ${manifest.canvas.width} ${manifest.canvas.height}`);
  const versions = page.getByRole('combobox', {name: 'Versi', exact: true});
  await expect(versions.locator('option')).toHaveText(['V1.0']);
  const original = page.getByRole('img', {name: 'Ilustrasi asli Nila'});
  await expect(original).toHaveAttribute('src', source);
  await expect(original).toHaveAttribute('width', '512');
  await expect(original).toHaveAttribute('height', '256');
  await expect(page.getByRole('img', {name: 'Nila dalam pose netral'})).toHaveAttribute('data-pet-motion', 'static');

  const clips = page.getByRole('combobox', {name: 'Gerakan', exact: true});
  expect((await clips.locator('option').evaluateAll(options =>
    options.map(option => (option as HTMLOptionElement).value))).sort()).toEqual(Object.keys(manifest.clips).sort());
  await page.getByLabel('Tampilkan titik kontak').check();
  await page.getByLabel('Tampilkan lintasan gerak').check();
  await page.getByLabel('Tampilkan titik putar').check();
  await clips.selectOption('feed');
  await expect(animated.locator('[data-moving-chain]')).toHaveCount(1);
  await expect(animated.locator('polyline title').filter({hasText: 'Batas kanvas kolam'})).toHaveCount(1);
  await expect(animated.locator('polyline title').filter({hasText: 'Lintasan ekor'})).toHaveCount(1);
  await expect(animated.locator('polyline title').filter({hasText: 'Lintasan renang'})).toHaveCount(1);
  await expect(animated.locator('text').filter({hasText: 'Pijakan dekat'})).toHaveCount(0);
  const firstBite = manifest.clips.feed.cues!.find(cue => cue.id === 'lele-feed-bite')!;
  await seek(page, firstBite.at);
  const actual = await animated.evaluate((svg, mouth) => {
    const head = svg.querySelector<SVGGElement>('[data-rig-layer="head"]')!;
    const guide = [...svg.querySelectorAll<SVGGElement>('[data-moving-guide]')]
      .find(node => node.textContent === 'Mulut')!;
    const pellet = [...svg.querySelectorAll<SVGGElement>('.layered-pet__guides g')]
      .find(node => node.textContent === 'Pakan 1')!;
    function point(element: SVGGElement, [x, y]: Point) {
      const transformed = new DOMPoint(x, y).matrixTransform(element.transform.baseVal.getItem(0).matrix);
      return [transformed.x, transformed.y];
    }
    return {guide: point(guide, [0, 0]), mouth: point(head, mouth), pellet: point(pellet, [0, 0]),
      leleMouth: point(head, [59, 98])};
  }, landmarks.mouthContact);
  for (const i of [0, 1]) {
    expect(actual.guide[i]).toBeCloseTo(actual.mouth[i], 1);
    expect(actual.pellet[i]).toBeCloseTo(actual.mouth[i], 1);
  }
  expect(Math.hypot(actual.mouth[0] - actual.leleMouth[0], actual.mouth[1] - actual.leleMouth[1])).toBeGreaterThan(10);
  await expect(animated.locator('[data-rig-layer="feed-pellet-a"]')).toHaveAttribute('opacity', '0');

  await clips.selectOption('turn-around');
  const turn = manifest.clips['turn-around'].tracks['orientation-root'].find(frame => frame.flipX)!;
  await seek(page, turn.at);
  const tail = await animated.evaluate((svg, tip) => {
    const layer = svg.querySelector<SVGGElement>('[data-rig-layer="tail-fin"]')!;
    const marker = [...svg.querySelectorAll<SVGGElement>('[data-moving-guide]')]
      .find(node => /ujung ekor/i.test(node.textContent ?? ''))!;
    const actualTip = new DOMPoint(...tip).matrixTransform(layer.transform.baseVal.getItem(0).matrix);
    const transform = marker.transform.baseVal.getItem(0).matrix;
    return {actual: [actualTip.x, actualTip.y], marker: [transform.e, transform.f]};
  }, landmarks.tailTip);
  expect(tail.marker[0]).toBeCloseTo(tail.actual[0], 1);
  expect(tail.marker[1]).toBeCloseTo(tail.actual[1], 1);
  await page.getByRole('combobox', {name: 'Kecepatan', exact: true}).selectOption('0.5');
  await page.getByRole('button', {name: 'Putar ulang'}).click();
  await animated.scrollIntoViewIfNeeded();
  await expect(animated).toHaveAttribute('data-pet-motion', 'playing');
  await page.clock.runFor(800);
  await page.getByRole('button', {name: 'Jeda', exact: true}).click();
  const paused = await sample(animated);
  await page.clock.runFor(500);
  expect(await sample(animated)).toEqual(paused);

  let releaseManifest!: () => void;
  const leleLoading = new Promise<void>(resolve => { releaseManifest = resolve; });
  await page.route('**/assets/pets/lele/v1/manifest.json', async route => {
    await leleLoading;
    await route.continue();
  });
  const request = page.waitForRequest('**/assets/pets/lele/v1/manifest.json');
  await species.selectOption('lele');
  await request;
  await species.selectOption('petelur');
  releaseManifest();
  await expect(page.getByRole('img', {name: 'Ayam Petelur saat dianimasikan'})).toHaveAttribute('data-pet-version', '1.2.0');
  await expect(page.getByRole('img', {name: 'Lele saat dianimasikan'})).toHaveCount(0);
  await expect(versions.locator('option')).toHaveText(['V1.2', 'V1.1', 'V1']);
  await species.selectOption('nila');
  await expect(animated).toHaveAttribute('data-pet-species', 'nila');
  await expect(clips).toHaveValue('idle');
  await expect(page.getByLabel('Tampilkan lintasan gerak')).not.toBeChecked();
});

test('Nila production preview matches member habitat, focused detail and confirmed feed at controlled times', async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 390, height: 844});
  await adminFixture(page);
  const member = await nilaFixture(page);
  await freezeClock(page);
  await mkdir(evidence, {recursive: true});
  const ambientSteps = [16, 512, 2016, 2400, 160, 800, 2016, 2560];
  const feedSteps = [16, 512, 816, 256, 704, 736, 1152];

  await page.goto(preview);
  const admin = productionPreview(page);
  const adminAmbient = await samplePlayback(page, admin, ambientSteps);
  expect(adminAmbient.map(pose => pose.clip)).toEqual([
    'idle', 'idle', 'idle', 'idle', 'swim-up', 'swim-up', 'swim-up', 'idle',
  ]);
  const body = adminAmbient.map(pose => pose.layers.find(layer => layer.id === 'body')!.strips);
  expect(body[0].length).toBeGreaterThan(3);
  expect(body[2]).not.toEqual(body[0]);
  await expect(page.getByRole('progressbar', {name: 'Waktu gerakan'})).toHaveAttribute('max', '5000');
  await admin.screenshot({path: `${evidence}/admin-habitat.png`});

  await page.goto(preview);
  await expect(admin).toHaveAttribute('data-pet-motion', 'playing');
  await page.getByLabel('Representasi').selectOption('group');
  await page.getByLabel('Ukuran adegan').selectOption('care');
  await expect(page.getByText('Kelompok · 12 ekor')).toBeVisible();
  await expect(admin).toHaveCount(1);
  await page.getByRole('button', {name: 'Beri makan', exact: true}).click();
  await expect(admin).toHaveAttribute('data-pet-clip', 'feed');
  const adminFeed = await samplePlayback(page, admin, feedSteps);
  expect(adminFeed[2].clip).toBe('feed');
  expect(adminFeed.at(-1)?.clip).toBe('idle');
  expect(member.careRecords).toHaveLength(0);
  await admin.screenshot({path: `${evidence}/admin-after-feed.png`});

  await page.goto('/?screen=beranda');
  const habitat = activeHabitat(page);
  const habitatAmbient = await samplePlayback(page, habitat, ambientSteps);
  expect(habitatAmbient).toEqual(adminAmbient);
  await habitat.screenshot({path: `${evidence}/member-habitat.png`});

  await page.getByRole('button', {name: 'Lihat detail Nila'}).click();
  const dialog = page.getByRole('dialog');
  const detailAmbient = await samplePlayback(page, dialog.locator(fish), ambientSteps);
  expect(detailAmbient).toEqual(adminAmbient);
  await dialog.locator(fish).screenshot({path: `${evidence}/member-detail.png`});
  await dialog.getByRole('button', {name: 'Rawat', exact: true}).click();
  const care = dialog.locator(fish);
  await expect(care).toHaveAttribute('data-pet-motion', 'playing');
  await dialog.getByRole('button', {name: /^Sudah beri makan/}).click();
  await expect(dialog.getByText('Beri makan berhasil dicatat.')).toBeVisible();
  await expect(care).toHaveAttribute('data-pet-clip', 'feed');
  const memberFeed = await samplePlayback(page, care, feedSteps);
  expect(memberFeed).toEqual(adminFeed);
  await care.screenshot({path: `${evidence}/member-after-feed.png`});
  expect(member.careRecords).toHaveLength(1);
  expect(member.careRecords[0].entries[0]).toMatchObject({cultivationId: '7', slot: 'action1'});
  await writeFile(`${evidence}/playback.json`, JSON.stringify({
    version, ambientSteps, feedSteps, adminAmbient, habitatAmbient, detailAmbient, adminFeed, memberFeed,
  }, null, 2));
});

test('the same opt-in Web Audio bite plays at the pellet contact in preview and member care', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await adminFixture(page);
  const member = await nilaFixture(page);
  member.profile.soundEnabled = true;
  await page.addInitScript(() => {
    const create = AudioContext.prototype.createOscillator;
    AudioContext.prototype.createOscillator = function () {
      const oscillator = create.call(this);
      const tune = oscillator.frequency.setValueAtTime.bind(oscillator.frequency);
      oscillator.frequency.setValueAtTime = (frequency, time) => {
        const root = document.documentElement;
        root.dataset.oscillatorFrequencies = [root.dataset.oscillatorFrequencies, frequency].filter(Boolean).join(',');
        return tune(frequency, time);
      };
      return oscillator;
    };
  });
  await freezeClock(page);
  const biteTime = manifest.clips.feed.cues!.find(cue => cue.id === 'lele-feed-bite')!.at;
  const recordedBites = async () => {
    const values = await page.locator('html').getAttribute('data-oscillator-frequencies');
    return values?.split(',').filter(value => value === '435') ?? [];
  };
  const checkContact = async (scene: Locator) => {
    await expect(scene).toHaveAttribute('data-pet-clip', 'feed');
    await scene.scrollIntoViewIfNeeded();
    await expect(scene).toHaveAttribute('data-pet-motion', 'playing');
    const pellet = scene.locator('[data-rig-layer="feed-pellet-a"]');
    await page.clock.runFor(biteTime - 32);
    await expect(pellet).not.toHaveAttribute('opacity', '0');
    expect(await recordedBites()).toHaveLength(0);
    await page.clock.runFor(96);
    await expect(pellet).toHaveAttribute('opacity', '0');
    await expect.poll(recordedBites).toEqual(['435']);
  };

  await page.goto(preview);
  await expect(productionPreview(page)).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
  await page.getByRole('checkbox', {name: 'Efek suara'}).check();
  await page.getByRole('button', {name: 'Beri makan', exact: true}).click();
  await checkContact(productionPreview(page));
  expect(member.careRecords).toHaveLength(0);

  await page.goto('/?screen=beranda');
  await page.getByRole('button', {name: 'Rawat', exact: true}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator(fish)).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
  await dialog.getByRole('button', {name: /^Sudah beri makan/}).click();
  await checkContact(dialog.locator(fish));
  expect(member.careRecords).toHaveLength(1);
  await mkdir(evidence, {recursive: true});
  await writeFile(`${evidence}/feed-audio.json`, JSON.stringify({
    cue: 'lele-feed-bite', firstBiteMs: biteTime, oscillatorHz: 435,
    preview: {bitesBeforeContact: 0, bitesAtContact: 1},
    memberCare: {bitesBeforeContact: 0, bitesAtContact: 1},
  }, null, 2));
});

test('member Nila pauses while hidden, stays still under reduced motion and pets without saving data', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await freezeClock(page);
  const member = await nilaFixture(page, {visualState: 'sick'});
  await page.goto('/?screen=beranda');
  const habitat = activeHabitat(page);
  await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care', {timeout: 12_000});
  await expect(habitat).toHaveAttribute('data-pet-motion', 'playing');
  await page.clock.runFor(4100);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {value: 'hidden', configurable: true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(habitat).toHaveAttribute('data-pet-motion', 'paused');
  const paused = await sample(habitat);
  await page.clock.runFor(3000);
  expect(await sample(habitat)).toEqual(paused);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(1056);
  await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care-hover');
  await page.clock.runFor(10_000);
  await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care-swim');
  const petting = page.getByRole('button', {name: 'Elus Nila'});
  await petting.focus();
  await page.keyboard.press('Enter');
  await expect(habitat).toHaveAttribute('data-pet-clip', 'petting');
  await page.clock.runFor(manifest.clips.petting.durationMs + 50);
  await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(member.careRecords).toHaveLength(0);
  expect(member.totalPoints).toBe(0);
  expect(member.schedules).toHaveLength(0);

  member.cultivations.find(({id}: {id: string}) => id === '7').visualState = 'resting';
  await page.reload();
  await expect(habitat).toHaveAttribute('data-pet-clip', 'rest');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await expect(habitat).toHaveAttribute('data-pet-motion', 'static');
  await expect(habitat).toHaveAttribute('data-pet-clip', 'neutral');
});

test('member Nila reacts to confirmed care only and retains the retry token after an error', async ({page}) => {
  const member = await nilaFixture(page, {visualState: 'sick'});
  await page.setViewportSize({width: 390, height: 844});
  await freezeClock(page);
  const ids: string[] = [];
  await page.route('**/api/v1/member/cultivations/7/care-actions', route => {
    ids.push(route.request().postDataJSON().client_event_id);
    return ids.length === 1 ? route.fulfill({status: 503, json: {error: {message: 'Penyimpanan belum berhasil.'}}})
      : route.fallback();
  });
  await page.goto('/?screen=beranda');
  await page.getByRole('button', {name: 'Rawat', exact: true}).click();
  const dialog = page.getByRole('dialog');
  const rig = dialog.locator(fish);
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care', {timeout: 12_000});
  const feed = dialog.getByRole('button', {name: /^Sudah beri makan/});
  await feed.click();
  await expect(dialog.getByRole('alert')).toHaveText('Penyimpanan belum berhasil.');
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(member.careRecords).toHaveLength(0);
  await feed.click();
  await expect(rig).toHaveAttribute('data-pet-clip', 'feed');
  expect(ids[0]).toBe(ids[1]);
  for (const [name, clip] of [['ganti air', 'water-change'], ['bersihkan kolam', 'clean']]) {
    await dialog.getByRole('button', {name: 'Catat kegiatan baru'}).click();
    await dialog.getByRole('button', {name: new RegExp(`^Sudah ${name}`)}).click();
    await expect(rig).toHaveAttribute('data-pet-clip', clip);
  }
  await page.clock.runFor(manifest.clips.clean.durationMs + 50);
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(member.careRecords).toHaveLength(3);
});

test('Nila group and schedule use one affected representative and leave thumbnails static', async ({page}) => {
  const member = await nilaFixture(page, {nickname: 'Nila kolam', petMode: 'group', quantity: 230});
  member.cultivations.push(fixturePet('8', 'nila', {nickname: 'Nila lain'}));
  member.schedules.push({id: '20', cultivationId: '7', nickname: 'Nila kolam', speciesName: 'Nila', quantity: 230,
    petStatus: 'active', ownershipConfirmed: true, actionLabel: 'Ganti air', slot: 'action2', time: '07:00', enabled: true});
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/?screen=beranda');
  const habitat = activeHabitat(page);
  await expect(habitat).toHaveCount(1, {timeout: 12_000});
  await page.getByRole('button', {name: 'Lihat detail Nila kolam', exact: true}).click();
  await expect(page.getByRole('dialog')).toContainText('Kelompok budidaya · 230 ekor');
  await page.keyboard.press('Escape');
  const bulk = page.getByRole('button', {name: 'Rawat Bersama', exact: true});
  const dialog = page.getByRole('dialog');
  async function recordBulk() {
    await dialog.getByLabel(/Saya sudah melakukan beri makan/).check();
    await dialog.getByRole('button', {name: 'Catat beri makan bersama'}).click();
  }
  await bulk.click();
  await dialog.locator('.pet-bulk-choice').filter({hasText: 'Nila lain'}).getByRole('checkbox').check();
  await recordBulk();
  await expect(dialog.getByRole('status')).toContainText('1 Pet, mewakili 1 ekor');
  await expect(dialog.locator(fish)).toHaveCount(0);
  await expect(habitat).not.toHaveAttribute('data-pet-clip', 'feed');
  await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();

  await bulk.click();
  await dialog.getByRole('button', {name: 'Pilih semua jenis ini'}).click();
  await recordBulk();
  await expect(dialog.getByRole('status')).toContainText('2 Pet, mewakili 231 ekor');
  await expect(dialog.locator(fish)).toHaveCount(1);
  await expect(dialog.locator(fish)).toHaveAttribute('data-pet-clip', 'feed');
  await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();
  await page.getByRole('button', {name: /Pet Saya/}).click();
  await expect(page.locator('.pet-card-grid img[src$="/nila.webp"]')).toHaveCount(2);
  await expect(page.locator(fish)).toHaveCount(0);

  await page.locator('.app-nav').getByRole('button', {name: 'Jadwal', exact: true}).click();
  await page.getByRole('button', {name: 'Sudah dirawat'}).click();
  await expect(dialog.locator(fish)).toHaveAttribute('data-pet-clip', 'water-change');
  expect(member.careRecords[0].entries[0]).toMatchObject({cultivationId: '7', scheduleId: '20'});
  await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();
  await page.reload();
  await expect(page.getByRole('article').getByRole('button', {name: 'Selesai', exact: true})).toBeDisabled();
  await expect(page.locator(fish)).toHaveCount(0);
  expect(member.careRecords).toHaveLength(3);
});

test('Nila catalog metadata links to the preview and detects incompatible replacement art', async ({page}) => {
  await adminFixture(page);
  await page.goto('/admin/pets');
  await page.getByRole('button', {name: 'Edit Nila'}).click();
  const metadata = page.getByRole('region', {name: 'Visual dan Animasi'});
  await expect(metadata.getByRole('img', {name: 'Ilustrasi asli Nila'})).toHaveAttribute('src', source);
  await expect(metadata.getByText('Animasi tersedia.', {exact: true})).toBeVisible();
  await expect(metadata.getByText('Layered 2D · Versi 1.0.0')).toBeVisible();
  await expect(metadata.getByText(/Berenang normal.*Bersihkan kolam/)).toBeVisible();
  await metadata.getByRole('link', {name: 'Buka pratinjau animasi'}).click();
  await expect(page).toHaveURL(/species=nila/);
  await expect(productionPreview(page)).toHaveAttribute('data-pet-version', version);

  await page.unroute('**/api/v1/admin/**');
  await adminFixture(page, replacement);
  await page.goto('/admin/pets');
  await page.getByRole('button', {name: 'Edit Nila'}).click();
  await expect(metadata.getByText('Aset animasi belum kompatibel. Menggunakan gambar statis.')).toBeVisible();
  await expect(metadata.getByText('Layered 2D · Versi 1.0.0')).toHaveCount(0);
  await expect(page.locator('.admin-media img')).toHaveAttribute('src', replacement);
});

test('Nila uses its catalog still image on load failure and when the member has incompatible artwork', async ({page}) => {
  await adminFixture(page);
  await page.route('**/assets/pets/nila/**/*.webp', route => route.abort());
  await page.goto(preview);
  await expect(page.getByRole('alert')).toContainText('Paket animasi gagal dimuat');
  await expect(page.getByRole('img', {name: 'Nila', exact: true})).toHaveAttribute('src', source);

  const original = fixturePet('7', 'nila').species;
  await nilaFixture(page, {species: {...original, images: {normal: replacement}}});
  const manifests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/assets/pets/nila/v1/manifest.json')) manifests.push(request.url());
  });
  await page.goto('/?screen=beranda');
  await expect(page.locator('.gh-subject').getByRole('img', {name: 'Nila', exact: true})).toHaveAttribute('src', replacement);
  await expect(activeHabitat(page)).toHaveCount(0);
  expect(manifests).toHaveLength(0);
});

for (const [width, height] of [[320, 568], [341, 760], [360, 800], [390, 844], [430, 932], [768, 1024], [1366, 768], [1440, 900]]) {
  test(`Nila habitat, care and administrator preview fit at ${width}×${height}`, async ({page}, testInfo) => {
    await page.setViewportSize({width, height});
    await adminFixture(page);
    await nilaFixture(page);
    await page.goto(preview);
    const admin = productionPreview(page);
    await expect(admin).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
    const preset = width <= 341 ? 'compact' : width < 768 ? 'home' : 'desktop';
    await page.getByRole('combobox', {name: 'Ukuran adegan'}).selectOption(preset);
    if (width === 320) {
      const state = page.getByRole('combobox', {name: 'Kondisi visual'});
      await state.selectOption('sick');
      await expect(admin).toHaveAttribute('data-pet-clip', 'needs-care');
      await state.selectOption('resting');
      await expect(admin).toHaveAttribute('data-pet-clip', 'rest');
      await page.getByRole('button', {name: 'Jeda', exact: true}).click();
      await expect(admin).toHaveAttribute('data-pet-motion', 'paused');
      await page.getByRole('button', {name: 'Lanjutkan', exact: true}).click();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const previewBounds = await admin.boundingBox();

    await page.goto('/?screen=beranda');
    const habitat = activeHabitat(page);
    await expect(habitat).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
    const drawing = (await habitat.boundingBox())!;
    const habitatBounds = (await page.locator('.gh-habitat').boundingBox())!;
    expect(drawing.x).toBeGreaterThanOrEqual(habitatBounds.x);
    expect(drawing.x + drawing.width).toBeLessThanOrEqual(habitatBounds.x + habitatBounds.width + .2);
    expect(drawing.y + drawing.height).toBeLessThanOrEqual(habitatBounds.y + habitatBounds.height + .2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    await page.getByRole('button', {name: 'Rawat', exact: true}).click();
    const dialog = page.getByRole('dialog');
    const care = dialog.locator(fish);
    await expect(care).toHaveAttribute('data-pet-version', version);
    await expect(dialog.getByRole('button', {name: /^Sudah beri makan/})).toBeVisible();
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    await testInfo.attach('dimensions', {contentType: 'application/json', body: JSON.stringify({
      viewport: [width, height], admin: previewBounds, habitat: drawing, care: await care.boundingBox(),
    })});
  });
}
