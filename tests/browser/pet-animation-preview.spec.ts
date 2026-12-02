import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test, type Locator, type Page} from '@playwright/test';
import {fixtureCatalog, memberFixture} from './memberFixture.ts';

const preview = '/admin/pet-animation-preview';
const original = '/assets/generated/ayam-petelur.webp';
const leleOriginal = '/assets/generated/lele.webp';
const screenshots = '.artifacts/pet-animation/petelur-v1.2';
const leleScreenshots = '.artifacts/pet-animation/lele-v1';

async function previewSession(page: Page, source = original, leleSource = leleOriginal) {
  const hen = {
    id: '13', name: 'Ayam Petelur', slug: 'petelur', category_id: '3', status: 'published',
    sort_order: 0, actions: [], media: [{id: '31', state_key: 'normal', storage_path: source}],
  };
  const lele = {
    id: '14', name: 'Lele', slug: 'lele', category_id: '2', status: 'published',
    sort_order: 1, actions: [], media: [{id: '32', state_key: 'normal', storage_path: leleSource}],
  };
  await page.route('**/api/v1/admin/**', async route => {
    const resource = new URL(route.request().url()).pathname.split('/admin/')[1];
    const data: Record<string, unknown> = {
      'auth/me': {name: 'Admin pengujian', csrfToken: 'test-csrf'},
      species: [hen, lele],
      'species/13': hen,
      'species/14': lele,
      categories: [{id: '3', name: 'Ayam', habitat_key: 'kandang'}, {id: '2', name: 'Ikan', habitat_key: 'kolam'}],
      'care-actions': [],
    };
    if (resource === 'auth/logout') return route.fulfill({json: {data: {}}});
    if (route.request().method() !== 'GET' || !(resource in data)) {
      throw new Error(`Unexpected admin request: ${route.request().method()} ${resource}`);
    }
    await route.fulfill({json: {data: data[resource]}});
  });
}

