import {readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test, type Locator, type Page} from '@playwright/test';
import type {PetAnimationManifest, Point} from '../../src/features/pets/animation/types.ts';
import {fixtureCatalog, fixturePet, memberFixture} from './memberFixture.ts';

type Species = keyof typeof plants;
type Geometry = {
  sourceDimensions: Point;
  rootContacts: Point[];
  soilTarget: Point;
  stemChains: {layers: string[]}[];
  leafTips: {layer: string; point: Point}[];
  peduncle?: {layer: string};
};
const plants = {sorgum: 'Sorgum', kangkung: 'Kangkung', sawi: 'Sawi', selada: 'Selada', melon: 'Melon',
  semangka: 'Semangka', cabai: 'Cabai'} as const;
const slugs = Object.keys(plants) as Species[];
const reviewedSpecies = ['selada', 'melon', 'semangka', 'cabai'] as const;
const directory = (slug: Species) => slug === 'sorgum' || slug === 'kangkung' ? 'v1.1' : 'v1';
const version = (slug: Species) => directory(slug) === 'v1' ? '1.0.0' : '1.1.0';
const plantProps: {'water-stream': {targetOffset: Point}} = JSON.parse(readFileSync(
  new URL('../../scripts/plant-care-props.json', import.meta.url), 'utf8'));
const home = '/?screen=beranda';
const review = (slug: Species) => `.artifacts/pet-animation/${slug}-${directory(slug)}/parity`;
const preview = (slug: Species) => `/admin/pet-animation-preview?species=${slug}`;
const drawing = (slug: Species) => `svg[data-pet-species="${slug}"]`;
const skin = (slug: Species) => `/assets/generated/${slug}.webp`;
const wiltedSkin = (slug: Species) => slug === 'sorgum'
  ? '/assets/generated/sorgum-wilted.webp' : `/assets/pets/${slug}/${directory(slug)}/wilted.webp`;
const scene = (page: Page, slug: Species) => page.locator('.admin-animation-canvas-production').locator(drawing(slug));

function assets(slug: Species, versionDirectory = directory(slug)) {
  const manifest: PetAnimationManifest = JSON.parse(readFileSync(
    new URL(`../../public/assets/pets/${slug}/${versionDirectory}/manifest.json`, import.meta.url), 'utf8'));
  const geometry: Geometry = JSON.parse(readFileSync(new URL(`../../scripts/${slug}-${versionDirectory}-layers.json`, import.meta.url), 'utf8'));
  return {manifest, geometry};
}

async function adminFixture(page: Page) {
  await page.route('**/api/v1/admin/auth/me', route => route.fulfill({json: {data: {name: 'Admin pengujian', csrfToken: 'fixture'}}}));
}

async function plantFixture(page: Page, slug: Species) {
  const plant = fixturePet('7', slug);
  if (slug === 'sorgum') Object.assign(plant.species.images, {wilted: wiltedSkin(slug)});
  const catalog = {...fixtureCatalog, species: [...fixtureCatalog.species.filter(item => item.slug !== slug), {
    slug, name: plants[slug], categoryId: '1', shortNote: '', media: [{stateKey: 'normal', storagePath: skin(slug)}], careActions: [],
  }]};
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {success: true, data: catalog}}));
  const {states} = await memberFixture(page);
  states.a.cultivations.push(plant);
  states.a.selectedCultivations.tunas = plant.id;
  return {plant, member: states.a};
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

