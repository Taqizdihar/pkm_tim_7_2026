import { test, expect, type Page } from '@playwright/test';
import { fixtureCatalog, memberFixture } from './memberFixture';

const sizes = [
  [320, 568], [341, 760], [360, 800], [390, 844], [393, 852], [412, 915], [430, 932],
  [600, 960], [667, 375], [768, 1024], [820, 1180], [1024, 768],
  [1280, 720], [1366, 768], [1440, 900], [1600, 900], [1920, 1080],
];
const screens = ['beranda', 'pet_saya', 'jadwal', 'jurnal', 'chat_ai', 'chat_history', 'pengaturan', 'rank_petani', 'edit_profile'];
const errors = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  errors.set(page, list);
  page.on('pageerror', error => list.push(error.message));
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
}
async function separate(page: Page, selectors: string[]) {
  const intersections = await page.evaluate(selectors => {
    const boxes = selectors.map(selector => ({ selector, box: document.querySelector(selector)!.getBoundingClientRect() }));
    return boxes.flatMap((a, index) => boxes.slice(index + 1).filter(b =>
      Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left) > 1 &&
      Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top) > 1,
    ).map(b => `${a.selector} overlaps ${b.selector}`));
  }, selectors);
  expect(intersections).toEqual([]);
}
async function checkComposer(page: Page, width: number) {
  await separate(page, ['.consultation-heading', '.consultation-header-actions']);
  await separate(page, ['.consultation-composer-photo', '#consultation-question', '.consultation-send']);
  await separate(page, ['.consultation-composer', '.app-nav', '.consultation-header']);
  const field = page.getByRole('textbox', { name: 'Tulis pertanyaan', exact: true });
  expect(await field.evaluate(element => getComputedStyle(element).resize)).toBe('none');
  expect(await field.evaluate(element => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
  await field.fill('Daun kangkung mulai kuning sejak kemarin.');
  await expect.poll(() => field.evaluate(element => element.scrollHeight <= element.clientHeight + 1)).toBe(true);
  await field.fill('Ceritakan kondisi tanaman dan perawatan terakhir. '.repeat(20));
  await expect.poll(() => field.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(54);
  await separate(page, ['.consultation-composer-photo', '#consultation-question', '.consultation-send']);
  await separate(page, ['.consultation-composer', '.app-nav', '.consultation-header']);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => {
    const last = document.querySelector('.consultation-topics button:last-child')!.getBoundingClientRect();
    const composer = document.querySelector('.consultation-composer')!.getBoundingClientRect();
    return last.bottom <= composer.top - 8;
  })).toBe(true);
  if (width < 1024) {
    expect(await page.evaluate(() => {
      const form = document.querySelector('.consultation-composer')!.getBoundingClientRect();
      const nav = document.querySelector('.app-nav')!.getBoundingClientRect();
      return nav.top - form.bottom;
    })).toBeGreaterThanOrEqual(width < 768 ? 0 : 8);
  }
  if (width >= 768) {
    expect(await page.evaluate(() => {
      const box = (selector: string) => document.querySelector(selector)!.getBoundingClientRect();
      const main = box('.consultation-main');
      return ['.consultation-header-inner', '.consultation-entry-actions button', '.consultation-composer'].every(selector => {
        const bounds = box(selector);
        return Math.abs(bounds.left - main.left) < 1 && Math.abs(bounds.right - main.right) < 1;
      });
    })).toBe(true);
  }
  await noOverflow(page);
}

async function closeStackGap(page: Page, upper: string, lower: string) {
  const gap = await page.evaluate(([upper, lower]) => (
    document.querySelector(lower)!.getBoundingClientRect().top - document.querySelector(upper)!.getBoundingClientRect().bottom
  ), [upper, lower]);
  expect(gap).toBeGreaterThan(0);
  expect(gap).toBeLessThanOrEqual(30);
}

async function adminFixture(page: Page) {
  const pets = ['Sorgum', 'Kangkung darat untuk kebun kelompok', 'Sawi', 'Selada'].map((name, i) => ({ id: String(i + 1), name, status: 'published', updated_at: '2026-11-27T00:00:00Z' }));
  await page.route('**/api/v1/admin/**', route => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown;
    if (path.endsWith('/auth/me')) data = { id: '9', name: 'Layout fixture', csrfToken: 'fixture' };
    else if (path.endsWith('/dashboard')) data = { species: 11, categories: 6, published: 11, draft: 0, guides: 0, recent: pets };
    else if (path.endsWith('/members')) data = { items: [{ id: '10', name: 'Anggota dengan nama lengkap untuk pengujian tampilan', phone_number: '081234567890', username: 'anggota.fixture', email: 'anggota.fixture@example.test', status: 'active', must_change_password: 1, last_login_at: null, created_at: '2026-11-27T00:00:00Z' }], total: 1 };
    else if (path.endsWith('/species')) data = pets;
    else if (path.endsWith('/categories')) data = [{ id: '1', name: 'Tanaman', is_active: 1 }];
    else throw new Error(`Unexpected layout fixture ${path}`);
    return route.fulfill({ json: { success: true, data } });
  });
}

