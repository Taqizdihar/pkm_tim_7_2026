import { expect, test, type Page } from '@playwright/test';
import type { MemberWeatherResult, WeatherSettings } from '../../src/features/weather/types';
import { memberFixture } from './memberFixture';

const now = '2026-12-02T05:00:00.000Z';
const location = {
  version: 1,
  source: 'manual',
  label: 'Kebun uji, Bandung',
  timezone: 'Asia/Jakarta',
  countryCode: 'ID',
  confirmedAt: now,
} as const;
const target = (page: Page, name: string) => page.locator(`[data-tour="${name}"]`);

async function attachWeather(page: Page, settings: WeatherSettings) {
  await page.clock.setFixedTime(new Date(now));
  await memberFixture(page);
  const forecastCalls: string[] = [];
  await page.route('**/api/v1/member/weather**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const send = (data: unknown) => route.fulfill({ json: { success: true, data } });
    if (path.endsWith('/search')) return send({ results: [{
      locationId: '123', name: 'Bandung', administrativeArea: 'Jawa Barat, Indonesia',
      label: location.label, timezone: location.timezone, countryCode: 'ID',
    }] });
    if (path.endsWith('/location')) {
      if (request.method() === 'PUT') {
        settings.location = location;
        settings.onboardingDismissed = true;
      }
      if (request.method() === 'DELETE') settings.location = null;
      if (request.method() === 'PATCH') Object.assign(settings, request.postDataJSON());
      return send(settings);
    }
    forecastCalls.push(path);
    if (!settings.location) return send({ status: 'location-required' });
    return send({
      status: 'ready',
      weather: {
        provider: 'open-meteo', attribution: { label: 'Open-Meteo', url: 'https://open-meteo.com/' },
        location: settings.location, fetchedAt: now, validAt: now, expiresAt: '2026-12-02T05:15:00.000Z',
        staleUntil: '2026-12-02T11:00:00.000Z', freshness: 'fresh', hourly: [], daily: [],
        current: {
          validAt: now, temperatureC: 28, apparentTemperatureC: 29, humidityPercent: null,
          precipitationMm: null, precipitationIntervalMinutes: null, cloudCoverPercent: null,
          windSpeedKmh: null, weatherCode: 0, condition: 'clear', isDay: true,
        },
      },
      advisories: [],
    } satisfies MemberWeatherResult);
  });
  return forecastCalls;
}

test('location changes in another tab invalidate forecasts even after skipping a location', async ({ page, context }) => {
  const settings: WeatherSettings = { location: null, enabled: true, skyMode: 'garden', onboardingDismissed: false };
  const originalCalls = await attachWeather(page, settings);
  await page.goto('/?screen=beranda');
  await expect(target(page, 'home.weather-summary')).toContainText('Atur lokasi kebun');
  expect(originalCalls).toHaveLength(0);
  const secondTab = await context.newPage();
  await attachWeather(secondTab, settings);
  await secondTab.goto('/?screen=pengaturan');
  await target(secondTab, 'profile.weather-location').click();
  await target(secondTab, 'location.search').click();
  await secondTab.getByRole('searchbox').fill('Bandung');
  await target(secondTab, 'location.results').getByRole('button').click();
  await target(secondTab, 'location.confirm').click();
  await expect(target(secondTab, 'profile.weather-location')).toContainText(location.label);
  await page.bringToFront();
  await expect(target(page, 'home.weather-summary')).toContainText('28°C');
  expect(originalCalls).toHaveLength(1);
  await secondTab.bringToFront();
  await target(secondTab, 'profile.weather-location').click();
  await target(secondTab, 'location.remove').click();
  await target(secondTab, 'location.remove').click();
  await expect(target(secondTab, 'profile.weather-location')).toContainText('Atur lokasi kebun');
  await page.bringToFront();
  await expect(target(page, 'home.weather-summary')).toContainText('Atur lokasi kebun');
  await expect(target(page, 'home.weather-summary')).not.toContainText('28°C');
  expect(originalCalls).toHaveLength(1);
});

test('skipping setup persists across a page reload and keeps manual setup available', async ({ page }) => {
  const settings: WeatherSettings = { location: null, enabled: true, skyMode: 'garden', onboardingDismissed: false };
  const forecastCalls = await attachWeather(page, settings);
  await page.goto('/?screen=beranda');
  await target(page, 'home.weather').click();
  await target(page, 'weather.change-location').click();
  await page.getByRole('button', { name: 'Nanti saja' }).click();
  await expect(target(page, 'weather.page')).toBeVisible();
  expect(settings.onboardingDismissed).toBe(true);
  await page.reload();
  await target(page, 'home.weather').click();
  await target(page, 'weather.change-location').click();
  await expect(target(page, 'location.search')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nanti saja' })).toHaveCount(0);
  expect(forecastCalls).toHaveLength(0);
});

test('offline weather retains a bounded snapshot while the signed-in garden remains usable', async ({ page, context }) => {
  await attachWeather(page, { location, enabled: true, skyMode: 'garden', onboardingDismissed: true });
  await page.goto('/?screen=beranda');
  await expect(target(page, 'home.weather-summary')).toContainText('28°C');
  await context.setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(target(page, 'home.weather-summary')).toContainText('Cuaca terakhir tersedia');
  await target(page, 'home.weather').click();
  await expect(target(page, 'weather.page')).toContainText('Perangkat sedang luring');
  await expect(target(page, 'weather.current')).toContainText('28°C');
  await expect(target(page, 'weather.refresh')).toBeDisabled();
  await page.clock.setFixedTime(new Date('2026-12-02T11:01:00.000Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(target(page, 'weather.current')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tutup Cuaca Tani', exact: true }).click();
  await expect(target(page, 'home.pet-interaction')).toBeVisible();
  await expect(target(page, 'navigation.schedule')).toBeVisible();
});
