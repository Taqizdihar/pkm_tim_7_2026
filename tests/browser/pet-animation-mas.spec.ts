import {readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test, type Locator, type Page} from '@playwright/test';
import type {PetAnimationManifest, Point} from '../../src/features/pets/animation/types.ts';
import {fixtureCatalog, fixturePet, memberFixture} from './memberFixture.ts';

test.use({reducedMotion: 'no-preference'});

const manifest: PetAnimationManifest = JSON.parse(readFileSync(
  new URL('../../public/assets/pets/mas/v1/manifest.json', import.meta.url), 'utf8'));
const geometry: {mouthContact: Point; tailTip: Point; pivots: Record<string, Point>} = JSON.parse(readFileSync(
  new URL('../../scripts/mas-v1-layers.json', import.meta.url), 'utf8'));
const source = '/assets/generated/ikan-mas.webp';
const replacement = '/assets/generated/nila.webp';
const preview = '/admin/pet-animation-preview?species=mas';
const fish = 'svg[data-pet-species="mas"]';
const version = '1.0.0';
const evidence = '.artifacts/pet-animation/mas-v1/parity';
const home = (page: Page) => page.locator('.gh-subject').locator(fish);
const simulation = (page: Page) => page.locator('.admin-animation-canvas-production').locator(fish);
const careButton = (dialog: Locator, action: string) => dialog.getByRole('button', {name: new RegExp(`^Sudah ${action}`)});

async function adminFixture(page: Page, image = source) {
  const mas = {
    id: '15', name: 'Ikan Mas', slug: 'mas', category_id: '2', status: 'published',
    sort_order: 0, actions: [], media: [{id: '33', state_key: 'normal', storage_path: image}],
  };
  const data: Record<string, unknown> = {
    'auth/me': {name: 'Admin pengujian', csrfToken: 'test-csrf'},
    species: [mas],
    'species/15': mas,
    categories: [{id: '2', name: 'Ikan', habitat_key: 'kolam'}],
    'care-actions': [],
  };
  await page.route('**/api/v1/admin/**', route => {
    const resource = new URL(route.request().url()).pathname.split('/admin/')[1];
    if (route.request().method() !== 'GET' || !(resource in data)) {
      throw new Error(`Unexpected admin request: ${route.request().method()} ${resource}`);
    }
    return route.fulfill({json: {data: data[resource]}});
  });
}

async function masFixture(page: Page, extra: Record<string, unknown> = {}) {
  const mas = fixturePet('7', 'mas', extra);
  const catalog = {...fixtureCatalog, species: [...fixtureCatalog.species, {
    slug: 'mas', name: 'Ikan Mas', categoryId: '2', shortNote: '',
    media: [{stateKey: 'normal', storagePath: mas.species.images.normal}], careActions: [],
  }]};
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {success: true, data: catalog}}));
  const {states} = await memberFixture(page);
  states.a.activePetType = 'koki';
  states.a.cultivations.push(mas);
  states.a.selectedCultivations.koki = mas.id;
  return states.a;
}

async function freezeClock(page: Page) {
  const origin = Date.now();
  await page.clock.install({time: origin});
  await page.clock.pauseAt(origin + 1000);
}

async function seek(page: Page, ms: number) {
  const timeline = page.getByRole('slider', {name: 'Posisi klip'});
  await timeline.evaluate((input: HTMLInputElement, time) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, String(time));
    input.dispatchEvent(new Event('input', {bubbles: true}));
  }, ms);
  await expect(timeline).toHaveValue(String(ms));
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