test('composer follows a taller navigation bar and visual viewport changes', async ({ page }) => {
  await memberFixture(page);
  await page.route('**/api/v1/catalog', route => route.fulfill({ status: 503, json: {} }));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/?screen=chat_ai');
  const field = page.getByRole('textbox', { name: 'Tulis pertanyaan', exact: true });
  await field.fill('Daun tanaman mulai menguning. '.repeat(20));
  await page.addStyleTag({ content: '.app-nav__item { font-size: 24px; line-height: 1.5; }' });
  await expect.poll(() => page.evaluate(() => {
    const nav = document.querySelector('.app-nav')!.getBoundingClientRect();
    const form = document.querySelector('.consultation-composer')!.getBoundingClientRect();
    return Math.abs(nav.top - form.bottom) < 1;
  })).toBe(true);
  await field.focus();
  // Emulate the visual-viewport signal from a keyboard without using a real device.
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, 'height', { configurable: true, value: 420 });
    window.visualViewport!.dispatchEvent(new Event('resize'));
  });
  await expect.poll(() => page.locator('.consultation-composer').evaluate(element => Math.round(element.getBoundingClientRect().bottom))).toBe(408);
  await page.evaluate(() => {
    Reflect.deleteProperty(window.visualViewport!, 'height');
    window.visualViewport!.dispatchEvent(new Event('resize'));
  });
  await expect.poll(() => page.evaluate(() => {
    const nav = document.querySelector('.app-nav')!.getBoundingClientRect();
    const form = document.querySelector('.consultation-composer')!.getBoundingClientRect();
    return Math.abs(nav.top - form.bottom) < 1;
  })).toBe(true);
});

for (const [width, height] of sizes) test(`member and CMS layouts have no collisions at ${width}×${height}`, async ({ page }) => {
  test.setTimeout(120000);
  const fixture = await memberFixture(page);
  await page.route('**/api/v1/catalog', route => route.fulfill({ status: 503, json: {} }));
  await page.setViewportSize({ width, height });
  for (const screen of screens) {
    await page.goto(`/?screen=${screen}`);
    await expect(page.locator('.garden-shell')).toBeVisible();
    await noOverflow(page);
    if (screen === 'beranda') {
      await separate(page, ['.gh-today', '.gh-journey', '.gh-main-actions', '.gh-more']);
      await closeStackGap(page, '.gh-today', '.gh-more');
      await closeStackGap(page, '.gh-more', '.gh-journey');
      await closeStackGap(page, '.gh-garden', '.gh-main-actions');
    }
    if (screen === 'chat_ai') await checkComposer(page, width);
    if (screen === 'pengaturan') {
      await closeStackGap(page, '.sc-rank-card', '#sc-text-title');
      await noOverflow(page);
    }
  }
  fixture.states.a.profile.textSize = 'large';
  await page.goto('/?screen=chat_ai');
  await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('18px');
  await checkComposer(page, width);
  await page.getByRole('textbox', { name: 'Tulis pertanyaan', exact: true }).fill('');
  await page.evaluate(() => scrollTo(0, 0));
  if ([360, 393, 412, 768, 1440].includes(width)) await page.screenshot({ path: `.artifacts/responsive-2026-11-27/chat-${width}.png` });
  await page.goto('/?screen=beranda');
  await expect(page.locator('.gh-today')).toBeVisible();
  await separate(page, ['.gh-today', '.gh-journey', '.gh-main-actions', '.gh-more']);
  await noOverflow(page);
  if ([768, 1440].includes(width)) await page.screenshot({ path: `.artifacts/responsive-2026-11-27/home-${width}.png`, fullPage: true });

  await adminFixture(page);
  await page.goto('/admin');
  await expect(page.locator('.admin-recent-list article')).toHaveCount(4);
  await noOverflow(page);
  expect(await page.locator('.admin-list-mark').evaluateAll(elements => elements.every(element => {
    const box = element.getBoundingClientRect(), icon = element.querySelector('svg')!.getBoundingClientRect();
    return box.width >= 40 && box.height >= 40 && Math.abs(box.x + box.width / 2 - icon.x - icon.width / 2) < 1 && Math.abs(box.y + box.height / 2 - icon.y - icon.height / 2) < 1;
  }))).toBe(true);
  for (const row of await page.locator('.admin-recent-list article').all()) {
    expect(await row.evaluate(element => {
      const icon = element.querySelector('.admin-list-mark')!.getBoundingClientRect(), copy = element.querySelector('.admin-list-copy')!.getBoundingClientRect();
      return copy.left >= icon.right + 8;
    })).toBe(true);
  }
  if ([360, 393, 412, 768, 1440].includes(width)) await page.screenshot({ path: `.artifacts/responsive-2026-11-27/admin-${width}.png`, fullPage: true });
  for (const path of ['/admin/members', '/admin/pets']) {
    await page.goto(path);
    await expect(page.locator('main h1')).toBeVisible();
    await noOverflow(page);
  }
});