async function inspectClips(page: Page) {
  await page.getByRole('button', {name: 'Inspeksi Animasi', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Inspeksi Animasi', exact: true})).toHaveAttribute('aria-pressed', 'true');
}

test('requires an administrator session before opening the playground', async ({page}) => {
  await page.route('**/api/v1/admin/auth/me', route => route.fulfill({
    status: 401, json: {error: {message: 'Sesi diperlukan'}},
  }));
  await page.goto(preview);
  await expect(page.getByRole('heading', {name: 'Masuk administrator'})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Pratinjau animasi Ayam Petelur'})).toHaveCount(0);
});

test('CMS reports compatible and replaced original illustrations', async ({page}) => {
  await previewSession(page);
  await page.goto('/admin/pets');
  await page.getByRole('button', {name: 'Edit Ayam Petelur'}).click();
  await expect(page.getByText('Animasi tersedia.', {exact: true})).toBeVisible();
  await expect(page.getByText('Layered 2D · Versi 1.2.0')).toBeVisible();
  await page.getByRole('link', {name: 'Buka pratinjau animasi'}).click();
  await expect(page.getByRole('heading', {name: 'Pratinjau animasi Ayam Petelur'})).toBeVisible();
  await page.unroute('**/api/v1/admin/**');
  await previewSession(page, '/assets/generated/lele.webp');
  await page.goto('/admin/pets');
  await page.getByRole('button', {name: 'Edit Ayam Petelur'}).click();
  await expect(page.getByText('Aset animasi belum kompatibel. Menggunakan gambar statis.')).toBeVisible();
});

test('inspects clips and layers independently of production playback', async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 1440, height: 900});
  await previewSession(page);
  await page.goto(preview);
  await inspectClips(page);
  const animated = page.getByRole('img', {name: 'Ayam Petelur saat dianimasikan'});
  await expect(page.getByRole('img', {name: 'Ilustrasi asli Ayam Petelur'})).toBeVisible();
  await expect(page.getByRole('img', {name: 'Ayam Petelur dalam pose netral'})).toBeVisible({timeout: 12_000});
  await expect(page.getByLabel('Gerakan').locator('option[value="idle-scratch"]')).toHaveCount(1);
  await expect(page.getByLabel('Gerakan').locator('option[value="preening"]')).toHaveCount(1);
  await page.getByLabel('Ukuran adegan').selectOption('compact');
  const compactWidth = (await animated.boundingBox())!.width;
  await page.getByLabel('Ukuran adegan').selectOption('desktop');
  expect((await animated.boundingBox())!.width).toBeGreaterThan(compactWidth);
  await page.getByLabel('Kecepatan').selectOption('0.5');
  await page.getByLabel('Gerakan').selectOption('feed');
  await page.getByRole('button', {name: 'Putar', exact: true}).click();
  await expect(animated).toHaveAttribute('data-pet-clip', 'feed');
  await page.getByRole('button', {name: 'Jeda', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Jeda', exact: true})).toBeDisabled();
  await page.getByRole('button', {name: 'Putar', exact: true}).click();
  await expect(page.getByRole('button', {name: 'Jeda', exact: true})).toBeEnabled();
  await page.getByRole('button', {name: 'Putar ulang'}).click();
  await expect(animated).toHaveAttribute('data-pet-clip', 'feed');
  await page.getByRole('button', {name: 'Reset pose'}).click();
  await page.getByLabel('Tampilkan titik putar').check();
  await page.getByRole('combobox', {name: 'Lapisan', exact: true}).selectOption('head');
  await page.getByLabel('Pisahkan pada pose netral').check();
  await expect(page.getByRole('img', {name: 'head', exact: true})).toBeVisible();
  await expect(page.getByText('Titik putar (x, y)', {exact: true})).toBeVisible();
  await page.getByLabel('Pisahkan pada pose netral').uncheck();
  await page.getByLabel('Efek suara').check();
  await page.getByLabel('Gerakan').selectOption('drink');
  await page.getByRole('button', {name: 'Putar', exact: true}).click();
  await expect(animated).toHaveAttribute('data-pet-clip', 'drink');
  await page.getByLabel('Efek suara').uncheck();
  await page.getByLabel('Tampilkan titik kontak').check();
  await expect(animated.locator('[data-moving-guide]')).toHaveCount(3);
  await page.getByLabel('Tampilkan lintasan gerak').check();
  await expect(animated.locator('polyline')).toHaveCount(2);
  await page.getByRole('button', {name: 'Reset pose'}).click();
  await page.screenshot({path: `${screenshots}/admin-1440x900.png`, fullPage: true});
});

test('retains the original when a required texture is unavailable', async ({page}) => {
  await previewSession(page);
  await page.route('**/assets/pets/petelur/**/*.webp', route => route.abort());
  await page.goto(preview);
  await expect(page.getByRole('alert')).toContainText('Paket animasi gagal dimuat');
  await expect(page.getByRole('img', {name: 'Ayam Petelur', exact: true})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Jeda', exact: true})).toHaveCount(0);
});

for (const [width, height] of [[320, 568], [341, 760], [360, 800], [390, 844], [430, 932], [768, 1024], [1366, 768], [1440, 900]]) {
  test(`member habitat and admin comparison fit ${width}×${height}`, async ({page}) => {
    await page.setViewportSize({width, height});
    await previewSession(page);
    await page.goto(preview);
    const production = page.locator('.admin-animation-canvas-production svg');
    await expect(production).toHaveAttribute('data-pet-version', '1.2.0');
    await expect(production).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 320 || width === 390) await page.screenshot({path: `${screenshots}/admin-production-${width}x${height}.png`, fullPage: true});

    const {states} = await memberFixture(page);
    states.a.activePetType = 'kuning';
    Object.assign(states.a.cultivations[2], {nickname: 'Ayam halaman', petMode: 'group', quantity: 12});
    await page.route('**/api/v1/catalog', route => route.fulfill({json: {data: fixtureCatalog}}));
    await page.goto('/?screen=beranda');
    await expect(page.getByRole('heading', {name: 'Ayam halaman'})).toBeVisible();
    await expect(page.locator('.layered-pet')).toHaveCount(1);
    await expect(page.locator('.layered-pet')).toHaveAttribute('data-pet-motion', 'playing');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path: `${screenshots}/beranda-${width}x${height}.png`});
    await page.getByRole('button', {name: 'Lihat detail Ayam halaman', exact: true}).click();
    await expect(page.getByRole('dialog')).toContainText('Kelompok budidaya · 12 ekor');
  });
}