test('the fourth species uses carp artwork, all 18 clips and measured aquatic guides in inspection', async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 390, height: 844});
  await adminFixture(page);
  await freezeClock(page);
  await page.goto(preview);
  const species = page.getByRole('combobox', {name: 'Jenis Pet'});
  await expect(species).toHaveValue('mas');
  await expect(species.locator('option')).toHaveText(['Ayam Petelur', 'Lele', 'Nila', 'Ikan Mas', 'Sorgum', 'Kangkung', 'Sawi', 'Selada', 'Melon', 'Semangka', 'Cabai']);
  await page.getByRole('button', {name: 'Inspeksi Animasi', exact: true}).click();
  const animated = page.getByRole('img', {name: 'Ikan Mas saat dianimasikan'});
  await expect(animated).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
  await expect(animated).toHaveAttribute('viewBox', `0 0 ${manifest.canvas.width} ${manifest.canvas.height}`);
  const versions = page.getByRole('combobox', {name: 'Versi', exact: true});
  await expect(versions.locator('option')).toHaveText(['V1.0']);
  const original = page.getByRole('img', {name: 'Ilustrasi asli Ikan Mas'});
  await expect(original).toHaveAttribute('src', source);
  await expect(original).toHaveAttribute('width', '512');
  await expect(original).toHaveAttribute('height', '256');
  await expect(page.getByRole('img', {name: 'Ikan Mas dalam pose netral'})).toHaveAttribute('data-pet-motion', 'static');

  const clips = page.getByRole('combobox', {name: 'Gerakan', exact: true});
  const available = await clips.locator('option').evaluateAll(options => options.map(option => (option as HTMLOptionElement).value));
  expect(available).toHaveLength(18);
  expect(available.sort()).toEqual(Object.keys(manifest.clips).sort());
  await page.getByLabel('Tampilkan titik kontak').check();
  await page.getByLabel('Tampilkan lintasan gerak').check();
  await page.getByLabel('Tampilkan titik putar').check();
  await clips.selectOption('feed');
  await expect(animated.locator('[data-moving-chain]')).toHaveCount(1);
  for (const label of ['Batas kanvas kolam', 'Lintasan ekor', 'Lintasan renang']) {
    await expect(animated.locator('polyline title').filter({hasText: label})).toHaveCount(1);
  }
  await expect(animated.locator('text').filter({hasText: /Pijakan|Paruh/})).toHaveCount(0);
  const bite = manifest.clips.feed.cues!.find(cue => cue.id === 'lele-feed-bite')!;
  await seek(page, bite.at);
  const actual = await animated.evaluate((svg, anatomy) => {
    const byLayer = (id: string) => svg.querySelector<SVGGElement>(`[data-rig-layer="${id}"]`)!;
    const group = (selector: string, label: string) => [...svg.querySelectorAll<SVGGElement>(selector)]
      .find(node => node.textContent === label)!;
    function point(element: SVGGElement, [x, y]: Point) {
      const world = new DOMPoint(x, y).matrixTransform(element.transform.baseVal.getItem(0).matrix);
      return [world.x, world.y];
    }
    const landmarks: [string, string, Point][] = [
      ['Mulut', 'head', anatomy.mouthContact], ['Ujung ekor', 'tail-fin', anatomy.tailTip],
      ['Pangkal ekor', 'tail-fin', anatomy.pivots['tail-fin']],
      ['Sirip dada', 'pectoral-near', anatomy.pivots['pectoral-near']],
      ['Sirip perut', 'pelvic-near', anatomy.pivots['pelvic-near']],
    ];
    return {
      landmarks: landmarks.map(([label, layer, local]) => ({label, actual: point(byLayer(layer), local),
        guide: point(group('[data-moving-guide]', label), [0, 0])})),
      target: point(group('.layered-pet__guides g', 'Pakan 1'), [0, 0]),
    };
  }, geometry);
  for (const {actual: point, guide} of actual.landmarks) {
    expect(guide[0]).toBeCloseTo(point[0], 1);
    expect(guide[1]).toBeCloseTo(point[1], 1);
  }
  expect(actual.target[0]).toBeCloseTo(actual.landmarks[0].actual[0], 1);
  expect(actual.target[1]).toBeCloseTo(actual.landmarks[0].actual[1], 1);
  await expect(animated.locator('[data-rig-layer="feed-pellet-a"]')).toHaveAttribute('opacity', '0');

  let releaseManifest!: () => void;
  const loading = new Promise<void>(resolve => { releaseManifest = resolve; });
  await page.route('**/assets/pets/nila/v1/manifest.json', async route => {
    await loading;
    await route.continue();
  });
  const pending = page.waitForRequest('**/assets/pets/nila/v1/manifest.json');
  await species.selectOption('nila');
  await pending;
  await species.selectOption('lele');
  releaseManifest();
  await expect(page.getByRole('img', {name: 'Lele saat dianimasikan'})).toHaveAttribute('data-pet-species', 'lele');
  await expect(page.getByRole('img', {name: 'Nila saat dianimasikan'})).toHaveCount(0);
  await species.selectOption('petelur');
  await expect(page.getByRole('img', {name: 'Ayam Petelur saat dianimasikan'})).toHaveAttribute('data-pet-version', '1.2.0');
  await expect(versions.locator('option')).toHaveText(['V1.2', 'V1.1', 'V1']);
  await species.selectOption('mas');
  await expect(animated).toHaveAttribute('data-pet-species', 'mas');
  await expect(clips).toHaveValue('idle');
  await expect(page.getByLabel('Tampilkan lintasan gerak')).not.toBeChecked();
});