test('settings text size persists and help works at narrow and desktop widths', async ({ page }) => {
  const fixture = await memberFixture(page);
  await page.route('**/api/v1/catalog', route => route.fulfill({ json: { success: true, data: fixtureCatalog } }));
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/?screen=pengaturan');
  for (const [label, value] of [['Kecil', 'small'], ['Normal', 'medium'], ['Besar', 'large']]) {
    const option = page.getByRole('button', { name: new RegExp(label) });
    await option.focus();
    await page.keyboard.press('Enter');
    await expect(option).toHaveAttribute('aria-pressed', 'true');
    expect(fixture.states.a.profile.textSize).toBe(value);
    await noOverflow(page);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload();
  await expect(page.getByRole('button', { name: /Besar/ })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Tentang Dewi Sri/ }).click();
  await expect(page.getByRole('dialog')).toContainText('saat layanan AI terhubung');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: /Tentang Dewi Sri/ })).toBeFocused();
  await noOverflow(page);
});

test('desktop stacks flow independently with a schedule and the composer aligns with an active conversation', async ({ page }) => {
  const fixture = await memberFixture(page);
  fixture.states.a.schedules.push({
    id: '1', cultivationId: '1', nickname: 'Sorgum', speciesName: 'Sorgum',
    quantity: 1, petStatus: 'active', ownershipConfirmed: true, actionLabel: 'Siram',
    slot: 'action1', time: '07:00', enabled: true,
  });
  await page.route('**/api/v1/catalog', route => route.fulfill({ json: { success: true, data: fixtureCatalog } }));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?screen=beranda');
  await expect(page.locator('.gh-today h3')).toHaveText('Siram · Sorgum');
  const habitat = (await page.locator('.gh-garden').boundingBox())!;
  const schedule = (await page.locator('.gh-today').boundingBox())!;
  expect(Math.abs(schedule.y - habitat.y)).toBeLessThan(1);
  expect(schedule.x).toBeGreaterThan(habitat.x + habitat.width);
  await closeStackGap(page, '.gh-today', '.gh-more');
  await closeStackGap(page, '.gh-more', '.gh-journey');
  await page.goto('/?screen=pengaturan');
  const [left, right] = await Promise.all(
    [0, 1].map(index => page.locator('.sc-settings-column').nth(index).boundingBox()),
  );
  expect(right!.x).toBeGreaterThan(left!.x + left!.width);
  expect(Math.abs(right!.y - left!.y)).toBeLessThan(1);
  await page.goto('/?screen=chat_ai');
  const composer = page.locator('.consultation-composer');
  await page.getByRole('textbox', { name: 'Tulis pertanyaan' }).fill('Kapan saya perlu menyiram tanaman?');
  await page.getByRole('button', { name: 'Kirim pertanyaan' }).click();
  await expect(page.getByText('Panduan umum: periksa kelembapan tanah.')).toBeVisible();
  const messages = (await page.locator('.consultation-messages').boundingBox())!;
  const box = (await composer.boundingBox())!;
  expect(Math.abs(messages.x - box.x)).toBeLessThan(1);
  expect(Math.abs(messages.width - box.width)).toBeLessThan(1);
  await noOverflow(page);
});

for (const [width, height] of [[320, 568], [667, 375], [820, 1180], [1440, 900]]) {
  test(`administrator login reflows and keeps native credentials at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.route('**/api/v1/admin/auth/me', route => route.fulfill({ status: 401, json: { success: false, error: { message: 'Silakan masuk.' } } }));
    await page.goto('/admin/login');
    const email = page.getByLabel('Email', { exact: true });
    const password = page.getByLabel('Kata sandi', { exact: true });
    await expect(email).toHaveValue('');
    await expect(password).toHaveValue('');
    await expect(email).toHaveAttribute('autocomplete', 'username');
    await expect(password).toHaveAttribute('autocomplete', 'current-password');
    await expect(page.locator('.admin-login-art')).toHaveCSS('display', width >= 880 ? 'grid' : 'none');
    await password.fill('Fixture only');
    await page.getByRole('button', { name: 'Tampilkan kata sandi' }).focus();
    await page.keyboard.press('Enter');
    await expect(password).toHaveAttribute('type', 'text');
    await page.keyboard.press('Enter');
    await expect(password).toHaveAttribute('type', 'password');
    await expect(password).toHaveValue('Fixture only');
    await noOverflow(page);
  });
}
