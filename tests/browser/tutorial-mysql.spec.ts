import { expect, test, type Page } from '@playwright/test';

const suffix = process.env.PHASE9F_BROWSER_SUFFIX;
const fixture = 'http://127.0.0.1:3113';
const evidence = '.artifacts/phase-9f/mutation-safety';
const progressPath = '/api/v1/member/tutorial/progress';
const stage = (page: Page) => page.locator('[data-tutorial-stage]');
const bubble = (page: Page) => page.locator('[data-tutorial-bubble]');
const target = (page: Page, id: string) => page.locator(`[data-tour="${id}"]`);

async function login(page: Page, kind: 'member' | 'empty') {
  await page.goto('/login');
  await page.getByLabel('Nomor HP, username, atau email').fill(`panduan-${kind}-${suffix}`);
  await page.getByLabel('Kata sandi', { exact: true }).fill('synthetic Phase 9F browser fixture');
  await page.getByRole('button', { name: 'Masuk', exact: true }).click();
  await expect(target(page, 'home.tutorial')).toBeVisible();
}

async function next(page: Page) {
  const current = await stage(page).getAttribute('data-tutorial-step');
  await bubble(page).getByRole('button', { name: 'Lanjut', exact: true }).click();
  await expect(stage(page)).not.toHaveAttribute('data-tutorial-step', current!);
}

async function until(page: Page, stepId: string) {
  for (let attempt = 0; attempt < 24; attempt++) {
    if (await stage(page).getAttribute('data-tutorial-step') === stepId) return;
    await next(page);
  }
  await expect(stage(page)).toHaveAttribute('data-tutorial-step', stepId);
}

async function finish(page: Page) {
  for (let attempt = 0; attempt < 24 && !await target(page, 'tutorial.finish').count(); attempt++) await next(page);
  await target(page, 'tutorial.finish').click();
  await expect(page.getByRole('heading', { name: 'Panduan selesai!' })).toBeVisible();
}

const getProgress = (page: Page) => page.evaluate(async path => {
  const response = await fetch(path);
  return (await response.json()).data;
}, progressPath);