test('admin and member render the same ambient turn, forage, and confirmed feeding poses', async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 390, height: 844});
  await adminFixture(page);
  const member = await masFixture(page);
  await freezeClock(page);
  await mkdir(evidence, {recursive: true});
  const ambientSteps = [16, 512, 4704, 31040, 1408, 49008, 1808, 2112];
  const feedSteps = [16, 512, 816, 256, 704, 736, 1152];

  await page.goto(preview);
  const admin = simulation(page);
  const adminAmbient = await samplePlayback(page, admin, ambientSteps);
  expect(adminAmbient.map(pose => pose.clip)).toEqual([
    'idle', 'idle', 'swim-up', 'turn-around', 'turn-around', 'bottom-forage', 'bottom-forage', 'idle',
  ]);
  const body = adminAmbient.map(pose => pose.layers.find(layer => layer.id === 'body')!.strips);
  expect(body[0].length).toBeGreaterThan(3);
  expect(body[2]).not.toEqual(body[0]);
  const turn = adminAmbient[4].layers.find(layer => layer.id === 'tail-fin')!.transform;
  expect(turn).not.toEqual(adminAmbient[0].layers.find(layer => layer.id === 'tail-fin')!.transform);
  const barbel = adminAmbient.map(pose => pose.layers.find(layer => layer.id === 'barbel-near')!.transform);
  expect(barbel[6]).not.toEqual(barbel[5]);
  await expect(page.getByRole('progressbar', {name: 'Waktu gerakan'})).toHaveAttribute('max', '5000');
  await admin.screenshot({path: `${evidence}/admin-habitat.png`});

  await page.goto(preview);
  await expect(admin).toHaveAttribute('data-pet-motion', 'playing');
  await page.getByLabel('Representasi').selectOption('group');
  await page.getByLabel('Ukuran adegan').selectOption('care');
  await expect(page.getByText('Kelompok · 12 ekor')).toBeVisible();
  await expect(admin).toHaveCount(1);
  await page.getByRole('button', {name: 'Beri makan', exact: true}).click();
  const adminFeed = await samplePlayback(page, admin, feedSteps);
  expect(adminFeed[2].clip).toBe('feed');
  expect(adminFeed.at(-1)?.clip).toBe('idle');
  expect(member.careRecords).toHaveLength(0);
  await admin.screenshot({path: `${evidence}/admin-after-feed.png`});

  await page.goto('/?screen=beranda');
  const habitat = home(page);
  const habitatAmbient = await samplePlayback(page, habitat, ambientSteps);
  expect(habitatAmbient).toEqual(adminAmbient);
  await habitat.screenshot({path: `${evidence}/member-habitat.png`});

  await page.getByRole('button', {name: 'Lihat detail Ikan Mas'}).click();
  const dialog = page.getByRole('dialog');
  const detailAmbient = await samplePlayback(page, dialog.locator(fish), ambientSteps);
  expect(detailAmbient).toEqual(adminAmbient);
  await dialog.locator(fish).screenshot({path: `${evidence}/member-detail.png`});
  await dialog.getByRole('button', {name: 'Rawat', exact: true}).click();
  const care = dialog.locator(fish);
  await expect(care).toHaveAttribute('data-pet-motion', 'playing');
  await careButton(dialog, 'beri makan').click();
  await expect(dialog.getByText('Beri makan berhasil dicatat.')).toBeVisible();
  const memberFeed = await samplePlayback(page, care, feedSteps);
  expect(memberFeed).toEqual(adminFeed);
  await care.screenshot({path: `${evidence}/member-after-feed.png`});
  expect(member.careRecords).toHaveLength(1);
  expect(member.careRecords[0].entries[0]).toMatchObject({cultivationId: '7', speciesSlug: 'mas', slot: 'action1'});
  await writeFile(`${evidence}/playback.json`, JSON.stringify({
    version, ambientSteps, feedSteps, adminAmbient, habitatAmbient, detailAmbient, adminFeed, memberFeed,
  }, null, 2));
});