async function seekPose(page: Page, timeMs: number) {
  const timeline = page.getByRole('slider', {name: 'Posisi klip'});
  await timeline.evaluate((control: HTMLInputElement, value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(control, String(value));
    control.dispatchEvent(new Event('input', {bubbles: true}));
  }, timeMs);
  await expect(timeline).toHaveValue(String(timeMs));
}

async function capturePlayback(page: Page, visual: Locator, steps = [16, 512, 2016, 2400, 160, 800, 2016, 2560], version = '1.2.0') {
  await expect(visual).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
  await expect(visual).toHaveAttribute('data-pet-motion', 'playing');
  const samples = [];
  for (const duration of steps) {
    await page.clock.runFor(duration);
    samples.push(await visual.evaluate(svg => ({
      clip: svg.getAttribute('data-pet-clip'),
      layers: [...svg.querySelectorAll('[data-rig-layer]')].map(layer => ({
        transform: layer.getAttribute('transform'),
        opacity: layer.getAttribute('opacity'),
        variant: layer.querySelector('image')?.getAttribute('href'),
        strips: [...layer.querySelectorAll('[data-rig-strip]')].map(strip => strip.getAttribute('transform')),
      })),
    })));
  }
  return samples;
}

test('production preview and member scenes sample the same rig through segment boundaries', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await previewSession(page);
  const {states} = await memberFixture(page);
  states.a.activePetType = 'kuning';
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {data: fixtureCatalog}}));
  const now = Date.now();
  await page.clock.install({time: now});
  await page.clock.pauseAt(now + 1000);

  await page.goto(preview);
  const admin = page.locator('.admin-animation-canvas-production svg');
  const adminSamples = await capturePlayback(page, admin);
  expect(adminSamples[0].clip).toBe('idle');
  expect(adminSamples[3].clip).toBe('idle');
  expect(adminSamples[4].clip).not.toBe('idle');
  expect(adminSamples[7].clip).toBe('idle');
  await expect(page.getByRole('progressbar', {name: 'Waktu gerakan'})).toHaveAttribute('max', '5000');
  await admin.screenshot({path: `${screenshots}/admin-production-parity.png`});

  await page.goto('/?screen=beranda');
  const habitat = page.locator('.gh-subject .layered-pet');
  expect(await capturePlayback(page, habitat)).toEqual(adminSamples);
  await habitat.screenshot({path: `${screenshots}/member-habitat-parity.png`});

  await page.getByRole('button', {name: 'Lihat detail Ayam petelur'}).click();
  const detail = page.getByRole('dialog').locator('.layered-pet');
  expect(await capturePlayback(page, detail)).toEqual(adminSamples);
  await detail.screenshot({path: `${screenshots}/member-detail-parity.png`});
});

test('a confirmed member care action and its administrator simulation play the same feed poses', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await previewSession(page);
  const {states} = await memberFixture(page);
  states.a.activePetType = 'kuning';
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {data: fixtureCatalog}}));
  const now = Date.now();
  await page.clock.install({time: now});
  await page.clock.pauseAt(now + 1000);
  const steps = [16, 240, 368, 352, 416, 464, 1376];

  await page.goto(preview);
  await page.getByLabel('Ukuran adegan').selectOption('care');
  const admin = page.locator('.admin-animation-canvas-production svg');
  await expect(admin).toHaveAttribute('data-pet-motion', 'playing');
  await page.getByRole('button', {name: 'Beri makan', exact: true}).click();
  await expect(admin).toHaveAttribute('data-pet-clip', 'feed');
  const previewSamples = await capturePlayback(page, admin, steps);
  expect(previewSamples[3].clip).toBe('feed');
  expect(previewSamples.at(-1)?.clip).toBe('idle');

  await page.goto('/?screen=beranda');
  await page.getByRole('button', {name: 'Rawat', exact: true}).click();
  const dialog = page.getByRole('dialog');
  const care = dialog.locator('.layered-pet');
  await expect(care).toHaveAttribute('data-pet-motion', 'playing');
  await dialog.getByRole('button', {name: /^Sudah beri makan/}).click();
  await expect(dialog.getByText('Beri makan berhasil dicatat.')).toBeVisible();
  await expect(care).toHaveAttribute('data-pet-clip', 'feed');
  expect(await capturePlayback(page, care, steps)).toEqual(previewSamples);
  expect(states.a.careRecords).toHaveLength(1);
});