async function visibleComponentAt(visual: Locator, point: Point) {
  return visual.evaluate(async (svg, [x, y]) => {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const images = [...clone.querySelectorAll('image')];
    const data = new Map(await Promise.all([...new Set(images.map(image => image.getAttribute('href')!))].map(async href => {
      const source = await (await fetch(href)).blob();
      const url = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(source);
      });
      return [href, url] as const;
    })));
    for (const image of images) image.setAttribute('href', data.get(image.getAttribute('href')!)!);
    const {width, height} = (svg as SVGSVGElement).viewBox.baseVal;
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d')!;
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], {type: 'image/svg+xml'}));
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      context.fillStyle = '#edf4e9';
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0);
    } finally {
      URL.revokeObjectURL(url);
    }

    const pixels = context.getImageData(0, 0, width, height).data;
    const solid = (i: number) => Math.max(Math.abs(pixels[i * 4] - 237), Math.abs(pixels[i * 4 + 1] - 244),
      Math.abs(pixels[i * 4 + 2] - 233)) >= 28;
    const start = y * width + x;
    if (!solid(start)) return 0;
    const path = [start], visited = new Uint8Array(width * height);
    visited[start] = 1;
    for (let i = 0; i < path.length; i++) {
      const column = path[i] % width, row = Math.floor(path[i] / width);
      for (let ny = Math.max(0, row - 1); ny <= Math.min(height - 1, row + 1); ny++) {
        for (let nx = Math.max(0, column - 1); nx <= Math.min(width - 1, column + 1); nx++) {
          const next = ny * width + nx;
          if (!solid(next) || visited[next]) continue;
          visited[next] = 1;
          path.push(next);
        }
      }
    }
    return path.length;
  }, point);
}

async function samplePlayback(page: Page, visual: Locator, slug: Species, steps: number[]) {
  await expect(visual).toHaveAttribute('data-pet-version', version(slug), {timeout: 12_000});
  await visual.scrollIntoViewIfNeeded();
  await expect(visual).toHaveAttribute('data-pet-motion', 'playing');
  const poses = [];
  for (const step of steps) {
    await page.clock.runFor(step);
    poses.push(await visual.evaluate(svg => ({
      clip: svg.getAttribute('data-pet-clip'),
      layers: [...svg.querySelectorAll('[data-rig-layer]')].map(layer => ({
        id: layer.getAttribute('data-rig-layer'), transform: layer.getAttribute('transform'),
        opacity: layer.getAttribute('opacity'), texture: layer.querySelector('image')?.getAttribute('href'),
        strips: [...layer.querySelectorAll('[data-rig-strip]')].map(strip => strip.getAttribute('transform')),
      })),
    })));
  }
  return poses;
}