test('the same aquatic bite oscillator sounds at the first actual pellet contact in both views', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await adminFixture(page);
  const member = await masFixture(page);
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
  const cue = manifest.clips.feed.cues!.find(sound => sound.id === 'lele-feed-bite')!;
  const bites = async () => (await page.locator('html').getAttribute('data-oscillator-frequencies'))
    ?.split(',').filter(value => value === '435') ?? [];
  const checkContact = async (scene: Locator) => {
    await expect(scene).toHaveAttribute('data-pet-clip', 'feed');
    await scene.scrollIntoViewIfNeeded();
    await expect(scene).toHaveAttribute('data-pet-motion', 'playing');
    const pellet = scene.locator('[data-rig-layer="feed-pellet-a"]');
    await page.clock.runFor(cue.at - 32);
    await expect(pellet).not.toHaveAttribute('opacity', '0');
    expect(await bites()).toHaveLength(0);
    await page.clock.runFor(96);
    await expect(pellet).toHaveAttribute('opacity', '0');
    await expect.poll(bites).toEqual(['435']);
  };

  await page.goto(preview);
  await expect(simulation(page)).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
  await page.getByRole('checkbox', {name: 'Efek suara'}).check();
  await page.getByRole('button', {name: 'Beri makan', exact: true}).click();
  await checkContact(simulation(page));
  expect(member.careRecords).toHaveLength(0);
  await page.goto('/?screen=beranda');
  await page.getByRole('button', {name: 'Rawat', exact: true}).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator(fish)).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
  await careButton(dialog, 'beri makan').click();
  await checkContact(dialog.locator(fish));
  expect(member.careRecords).toHaveLength(1);
  await mkdir(evidence, {recursive: true});
  await writeFile(`${evidence}/feed-audio.json`, JSON.stringify({
    cue: cue.id, firstBiteMs: cue.at, oscillatorHz: 435,
    preview: {bitesBeforeContact: 0, bitesAtContact: 1}, memberCare: {bitesBeforeContact: 0, bitesAtContact: 1},
  }, null, 2));
});