test('production preview exercises the state, grouped representative, and care playback controls', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await previewSession(page);
  let memberMutations = 0;
  page.on('request', request => {
    if (request.url().includes('/api/v1/member/') && request.method() !== 'GET') memberMutations++;
  });
  await page.goto(preview);
  const rig = page.locator('.admin-animation-canvas-production svg');
  await expect(rig).toHaveAttribute('data-pet-version', '1.2.0');
  await expect(page.getByRole('combobox', {name: 'Kecepatan'})).toHaveCount(0);
  await page.getByLabel('Representasi').selectOption('group');
  await expect(page.getByText('Kelompok · 12 ekor')).toBeVisible();
  await expect(rig).toHaveCount(1);
  await page.getByLabel('Kondisi visual').selectOption('resting');
  await expect(rig).toHaveAttribute('data-pet-clip', 'rest');
  await page.getByLabel('Kondisi visual').selectOption('sick');
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care');
  await page.getByRole('button', {name: 'Jeda', exact: true}).click();
  await expect(rig).toHaveAttribute('data-pet-motion', 'paused');
  await expect(page.getByRole('button', {name: 'Elus', exact: true})).toBeDisabled();
  await page.getByRole('button', {name: 'Lanjutkan', exact: true}).click();
  await page.getByRole('button', {name: 'Beri makan', exact: true}).click();
  await expect(rig).toHaveAttribute('data-pet-clip', 'feed');
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care');
  await expect(rig.locator('[data-rig-pivot]')).toHaveCount(0);
  expect(memberMutations).toBe(0);
});

test('captures real renderer comparisons, scrubs without playback and respects reduced motion', async ({page}) => {
  test.setTimeout(90000);
  await page.setViewportSize({width: 1440, height: 900});
  await previewSession(page);
  await page.goto(preview);
  await inspectClips(page);
  const canvas = page.locator('.admin-animation-scene-live .admin-animation-canvas');
  const animated = canvas.locator('svg');
  const clips = ['feed', 'drink', 'rest'] as const;
  for (const version of ['1.2', '1.1', '1']) {
    await page.getByRole('combobox', {name: 'Versi', exact: true}).selectOption(version);
    await expect(page.getByRole('heading', {name: `Animasi V${version}`, exact: true})).toBeVisible();
    for (const clip of clips) {
      await page.getByLabel('Gerakan').selectOption(clip);
      await expect(animated).toHaveAttribute('data-pet-clip', clip);
      const duration = Number(await page.getByRole('slider').getAttribute('max'));
      const contacts = version !== '1' ? (clip === 'feed' ? [860, 1160, 1480] : [940, 1300, 1570]) :
        [clip === 'feed' ? 790 : 902];
      const poses = clip === 'rest' ? [0, 700, 1500, Math.round(duration * .9)] :
        [0, 300, 590, ...contacts, Math.round(duration * .87), duration];
      for (const time of poses) {
        await seekPose(page, time);
        await expect(animated).toHaveAttribute('data-pet-motion', 'paused');
        await canvas.screenshot({path: `${screenshots}/sequences/v${version}-${clip}-${time}.png`});
      }
    }
  }
  await page.getByRole('combobox', {name: 'Versi', exact: true}).selectOption('1.1');
  await page.getByLabel('Tampilkan titik putar').check();
  await page.getByLabel('Tampilkan titik kontak').check();
  await page.getByLabel('Gerakan').selectOption('feed');
  await seekPose(page, 860);
  await page.screenshot({path: `${screenshots}/admin-contact-1440x900.png`});
  await page.emulateMedia({reducedMotion: 'reduce'});
  await expect(animated).toHaveAttribute('data-pet-motion', 'static');
});

test('captures short animated responses and natural behaviors in the mobile-size inspector', async ({page}) => {
  test.setTimeout(60000);
  await page.setViewportSize({width: 390, height: 844});
  await previewSession(page);
  await page.goto(preview);
  await inspectClips(page);
  await page.getByLabel('Ukuran adegan').selectOption('home');
  const canvas = page.locator('.admin-animation-scene-live .admin-animation-canvas');
  const animated = canvas.locator('svg');
  for (const clip of ['blink', 'petting', 'clean', 'idle-scratch', 'preening']) {
    await page.getByLabel('Gerakan').selectOption(clip);
    await expect(animated).toHaveAttribute('data-pet-clip', clip);
    const duration = Number(await page.getByRole('slider').getAttribute('max'));
    for (const fraction of [0, .23, .45, .67, .89]) {
      const time = Math.round(duration * fraction);
      await seekPose(page, time);
      await canvas.screenshot({path: `${screenshots}/sequences/v1.2-${clip}-${time}.png`});
    }
  }
});