for (const slug of slugs) {
  test(`${plants[slug]} inspection samples the measured plant, soil, and watering guides`, async ({page}) => {
    test.setTimeout(60_000);
    await page.setViewportSize({width: 390, height: 844});
    await adminFixture(page);
    await freezeClock(page);
    await page.goto(preview(slug));
    await expect(page.getByRole('combobox', {name: 'Jenis Pet'})).toHaveValue(slug);
    await page.getByRole('button', {name: 'Inspeksi Animasi', exact: true}).click();
    const visual = page.getByRole('img', {name: `${plants[slug]} saat dianimasikan`});
    const {manifest, geometry} = assets(slug);
    await expect(visual).toHaveAttribute('data-pet-version', version(slug), {timeout: 12_000});
    await expect(visual).toHaveAttribute('viewBox', `0 0 ${manifest.canvas.width} ${manifest.canvas.height}`);
    await expect(page.getByRole('combobox', {name: 'Versi', exact: true}).locator('option')).toHaveText(
      directory(slug) === 'v1' ? ['V1.0'] : ['V1.1', 'V1.0']);
    const original = page.getByRole('img', {name: `Ilustrasi asli ${plants[slug]}`});
    await expect(original).toHaveAttribute('src', skin(slug));
    await expect(original).toHaveAttribute('width', String(geometry.sourceDimensions[0]));
    await expect(original).toHaveAttribute('height', String(geometry.sourceDimensions[1]));
    await expect(page.locator(`img[src="${wiltedSkin(slug)}"]`)).toBeVisible();
    const neutral = page.getByRole('img', {name: `${plants[slug]} dalam pose netral`});
    await expect(neutral).toHaveAttribute('data-pet-clip', 'neutral');
    const clips = page.getByRole('combobox', {name: 'Gerakan', exact: true});
    expect((await clips.locator('option').evaluateAll(options => options.map(option => (option as HTMLOptionElement).value))).sort())
      .toEqual(Object.keys(manifest.clips).sort());
    await page.getByLabel('Tampilkan titik putar').check();
    await page.getByLabel('Tampilkan titik kontak').check();
    await page.getByLabel('Tampilkan lintasan gerak').check();
    await clips.selectOption('water');
    await seek(page, 1700);
    await expect(visual.locator('[data-moving-chain]')).toHaveCount(
      geometry.stemChains.length + Number(Boolean(geometry.peduncle) || slug === 'cabai'));
    const paths = ['Batas kanvas kebun', 'Lintasan daun 1'];
    if (slug === 'sorgum') paths.push('Lintasan malai');
    if (slug === 'kangkung') paths.push('Lintasan tajuk 1');
    if (slug === 'sawi' || slug === 'selada') {
      await expect(visual.locator('.layered-pet__guides text').filter({hasText: /^Pangkal rumpun$/})).toHaveCount(1);
      await expect(clips.locator('option[value="rosette-sway"]')).toHaveText('Ayunan rumpun daun');
    }
    if (slug === 'melon' || slug === 'semangka') {
      await expect(clips.locator('option[value="vine-sway"]')).toHaveText('Ayunan sulur dan batang');
      for (const label of ['Pusat buah', 'Sambungan tangkai ke buah', 'Sambungan batang ke tangkai', 'Pijakan buah',
        'Pangkal bunga 1', 'Pangkal sulur 1', 'Ujung sulur 1']) {
        await expect(visual.locator('.layered-pet__guides text').filter({hasText: new RegExp(`^${label}$`)})).toHaveCount(1);
      }
    }
    if (slug === 'selada' || slug === 'melon' || slug === 'semangka') {
      await expect(visual.locator('.layered-pet__guides text').filter({hasText: /^Sasaran media tanam$/})).toHaveCount(1);
      const label = slug === 'selada' ? 'Pangkal rumpun' : 'Pijakan buah';
      await page.getByRole('combobox', {name: 'Titik kontak berlabel'}).selectOption(label);
      await expect(visual.locator('.layered-pet__guides text').filter({hasText: new RegExp(`^${label}$`)})).toBeVisible();
      await expect(visual.locator('.layered-pet__guides text').filter({hasText: /^Akar 1$/})).toBeHidden();
      const options = await page.getByRole('combobox', {name: 'Jenis Pet'}).locator('option').allTextContents();
      expect(options).toHaveLength(11);
      expect(options).toEqual(expect.arrayContaining(Object.values(plants)));
    }
    if (slug === 'cabai') {
      await expect(clips.locator('option[value="fruit-sway"]')).toHaveText('Ayunan buah cabai');
      const fruit = page.getByRole('combobox', {name: 'Buah yang diperiksa'});
      const names = await fruit.locator('option').allTextContents();
      expect(names).toHaveLength(6);
      for (const label of names) {
        await fruit.selectOption({label});
        await expect(visual.locator('.layered-pet__guides text').filter({hasText: `Kelopak buah · ${label}`})).toBeVisible();
        await expect(visual.locator('polyline title').filter({hasText: `Lintasan ujung · ${label}`})).toHaveCount(1);
      }
      await expect(visual.locator('.layered-pet__guides text').filter({hasText: 'Pijakan buah'})).toHaveCount(0);
      await page.setViewportSize({width: 320, height: 568});
      await fruit.focus();
      await fruit.press('ArrowUp');
      await expect(fruit.locator('option:checked')).toHaveText(names.at(-2)!);
      expect((await fruit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      await page.setViewportSize({width: 390, height: 844});
    }
    for (const name of paths) {
      await expect(visual.locator('polyline title').filter({hasText: new RegExp(`^${name}$`)})).toHaveCount(1);
    }
    await expect(visual.locator('.layered-pet__guides text').filter({hasText: /Mulut|Paruh|Pijakan dekat|Pijakan jauh|Ujung ekor/})).toHaveCount(0);
    const target = await visual.evaluate((svg, anatomy) => {
      function point(matrix: DOMMatrix, [x, y]: Point) {
        const value = new DOMPoint(x, y).matrixTransform(matrix);
        return [value.x, value.y];
      }
      function guide(name: string) {
        const group = [...svg.querySelectorAll<SVGGElement>('.layered-pet__guides g')]
          .find(node => node.textContent === name)!;
        return point(group.transform.baseVal.getItem(0).matrix, [0, 0]);
      }
      const leaf = svg.querySelector<SVGGElement>(`[data-rig-layer="${anatomy.leafTips[0].layer}"]`)!;
      return {root: guide('Akar 1'), soil: guide('Sasaran air'), spout: guide('Ujung cerat penyiram'), stream: guide('Awal aliran'),
        leaf: guide('Ujung daun'), measuredLeaf: point(leaf.transform.baseVal.getItem(0).matrix, anatomy.leafTips[0].point)};
    }, geometry);
    const position = manifest.layers.find(layer => layer.id === 'plant-origin')!.defaults!;
    expect(target.root).toEqual([geometry.rootContacts[0][0] + position.x!, geometry.rootContacts[0][1] + position.y!]);
    const [targetX, targetY] = plantProps['water-stream'].targetOffset;
    expect(target.soil).toEqual([geometry.soilTarget[0] + targetX + position.x!, geometry.soilTarget[1] + targetY + position.y!]);
    expect(target.leaf[0]).toBeCloseTo(target.measuredLeaf[0], 1);
    expect(target.leaf[1]).toBeCloseTo(target.measuredLeaf[1], 1);
    expect(Math.hypot(target.spout[0] - target.stream[0], target.spout[1] - target.stream[1])).toBeLessThan(1);
    await visual.screenshot({path: `${review(slug)}/watering-guides.png`});

    if (slug !== 'sorgum') return;
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/assets/pets/kangkung/v1.1/manifest.json', async route => {
      await waiting;
      await route.continue();
    });
    const selector = page.getByRole('combobox', {name: 'Jenis Pet'});
    const loading = page.waitForRequest('**/assets/pets/kangkung/v1.1/manifest.json');
    await selector.selectOption('kangkung');
    await loading;
    const fetched = page.waitForResponse('**/assets/pets/kangkung/v1.1/manifest.json');
    await selector.selectOption('sorgum');
    release();
    await fetched;
    await expect(visual).toHaveAttribute('data-pet-species', 'sorgum');
    await expect(page.getByRole('img', {name: 'Kangkung saat dianimasikan'})).toHaveCount(0);
    await expect(page.getByLabel('Tampilkan titik kontak')).not.toBeChecked();
    await expect(clips).toHaveValue('idle');
  });

  test(`${plants[slug]} admin, Beranda, detail and confirmed watering render the same sampled poses`, async ({page}) => {
    test.setTimeout(150_000);
    await page.setViewportSize({width: 390, height: 844});
    await adminFixture(page);
    const {member, plant} = await plantFixture(page, slug);
    await freezeClock(page);
    await mkdir(review(slug), {recursive: true});
    const ambient = [16, 512, 1792, 2784, 1328, 3408];
    const watering = [16, 512, 896, 832, 864, 1392];

    await page.goto(preview(slug), {waitUntil: 'domcontentloaded'});
    const admin = scene(page, slug);
    const adminAmbient = await samplePlayback(page, admin, slug, ambient);
    expect(adminAmbient.map(pose => pose.clip)).toContain('breeze-left');
    expect(adminAmbient[1].layers).not.toEqual(adminAmbient[2].layers);
    await admin.screenshot({path: `${review(slug)}/admin-ambient.png`});
    await page.goto(preview(slug), {waitUntil: 'domcontentloaded'});
    await expect(admin).toHaveAttribute('data-pet-motion', 'playing', {timeout: 12_000});
    await page.getByLabel('Kondisi visual').selectOption('wilted');
    await expect(admin).toHaveAttribute('data-pet-clip', 'needs-care');
    await admin.scrollIntoViewIfNeeded();
    await expect(admin).toHaveAttribute('data-pet-motion', 'playing');
    await page.clock.runFor(512);
    await page.getByLabel('Pulih setelah tindakan').check();
    await page.getByLabel('Representasi').selectOption('group');
    await expect(page.getByText('Kelompok · 12 tanaman')).toBeVisible();
    await expect(admin).toHaveCount(1);
    await page.getByRole('button', {name: 'Siram', exact: true}).click();
    const adminWater = await samplePlayback(page, admin, slug, watering);
    expect(adminWater[0].clip).toBe('water-recover');
    expect(adminWater.at(-1)?.clip).toBe('idle');
    expect(member.careRecords).toHaveLength(0);
    await admin.screenshot({path: `${review(slug)}/admin-pulih.png`});

    await page.goto(home, {waitUntil: 'domcontentloaded'});
    const habitat = page.locator('.gh-subject').locator(drawing(slug));
    const habitatAmbient = await samplePlayback(page, habitat, slug, ambient);
    expect(habitatAmbient).toEqual(adminAmbient);
    await habitat.screenshot({path: `${review(slug)}/member-ambient.png`});
    await page.getByRole('button', {name: `Lihat detail ${plants[slug]}`}).click();
    const dialog = page.getByRole('dialog');
    const detailAmbient = await samplePlayback(page, dialog.locator(drawing(slug)), slug, ambient);
    expect(detailAmbient).toEqual(adminAmbient);
    await dialog.locator(drawing(slug)).screenshot({path: `${review(slug)}/member-detail.png`});

    plant.visualState = 'wilted';
    await page.route('**/api/v1/member/cultivations/7/care-actions', route => {
      plant.visualState = 'normal';
      return route.fallback();
    });
    await page.goto(home, {waitUntil: 'domcontentloaded'});
    await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care', {timeout: 12_000});
    await page.getByRole('button', {name: 'Rawat', exact: true}).click();
    const care = dialog.locator(drawing(slug));
    await expect(care).toHaveAttribute('data-pet-clip', 'needs-care');
    await expect(care).toHaveAttribute('data-pet-motion', 'playing');
    await page.clock.runFor(512);
    await dialog.getByRole('button', {name: /^Sudah siram/i}).click();
    await expect(care).toHaveAttribute('data-pet-clip', 'water-recover');
    const memberWater = await samplePlayback(page, care, slug, watering);
    expect(memberWater).toEqual(adminWater);
    expect(member.careRecords).toHaveLength(1);
    await care.screenshot({path: `${review(slug)}/member-pulih.png`});
    await writeFile(`${review(slug)}/playback.json`, JSON.stringify({version: version(slug), ambient, watering,
      adminAmbient, habitatAmbient, detailAmbient, adminWater, memberWater}, null, 2));
  });
}

