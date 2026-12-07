import {expect, test} from '@playwright/test';
import {fixtureCatalog, memberFixture} from './memberFixture';

const artifacts = '.artifacts/landing-redesign';
const viewports = [[320, 568], [360, 800], [376, 671], [390, 844], [430, 932], [667, 375],
  [768, 1024], [820, 1180], [1024, 600], [1024, 768], [1440, 900], [1920, 1080], [2560, 1080]] as const;
const manifests = ['/assets/pets/kangkung/v1.1/manifest.json', '/assets/pets/sorgum/v1.1/manifest.json',
  '/assets/pets/petelur/v1.2/manifest.json', '/assets/pets/mas/v1/manifest.json'];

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
    await expect(page.getByRole('heading', {name:'Virtual Farm',exact:true})).toBeVisible();
    await expect(page.locator('.farm-welcome-identity p')).toHaveText('Asisten AI Pemeliharaan Ternak & Tanaman');
    const signIn = page.getByRole('link', {name:'Masuk', exact:true});
    const signUp = page.getByRole('link', {name:'Daftar', exact:true});
    await expect(signIn).toHaveAttribute('href', '/login');
    await expect(signUp).toHaveAttribute('href', '/register');
    await expect(signIn).toHaveCSS('background-color','rgb(28, 121, 81)');
    await expect(signUp).toHaveCSS('border-top-color','rgb(26, 116, 76)');
    await expect(signUp).toHaveCSS('background-color','rgba(227, 252, 250, 0.33)');
    await expect(page.locator('.farm-welcome .layered-pet[data-pet-motion="playing"]')).toHaveCount(4);
    const scene = page.locator('.farm-welcome-landscape img');
    const path = `/assets/generated/farm-landing-${width > height ? 'wide' : 'portrait'}.webp`;
    await expect.poll(() => scene.evaluate((image:HTMLImageElement) => image.complete && image.naturalWidth > 0 && new URL(image.currentSrc).pathname)).toBe(path);
    expect(manifests.every(path => assets.has(path))).toBe(true);
    expect(assets.has(path)).toBe(true);
    expect(privateCalls).toEqual([]);
    await page.evaluate(() => document.fonts.ready.then(() => {}));
    const layout = await page.locator('.farm-welcome').evaluate(main => {
      const bounds = (selector: string) => main.querySelector(selector)!.getBoundingClientRect();
      const brand = bounds('header'), art = bounds('.farm-welcome-landscape'), actions = bounds('nav');
      const [kangkung,sorgum,hen,fish] = [...main.querySelectorAll('.layered-pet')].map(el => el.getBoundingClientRect());
      return {
        edgeToEdge: art.top === 0 && art.left === 0 && art.width === innerWidth && art.height >= innerHeight,
        buttonsInSky: brand.bottom <= actions.top && actions.bottom <= art.height * .45,
        noHorizontalOverflow: document.documentElement.scrollWidth <= innerWidth,
        petsFit: [kangkung,sorgum,hen,fish].every(pet => pet.top >= art.top && pet.bottom <= art.bottom + 1 &&
          pet.left >= art.left && pet.right <= art.right),
        subjectsPlaced: hen.x < kangkung.x && kangkung.x < sorgum.x && fish.x > art.width / 2 &&
          kangkung.bottom < sorgum.bottom && sorgum.bottom < hen.bottom && hen.bottom < fish.bottom,
      };
    });
    expect(layout).toEqual({edgeToEdge:true,buttonsInSky:true,noHorizontalOverflow:true,petsFit:true,subjectsPlaced:true});
    await page.screenshot({path:`${artifacts}/landing-${width}x${height}.png`});
  });
}

test('all four production Pet rigs return to idle and start the next loop', async ({page}) => {
  await memberFixture(page, false);
  await page.setViewportSize({width:376,height:671});
  await page.goto('/');
  const rigs = page.locator('.farm-welcome-scene .layered-pet[data-pet-motion="playing"]');
  await expect(rigs).toHaveCount(4);
  const clips = () => rigs.evaluateAll(elements => elements.map(el => el.getAttribute('data-pet-clip')));
  const idle = ['idle','idle','idle','idle'];
  await expect.poll(clips).toEqual(idle);
  await expect.poll(clips,{timeout:10000}).toEqual(['breeze-left','breeze-left','look-around','swim-up']);
  await expect.poll(clips,{timeout:10000}).toEqual(idle);
  await expect.poll(clips,{timeout:10000}).toEqual(['breeze-right','breeze-right','idle-scratch','mouth-gulp']);
});

test('login and registration logo links return to the farm without reloading and preserve browser history', async ({page}) => {
  await memberFixture(page, false);
  await page.route('**/api/v1/catalog', route => route.fulfill({json:{data:fixtureCatalog}}));
  await page.setViewportSize({width:390, height:844});
  await page.goto('/');
  await expect(page.getByRole('heading', {name:'Virtual Farm',exact:true})).toBeFocused();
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
  await expect(page.getByRole('heading', {name:'Virtual Farm',exact:true})).toBeVisible();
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
  await expect(scene.locator('.pet-visual img')).toHaveCount(4);
  await expect(scene.locator('[data-landing-pet="mas"] img')).toHaveAttribute('src','/assets/generated/ikan-mas.webp');
  const original = await scene.boundingBox();
  await page.route('**/assets/pets/petelur/v1.2/manifest.json', route => route.fulfill({status:503, body:'unavailable'}));
  await page.route('**/assets/pets/sorgum/v1.1/layers/**', route => route.fulfill({status:503, body:'unavailable'}));
  await page.emulateMedia({reducedMotion:'no-preference'});
  await expect(scene.locator('[data-pet-visual="failed"] img')).toHaveCount(2);
  await expect(scene.locator('.layered-pet[data-pet-motion="playing"]')).toHaveCount(2);
  expect(await scene.boundingBox()).toEqual(original);
  await page.getByRole('link', {name:'Daftar', exact:true}).click();
  await expect(page.getByRole('heading', {name:'Buat akun baru'})).toBeVisible();
});