test('renders the authored head-turn and wing textures at the mobile scale', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await previewSession(page);
  await page.goto(preview);
  await inspectClips(page);
  await page.getByLabel('Ukuran adegan').selectOption('home');
  const canvas = page.locator('.admin-animation-scene-live .admin-animation-canvas');
  const animations = [
    {clip: 'look-around', layer: 'head', frames: [[0, 'head-right'], [720, 'head-right-quarter'], [895, 'head-transition'],
      [1070, 'head-left-quarter'], [1280, 'head-left'], [2020, 'head-left-closed'], [4210, 'head-right']]},
    {clip: 'wing-flap', layer: 'wing-near', frames: [[0, 'wing-folded'], [835, 'wing-partial'],
      [1090, 'wing-extended'], [1360, 'wing-downstroke'], [3410, 'wing-folded']]},
    {clip: 'wing-stretch', layer: 'wing-near', frames: [[0, 'wing-folded'], [1720, 'wing-extended'], [4740, 'wing-folded']]},
  ] as const;
  for (const {clip, layer, frames} of animations) {
    await page.getByLabel('Gerakan').selectOption(clip);
    const visual = canvas.locator(`[data-rig-layer="${layer}"] > image`);
    for (const [time, texture] of frames) {
      await seekPose(page, time);
      await expect(visual).toHaveAttribute('href', new RegExp(`/${texture}\\.webp$`));
      await canvas.screenshot({path: `${screenshots}/sequences/v1.2-${clip}-${time}.png`});
    }
  }
});