test('hidden time does not advance the needs-care sequence and keyboard petting leaves records unchanged', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  const member = await masFixture(page, {visualState: 'sick'});
  await freezeClock(page);
  const writes: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/api/v1/member/') && request.method() !== 'GET') writes.push(request.url());
  });
  await page.goto('/?screen=beranda');
  const habitat = home(page);
  await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care', {timeout: 12_000});
  await expect(habitat).toHaveAttribute('data-pet-motion', 'playing');
  await page.clock.runFor(4100);
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {value: 'hidden', configurable: true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(habitat).toHaveAttribute('data-pet-motion', 'paused');
  const atPause = await sample(habitat);
  await page.clock.runFor(4200);
  expect(await sample(habitat)).toEqual(atPause);
  await page.evaluate(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.clock.runFor(1056);
  await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care-hover');
  await page.clock.runFor(10_000);
  await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care-swim');
  await page.getByRole('button', {name: 'Elus Ikan Mas'}).focus();
  await page.keyboard.press('Enter');
  await expect(habitat).toHaveAttribute('data-pet-clip', 'petting');
  await page.clock.runFor(manifest.clips.petting.durationMs + 80);
  await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(writes).toEqual([]);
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

test('failed care is silent, retry keeps its event ID, and duplicate confirmation has no second reaction', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  const member = await masFixture(page, {visualState: 'sick'});
  await freezeClock(page);
  const ids: string[] = [];
  await page.route('**/api/v1/member/cultivations/7/care-actions', route => {
    const payload = route.request().postDataJSON();
    if (payload.slot !== 'action1') return route.fallback();
    ids.push(payload.client_event_id);
    if (ids.length === 1) return route.fulfill({status: 503, json: {error: {message: 'Penyimpanan belum berhasil.'}}});
    if (ids.length === 3) return route.fulfill({json: {success: true, data: {...member, careResult: {
      batchId: null, actionCode: 'beri_makan', affectedPetCount: 1, representedQuantity: 1,
      updatedCultivationIds: ['7'], alreadyCompleted: true,
    }}}});
    return route.fallback();
  });
  await page.goto('/?screen=beranda');
  await page.getByRole('button', {name: 'Rawat', exact: true}).click();
  const dialog = page.getByRole('dialog');
  const rig = dialog.locator(fish);
  const feed = careButton(dialog, 'beri makan');
  const newCare = dialog.getByRole('button', {name: 'Catat kegiatan baru'});
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care', {timeout: 12_000});
  await feed.click();
  await expect(dialog.getByRole('alert')).toHaveText('Penyimpanan belum berhasil.');
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(member.careRecords).toHaveLength(0);
  await feed.click();
  await expect(rig).toHaveAttribute('data-pet-clip', 'feed');
  expect(ids[0]).toBe(ids[1]);
  await page.clock.runFor(manifest.clips.feed.durationMs + 80);
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care');
  await newCare.click();
  await feed.click();
  await expect(newCare).toBeVisible();
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(member.careRecords).toHaveLength(1);

  for (const [action, clip] of [['ganti air', 'water-change'], ['bersihkan kolam', 'clean']]) {
    await newCare.click();
    await careButton(dialog, action).click();
    await expect(rig).toHaveAttribute('data-pet-clip', clip);
  }
  await page.clock.runFor(manifest.clips.clean.durationMs + 80);
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care');
  expect(member.careRecords).toHaveLength(3);
});

test('bulk care, schedule completion and static cards preserve the recorded group quantity', async ({page}) => {
  const member = await masFixture(page, {nickname: 'Ikan Mas kolam', petMode: 'group', quantity: 230});
  member.cultivations.push(fixturePet('8', 'mas', {nickname: 'Ikan Mas lain'}));
  member.schedules.push({id: '20', cultivationId: '7', nickname: 'Ikan Mas kolam', speciesName: 'Ikan Mas', quantity: 230,
    petStatus: 'active', ownershipConfirmed: true, actionLabel: 'Ganti air', slot: 'action2', time: '07:00', enabled: true});
  await page.setViewportSize({width: 390, height: 844});
  await page.goto('/?screen=beranda');
  const habitat = home(page);
  await expect(habitat).toHaveCount(1, {timeout: 12_000});
  await page.getByRole('button', {name: 'Lihat detail Ikan Mas kolam', exact: true}).click();
  await expect(page.getByRole('dialog')).toContainText('Kelompok budidaya · 230 ekor');
  await page.keyboard.press('Escape');
  const bulk = page.getByRole('button', {name: 'Rawat Bersama', exact: true});
  const dialog = page.getByRole('dialog');
  async function recordBulk() {
    await dialog.getByLabel(/Saya sudah melakukan beri makan/).check();
    await dialog.getByRole('button', {name: 'Catat beri makan bersama'}).click();
  }
  await bulk.click();
  await dialog.locator('.pet-bulk-choice').filter({hasText: 'Ikan Mas lain'}).getByRole('checkbox').check();
  await recordBulk();
  await expect(dialog.getByRole('status')).toContainText('1 Pet, mewakili 1 ekor');
  await expect(dialog.locator(fish)).toHaveCount(0);
  await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();

  await bulk.click();
  await dialog.getByRole('button', {name: 'Pilih semua jenis ini'}).click();
  await recordBulk();
  await expect(dialog.getByRole('status')).toContainText('2 Pet, mewakili 231 ekor');
  await expect(dialog.locator(fish)).toHaveCount(1);
  await expect(dialog.locator(fish)).toHaveAttribute('data-pet-clip', 'feed');
  await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();
  await page.getByRole('button', {name: /Pet Saya/}).click();
  await expect(page.locator('.pet-card-grid img[src$="/ikan-mas.webp"]')).toHaveCount(2);
  await expect(page.locator(fish)).toHaveCount(0);

  await page.locator('.app-nav').getByRole('button', {name: 'Jadwal', exact: true}).click();
  await page.getByRole('button', {name: 'Sudah dirawat'}).click();
  await expect(dialog.locator(fish)).toHaveAttribute('data-pet-clip', 'water-change');
  expect(member.careRecords[0].entries[0]).toMatchObject({cultivationId: '7', speciesSlug: 'mas', scheduleId: '20', quantity: 230});
  await dialog.getByRole('button', {name: 'Selesai', exact: true}).click();
  await page.reload();
  await expect(page.getByRole('article').getByRole('button', {name: 'Selesai', exact: true})).toBeDisabled();
  expect(member.careRecords).toHaveLength(3);
  expect(member.cultivations.find(({id}: {id: string}) => id === '7').quantity).toBe(230);
});

test('catalog metadata uses the canonical preview URL and respects replacement artwork', async ({page}) => {
  const metadata = page.getByRole('region', {name: 'Visual dan Animasi'});
  await adminFixture(page);
  await page.goto('/admin/pets');
  await page.getByRole('button', {name: 'Edit Ikan Mas'}).click();
  await expect(metadata.getByText('Animasi tersedia.', {exact: true})).toBeVisible();
  await expect(metadata.getByText('Layered 2D · Versi 1.0.0')).toBeVisible();
  await expect(metadata.getByText(/Gerakan sungut.*Menjelajahi dasar/)).toBeVisible();
  await metadata.getByRole('link', {name: 'Buka pratinjau animasi'}).click();
  await expect(page).toHaveURL(/species=mas$/);
  await expect(simulation(page)).toHaveAttribute('data-pet-version', version);

  await page.unroute('**/api/v1/admin/**');
  await adminFixture(page, replacement);
  await page.goto('/admin/pets');
  await page.getByRole('button', {name: 'Edit Ikan Mas'}).click();
  await expect(metadata.getByText('Aset animasi belum kompatibel. Menggunakan gambar statis.')).toBeVisible();
  await expect(metadata.getByText(/Versi 1\.0\.0/)).toHaveCount(0);
  await expect(page.locator('.admin-media img')).toHaveAttribute('src', replacement);
});

test('missing textures fall back to the approved still and incompatible catalog art skips the carp manifest', async ({page}) => {
  await adminFixture(page);
  await page.route('**/assets/pets/mas/**/*.webp', route => route.abort());
  await page.goto(preview);
  await expect(page.getByRole('alert')).toContainText('Paket animasi gagal dimuat');
  await expect(page.getByRole('img', {name: 'Ikan Mas', exact: true})).toHaveAttribute('src', source);

  const original = fixturePet('7', 'mas').species;
  await masFixture(page, {species: {...original, images: {normal: replacement}}});
  const manifests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/assets/pets/mas/v1/manifest.json')) manifests.push(request.url());
  });
  await page.goto('/?screen=beranda');
  await expect(page.locator('.gh-subject').getByRole('img', {name: 'Ikan Mas', exact: true})).toHaveAttribute('src', replacement);
  await expect(home(page)).toHaveCount(0);
  expect(manifests).toHaveLength(0);
});

