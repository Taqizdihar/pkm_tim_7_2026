import { expect, test, type Page } from '@playwright/test';
import { cultivationProgressPath, cultivationTutorials, writtenCultivationGuides, type CultivationProgress } from '../../backend/src/content/cultivation.ts';
import { advanceCultivationProgress, parseCultivationUpdate } from '../../backend/src/modules/member/cultivation-progress.ts';
import { fixtureCatalog, fixturePet, memberFixture } from './memberFixture';

const library = '/?screen=tutorial_budidaya';
const clip = (page: Page) => page.locator('.cultivation-scene svg[data-pet-clip]');
const assets = '/assets/cultivation-tutorials/v1/';
const shot = (page: Page, name: string) => page.screenshot({path: `.artifacts/phase-11a/${name}.png`, fullPage: true});
const ok = (data: unknown) => ({json: {success: true, data}});

async function member(page: Page, hasPets = false, authenticated = true) {
  const {states} = await memberFixture(page, authenticated, {empty: !hasPets});
  const writes: string[] = [];
  const requests: string[] = [];
  let account = 'a';
  const progress = new Map<string, CultivationProgress>();
  page.on('request', req => {
    const path = new URL(req.url()).pathname;
    requests.push(path);
    if (req.method() !== 'GET' && path.startsWith('/api/v1/')) writes.push(`${req.method()} ${path}`);
    if (path === '/api/v1/auth/login') account = req.postDataJSON().identifier.includes('anggota.b') ? 'b' : 'a';
  });
  const catalog = {
    ...fixtureCatalog,
    species: [...cultivationTutorials, ...writtenCultivationGuides].map(({slug}) => {
      const {species} = fixturePet(slug, slug);
      return {
        name: species.name, slug, categoryId: species.type === 'tunas' ? '1' : species.type === 'koki' ? '2' : '3',
        media: [{stateKey: 'normal', storagePath: species.images.normal}], careActions: [], shortNote: '',
        ...(slug === 'sorgum' ? {guides: [{title: 'Panduan dari CMS', bodyText: 'Isi dari pengelola.'}]} : {}),
      };
    }),
  };
  await page.route('**/api/v1/catalog', route => route.fulfill(ok(catalog)));
  await page.route(`**/api/v1${cultivationProgressPath}`, route => {
    const value = progress.get(account) ?? {schemaVersion: 1, tutorials: {}};
    if (route.request().method() === 'GET') return route.fulfill(ok(value));
    const {change, tutorial} = parseCultivationUpdate(route.request().postDataJSON());
    const next = advanceCultivationProgress(value, tutorial, change, new Date());
    const updated = {schemaVersion: 1 as const, tutorials: {...value.tutorials, [tutorial.id]: next}};
    progress.set(account, updated);
    return route.fulfill(ok(updated));
  });
  return {states, catalog, requests, writes, progress};
}

