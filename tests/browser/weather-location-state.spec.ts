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

for (const [code, message] of [[1, 'Akses lokasi perangkat tidak diizinkan.'], [3, 'Waktu pencarian lokasi perangkat habis.']] as const) {
  test(`device location failure ${code} keeps manual confirmation available`, async ({page}) => {
    const settings: WeatherSettings = { location: null, enabled: true, skyMode: 'garden', onboardingDismissed: false };
    await attachWeather(page, settings);
    await page.addInitScript(errorCode => {
      Object.defineProperty(navigator.geolocation, 'getCurrentPosition', {
        value: (_success: PositionCallback, fail: (error: {code: number}) => void) => fail({code: errorCode}),
      });
    }, code);
    await page.goto('/?screen=pengaturan');
    await target(page, 'profile.weather-location').click();
    await target(page, 'location.device').click();
    await expect(page.getByRole('alert')).toContainText(message);
    await target(page, 'location.search').click();
    await page.getByRole('searchbox').fill('Bandung');
    await expect(target(page, 'location.confirm')).toHaveCount(0);
    await target(page, 'location.results').getByRole('button').click();
    const save = page.waitForRequest(request => request.method() === 'PUT' && request.url().endsWith('/weather/location'));
    await target(page, 'location.confirm').click();
    expect((await save).postDataJSON()).toEqual({source: 'manual', locationId: '123'});
    await expect(target(page, 'profile.weather-location')).toContainText(location.label);
  });
}

test('geocoding service errors retain the query and can be retried', async ({page}) => {
  await attachWeather(page, { location: null, enabled: true, skyMode: 'garden', onboardingDismissed: false });
  const queries: string[] = [];
  await page.route('**/weather/location/search', async route => {
    const {query} = route.request().postDataJSON();
    queries.push(query);
    if (query === 'Tidak ada') return route.fulfill({json: {success: true, data: {results: []}}});
    if (queries.length === 2) return route.fulfill({
      status: 429, headers: {'Retry-After': '1'},
      json: {success: false, error: {code: 'WEATHER_RATE_LIMIT', message: 'Terlalu banyak permintaan cuaca.'}},
    });
    if (queries.length > 2) return route.fallback();
    return route.fulfill({status: 503, json: {success: false, error: {code: 'WEATHER_UNAVAILABLE'}}});
  });
  await page.goto('/?screen=pengaturan');
  await target(page, 'profile.weather-location').click();
  await target(page, 'location.search').click();
  const search = page.getByRole('searchbox');
  await search.fill('B');
  await expect(page.getByText('Ketik minimal 2 karakter.')).toBeVisible();
  await search.fill('Bandung');
  await expect(page.getByRole('alert')).toContainText('Pencarian lokasi sedang terganggu.');
  await expect(page.getByText('Lokasi belum ditemukan.', {exact: false})).toHaveCount(0);
  await page.getByRole('button', {name: 'Coba cari lagi'}).click();
  await expect(search).toHaveValue('Bandung');
  const retry = page.getByRole('button', {name: 'Coba cari lagi'});
  await expect(page.getByRole('alert')).toContainText('Terlalu banyak permintaan cuaca.');
  await expect(retry).toBeDisabled();
  await retry.click();
  await expect(target(page, 'location.results')).toContainText('Jawa Barat, Indonesia');
  await search.fill('Tidak ada');
  await expect(page.getByText('Lokasi belum ditemukan.', {exact: false})).toBeVisible();
  expect(queries).toEqual(['Bandung', 'Bandung', 'Bandung', 'Tidak ada']);
});