for (const slug of reviewedSpecies) {
  test(`${plants[slug]} playback preserves its pose when paused, hidden, or offscreen`, async ({page}) => {
    test.setTimeout(60_000);
    await page.setViewportSize({width: 390, height: 844});
    await adminFixture(page);
    await freezeClock(page);
    await page.goto(preview(slug));
    const visual = scene(page, slug);
    await samplePlayback(page, visual, slug, [512]);
    const pose = () => visual.locator('[data-rig-layer]').evaluateAll(layers => layers.map(layer => layer.getAttribute('transform')));
    const paused = await pose();
    await page.getByRole('button', {name: 'Jeda', exact: true}).click();
    await expect(visual).toHaveAttribute('data-pet-motion', 'paused');
    await page.clock.runFor(1024);
    expect(await pose()).toEqual(paused);
    await page.getByRole('button', {name: 'Lanjutkan', exact: true}).click();
    await samplePlayback(page, visual, slug, [512]);
    expect(await pose()).not.toEqual(paused);

    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', {value: 'hidden', configurable: true});
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await expect(visual).toHaveAttribute('data-pet-motion', 'paused');
    const hidden = await pose();
    await page.clock.runFor(1024);
    expect(await pose()).toEqual(hidden);
    await page.evaluate(() => {
      Reflect.deleteProperty(document, 'visibilityState');
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await samplePlayback(page, visual, slug, [512]);
    expect(await pose()).not.toEqual(hidden);

    const container = visual.locator('..');
    await container.evaluate(element => {element.style.transform = 'translateX(120vw)';});
    await expect(visual).toHaveAttribute('data-pet-motion', 'paused');
    const offscreen = await pose();
    await page.clock.runFor(1024);
    expect(await pose()).toEqual(offscreen);
    await container.evaluate(element => {element.style.transform = '';});
    await samplePlayback(page, visual, slug, [512]);
    expect(await pose()).not.toEqual(offscreen);
  });
}

const comparisons: {slug: 'kangkung' | 'sorgum'; targets: {clip: string; moment: number; spot?: Point; baselineLimit?: number}[]}[] = [
  {slug: 'kangkung', targets: [
    {clip: 'canopy-sway', moment: 2390, spot: [350, 62], baselineLimit: 160},
    {clip: 'sway-wave', moment: 1000, spot: [234, 133], baselineLimit: 1300},
  ]},
  {slug: 'sorgum', targets: [
    {clip: 'wind-gust', moment: 2000, spot: [448, 250], baselineLimit: 80},
    {clip: 'panicle-sway', moment: 1000},
  ]},
];

for (const {slug, targets} of comparisons) test(`${plants[slug]} retains the same clip and time when comparing historical and production anatomy`, async ({page}) => {
  test.setTimeout(60_000);
  await adminFixture(page);
  await page.goto(preview(slug));
  await page.getByRole('button', {name: 'Inspeksi Animasi', exact: true}).click();
  const visual = page.getByRole('img', {name: `${plants[slug]} saat dianimasikan`});
  const versions = page.getByRole('combobox', {name: 'Versi', exact: true});
  const clips = page.getByRole('combobox', {name: 'Gerakan', exact: true});
  const time = page.getByRole('slider', {name: 'Posisi klip'});
  await expect(visual).toHaveAttribute('data-pet-version', '1.1.0');
  const componentSizes = [];
  for (const {clip, moment, spot, baselineLimit} of targets) {
    await clips.selectOption(clip);
    await seek(page, moment);
    for (const [value, build] of [['1', '1.0.0'], ['1.1', '1.1.0']]) {
      await versions.selectOption(value);
      await expect(visual).toHaveAttribute('data-pet-version', build);
      await expect(visual).toHaveAttribute('data-pet-clip', clip);
      await expect(time).toHaveValue(String(moment));
      const still = slug === 'sorgum' ? wiltedSkin(slug) : `/assets/pets/${slug}/v${value}/wilted.webp`;
      await expect(page.locator(`img[src="${still}"]`)).toBeVisible();
      await visual.screenshot({path: `.artifacts/pet-animation/${slug}-v1.1/comparison/${clip}-${moment}-v${value}.png`});
      if (spot && baselineLimit) {
        const size = await visibleComponentAt(visual, spot);
        componentSizes.push({clip, moment, spot, build, size});
        if (value === '1') {
          expect(size).toBeGreaterThan(0);
          expect(size).toBeLessThan(baselineLimit);
        } else if (size !== 0) {
          expect(size).toBeGreaterThan(baselineLimit);
        }
      }
      await page.getByLabel('Tampilkan titik kontak').check();
      const {geometry} = assets(slug, `v${value}`);
      await expect(visual.locator('[data-moving-chain]')).toHaveCount(geometry.stemChains.length);
      await page.getByLabel('Tampilkan titik kontak').uncheck();
    }
  }
  await writeFile(`.artifacts/pet-animation/${slug}-v1.1/comparison/components.json`, JSON.stringify(componentSizes, null, 2) + '\n');
  await page.getByRole('button', {name: 'Simulasi Tampilan Anggota', exact: true}).click();
  await expect(scene(page, slug)).toHaveAttribute('data-pet-version', '1.1.0');
});

test('all plant renderers fit member and administrator views at eight viewport sizes', async ({page}) => {
  test.setTimeout(240_000);
  const ledger = [[320, 568], [341, 760], [360, 800], [390, 844], [430, 932], [768, 1024], [1366, 768], [1440, 900]]
    .map(([width, height]) => ({width, height, administrator: [] as Species[], habitat: [] as Species[], care: [] as Species[]}));
  await page.setViewportSize({width: 390, height: 844});
  await adminFixture(page);
  await page.route('**/assets/pets/**', route => route.fulfill({path: `public${new URL(route.request().url()).pathname}`}));
  const {member} = await plantFixture(page, 'kangkung');
  const selections = {sorgum: '1', kangkung: '7', sawi: '8', selada: '9', melon: '10', semangka: '11', cabai: '12'};
  for (const slug of ['sawi', ...reviewedSpecies] as const) member.cultivations.push(fixturePet(selections[slug], slug));
  const documentWidth = () => page.evaluate(() => document.documentElement.scrollWidth);

  await page.goto(preview('sorgum'), {waitUntil: 'domcontentloaded'});
  const selector = page.getByRole('combobox', {name: 'Jenis Pet'});
  for (const slug of slugs) {
    await selector.selectOption(slug);
    const admin = scene(page, slug);
    await expect(admin).toHaveAttribute('data-pet-version', version(slug), {timeout: 20_000});
    for (const {width, height, administrator} of ledger) {
      await page.setViewportSize({width, height});
      await expect(admin).toBeVisible();
      expect(await documentWidth(), `${slug} admin ${width}×${height}`).toBeLessThanOrEqual(width);
      administrator.push(slug);
    }
  }

  member.selectedCultivations.tunas = selections.sorgum;
  await page.goto(home, {waitUntil: 'domcontentloaded'});
  const dialog = page.getByRole('dialog');
  for (const slug of slugs) {
    if (slug !== 'sorgum') {
      await page.getByRole('button', {name: 'Pilih Pet', exact: true}).click();
      await dialog.getByRole('button', {name: new RegExp(plants[slug])}).click();
    }
    const habitat = page.locator('.gh-subject').locator(drawing(slug));
    await expect(habitat).toHaveAttribute('data-pet-version', version(slug), {timeout: 20_000});
    for (const {width, height, habitat: verified} of ledger) {
      await page.setViewportSize({width, height});
      expect(await documentWidth(), `${slug} Beranda ${width}×${height}`).toBeLessThanOrEqual(width);
      verified.push(slug);
    }
    await page.getByRole('button', {name: 'Rawat', exact: true}).click();
    const care = dialog.locator(drawing(slug));
    await expect(care).toBeVisible();
    for (const {width, height, care: verified} of ledger) {
      await page.setViewportSize({width, height});
      const bounds = await care.boundingBox();
      expect(bounds?.x, `${slug} care left at ${width}×${height}`).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width, `${slug} care right at ${width}×${height}`).toBeLessThanOrEqual(width + 1);
      if (reviewedSpecies.some(plant => plant === slug) && (width === 320 || width === 390)) {
        await care.screenshot({path: `${review(slug)}/care-${width}.png`});
      }
      verified.push(slug);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }

  for (const slug of reviewedSpecies) {
    await mkdir(review(slug), {recursive: true});
    await writeFile(`${review(slug)}/viewports.json`, JSON.stringify(ledger, null, 2) + '\n');
  }
});
