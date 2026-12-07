import assert from 'node:assert/strict';
import test from 'node:test';
import type {Pool} from 'mysql2/promise';
import {createAdministrativeSearch} from '../src/modules/weather/administrative-search.js';
import {defaultWeatherConfig} from '../src/modules/weather/config.js';
import {locationInput, searchInput} from '../src/modules/weather/location-repository.js';
import {WeatherProviderError, type WeatherProvider} from '../src/modules/weather/provider.js';
import {createWeatherService} from '../src/modules/weather/service.js';
import type {WeatherForecast, WeatherLocation} from '../src/modules/weather/types.js';

const cipagalo = {KDEPUM:'32.04.08.2004', KDCPUM:'32.04.08', KDPKAB:'32.04',
  WADMKD:'Cipagalo', WADMKC:'Bojongsoang', WADMKK:'Bandung', WADMPR:'Jawa Barat'};
const dago = {KDEPUM:'32.73.02.1004', KDCPUM:'32.73.02', KDPKAB:'32.73',
  WADMKD:'Dago', WADMKC:'Coblong', WADMKK:'Kota Bandung', WADMPR:'Jawa Barat'};
const time = new Date('2026-12-07T03:00:00Z');
const forecast: WeatherForecast = {provider:'bmkg', attribution:{label:'BMKG',url:'https://data.bmkg.go.id/prakiraan-cuaca/'},
  timezone:'Asia/Jakarta', current:null, hourly:[], daily:[]};
const config = {...defaultWeatherConfig, provider:'bmkg' as const, advisoriesEnabled:false};

function mockDirectory() {
  const calls: URLSearchParams[] = [];
  const directory = createAdministrativeSearch(1000, async input => {
    const url = new URL(String(input));
    assert.equal(url.hostname, 'geoservices.big.go.id');
    const params = url.searchParams;
    const where = params.get('where') ?? '';
    calls.push(params);
    if (params.get('returnExtentOnly') === 'true') {
      return Response.json({extent:{xmin:107.634,ymin:-6.97,xmax:107.656,ymax:-6.954}});
    }
    const rows = where.includes('32.04.08.2004') || where.includes("UPPER(WADMKD) LIKE 'CIPAGALO%") || where.includes("KDCPUM='32.04.08'")
      ? [cipagalo] : where.includes('32.73.02.1004') || where.includes("KDPKAB='32.73'") || where.includes("KDCPUM='32.73.02'")
        ? [dago] : where.includes("UPPER(WADMKC) LIKE 'BOJONGSOANG%") ? [cipagalo]
          : where.includes("UPPER(WADMKK) LIKE 'KOTA BANDUNG%") ? [dago] : [];
    return Response.json({features:rows.map(attributes=>({attributes}))});
  });
  return {directory,calls};
}

const fallback: WeatherProvider = {
  id:'open-meteo', forecast: async () => ({...forecast,provider:'open-meteo',attribution:{label:'Open-Meteo',url:'https://open-meteo.com/'}}),
  search: async () => [], findLocation: async () => null,
};

test('village name saves a verified Cipagalo code and calls BMKG without GeoNames', async () => {
  const {directory,calls} = mockDirectory();
  const codes: string[] = [];
  const service = createWeatherService(config, {
    ...fallback, search: async () => { throw new Error('GeoNames should not run'); },
  }, () => time, {forecast:async code=>{ codes.push(code);return forecast; }}, async () => {
    throw new Error('Confirmed codes do not need point resolution');
  }, directory);
  const results = await service.search('Cipagalo, Bojongsoang');
  assert.deepEqual(results.map(({level,label})=>({level,label})), [
    {level:'village',label:'Cipagalo, Bojongsoang, Kabupaten Bandung, Jawa Barat'},
  ]);
  assert.ok(results.every(result=>!('latitude' in result)));
  assert.ok(calls.some(call=>call.get('where')?.includes("UPPER(WADMKC) LIKE 'BOJONGSOANG%'")));
  const village = await service.manualLocation(results[0].locationId);
  assert.equal(village.adm4, '32.04.08.2004');
  assert.deepEqual({latitude:village.latitude,longitude:village.longitude},{latitude:-6.96,longitude:107.65});
  const pool = {query:async()=>[[{preferences_json:{weatherLocation:village}}]]} as unknown as Pool;
  const result = await service.get(pool,'member');
  assert.equal(result.status === 'ready' && result.weather.provider, 'bmkg');
  assert.deepEqual(codes,['32.04.08.2004']);
});

