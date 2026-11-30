import {readFileSync} from 'node:fs';
import {mkdir, writeFile} from 'node:fs/promises';
import {expect, test, type Locator, type Page} from '@playwright/test';
import type {PetAnimationManifest, Point} from '../../src/features/pets/animation/types.ts';
import {fixtureCatalog, fixturePet, memberFixture} from './memberFixture.ts';

type Species = 'sorgum' | 'kangkung';
type Geometry = {
  sourceDimensions: Point;
  rootContacts: Point[];
  soilTarget: Point;
  stemChains: {layers: string[]}[];
  leafTips: {layer: string; point: Point}[];
};
const plants = {sorgum: 'Sorgum', kangkung: 'Kangkung'} as const;
const slugs = Object.keys(plants) as Species[];
const version = '1.0.0';
const plantProps: {'water-stream': {targetOffset: Point}} = JSON.parse(readFileSync(
  new URL('../../scripts/plant-care-props.json', import.meta.url), 'utf8'));
const home = '/?screen=beranda';
const review = (slug: Species) => `.artifacts/pet-animation/${slug}-v1/parity`;
const preview = (slug: Species) => `/admin/pet-animation-preview?species=${slug}`;
const drawing = (slug: Species) => `svg[data-pet-species="${slug}"]`;
const skin = (slug: Species) => `/assets/generated/${slug}.webp`;
const wiltedSkin = (slug: Species) => slug === 'sorgum'
  ? '/assets/generated/sorgum-wilted.webp' : '/assets/pets/kangkung/v1/wilted.webp';
const scene = (page: Page, slug: Species) => page.locator('.admin-animation-canvas-production').locator(drawing(slug));

