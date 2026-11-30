import {expect, test, type Page} from '@playwright/test';
import {fixtureCatalog, memberFixture} from './memberFixture';

async function openHen(page: Page) {
  const fixture = await memberFixture(page);
  fixture.states.a.activePetType = 'kuning';
  await page.route('**/api/v1/catalog', route => route.fulfill({json: {success: true, data: fixtureCatalog}}));
  await page.goto('/?screen=beranda');
  await expect(page.getByRole('heading', {name: 'Ayam petelur', exact: true})).toBeVisible();
}

test('invalid manifest keeps the original image in the habitat', async ({page}) => {
  const manifests: string[] = [];
  page.on('request', request => {
    if (request.url().includes('/pets/petelur/') && request.url().endsWith('/manifest.json')) manifests.push(request.url());
  });
  await page.route('**/pets/petelur/v1.2/manifest.json', route => route.fulfill({json: {schemaVersion: 2}}));
  await openHen(page);
  const habitat = page.locator('.gh-habitat');
  await expect(habitat.locator('[data-pet-visual]')).toHaveAttribute('data-pet-visual', 'failed');
  await expect(habitat.getByAltText('Ayam petelur')).toHaveAttribute('src', '/assets/generated/ayam-petelur.webp');
  await expect(habitat.locator('.layered-pet')).toHaveCount(0);
  expect(manifests.map(url => new URL(url).pathname)).toEqual(['/assets/pets/petelur/v1.2/manifest.json']);
});

test('a missing essential texture prevents partial rendering', async ({page}) => {
  await page.route('**/pets/petelur/v1.2/variants/wing-folded.webp', route => route.fulfill({status: 404, body: ''}));
  await openHen(page);
  const habitat = page.locator('.gh-habitat');
  await expect(habitat.locator('[data-pet-visual]')).toHaveAttribute('data-pet-visual', 'failed');
  await expect(habitat.getByAltText('Ayam petelur')).toBeVisible();
  await expect(habitat.locator('.layered-pet')).toHaveCount(0);
});

test('a late SVG image error falls back to the original image', async ({page}) => {
  await openHen(page);
  const visual = page.locator('.gh-habitat [data-pet-visual]');
  await expect(visual.locator('.layered-pet')).toBeVisible();
  await visual.locator('[data-rig-layer="wing-near"] image').dispatchEvent('error');
  await expect(visual).toHaveAttribute('data-pet-visual', 'failed');
  await expect(visual.getByAltText('Ayam petelur')).toBeVisible();
});

test('visible motion pauses for hidden pages, obeys reduced motion, and cleans up when navigating', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844});
  await page.addInitScript(() => {
    const observed = new Set<Element>();
    const NativeObserver = window.IntersectionObserver;
    window.IntersectionObserver = class extends NativeObserver {
      private tracked?: Element;
      observe(target: Element) {
        if (target.matches('.layered-pet')) {
          this.tracked = target;
          observed.add(target);
        }
        super.observe(target);
      }
      disconnect() {
        if (this.tracked) observed.delete(this.tracked);
        super.disconnect();
      }
    };
    Object.assign(window, {activePetObservers: () => observed.size});
  });
  await openHen(page);
  const visual = page.locator('.gh-habitat .layered-pet');
  await expect(visual).toHaveAttribute('data-pet-motion', 'playing');
  await expect(visual).toHaveAttribute('data-pet-clip', 'idle');
  const observerCount = () => page.evaluate(() => (window as unknown as {activePetObservers(): number}).activePetObservers());
  expect(await observerCount()).toBe(1);

  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {value: 'hidden', configurable: true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(visual).toHaveAttribute('data-pet-motion', 'paused');
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', {value: 'visible', configurable: true});
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(visual).toHaveAttribute('data-pet-motion', 'playing');

  await page.emulateMedia({reducedMotion: 'reduce'});
  await expect(visual).toHaveAttribute('data-pet-motion', 'static');
  await expect(visual).toHaveAttribute('data-pet-clip', 'neutral');

  await page.locator('.app-nav').getByRole('button', {name: 'Jadwal'}).click();
  await expect(visual).toHaveCount(0);
  expect(await observerCount()).toBe(0);
});