test('real MySQL browser tutorial changes only learning progress', async ({ page, request }, testInfo) => {
  test.skip(!suffix, 'Requires the isolated Phase 9F browser fixture.');
  test.setTimeout(180_000);
  page.setDefaultTimeout(12_000);
  const writes: string[] = [];
  let chooserCount = 0;
  let loadedApiModule: string | undefined;
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/src/api/memberApi.ts') loadedApiModule = request.url();
  });
  const apiModule = () => {
    if (!loadedApiModule) throw new Error('Expected the loaded Vite member API module');
    return loadedApiModule;
  };
  page.on('filechooser', () => { chooserCount++; });
  await page.route('**/api/v1/**', async route => {
    const call = route.request();
    const url = new URL(call.url());
    if (!['GET', 'HEAD', 'OPTIONS'].includes(call.method()) && url.pathname.startsWith('/api/v1/member') && url.pathname !== progressPath) {
      writes.push(`${call.method()} ${url.pathname}`);
    }
    await route.fulfill({ response: await route.fetch({ url: fixture + url.pathname + url.search }) });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(new Date('2026-12-02T02:00:00.000Z'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const calls = { gps: 0, notifications: 0 };
    Object.defineProperty(window, 'phase9fPermissionCalls', { value: calls });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: () => { calls.gps++; } });
    Object.defineProperty(Notification, 'requestPermission', { value: async () => { calls.notifications++; return 'denied'; } });
  });
  const businessState = async () => {
    const response = await request.get(`${fixture}/fixture-state`, { headers: { 'x-fixture-id': suffix! } });
    expect(response.ok()).toBe(true);
    return response.json();
  };

  await login(page, 'member');
  const invitation = page.getByRole('complementary', { name: 'Undangan panduan' });
  await expect(invitation).toBeVisible();
  const before = await businessState();
  expect(before.pets).toHaveLength(1);
  expect(before.schedules).toHaveLength(1);
  expect(before.rules).toHaveLength(1);

  await invitation.getByRole('button', { name: 'Nanti saja' }).click();
  await expect(invitation).toBeHidden();
  await expect.poll(async () => (await getProgress(page)).invitationDismissed).toBe(true);
  const launcher = target(page, 'home.tutorial');
  await launcher.click();
  await page.getByRole('button', { name: 'Mulai panduan', exact: true }).click();
  await expect(stage(page)).toHaveAttribute('data-tutorial-step', 'welcome');
  await expect(page.locator('[data-tutorial-cutout]')).toBeVisible();
  await until(page, 'pet.library');
  await target(page, 'home.my-pets').click();
  await expect(stage(page)).toHaveAttribute('data-tutorial-step', 'pet.add');
  await bubble(page).getByRole('button', { name: 'Kembali', exact: true }).click();
  await expect(target(page, 'home.my-pets')).toBeVisible();
  await finish(page);
  await expect.poll(async () => (await getProgress(page)).intro.status).toBe('completed');

  await page.getByRole('button', { name: 'Pelajari fitur lain' }).click();
  await page.getByRole('button', { name: 'Mulai Menambah dan mengelola Pet' }).click();
  await until(page, 'pet.add');
  await target(page, 'pet-list.add-pet').click();
  await expect(stage(page)).toHaveAttribute('data-tutorial-step', 'pet.category');
  await expect(page.locator('dialog[open] [data-tutorial-cutout]')).toBeVisible();
  await expect(target(page, 'add-pet.species').locator('input:checked')).toHaveCount(1);
  const attempt = await page.evaluate(async modulePath => {
    const api = await import(modulePath);
    const form = document.querySelector<HTMLFormElement>('dialog[open] form');
    const confirmation = form?.querySelector<HTMLInputElement>('input[type="checkbox"]');
    if (!form || !confirmation) throw new Error('Expected the actual Add Pet form');
    let reachedForm = 0;
    form.addEventListener('submit', () => { reachedForm++; }, { once: true });
    confirmation.checked = true;
    const wasValid = form.checkValidity();
    form.requestSubmit();
    confirmation.checked = false;
    const calls = [
      ['/member/rewards/daily', 'POST'],
      ['/member/cultivations', 'POST'],
      ['/member/preferences', 'PATCH'],
      ['/member/notifications/read-all', 'POST'],
      ['/member/chat/conversations', 'POST'],
      ['/member/weather/location', 'DELETE'],
    ];
    const blocked = await Promise.all(calls.map(([path, method]) => api.memberApi(path, method, {}).then(
      () => 'unexpected', (error: { code: string }) => error.code,
    )));
    return { reachedForm, wasValid, blocked };
  }, apiModule());
  expect(attempt.wasValid).toBe(true);
  expect(attempt.reachedForm).toBe(0);
  const { blocked } = attempt;
  expect(blocked).toEqual(Array.from({ length: 6 }, () => 'TUTORIAL_MUTATION_BLOCKED'));
  await page.screenshot({ path: `${evidence}/guarded-add-pet.png` });
  await target(page, 'tutorial.exit').click();
  await bubble(page).getByRole('button', { name: 'Keluar dari panduan', exact: true }).click();
  await expect(stage(page)).toBeHidden();
  await expect.poll(async () => (await getProgress(page)).chapters['pet-management']?.lastStepId).toBe('pet.category');

  await page.reload();
  await expect(invitation).toBeHidden();
  await launcher.click();
  await page.getByRole('button', { name: 'Pilih panduan fitur' }).click();
  await page.getByRole('button', { name: 'Lanjutkan Menambah dan mengelola Pet' }).click();
  await expect(stage(page)).toHaveAttribute('data-tutorial-step', 'pet.category');
  await finish(page);
  await expect.poll(async () => (await getProgress(page)).chapters['pet-management']?.status).toBe('completed');
  await page.getByRole('button', { name: 'Pelajari fitur lain' }).click();
  await page.getByRole('button', { name: 'Mulai Melihat cuaca kebun' }).click();
  await until(page, 'weather.device');
  await expect(target(page, 'location.device')).toBeVisible();
  await finish(page);
  await page.getByRole('button', { name: 'Pelajari fitur lain' }).click();
  await page.getByRole('button', { name: 'Ulangi Menambah dan mengelola Pet' }).click();
  await expect(stage(page)).toHaveAttribute('data-tutorial-step', 'pet.library');
  const permissions = await page.evaluate(() => Reflect.get(window, 'phase9fPermissionCalls'));
  expect(permissions).toEqual({ gps: 0, notifications: 0 });
  expect(chooserCount).toBe(0);

  await page.evaluate(async modulePath => {
    const { memberApi } = await import(modulePath);
    await memberApi('/auth/logout', 'POST', {});
    await memberApi('/auth/me').catch(() => {});
  }, apiModule());
  await expect(stage(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Masuk', exact: true })).toBeVisible();
  await login(page, 'empty');
  await expect(invitation).toBeVisible();
  expect((await getProgress(page)).chapters).toEqual({});
  expect(writes).toEqual([]);
  const after = await businessState();
  expect(after).toEqual(before);
  await testInfo.attach('mutation-check', {
    contentType: 'application/json',
    body: JSON.stringify({ businessSnapshotsMatch: true, blocked, writes, permissions, chooserCount }),
  });
});
