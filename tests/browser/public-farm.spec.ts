import {expect, test} from '@playwright/test';
import {fixtureCatalog, memberFixture} from './memberFixture';

const artifacts = '.artifacts/phase-11f';
const viewports = [[320, 568], [360, 800], [390, 844], [430, 932], [667, 375],
  [768, 1024], [1024, 768], [1440, 900], [1920, 1080]] as const;
const manifests = ['/assets/pets/petelur/v1.2/manifest.json', '/assets/pets/kangkung/v1.1/manifest.json',
  '/assets/pets/selada/v1/manifest.json'];

test.use({serviceWorkers:'block', reducedMotion:'no-preference'});

for (const [width, height] of viewports) {
  test(`public farm fits and renders all rigs at ${width}×${height}`, async ({page}) => {
    const assets = new Set<string>();
    const privateCalls: string[] = [];
    await memberFixture(page, false);
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (path === '/api/v1/catalog' || path.startsWith('/api/v1/member/')) privateCalls.push(path);
    });
    page.on('response', response => {
      if (response.ok()) assets.add(new URL(response.url()).pathname);
    });
    await page.setViewportSize({width, height});
    await page.goto('/');
    await expect(page.getByRole('heading', {name:'Virtual Farm Assistant'})).toBeVisible();
    await expect(page.getByRole('img', {name:'KWT Dewi Sri'})).toBeVisible();
    await expect(page.getByRole('link', {name:'Masuk', exact:true})).toHaveAttribute('href', '/login');
    await expect(page.getByRole('link', {name:'Daftar', exact:true})).toHaveAttribute('href', '/register');
    await expect(page.locator('.farm-welcome .layered-pet[data-pet-motion="playing"]')).toHaveCount(3);
    expect(manifests.every(path => assets.has(path))).toBe(true);
    expect(assets.has('/assets/generated/garden.webp')).toBe(true);
    expect(privateCalls).toEqual([]);
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    expect(await page.locator('.farm-welcome').evaluate(main => {
      const bounds = (selector: string) => main.querySelector(selector)!.getBoundingClientRect();
      const brand = bounds('header'), scene = bounds('.farm-welcome-scene'), actions = bounds('nav');
      const animals = [...main.querySelectorAll('.layered-pet')].map(el => el.getBoundingClientRect());
      return document.documentElement.scrollWidth <= innerWidth && brand.bottom <= scene.top &&
        scene.bottom <= actions.top && actions.bottom <= innerHeight &&
        animals.every((pet, index) => pet.top >= scene.top && pet.bottom <= scene.bottom && pet.left >= scene.left &&
          pet.right <= scene.right && (index === 0 || animals[index - 1].right <= pet.left));
    })).toBe(true);
    await page.screenshot({path:`${artifacts}/landing-${width}x${height}.png`});
  });
}

test('login and registration logo links return to the farm without reloading and preserve browser history', async ({page}) => {
  await memberFixture(page, false);
  await page.route('**/api/v1/catalog', route => route.fulfill({json:{data:fixtureCatalog}}));
  await page.setViewportSize({width:390, height:844});
  await page.goto('/');
  await expect(page.getByRole('heading', {name:'Virtual Farm Assistant'})).toBeFocused();
  await page.evaluate(() => { document.documentElement.dataset.publicFlow = 'active'; });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', {name:'Masuk', exact:true})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Nomor HP, email, atau username')).toBeVisible();
  await page.locator('.ob-auth-art img').evaluate((image: HTMLImageElement) => image.decode());
  await page.screenshot({path:`${artifacts}/login-390x844.png`, fullPage:true});
  const logo = page.getByRole('link', {name:'KWT Dewi Sri, kembali ke beranda'});
  await expect(logo).toHaveAttribute('href', '/');
  await logo.click();
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/\/login$/);
  await page.goForward();
  await expect(page.getByRole('heading', {name:'Virtual Farm Assistant'})).toBeVisible();
  await page.getByRole('link', {name:'Daftar', exact:true}).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByLabel('Nama lengkap')).toBeVisible();
  await page.locator('.ob-auth-art img').evaluate((image: HTMLImageElement) => image.decode());
  await page.screenshot({path:`${artifacts}/register-390x844.png`, fullPage:true});
  await logo.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('html')).toHaveAttribute('data-public-flow', 'active');

  await page.goto('/?screen=beranda');
  await expect(page).toHaveURL(/\/login$/);
  await page.getByLabel('Nomor HP, email, atau username').fill('anggota.a');
  await page.getByLabel('Kata sandi', {exact:true}).fill('frasa anggota cukup panjang');
  await page.getByRole('button', {name:'Masuk', exact:true}).click();
  await expect(page.getByRole('navigation', {name:'Navigasi utama'})).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('navigation', {name:'Navigasi utama'})).toBeVisible();
});

test('reduced motion and package failures preserve the public scene and account actions', async ({page}) => {
  await memberFixture(page, false);
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/');
  const scene = page.locator('.farm-welcome-scene');
  await expect(scene.locator('.layered-pet')).toHaveCount(0);
  await expect(scene.locator('.pet-visual img')).toHaveCount(3);
  const original = await scene.boundingBox();
  await page.route('**/assets/pets/petelur/v1.2/manifest.json', route => route.fulfill({status:503, body:'unavailable'}));
  await page.route('**/assets/pets/selada/v1/layers/**', route => route.fulfill({status:503, body:'unavailable'}));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(scene.locator('[data-pet-visual="failed"] img')).toHaveCount(2);
  await expect(scene.locator('.layered-pet[data-pet-motion="playing"]')).toHaveCount(1);
  expect(await scene.boundingBox()).toEqual(original);
  await page.getByRole('link', {name:'Daftar', exact:true}).click();
  await expect(page.getByRole('heading', {name:'Buat akun baru'})).toBeVisible();
});
