import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test, type Page} from '@playwright/test';
import {fixtureCatalog, memberFixture} from './memberFixture.ts';

const preview = '/admin/pet-animation-preview';
const original = '/assets/generated/ayam-petelur.webp';
const screenshots = '.artifacts/pet-animation/petelur-v1.1';

async function previewSession(page: Page, source = original) {
  const hen = {
    id: '13', name: 'Ayam Petelur', slug: 'petelur', category_id: '3', status: 'published',
    sort_order: 0, actions: [], media: [{id: '31', state_key: 'normal', storage_path: source}],
  };
  await page.route('**/api/v1/admin/**', async route => {
    const resource = new URL(route.request().url()).pathname.split('/admin/')[1];
    const data: Record<string, unknown> = {
      'auth/me': {name: 'Admin pengujian', csrfToken: 'test-csrf'},
      species: [hen],
      'species/13': hen,
      categories: [{id: '3', name: 'Ayam', habitat_key: 'kandang'}],
      'care-actions': [],
    };
    if (resource === 'auth/logout') return route.fulfill({json: {data: {}}});
    if (route.request().method() !== 'GET' || !(resource in data)) {
      throw new Error(`Unexpected admin request: ${route.request().method()} ${resource}`);
    }
    await route.fulfill({json: {data: data[resource]}});
  });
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
  await expect(page.getByText('Layered 2D · Versi 1.1.0')).toBeVisible();
  await page.getByRole('link', {name: 'Buka pratinjau animasi'}).click();
  await expect(page.getByRole('heading', {name: 'Pratinjau animasi Ayam Petelur'})).toBeVisible();
  await page.unroute('**/api/v1/admin/**');
  await previewSession(page, '/assets/generated/lele.webp');
  await page.goto('/admin/pets');
  await page.getByRole('button', {name: 'Edit Ayam Petelur'}).click();
  await expect(page.getByText('Aset animasi belum kompatibel. Menggunakan gambar statis.')).toBeVisible();
});

test('previews production poses, controls playback and inspects layers', async ({page}) => {
  await page.setViewportSize({width: 1440, height: 900});
  await previewSession(page);
  await page.goto(preview);
  const animated = page.getByRole('img', {name: 'Ayam Petelur saat dianimasikan'});
  await expect(page.getByRole('img', {name: 'Ilustrasi asli Ayam Petelur'})).toBeVisible();
  await expect(page.getByRole('img', {name: 'Ayam Petelur dalam pose netral'})).toBeVisible();
  await expect(page.getByLabel('Gerakan').locator('option[value="idle-scratch"]')).toHaveCount(1);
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
  await page.getByRole('button', {name: 'Reset pose'}).click();
  await page.screenshot({path: `${screenshots}/admin-1440x900.png`, fullPage: true});
});

test('retains the original when a required texture is unavailable', async ({page}) => {
  await previewSession(page);
  await page.route('**/assets/pets/petelur/v1/layers/*.webp', route => route.abort());
  await page.goto(preview);
  await expect(page.getByRole('alert')).toContainText('Paket animasi gagal dimuat');
  await expect(page.getByRole('img', {name: 'Ilustrasi asli Ayam Petelur'})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Putar', exact: true})).toHaveCount(0);
});

for (const [width, height] of [[320, 568], [360, 800], [390, 844], [430, 932], [768, 1024], [1366, 768], [1440, 900]]) {
  test(`member habitat and admin comparison fit ${width}×${height}`, async ({page}) => {
    await page.setViewportSize({width, height});
    await previewSession(page);
    await page.goto(preview);
    await expect(page.getByRole('img', {name: 'Ayam Petelur dalam pose netral'})).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (width === 320) await page.screenshot({path: `${screenshots}/admin-320x568.png`, fullPage: true});

    const {states} = await memberFixture(page);
    states.a.activePetType = 'kuning';
    Object.assign(states.a.cultivations[2], {nickname: 'Ayam halaman', petMode: 'group', quantity: 12});
    await page.route('**/api/v1/catalog', route => route.fulfill({json: {data: fixtureCatalog}}));
    await page.goto('/?screen=beranda');
    await expect(page.getByRole('heading', {name: 'Ayam halaman'})).toBeVisible();
    await expect(page.getByText(/12 ekor/).first()).toBeVisible();
    await expect(page.locator('.layered-pet')).toHaveCount(1);
    await expect(page.locator('.layered-pet')).toHaveAttribute('data-pet-motion', 'playing');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({path: `${screenshots}/beranda-${width}x${height}.png`});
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

test('captures real renderer comparisons, scrubs without playback and respects reduced motion', async ({page}) => {
  test.setTimeout(60000);
  await page.setViewportSize({width: 1440, height: 900});
  await previewSession(page);
  await page.goto(preview);
  const canvas = page.locator('.admin-animation-scene-live .admin-animation-canvas');
  const animated = canvas.locator('svg');
  const clips = ['feed', 'drink', 'rest'] as const;
  for (const version of ['1.1', '1']) {
    await page.getByRole('combobox', {name: 'Versi', exact: true}).selectOption(version);
    await expect(page.getByRole('heading', {name: `Animasi V${version}`, exact: true})).toBeVisible();
    for (const clip of clips) {
      await page.getByLabel('Gerakan').selectOption(clip);
      await expect(animated).toHaveAttribute('data-pet-clip', clip);
      const duration = Number(await page.getByRole('slider').getAttribute('max'));
      const contacts = version === '1.1' ? (clip === 'feed' ? [860, 1160, 1480] : [940, 1300, 1570]) :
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
  const animated = page.getByRole('img', {name: 'Ayam Petelur saat dianimasikan'});
  await page.getByRole('button', {name: 'Putar', exact: true}).click();
  await expect(animated).toHaveAttribute('data-pet-motion', 'playing');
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