function assets(slug: Species) {
  const manifest: PetAnimationManifest = JSON.parse(readFileSync(
    new URL(`../../public/assets/pets/${slug}/v1/manifest.json`, import.meta.url), 'utf8'));
  const geometry: Geometry = JSON.parse(readFileSync(new URL(`../../scripts/${slug}-v1-layers.json`, import.meta.url), 'utf8'));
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

async function samplePlayback(page: Page, visual: Locator, steps: number[]) {
  await expect(visual).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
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
    await expect(visual).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
    await expect(visual).toHaveAttribute('viewBox', `0 0 ${manifest.canvas.width} ${manifest.canvas.height}`);
    await expect(page.getByRole('combobox', {name: 'Versi', exact: true}).locator('option')).toHaveText(['V1.0']);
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
    await expect(visual.locator('[data-moving-chain]')).toHaveCount(geometry.stemChains.length);
    for (const name of ['Batas kanvas kebun', 'Lintasan daun 1', slug === 'sorgum' ? 'Lintasan malai' : 'Lintasan tajuk 1']) {
      await expect(visual.locator('polyline title').filter({hasText: new RegExp(`^${name}$`)})).toHaveCount(1);
    }
    await expect(visual.locator('.layered-pet__guides text').filter({hasText: /Mulut|Paruh|Pijakan|Ujung ekor/})).toHaveCount(0);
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
    await page.route('**/assets/pets/kangkung/v1/manifest.json', async route => {
      await waiting;
      await route.continue();
    });
    const selector = page.getByRole('combobox', {name: 'Jenis Pet'});
    const loading = page.waitForRequest('**/assets/pets/kangkung/v1/manifest.json');
    await selector.selectOption('kangkung');
    await loading;
    const fetched = page.waitForResponse('**/assets/pets/kangkung/v1/manifest.json');
    await selector.selectOption('sorgum');
    release();
    await fetched;
    await expect(visual).toHaveAttribute('data-pet-species', 'sorgum');
    await expect(page.getByRole('img', {name: 'Kangkung saat dianimasikan'})).toHaveCount(0);
    await expect(page.getByLabel('Tampilkan titik kontak')).not.toBeChecked();
    await expect(clips).toHaveValue('idle');
  });

  test(`${plants[slug]} admin, Beranda, detail and confirmed watering render the same sampled poses`, async ({page}) => {
    test.setTimeout(90_000);
    await page.setViewportSize({width: 390, height: 844});
    await adminFixture(page);
    const {member, plant} = await plantFixture(page, slug);
    await freezeClock(page);
    await mkdir(review(slug), {recursive: true});
    const ambient = [16, 512, 1792, 2784, 1328, 3408];
    const watering = [16, 512, 896, 832, 864, 1392];

    await page.goto(preview(slug));
    const admin = scene(page, slug);
    const adminAmbient = await samplePlayback(page, admin, ambient);
    expect(adminAmbient.map(pose => pose.clip)).toContain('breeze-left');
    expect(adminAmbient[1].layers).not.toEqual(adminAmbient[2].layers);
    await admin.screenshot({path: `${review(slug)}/admin-ambient.png`});
    await page.goto(preview(slug));
    await expect(admin).toHaveAttribute('data-pet-motion', 'playing');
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
    const adminWater = await samplePlayback(page, admin, watering);
    expect(adminWater[0].clip).toBe('water-recover');
    expect(adminWater.at(-1)?.clip).toBe('idle');
    expect(member.careRecords).toHaveLength(0);
    await admin.screenshot({path: `${review(slug)}/admin-pulih.png`});

    await page.goto(home);
    const habitat = page.locator('.gh-subject').locator(drawing(slug));
    const habitatAmbient = await samplePlayback(page, habitat, ambient);
    expect(habitatAmbient).toEqual(adminAmbient);
    await habitat.screenshot({path: `${review(slug)}/member-ambient.png`});
    await page.getByRole('button', {name: `Lihat detail ${plants[slug]}`}).click();
    const dialog = page.getByRole('dialog');
    const detailAmbient = await samplePlayback(page, dialog.locator(drawing(slug)), ambient);
    expect(detailAmbient).toEqual(adminAmbient);
    await dialog.locator(drawing(slug)).screenshot({path: `${review(slug)}/member-detail.png`});

    plant.visualState = 'wilted';
    await page.route('**/api/v1/member/cultivations/7/care-actions', route => {
      plant.visualState = 'normal';
      return route.fallback();
    });
    await page.goto(home);
    await expect(habitat).toHaveAttribute('data-pet-clip', 'needs-care');
    await page.getByRole('button', {name: 'Rawat', exact: true}).click();
    const care = dialog.locator(drawing(slug));
    await expect(care).toHaveAttribute('data-pet-clip', 'needs-care');
    await expect(care).toHaveAttribute('data-pet-motion', 'playing');
    await page.clock.runFor(512);
    await dialog.getByRole('button', {name: /^Sudah siram/i}).click();
    await expect(care).toHaveAttribute('data-pet-clip', 'water-recover');
    const memberWater = await samplePlayback(page, care, watering);
    expect(memberWater).toEqual(adminWater);
    expect(member.careRecords).toHaveLength(1);
    await care.screenshot({path: `${review(slug)}/member-pulih.png`});
    await writeFile(`${review(slug)}/playback.json`, JSON.stringify({version, ambient, watering,
      adminAmbient, habitatAmbient, detailAmbient, adminWater, memberWater}, null, 2));
  });
}

for (const [width, height] of [[320, 568], [341, 760], [360, 800], [390, 844], [430, 932], [768, 1024], [1366, 768], [1440, 900]]) {
  test(`both plant renderers fit member and administrator views at ${width}×${height}`, async ({page}) => {
    test.setTimeout(60_000);
    await page.setViewportSize({width, height});
    await adminFixture(page);
    const {member} = await plantFixture(page, 'kangkung');
    for (const slug of slugs) {
      await page.goto(preview(slug));
      const admin = scene(page, slug);
      await expect(admin).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
      await expect(admin).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      member.selectedCultivations.tunas = slug === 'sorgum' ? '1' : '7';
      await page.goto(home);
      const habitat = page.locator('.gh-subject').locator(drawing(slug));
      await expect(habitat).toHaveAttribute('data-pet-version', version, {timeout: 12_000});
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.getByRole('button', {name: 'Rawat', exact: true}).click();
      const care = page.getByRole('dialog').locator(drawing(slug));
      await expect(care).toBeVisible();
      const bounds = await care.boundingBox();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
      if (width === 320 || width === 390) await care.screenshot({path: `${review(slug)}/care-${width}.png`});
    }
  });
}