test('member can learn without Pets, resume, replay, and finish without creating farm activity', async ({page}) => {
  test.setTimeout(60000);
  await page.setViewportSize({width: 390, height: 844});
  const {requests, writes, progress, states} = await member(page);
  await page.goto('/?screen=beranda');
  await page.getByRole('button', {name: 'Tutorial Budidaya', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Tutorial Budidaya', exact: true})).toBeVisible();
  await expect(page.getByRole('heading', {name: 'Pet Saya'})).toHaveCount(0);
  await expect(page.getByRole('button', {name: /Selada.*Belum dimulai/})).toBeVisible();
  expect(requests.filter(path => path.startsWith(assets))).toEqual([]);
  await shot(page, '01-daftar');
  const search = page.getByRole('searchbox', {name: 'Cari tutorial atau panduan'});
  await search.fill('caisim');
  await expect(page.getByRole('button', {name: /^Sawi/})).toBeVisible();
  await expect(page.getByRole('button', {name: /^Selada/})).toHaveCount(0);
  await search.fill('');
  await page.getByRole('button', {name: /^Mas|^Ikan Mas/}).click();
  await expect(page.getByRole('heading', {name: 'Pilih kolam pembesaran'})).toBeVisible();
  await page.getByRole('button', {name: 'Daftar tutorial'}).click();
  const started = Date.now();
  await page.getByRole('button', {name: /^Sorgum/}).click();
  await expect(page).toHaveURL(/species=sorgum/);
  await expect(page.getByRole('heading', {name: 'Siapkan lahan'})).toBeVisible();
  await expect(clip(page)).toHaveAttribute('data-pet-clip', 'sorgum-lahan');
  const elapsed = Date.now() - started;
  const transferred = await page.evaluate(prefix => performance.getEntriesByType('resource')
    .map(entry => entry as PerformanceResourceTiming).filter(entry => new URL(entry.name).pathname.startsWith(prefix))
    .reduce((bytes, entry) => bytes + entry.encodedBodySize, 0), assets);
  console.log(`First Sorgum scene: ${elapsed} ms from click to renderer, ${transferred} encoded resource bytes.`);
  expect(requests.filter(path => path.startsWith(assets) && path.endsWith('.json'))).toEqual([`${assets}sorgum-lahan.json`]);
  await shot(page, '02-buka-tutorial');
  await page.getByText('Panduan dari CMS', {exact: true}).click();
  await expect(page.getByText('Isi dari pengelola.')).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', {name: 'Tutorial Budidaya', exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Lanjutkan belajar'}).click();
  await page.getByRole('button', {name: 'Lanjut', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Tanam benih sorgum'})).toBeVisible();
  await shot(page, '03-tanam');
  await page.getByRole('button', {name: 'Jeda animasi', exact: true}).click();
  await expect(clip(page)).toHaveAttribute('data-pet-motion', 'paused');
  const beforePause = await clip(page).innerHTML();
  await page.waitForTimeout(170);
  expect(await clip(page).innerHTML()).toBe(beforePause);
  await page.getByRole('button', {name: 'Ulangi animasi'}).click();
  await expect(clip(page)).toHaveAttribute('data-pet-motion', 'playing');
  await page.getByRole('button', {name: 'Kembali', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Siapkan lahan'})).toBeVisible();
  await page.getByRole('button', {name: 'Lanjut', exact: true}).click();
  await expect.poll(() => progress.get('a')?.tutorials['budidaya.sorgum'].currentStepId).toBe('sorgum.benih');
  await page.reload();
  await expect(page.getByRole('heading', {name: 'Tanam benih sorgum'})).toBeVisible();
  await page.getByRole('button', {name: 'Lanjut', exact: true}).click();
  await expect(page.getByText('Ilustrasi pertumbuhan · waktu dipercepat')).toBeVisible();
  await shot(page, '05-tumbuh');
  for (let i = 0; i < 3; i++) await page.getByRole('button', {name: 'Lanjut', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Panen dan manfaatkan sorgum'})).toBeVisible();
  await shot(page, '06-panen');
  await page.getByRole('button', {name: 'Selesaikan tutorial'}).click();
  await expect(page.getByRole('heading', {name: 'Tutorial selesai!'})).toBeVisible();
  await expect(page).toHaveURL(/step=selesai/);
  await page.reload();
  await expect(page.getByRole('heading', {name: 'Tutorial selesai!'})).toBeVisible();
  await shot(page, '07-selesai');
  await page.getByRole('button', {name: 'Tambah Pet', exact: true}).click();
  const form = page.getByRole('dialog', {name: 'Tambah Pet'});
  await expect(form.getByRole('radio', {name: 'Sorgum', exact: true})).toBeChecked();
  await expect(form.getByRole('checkbox')).not.toBeChecked();
  await page.keyboard.press('Escape');
  await page.getByRole('button', {name: 'Tanya Tani', exact: true}).first().click();
  await expect(page.locator('#consultation-question')).toHaveValue(/mulai menanam sorgum/);
  expect(states.a.chats).toHaveLength(0);
  expect(states.a.cultivations).toHaveLength(0);
  expect(states.a.careRecords).toHaveLength(0);
  expect(states.a.totalPoints).toBe(0);
  expect(states.a.schedules).toHaveLength(0);
  expect([...new Set(writes)]).toEqual([`PATCH /api/v1${cultivationProgressPath}`]);
  await page.goto(library + '&species=sorgum');
  await page.getByRole('button', {name: 'Ulangi tutorial'}).click();
  await expect(page.getByRole('heading', {name: 'Siapkan lahan'})).toBeVisible();
  await expect.poll(() => progress.get('a')?.tutorials['budidaya.sorgum'].visitedStepIds).toEqual(['sorgum.lahan']);
});

test('published catalog rules, Pet detail entry, and account-specific re-login', async ({page}) => {
  const {catalog, progress} = await member(page, true, false);
  await page.goto(library + '&species=sorgum&step=sorgum.bibit');
  await page.locator('form input').first().fill('anggota.a');
  await page.locator('form input[type=password]').fill('Synthetic fixture password');
  await page.getByRole('button', {name: 'Masuk', exact: true}).click();
  await expect(page.getByRole('heading', {name: 'Amati pertumbuhan bibit'})).toBeVisible();
  await expect.poll(() => progress.get('a')?.tutorials['budidaya.sorgum'].currentStepId).toBe('sorgum.bibit');
  await page.getByRole('button', {name: 'Beranda', exact: true}).click();
  await page.getByRole('button', {name: 'Lihat detail Sorgum'}).click();
  await page.getByRole('button', {name: 'Pelajari cara budidaya'}).click();
  await expect(page).toHaveURL(/species=sorgum$/);
  await expect(page.getByRole('heading', {name: 'Amati pertumbuhan bibit'})).toBeVisible();
  const logout = async () => {
    await page.goto('/?screen=pengaturan');
    await page.getByRole('button', {name: /Keluar ke layar awal/}).click();
    await page.getByRole('dialog').getByRole('button', {name: 'Ya, keluar', exact: true}).click();
  };
  const login = async (name: string) => {
    await page.locator('form input').first().fill(name);
    await page.locator('form input[type=password]').fill('Synthetic fixture password');
    await page.getByRole('button', {name: 'Masuk', exact: true}).click();
  };
  await logout();
  await login('anggota.b');
  await page.goto(library);
  await expect(page.getByRole('button', {name: /^Sorgum.*Belum dimulai/})).toBeVisible();
  await logout();
  await login('anggota.a');
  await page.goto(library);
  await expect(page.getByRole('heading', {name: 'Lanjutkan Sorgum'})).toBeVisible();
  catalog.species = catalog.species.filter(item => item.slug !== 'sorgum');
  await page.goto(library + '&species=sorgum');
  await expect(page.getByRole('heading', {name: 'Tutorial tidak tersedia'})).toBeVisible();
});

test('viewport, keyboard, reduced motion, and failure fallback', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'});
  await member(page);
  await page.goto(library + '&species=kangkung&step=kangkung.siram');
  await expect(page.getByRole('img', {name: /Ilustrasi periksa kelembapan/})).toBeVisible();
  await expect(page.getByRole('button', {name: 'Jeda animasi'})).toHaveCount(0);
  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({width, height: 800});
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const next = page.getByRole('button', {name: 'Lanjut', exact: true});
    await next.evaluate(el => el.scrollIntoView({block: 'nearest'}));
    const box = (await next.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    const obstruction = await next.evaluate(el => {
      const rect = el.getBoundingClientRect();
      return !el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
    });
    expect(obstruction, `Next button at ${width}px`).toBe(false);
  }
  await page.setViewportSize({width: 390, height: 844});
  await shot(page, '04-siram');
  await page.getByRole('button', {name: 'Lanjut', exact: true}).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', {name: 'Rawat daun dan batang'})).toBeVisible();
  await page.route('**/kangkung-panen.json', route => route.fulfill({status: 200, json: {invalid: true}}));
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await page.getByRole('button', {name: 'Lanjut', exact: true}).click();
  await expect(page.getByText('Paket adegan gagal dimuat.', {exact: false})).toBeVisible();
  await expect(page.getByRole('img', {name: 'Ilustrasi panen pucuk kangkung'})).toBeVisible();
});

test('admin can play all 42 production clips with no member writes', async ({page}) => {
  test.setTimeout(120_000);
  const writes: string[] = [];
  page.on('request', req => {if (req.method() !== 'GET') writes.push(req.url());});
  await page.route('**/api/v1/admin/**', route => route.fulfill(ok(route.request().url().endsWith('/auth/me') ? {id:'1',name:'Penguji'} : [])));
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto('/admin/guides');
  await page.getByRole('link', {name: 'Tutorial animasi'}).click();
  await expect(page).toHaveURL(/\/admin\/guides\/tutorials$/);
  await expect(page.getByRole('heading', {name: 'Pratinjau Tutorial Budidaya'})).toBeVisible({timeout: 15000});
  await page.getByRole('button', {name: 'Lebar ponsel'}).click();
  expect((await page.locator('.cultivation-preview').boundingBox())!.width).toBeLessThanOrEqual(390);
  await page.getByRole('button', {name: 'Lebar penuh'}).click();
  for (const tutorial of cultivationTutorials) {
    await page.getByRole('combobox', {name: 'Jenis tanaman', exact: true}).selectOption(tutorial.slug);
    for (const [index, step] of tutorial.steps.entries()) {
      await page.getByRole('button', {name: `${index + 1}. ${step.title}`, exact: true}).click();
      await expect(clip(page)).toHaveAttribute('data-pet-clip', step.clip);
      await expect(clip(page)).toHaveAttribute('data-pet-motion', 'playing');
      await expect(page.getByText('Paket valid', {exact: true})).toBeVisible();
      const url = await clip(page).locator('image').first().getAttribute('href');
      expect(url).toContain(assets);
    }
  }
  await shot(page, '08-pratinjau-admin');
  expect(writes).toEqual([]);
});