for (const [width, height] of [[320, 568], [341, 760], [360, 800], [390, 844], [430, 932], [768, 1024], [1366, 768], [1440, 900]]) {
  test(`Ikan Mas habitat, care and preview fit at ${width}×${height}`, async ({page}, testInfo) => {
    await page.setViewportSize({width, height});
    await adminFixture(page);
    await masFixture(page);
    await page.goto(preview);
    const admin = simulation(page);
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
    const habitat = home(page);
    await expect(habitat).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
    const drawing = (await habitat.boundingBox())!;
    const frame = (await page.locator('.gh-habitat').boundingBox())!;
    expect(drawing.x).toBeGreaterThanOrEqual(frame.x);
    expect(drawing.y).toBeGreaterThanOrEqual(frame.y);
    expect(drawing.x + drawing.width).toBeLessThanOrEqual(frame.x + frame.width + .2);
    expect(drawing.y + drawing.height).toBeLessThanOrEqual(frame.y + frame.height + .2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

    await page.getByRole('button', {name: 'Rawat', exact: true}).click();
    const dialog = page.getByRole('dialog');
    const care = dialog.locator(fish);
    await expect(care).toHaveAttribute('data-pet-version', version);
    await expect(careButton(dialog, 'beri makan')).toBeVisible();
    expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    if (width === 390) {
      await mkdir(evidence, {recursive: true});
      await page.screenshot({path: `${evidence}/member-care-390x844.png`});
    }
    await testInfo.attach('dimensions', {contentType: 'application/json', body: JSON.stringify({
      viewport: [width, height], admin: previewBounds, habitat: drawing, care: await care.boundingBox(),
    })});
  });
}
