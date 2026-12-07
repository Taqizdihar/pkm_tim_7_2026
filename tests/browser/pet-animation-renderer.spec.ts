import {expect as baseExpect, test, type Page} from '@playwright/test';
import {fixtureCatalog, fixturePet, memberFixture} from './memberFixture';

const expect = baseExpect.configure({timeout: 20_000});
test.use({serviceWorkers: 'block'});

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
  const bubble = habitat.locator('.pet-expression');
  await expect(bubble).not.toHaveAttribute('data-expression-anchor', 'rig');
  await habitat.getByRole('button', {name: /Elus/}).click();
  await expect(bubble).toHaveClass(/is-visible/);
});

test('a late SVG image error falls back to the original image', async ({page}) => {
  await openHen(page);
  const visual = page.locator('.gh-habitat [data-pet-visual]');
  await expect(visual.locator('.layered-pet')).toBeVisible();
  await visual.locator('[data-rig-layer="wing-near"] image').dispatchEvent('error');
  await expect(visual).toHaveAttribute('data-pet-visual', 'failed');
  await expect(visual.getByAltText('Ayam petelur')).toBeVisible();
});

test('a loaded texture can animate without the newer timeout, decode and media events APIs', async ({page}) => {
  await page.addInitScript(() => {
    Object.defineProperty(AbortSignal, 'timeout', {value: undefined});
    HTMLImageElement.prototype.decode = () => Promise.reject(new Error('decode unavailable'));
    const matchMedia = window.matchMedia.bind(window);
    window.matchMedia = query => {
      const media = matchMedia(query);
      if (query === '(prefers-reduced-motion: reduce)') {
        Object.defineProperty(media, 'addEventListener', {value: undefined});
        Object.defineProperty(media, 'removeEventListener', {value: undefined});
      }
      return media;
    };
  });
  await openHen(page);
  const visual = page.locator('.gh-habitat .layered-pet');
  await expect(visual).toHaveAttribute('data-pet-motion', 'playing');
  await page.emulateMedia({reducedMotion: 'reduce'});
  await expect(visual).toHaveAttribute('data-pet-motion', 'static');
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

for (const device of [{width: 1365, height: 768}, {width: 390, height: 844}]) {
  test.describe(`Pet motion at ${device.width}×${device.height}`, () => {
    test.use({viewport: device, hasTouch: device.width === 390});

    test('six rigs advance, position their expression and respond to reduced motion', async ({page}, info) => {
      test.setTimeout(150_000);
      const {states} = await memberFixture(page);
      const brokenAssets: string[] = [];
      const pageErrors: string[] = [];
      page.on('requestfailed', request => {
        if (new URL(request.url()).pathname.startsWith('/assets/pets/')) brokenAssets.push(request.url());
      });
      page.on('pageerror', error => pageErrors.push(error.message));
      const scene = page.locator('.gh-pet-scene');
      const visual = scene.locator('.layered-pet');
      const bubble = scene.locator('.pet-expression');

      for (const slug of ['petelur', 'lele', 'nila', 'mas', 'sorgum', 'kangkung']) {
        const pet = fixturePet('1', slug);
        states.a.cultivations = [pet];
        states.a.activePetType = pet.species.type;
        states.a.selectedCultivations[pet.species.type] = pet.id;
        await page.emulateMedia({reducedMotion: 'no-preference'});
        await page.goto('/?screen=beranda');
        await expect(visual).toHaveAttribute('data-pet-species', slug);
        await expect(visual).toHaveAttribute('data-pet-motion', 'playing');
        await expect(bubble).toHaveAttribute('data-expression-anchor', 'rig');
        const anchor = () => bubble.evaluate(el => el.style.getPropertyValue('--expression-x') + el.style.getPropertyValue('--expression-y'));
        const before = await anchor();
        await expect.poll(anchor).not.toBe(before);

        await page.emulateMedia({reducedMotion: 'reduce'});
        await expect(visual).toHaveAttribute('data-pet-motion', 'static');
        await scene.getByRole('button', {name: /Elus/}).click();
        await expect(bubble).toHaveClass(/is-visible/);
        const bounds = await bubble.evaluate(element => {
          const rect = element.getBoundingClientRect();
          const parent = element.parentElement!;
          const scene = parent.getBoundingClientRect();
          const point = Number.parseFloat((element as HTMLElement).style.getPropertyValue('--expression-y'));
          const critical = parent.querySelector('[data-rig-layer="eye"], [data-rig-layer="mouth-interior"]')?.getBoundingClientRect();
          return {left: rect.left - scene.left, right: scene.right - rect.right,
            top: rect.top - scene.top, bottom: scene.bottom - rect.bottom,
            gap: point - (rect.bottom - scene.top), overlapsFace: critical && rect.bottom > critical.top &&
              rect.top < critical.bottom && rect.right > critical.left && rect.left < critical.right};
        });
        const placement = `${slug} at ${device.width}px: ${JSON.stringify(bounds)}`;
        expect(Math.min(bounds.left, bounds.right, bounds.top, bounds.bottom), placement).toBeGreaterThanOrEqual(0);
        expect(bounds.gap, placement).toBeGreaterThanOrEqual(-6);
        expect(bounds.overlapsFace, placement).not.toBe(true);
        if (['petelur', 'mas'].includes(slug)) await scene.screenshot({path: info.outputPath(`${slug}-expression.png`)});
      }
      expect(brokenAssets).toEqual([]);
      expect(pageErrors).toEqual([]);
    });
  });
}

test('member motion choices override the device setting and survive reload', async ({page}) => {
  await page.emulateMedia({reducedMotion: 'reduce'});
  await openHen(page);
  const visual = page.locator('.gh-habitat .layered-pet');
  await expect(visual).toHaveAttribute('data-pet-motion', 'static');
  await page.goto('/?screen=pengaturan');
  const setting = page.getByRole('button', {name: 'Animasi Pet', exact: true});
  await expect(setting).toHaveText('Ikuti pengaturan perangkat');
  await setting.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(setting).toHaveText('Aktifkan animasi Pet');
  await page.reload();
  await expect(setting).toHaveText('Aktifkan animasi Pet');
  await page.goto('/?screen=beranda');
  await expect(visual).toHaveAttribute('data-pet-motion', 'playing');
  const head = visual.locator('[data-rig-layer="head"]');
  const initial = await head.getAttribute('transform');
  await expect.poll(() => head.getAttribute('transform')).not.toBe(initial);
  await page.emulateMedia({reducedMotion: 'no-preference'});
  await page.goto('/?screen=pengaturan');
  await setting.click();
  await page.getByRole('button', {name: 'Nonaktifkan animasi Pet', exact: true}).click();
  await page.goto('/?screen=beranda');
  await expect(visual).toHaveAttribute('data-pet-motion', 'static');
});