test('a kecamatan search exposes only its villages and cannot be saved in place of a village', async () => {
  const {directory,calls} = mockDirectory();
  const district = (await directory.search('Kecamatan Bojongsoang', 8))[0];
  assert.equal(district.level,'district');
  assert.equal(district.locationId,'big:32.04.08');
  assert.equal(calls.length,1);
  assert.ok(searchInput.safeParse({query:'',parentId:district.locationId}).success);
  assert.ok(!locationInput.safeParse({source:'manual',locationId:district.locationId}).success);
  assert.equal(await directory.confirmVillage(district.locationId),undefined);
  const villages = await directory.search('',50,district.locationId);
  assert.deepEqual(villages.map(result=>result.locationId),['big:32.04.08.2004']);
  assert.equal(calls[1].get('where'), "TIPADM IN (1, 2) AND KDCPUM='32.04.08'");
});

test('a city search drills into its kecamatan and kelurahan and can fall back using the selected village point', async () => {
  const {directory,calls} = mockDirectory();
  const [city] = await directory.search('Kota Bandung',8);
  assert.equal(city.locationId,'big:32.73');
  assert.equal(city.level,'regency');
  assert.equal(city.name,'Kota Bandung');
  assert.ok(!locationInput.safeParse({source:'manual',locationId:city.locationId}).success);
  const [district] = await directory.search('',50,city.locationId);
  assert.equal(district.name,'Coblong');
  assert.equal(calls[1].get('where'), "TIPADM IN (1, 2) AND KDPKAB='32.73'");
  const [village] = await directory.search('Dago',50,district.locationId);
  assert.equal(village.level,'village');
  assert.match(calls[2].get('where')!, /KDCPUM='32\.73\.02' AND UPPER\(WADMKD\) LIKE 'DAGO%'/);
  let fallbackPoint;
  const service = createWeatherService(config, {...fallback, forecast:async point=>{
    fallbackPoint=point;
    return fallback.forecast(point,7);
  }}, () => time, {forecast:async()=>{throw new WeatherProviderError(503);}}, async()=>undefined,directory);
  const location = await service.manualLocation(village.locationId);
  const pool = {query:async()=>[[{preferences_json:{weatherLocation:location}}]]} as unknown as Pool;
  const result = await service.get(pool,'member');
  assert.equal(result.status === 'ready' && result.weather.provider,'open-meteo');
  assert.deepEqual(fallbackPoint,{latitude:location.latitude,longitude:location.longitude});
});

test('invalid identifiers and unverified village codes are rejected while legacy IDs still work', async () => {
  const {directory,calls} = mockDirectory();
  assert.equal(await directory.confirmVillage('big:32.73.02'),undefined);
  assert.deepEqual(await directory.search("Cipagalo%'",8),[]);
  assert.deepEqual(await directory.search('',50,'big:32.04.08.2004'),[]);
  assert.equal(calls.length,0);
  assert.ok(!searchInput.safeParse({query:'',parentId:'big:32.04.08.2004'}).success);
  assert.ok(locationInput.safeParse({source:'manual',locationId:'1643081'}).success);
  const service = createWeatherService(config, {
    ...fallback, findLocation:async id=>({locationId:id,name:'Bandung',administrativeArea:'Jawa Barat',
      label:'Bandung, Jawa Barat',countryCode:'ID',timezone:'Asia/Jakarta',latitude:-6.92,longitude:107.62}),
  }, () => time, undefined, async()=>undefined,directory);
  const legacy: WeatherLocation = await service.manualLocation('1643081');
  assert.equal(legacy.label,'Bandung, Jawa Barat');
  assert.equal(legacy.adm4,undefined);
  await assert.rejects(service.manualLocation('big:32.04.08.9999'),{code:'WEATHER_LOCATION_UNVERIFIED'});
});
