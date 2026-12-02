import { expect, test, type Page } from '@playwright/test';
import type { DailyWeather, MemberWeatherResult, WeatherCondition, WeatherSnapshot } from '../../src/features/weather/types';
import { memberFixture } from './memberFixture';

test.use({ timezoneId: 'Asia/Jakarta' });

const artifacts = '.artifacts/phase-9e';
const location = { version: 1, source: 'manual', label: 'Kebun anggota, Denpasar', timezone: 'Asia/Makassar',
  countryCode: 'ID', confirmedAt: '2026-12-01T01:00:00Z' } as const;
const day: DailyWeather = { localDate: '2026-12-02', weatherCode: 61, condition: 'rain', temperatureMinC: 23, temperatureMaxC: 29,
  sunriseAt: '2026-12-01T21:45:00Z', sunsetAt: '2026-12-02T10:25:00Z', maxWindSpeedKmh: 17,
  precipitationProbabilityPercent: 75, precipitationSumMm: 8 };

function forecast(when: Date, condition: WeatherCondition, code: number): WeatherSnapshot {
  return {
    provider: 'open-meteo', attribution: { label: 'Open-Meteo', url: 'https://open-meteo.com/' },
    location: { label: location.label, timezone: location.timezone }, fetchedAt: when.toISOString(), validAt: when.toISOString(),
    expiresAt: new Date(when.getTime() + 900_000).toISOString(), staleUntil: new Date(when.getTime() + 21_600_000).toISOString(),
    freshness: 'fresh', hourly: [],
    current: { validAt: when.toISOString(), temperatureC: 28, apparentTemperatureC: 30, humidityPercent: 70,
      precipitationMm: 2, precipitationIntervalMinutes: 15, cloudCoverPercent: 70, windSpeedKmh: 13,
      weatherCode: code, condition, isDay: condition === 'fog' },
    daily: [day, { ...day, localDate: '2026-12-03', condition: 'overcast', weatherCode: 3,
      precipitationProbabilityPercent: null, sunriseAt: '2026-12-02T21:45:00Z', sunsetAt: '2026-12-03T10:25:00Z' }],
  };
}

async function routeWeather(page: Page, getResult: () => MemberWeatherResult) {
  await page.route('**/member/weather/location', route => route.fulfill({ json: { success: true, data: {
    location, skyMode: 'garden', enabled: true, onboardingDismissed: false,
  } } }));
  await page.route('**/member/weather', route => route.fulfill({ json: { success: true, data: getResult() } }));
}

for (const scenario of [
  { condition: 'fog', code: 45, phase: 'sunset', greeting: 'Selamat sore', time: '2026-12-02T10:00:00Z', motion: 'no-preference', drops: 0 },
  { condition: 'thunderstorm', code: 95, phase: 'night', greeting: 'Selamat malam', time: '2026-12-02T12:00:00Z', motion: 'reduce', drops: 12 },
] as const) {
  test(`${scenario.phase} sky shows ${scenario.condition} behind the interactive Home`, async ({ page }) => {
    const now = new Date(scenario.time);
    await page.clock.install({ time: now });
    await page.emulateMedia({ reducedMotion: scenario.motion });
    await page.setViewportSize({ width: 390, height: 844 });
    await memberFixture(page);
    await routeWeather(page, () => ({ status: 'ready', weather: forecast(now, scenario.condition, scenario.code), advisories: [] }));
    await page.goto('/?screen=beranda');

    const sky = page.locator('.environment-sky');
    await expect(sky).toHaveAttribute('data-weather-visual', scenario.condition);
    await expect(sky).toHaveAttribute('data-sky-phase', scenario.phase);
    await expect(page.locator('.gh-greeting')).toContainText(scenario.greeting);
    await expect(page.locator('.gh-greeting h1')).toHaveText('Rabu, 2 Desember');
    await expect(page.locator('.gh-schedule-bell')).toBeVisible();
    await expect(sky.locator('.environment-sky__rain i')).toHaveCount(scenario.drops);
    expect(await sky.locator('.environment-sky__weather').evaluate(node => getComputedStyle(node).pointerEvents)).toBe('none');
    await expect(page.locator('.environment-habitat').locator('.environment-sky__weather')).toHaveCount(0);
    await sky.locator('img').last().evaluate((node: HTMLImageElement) => node.decode());
    if (scenario.motion === 'reduce') expect(await sky.locator('.environment-sky__rain i').first().evaluate(node => getComputedStyle(node).animationName)).toBe('none');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: `${artifacts}/sky/${scenario.phase}-${scenario.condition}.png`, fullPage: true });
    await page.getByRole('button', { name: 'Lihat detail Sorgum' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(sky).toHaveAttribute('data-weather-paused', 'true');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Lihat detail Sorgum' })).toBeFocused();
    await expect(sky).not.toHaveAttribute('data-weather-paused', 'true');
  });
}