test('measures idle playback and checks opt-in procedural audio', async ({page}) => {
  await previewSession(page);
  await page.addInitScript(() => {
    const start = AudioContext.prototype.createGain;
    document.documentElement?.setAttribute('data-audio-cues', '0');
    let voices = 0;
    AudioContext.prototype.createGain = function () {
      document.documentElement.setAttribute('data-audio-cues', String(++voices));
      return start.call(this);
    };
  });
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(preview);
  await expect(page.locator('.admin-animation-canvas-production svg')).toHaveAttribute('data-pet-motion', 'playing');
  const metrics = await page.evaluate(async () => {
    let longTasks = 0;
    let layoutShift = 0;
    const longTask = new PerformanceObserver(entries => { longTasks += entries.getEntries().length; });
    const layout = new PerformanceObserver(entries => {
      for (const entry of entries.getEntries()) {
        const shift = entry as PerformanceEntry & {hadRecentInput: boolean; value: number};
        if (!shift.hadRecentInput) layoutShift += shift.value;
      }
    });
    longTask.observe({type: 'longtask'});
    layout.observe({type: 'layout-shift'});
    const intervals = await new Promise<number[]>(resolve => {
      const times: number[] = [];
      const tick = (now: number) => {
        times.push(now);
        if (now - times[0] >= 2000) resolve(times.slice(1).map((time, i) => time - times[i]));
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    longTask.disconnect();
    layout.disconnect();
    const resources = (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
      .filter(entry => entry.name.includes('/assets/pets/petelur/'));
    return {
      browser: navigator.userAgent,
      frames: intervals.length,
      meanFrameMs: intervals.reduce((a, b) => a + b, 0) / intervals.length,
      p95FrameMs: [...intervals].sort((a, b) => a - b)[Math.floor(intervals.length * .95)],
      longTasks,
      layoutShift,
      transferredBytes: resources.reduce((sum, item) => sum + item.transferSize, 0),
      uniquePackageResources: new Set(resources.map(resource => resource.name)).size,
    };
  });
  expect(metrics.frames).toBeGreaterThan(0);
  await mkdir(screenshots, {recursive:true});
  await writeFile(`${screenshots}/browser-performance.json`, JSON.stringify(metrics, null, 2));

  await inspectClips(page);
  const animated = page.getByRole('img', {name: 'Ayam Petelur saat dianimasikan'});
  await page.getByLabel('Gerakan').selectOption('petting');
  const voices = () => page.locator('html').getAttribute('data-audio-cues');
  await page.getByRole('button', {name: 'Putar ulang'}).click();
  await expect(animated).toHaveAttribute('data-pet-clip', 'petting');
  await expect(animated).toHaveAttribute('data-pet-clip', 'idle');
  const muted = await voices();
  expect(muted === null || muted === '0').toBe(true);
  await page.getByLabel('Efek suara').check();
  await page.getByRole('button', {name: 'Putar ulang'}).click();
  await expect.poll(async () => Number(await voices())).toBeGreaterThan(0);
  await expect(animated).toHaveAttribute('data-pet-clip', 'idle');
  const audible = await voices();
  await page.getByLabel('Efek suara').uncheck();
  await page.getByRole('button', {name: 'Putar ulang'}).click();
  await expect(animated).toHaveAttribute('data-pet-clip', 'petting');
  await expect(animated).toHaveAttribute('data-pet-clip', 'idle');
  expect(await voices()).toBe(audible);
});

test('Lele catalog metadata links directly to the matching production package', async ({page}) => {
  await previewSession(page);
  await page.goto('/admin/pets');
  await page.getByRole('button', {name: 'Edit Lele'}).click();
  const metadata = page.getByRole('region', {name: 'Visual dan Animasi'});
  await expect(metadata.getByRole('img', {name: 'Ilustrasi asli Lele'})).toHaveAttribute('src', leleOriginal);
  await expect(metadata.getByText('Animasi tersedia.', {exact: true})).toBeVisible();
  await expect(metadata.getByText('Layered 2D · Versi 1.0.0')).toBeVisible();
  await expect(metadata.getByText(/Berenang normal.*Bersihkan kolam/)).toBeVisible();
  await metadata.getByRole('link', {name: 'Buka pratinjau animasi'}).click();
  await expect(page).toHaveURL(/species=lele/);
  await expect(page.getByRole('heading', {name: 'Pratinjau animasi Lele'})).toBeVisible();

  await page.unroute('**/api/v1/admin/**');
  await previewSession(page, original, '/assets/generated/nila.webp');
  await page.goto('/admin/pets');
  await page.getByRole('button', {name: 'Edit Lele'}).click();
  await expect(metadata.getByText('Aset animasi belum kompatibel. Menggunakan gambar statis.')).toBeVisible();
  await expect(metadata.getByText('Layered 2D · Versi 1.0.0')).toHaveCount(0);
});

test('switches species, versions, and aquatic diagnostics without retaining previous inspection state', async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 390, height: 844});
  await previewSession(page);
  await page.goto(`${preview}?species=ikan-mas`);
  await expect(page.getByRole('combobox', {name: 'Jenis Pet'})).toHaveValue('petelur');
  await inspectClips(page);
  const versions = page.getByRole('combobox', {name: 'Versi', exact: true});
  await versions.selectOption('1.1');
  await page.getByLabel('Gerakan').selectOption('drink');
  await page.getByRole('button', {name: 'Putar ulang'}).click();
  await expect(page.getByRole('img', {name: 'Ayam Petelur saat dianimasikan'})).toHaveAttribute('data-pet-clip', 'drink');

  let releaseManifest!: () => void;
  const pending = new Promise<void>(resolve => { releaseManifest = resolve; });
  await page.route('**/assets/pets/lele/v1/manifest.json', async route => {
    await pending;
    await route.continue();
  });
  const requested = page.waitForRequest('**/assets/pets/lele/v1/manifest.json');
  const species = page.getByRole('combobox', {name: 'Jenis Pet'});
  await species.selectOption('lele');
  await requested;
  await expect(page.getByText('Memuat lapisan Lele…')).toBeVisible();
  await species.selectOption('petelur');
  releaseManifest();
  await expect(page.getByRole('img', {name: 'Ayam Petelur saat dianimasikan'})).toHaveAttribute('data-pet-version', '1.2.0', {timeout: 12_000});
  await expect(page.getByRole('img', {name: 'Lele saat dianimasikan'})).toHaveCount(0);

  await species.selectOption('lele');
  const animated = page.getByRole('img', {name: 'Lele saat dianimasikan'});
  await expect(animated).toHaveAttribute('data-pet-species', 'lele', {timeout: 12_000});
  await expect(animated).toHaveAttribute('data-pet-version', '1.0.0', {timeout: 12_000});
  await expect(animated).toHaveAttribute('viewBox', '0 0 720 350');
  await expect(versions.locator('option')).toHaveText(['V1.0']);
  await expect(page.getByLabel('Gerakan')).toHaveValue('idle');
  await expect(page.getByLabel('Gerakan').locator('option[value="surface-gulp"]')).toHaveText('Naik ke permukaan');
  await expect(page.getByLabel('Gerakan').locator('option[value="blink"]')).toHaveCount(0);
  await expect(page.getByRole('img', {name: 'Ilustrasi asli Lele'})).toHaveAttribute('src', leleOriginal);
  await expect(page.getByRole('img', {name: 'Lele dalam pose netral'})).toHaveAttribute('data-pet-motion', 'static');

  await page.getByLabel('Gerakan').selectOption('feed');
  await page.getByLabel('Tampilkan titik kontak').check();
  await page.getByLabel('Tampilkan lintasan gerak').check();
  await seekPose(page, 1290);
  await expect(animated.locator('[data-moving-chain]')).toHaveCount(1);
  const chain = await animated.locator('[data-moving-chain]').getAttribute('points');
  expect(chain?.split(' ').length).toBeGreaterThan(3);
  await expect(animated.locator('text').filter({hasText: 'Pakan 1'})).toHaveCount(1);
  await expect(animated.locator('text').filter({hasText: 'Pijakan dekat'})).toHaveCount(0);
  await expect(animated.locator('polyline title').filter({hasText: 'Batas kanvas kolam'})).toHaveCount(1);
  await page.getByText('Penanda suara', {exact: true}).click();
  await expect(page.locator('.admin-animation-cues li').first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({path: `${leleScreenshots}/admin-inspection-feed-390x844.png`, fullPage: true});
  await seekPose(page, 2230);
  expect(await animated.locator('[data-moving-chain]').getAttribute('points')).not.toBe(chain);

  await species.selectOption('petelur');
  await expect(versions.locator('option')).toHaveText(['V1.2', 'V1.1', 'V1']);
  await expect(page.getByLabel('Gerakan')).toHaveValue('idle');
  await expect(page.getByLabel('Tampilkan lintasan gerak')).not.toBeChecked();
});

test('Lele member habitat and focused detail match production preview swimming poses', async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 390, height: 844});
  await previewSession(page);
  const {states} = await memberFixture(page);
  states.a.activePetType = 'koki';
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {data: fixtureCatalog}}));
  const now = Date.now();
  await page.clock.install({time: now});
  await page.clock.pauseAt(now + 1000);
  const steps = [16, 512, 2016, 2400, 160, 800, 2016, 2560];

  await page.goto(`${preview}?species=lele`);
  const admin = page.locator('.admin-animation-canvas-production svg');
  await expect(admin).toHaveAttribute('data-pet-species', 'lele', {timeout: 12_000});
  const adminSamples = await capturePlayback(page, admin, steps, '1.0.0');
  expect(adminSamples[0].clip).toBe('idle');
  expect(adminSamples[4].clip).toBe('swim-up');
  expect(adminSamples[7].clip).toBe('idle');
  expect(adminSamples[1].layers.some((layer, index) =>
    !!layer.strips.length && layer.strips.some((strip, i) => strip !== adminSamples[0].layers[index].strips[i]))).toBe(true);
  await expect(page.getByRole('progressbar', {name: 'Waktu gerakan'})).toHaveAttribute('max', '5000');
  await expect(page.locator('[data-moving-guide]')).toHaveCount(0);
  await admin.screenshot({path: `${leleScreenshots}/admin-production-parity.png`});

  await page.goto('/?screen=beranda');
  const habitat = page.locator('.gh-subject .layered-pet');
  await expect(habitat).toHaveAttribute('data-pet-species', 'lele', {timeout: 12_000});
  expect(await capturePlayback(page, habitat, steps, '1.0.0')).toEqual(adminSamples);
  await habitat.screenshot({path: `${leleScreenshots}/member-habitat-parity.png`});
  await page.getByRole('button', {name: 'Lihat detail Lele'}).click();
  const detail = page.getByRole('dialog').locator('.layered-pet');
  expect(await capturePlayback(page, detail, steps, '1.0.0')).toEqual(adminSamples);
  await detail.screenshot({path: `${leleScreenshots}/member-detail-parity.png`});
});