for (const width of [390,1365]) {
  test(`Profile supports Enter and button search and saves a selected location at ${width}px`, async ({page},info) => {
    await page.setViewportSize({width,height:width===390?844:768});
    const settings: WeatherSettings = { location: {...location,label:'Lokasi sebelumnya'}, enabled: true, skyMode: 'garden', onboardingDismissed: true };
    await attachWeather(page, settings);
    const queries: string[] = [];
    await page.route('**/weather/location', route => {
      if (route.request().method()==='PUT') settings.location={...location,label:'Bojongsoang, Jawa Barat'};
      return route.fulfill({json:{data:settings}});
    });
    await page.route('**/weather/location/search', route => {
      const query=String(route.request().postDataJSON().query);
      queries.push(query);
      if (query==='Bojongsoang' && queries.filter(value=>value===query).length===1) return route.abort('timedout');
      const name=query.toLocaleLowerCase('id-ID').startsWith('banjar') ? 'Banjar' : query;
      return route.fulfill({json:{data:{results:[{locationId:'46712',name,administrativeArea:'Jawa Barat',
        label:name+', Jawa Barat',timezone:'Asia/Jakarta',countryCode:'ID'}]}}});
    });
    await page.goto('/?screen=pengaturan');
    const profileLocation=target(page,'profile.weather-location');
    await expect(profileLocation).toContainText('Lokasi sebelumnya');
    await profileLocation.click();
    await target(page,'location.search').click();
    const box=page.getByRole('searchbox');
    await box.fill('  banjar,   Jawa Barat  ');
    await box.press('Enter');
    await expect(target(page,'location.results')).toContainText('Banjar');
    await page.getByRole('dialog',{name:'Lokasi kebun'}).screenshot({path:info.outputPath('location-search.png')});
    await box.fill('Bojongsoang');
    await page.getByRole('button',{name:'Cari lokasi',exact:true}).click();
    await expect(page.getByRole('alert')).toContainText('Periksa koneksi');
    expect(settings.location?.label).toBe('Lokasi sebelumnya');
    await page.getByRole('button',{name:'Coba cari lagi'}).click();
    await expect(target(page,'location.results')).toContainText('Bojongsoang');
    await expect(target(page,'location.confirm')).toHaveCount(0);
    await target(page,'location.results').getByRole('button').click();
    const save=page.waitForRequest(request=>request.method()==='PUT'&&request.url().endsWith('/weather/location'));
    await target(page,'location.confirm').click();
    expect((await save).postDataJSON()).toEqual({source:'manual',locationId:'46712'});
    await expect(profileLocation).toContainText('Bojongsoang, Jawa Barat');
    await expect(page.getByText('Lokasi kebun berhasil diperbarui.')).toBeVisible();
    expect(queries).toEqual(['banjar, Jawa Barat','Bojongsoang','Bojongsoang']);
  });
}

test('a replaced or cancelled query cannot update the Profile location picker', async ({page}) => {
  const settings: WeatherSettings = { location, enabled: true, skyMode: 'garden', onboardingDismissed: true };
  await attachWeather(page, settings);
  let finishOld!: () => void;
  const oldResponse = new Promise<void>(resolve=>{finishOld=resolve;});
  await page.route('**/weather/location/search', async route => {
    const {query}=route.request().postDataJSON();
    if (query==='Bandung') {
      await oldResponse;
      return route.fallback().catch(()=>{});
    }
    return route.fulfill({json:{data:{results:[{locationId:'46712',name:'Banjar',administrativeArea:'Kota Banjar, Jawa Barat',
      label:'Banjar, Jawa Barat',timezone:'Asia/Jakarta',countryCode:'ID'}]}}});
  });
  await page.goto('/?screen=pengaturan');
  const profileLocation=target(page,'profile.weather-location');
  await profileLocation.click();
  await target(page,'location.search').click();
  const search=page.getByRole('searchbox');
  const pending=page.waitForRequest(request=>request.url().endsWith('/location/search') && request.postDataJSON().query==='Bandung');
  await search.fill('Bandung');
  await pending;
  await search.fill('Banjar, Jawa Barat');
  await expect(target(page,'location.results')).toContainText('Kota Banjar');
  finishOld();
  await expect(target(page,'location.results').getByRole('button')).toHaveText([/Banjar.*Kota Banjar/]);
  await page.getByRole('button',{name:'Kembali',exact:true}).click();
  await expect(profileLocation).toBeFocused();
  await expect(profileLocation).toContainText(location.label);
  expect(settings.location).toEqual(location);
});