test('agenda uses local forecast dates, preserves care activities and removes advice when stale', async ({ page }) => {
  const now = new Date('2026-12-02T02:00:00Z');
  await page.clock.install({ time: now });
  await page.setViewportSize({ width: 320, height: 568 });
  const { states } = await memberFixture(page);
  const state = states.a;
  Object.assign(state, { conditionEngineReady: true, conditionEngineStatus: 'ready', evaluatedAt: now.toISOString(),
    careOccurrences: [{ id: '1', revisionId: '1', cultivationId: '1', speciesCareActionId: '1', actionCode: 'siram', slot: 'action1',
      sourceKey: 'custom:1', source: 'custom', nickname: 'Sorgum', localDate: '2026-12-02', time: '16:00', timezone: 'Asia/Jakarta',
      dueAt: '2026-12-02T09:00:00Z', graceDeadlineAt: '2026-12-02T09:30:00Z', label: 'Siram sore', taskKind: 'direct', priority: 'routine',
      state: 'open', status: 'upcoming', isToday: true, isActionable: true, canComplete: false }] });

  const weather = forecast(now, 'drizzle', 51);
  let result: MemberWeatherResult = { status: 'ready', weather, advisories: [{ key: '2026-12-02:rain:plant', category: 'plant', topic: 'rain',
    title: 'Ada kemungkinan hujan', message: 'Periksa kelembapan media sebelum menyiram.', localDate: '2026-12-02',
    relevantFrom: '2026-12-02T08:30:00Z', relevantUntil: '2026-12-02T09:30:00Z' }] };
  await routeWeather(page, () => result);
  await page.goto('/?screen=jadwal');
  const summary = page.locator('[data-tour="schedule.weather-summary"]');
  const advice = page.locator('[data-tour="schedule.weather-advisory"]');
  const timeline = page.locator('[data-tour="schedule.timeline"]');
  await expect(summary).toContainText('Hujan · 23°–29°C');
  await expect(summary).toContainText('Peluang hujan 75%');
  await expect(summary).toContainText('Perkiraan saat ini gerimis');
  await expect(summary).toContainText('Denpasar · WITA');
  await expect(advice).toContainText('Jadwal siram pukul 16.00 WIB');
  await expect(timeline).toContainText('Siram sore');
  await page.screenshot({ path: `${artifacts}/agenda/agenda-today.png`, fullPage: true });
  await page.locator('button[data-date="2026-12-03"]').click();
  await expect(summary).toContainText('Berawan tebal');
  await expect(summary).toContainText('Peluang hujan belum tersedia');
  await expect(summary).not.toContainText('Perkiraan saat ini');
  await expect(advice).toHaveCount(0);
  await page.screenshot({ path: `${artifacts}/agenda/agenda-future.png`, fullPage: true });
  await page.locator('button[data-date="2026-12-04"]').click();
  await expect(summary).toHaveCount(0);
  await page.locator('button[data-date="2026-12-01"]').click();
  await expect(summary).toHaveCount(0);

  result = { status: 'stale', weather: { ...weather, freshness: 'stale' }, advisories: [] };
  await page.reload();
  await expect(summary).toContainText('Prakiraan tersimpan');
  await expect(advice).toHaveCount(0);
  await expect(timeline).toContainText('Siram sore');
  await page.screenshot({ path: `${artifacts}/agenda/agenda-stale.png`, fullPage: true });

  result = { status: 'unavailable' };
  await page.reload();
  await expect(timeline).toContainText('Siram sore');
  await expect(summary).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});