test('Lele water-change response matches a confirmed care action and failure keeps the source illustration', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await previewSession(page);
  const {states} = await memberFixture(page);
  states.a.activePetType = 'koki';
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {data: fixtureCatalog}}));
  const now = Date.now();
  await page.clock.install({time: now});
  await page.clock.pauseAt(now + 1000);
  const steps = [16, 240, 368, 608, 928, 1760];

  await page.goto(`${preview}?species=lele`);
  const admin = page.locator('.admin-animation-canvas-production svg');
  await expect(admin).toHaveAttribute('data-pet-motion', 'playing');
  await page.getByLabel('Representasi').selectOption('group');
  await expect(page.getByText('Kelompok · 12 ekor')).toBeVisible();
  await expect(admin).toHaveCount(1);
  await expect(page.getByRole('button', {name: 'Bersihkan kolam'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Bersihkan kandang'})).toHaveCount(0);
  await page.getByRole('button', {name: 'Ganti air', exact: true}).click();
  await expect(admin).toHaveAttribute('data-pet-clip', 'water-change');
  const previewSamples = await capturePlayback(page, admin, steps, '1.0.0');
  expect(previewSamples[2].clip).toBe('water-change');
  expect(previewSamples.at(-1)?.clip).toBe('idle');
  expect(states.a.careRecords).toHaveLength(0);

  await page.goto('/?screen=beranda');
  await page.getByRole('button', {name: 'Rawat', exact: true}).click();
  const dialog = page.getByRole('dialog');
  const care = dialog.locator('.layered-pet');
  await expect(care).toHaveAttribute('data-pet-motion', 'playing');
  await dialog.getByRole('button', {name: /^Sudah ganti air/}).click();
  await expect(dialog.getByText('Ganti air berhasil dicatat.')).toBeVisible();
  await expect(care).toHaveAttribute('data-pet-clip', 'water-change');
  expect(await capturePlayback(page, care, steps, '1.0.0')).toEqual(previewSamples);
  expect(states.a.careRecords).toHaveLength(1);

  await page.route('**/assets/pets/lele/**/*.webp', route => route.abort());
  await page.goto(`${preview}?species=lele`);
  await expect(page.getByRole('alert')).toContainText('Paket animasi gagal dimuat');
  await expect(page.getByRole('img', {name: 'Lele', exact: true})).toHaveAttribute('src', leleOriginal);
});

test('Lele production preview switches care and resting profiles at the smallest mobile size', async ({page}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({width: 320, height: 568});
  await previewSession(page);
  const now = Date.now();
  await page.clock.install({time: now});
  await page.clock.pauseAt(now + 1000);
  await page.goto(`${preview}?species=lele`);
  const rig = page.locator('.admin-animation-canvas-production svg');
  await expect(rig).toHaveAttribute('data-pet-motion', 'playing', {timeout: 12_000});
  await page.getByLabel('Ukuran adegan').selectOption('compact');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(rig).toHaveAttribute('data-pet-clip', 'idle');
  await page.screenshot({path: `${leleScreenshots}/admin-production-320x568.png`, fullPage: true});

  const state = page.getByLabel('Kondisi visual');
  await state.selectOption('sick');
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care');
  await page.clock.runFor(5200);
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care-hover');
  await rig.screenshot({path: `${leleScreenshots}/admin-needs-care-hover.png`});
  await page.clock.runFor(10000);
  await expect(rig).toHaveAttribute('data-pet-clip', 'needs-care-swim');
  await state.selectOption('resting');
  await expect(rig).toHaveAttribute('data-pet-clip', 'rest');
  await page.clock.runFor(1500);
  await rig.screenshot({path: `${leleScreenshots}/admin-rest.png`});
  await page.getByRole('button', {name: 'Jeda', exact: true}).click();
  await rig.scrollIntoViewIfNeeded();
  await expect(rig).toHaveAttribute('data-pet-motion', 'paused');
  await page.getByRole('button', {name: 'Lanjutkan', exact: true}).click();
  await rig.scrollIntoViewIfNeeded();
  await expect(rig).toHaveAttribute('data-pet-motion', 'playing');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await expect(rig).toHaveAttribute('data-pet-motion', 'static');
});
