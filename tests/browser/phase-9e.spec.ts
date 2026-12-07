import {expect,test,type Page} from '@playwright/test';
import type {MemberWeatherResult,WeatherSettings,WeatherSnapshot} from '../../src/features/weather/types';
import {fixturePet,memberFixture} from './memberFixture';

const evidence='.artifacts/phase-9e';
const midday='2026-12-02T05:00:00.000Z';
const night='2026-12-02T14:00:00.000Z';
const location={version:1,source:'manual',label:'Bandung, Jawa Barat',timezone:'Asia/Jakarta',countryCode:'ID',confirmedAt:midday} as const;
const target=(page:Page,id:string)=>page.locator(`[data-tour="${id}"]`);
const sizes=[[320,568],[341,760],[360,800],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]];
const species=['petelur','lele','nila','mas','sorgum','kangkung','sawi','selada','melon','semangka','cabai'];

function forecast(at:string,condition:WeatherSnapshot['daily'][number]['condition']='clear'):WeatherSnapshot {
  const stamp=(offset:number)=>new Date(Date.parse(at)+offset*60_000).toISOString();
  const weatherCode={clear:0,overcast:3,rain:63,fog:45,thunderstorm:95}[condition as 'clear'|'overcast'|'rain'|'fog'|'thunderstorm']??2;
  const fields={temperatureC:28,humidityPercent:76,precipitationMm:condition==='rain'?1.3:0,cloudCoverPercent:condition==='clear'?9:95,windSpeedKmh:16,weatherCode,condition};
  return {
    provider:'open-meteo',attribution:{label:'Open-Meteo',url:'https://open-meteo.com/'},location,
    fetchedAt:at,validAt:at,expiresAt:stamp(15),staleUntil:stamp(360),freshness:'fresh',
    current:{...fields,validAt:at,apparentTemperatureC:30,isDay:at===midday,precipitationIntervalMinutes:15},
    hourly:Array.from({length:24},(_,index)=>({...fields,validAt:stamp(index*60),precipitationProbabilityPercent:index===2?null:condition==='rain'?70:8})),
    daily:Array.from({length:7},(_,index)=>{
      const localDate=`2026-12-0${index+2}`;
      return {localDate,condition,weatherCode,temperatureMinC:20,temperatureMaxC:30,
        precipitationProbabilityPercent:condition==='rain'?70:15,precipitationSumMm:condition==='rain'?5:0,maxWindSpeedKmh:22,
        sunriseAt:new Date(Date.parse(localDate+'T00:00:00Z')-80*60_000).toISOString(),sunsetAt:localDate+'T11:02:00.000Z'};
    }),
  };
}

async function setup(page:Page,{saved=true,at=midday,condition='clear' as NonNullable<WeatherSnapshot['current']>['condition'],slug='sorgum',textSize='medium',authenticated=true}={}) {
  await page.clock.setFixedTime(new Date(at));
  const {states}=await memberFixture(page,authenticated);
  const state=states.a;
  const pet=fixturePet('1',slug);
  Object.assign(state,{cultivations:[pet],activePetType:pet.species.type,selectedCultivations:{[pet.species.type]:pet.id},
    profile:{...state.profile,textSize,cultivationTimezone:'Asia/Jakarta',needsCultivationTimezone:false},
    conditionEngineReady:true,conditionEngineStatus:'ready',carePlanningReady:true,evaluatedAt:at});
  const settings:WeatherSettings={location:saved?location:null,onboardingDismissed:false,skyMode:'garden',enabled:true};
  let current=forecast(at,condition);
  let availability:'ready'|'stale'|'unavailable'='ready';
  let saves=0,requests=0;
  const writes:unknown[]=[];
  const result=():MemberWeatherResult=>{
    if(!settings.location)return {status:'location-required'};
    if(availability==='unavailable')return {status:'unavailable'};
    if(availability==='stale')return {status:'stale',weather:{...current,freshness:'stale'},advisories:[]};
    return {status:'ready',weather:{...current,location:settings.location},advisories:[{
      key:'fixture-plant-rain',category:'plant',topic:'rain',title:'Ada kemungkinan hujan',
      message:'Periksa kelembapan media sebelum menyiram.',localDate:'2026-12-02',
      relevantFrom:at,relevantUntil:'2026-12-03T00:00:00.000Z',
    }]};
  };
  await page.route('**/api/v1/member/weather**',async route=>{
    const request=route.request(),path=new URL(request.url()).pathname;
    const send=(data:unknown)=>route.fulfill({json:{success:true,data}});
    if(path.endsWith('/search')){
      expect(request.postDataJSON()).toEqual({query:'Bandung'});
      return send({results:[
        {locationId:'fixture-1',name:'Bandung',administrativeArea:'Kota Bandung, Jawa Barat',label:location.label,timezone:location.timezone,countryCode:'ID'},
        {locationId:'fixture-2',name:'Bandung',administrativeArea:'Kabupaten Serang, Banten',label:'Bandung, Banten',timezone:location.timezone,countryCode:'ID'},
      ]});
    }
    if(path.endsWith('/location')){
      if(request.method()==='PUT'){
        saves++;
        const body=request.postDataJSON();
        writes.push(body);
        settings.location=body.source==='device'?{...location,source:'device',label:body.label||'Area lokasi perangkat'}:location;
      }
      if(request.method()==='PATCH')Object.assign(settings,request.postDataJSON());
      if(request.method()==='DELETE')settings.location=null;
      return send(settings);
    }
    requests++;
    return send(result());
  });
  return {state,settings,writes,saves:()=>saves,requests:()=>requests,setWeather:(next:typeof condition)=>{current=forecast(at,next);},
    setStatus:(next:typeof availability)=>{availability=next;}};
}

async function openWeather(page:Page) {
  await target(page,'home.weather').click();
  await expect(target(page,'weather.page')).toBeVisible();
}

async function skyShot(page:Page,name:string) {
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await target(page,'home.header').scrollIntoViewIfNeeded();
  await expect(page.locator('.environment-sky .is-loaded').last()).toBeVisible();
  await page.screenshot({path:`${evidence}/dynamic-sky/${name}.png`});
}

test('manual search, GPS denial, explicit save, agenda context, stale forecast and removal',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{
    Object.defineProperty(window,'locationPermissionCalls',{value:{count:0}});
    navigator.geolocation.getCurrentPosition=(_ok,fail)=>{
      (window as unknown as {locationPermissionCalls:{count:number}}).locationPermissionCalls.count++;
      fail?.({code:1,message:'Synthetic denial'} as GeolocationPositionError);
    };
  });
  const fixture=await setup(page,{saved:false,authenticated:false});
  await page.goto('/login');
  await page.getByLabel('Nomor HP, email, atau username').fill('anggota.a');
  await page.getByLabel('Kata sandi',{exact:true}).fill('synthetic Phase 9E fixture');
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await expect(target(page,'home.pet-interaction')).toBeVisible();
  expect(fixture.requests()).toBe(0);
  const gpsCalls=()=>page.evaluate(()=>(window as unknown as {locationPermissionCalls:{count:number}}).locationPermissionCalls.count);
  expect(await gpsCalls()).toBe(0);
  await openWeather(page);
  await target(page,'weather.change-location').click();
  await target(page,'location.device').click();
  await expect(page.getByRole('alert')).toContainText(/izin/i);
  expect(await gpsCalls()).toBe(1);
  await page.screenshot({path:`${evidence}/privacy/geolocation-denied.png`});
  await target(page,'location.search').click();
  await page.getByRole('searchbox').fill('Bandung');
  await expect(target(page,'location.results').getByRole('button')).toHaveCount(2);
  await page.screenshot({path:`${evidence}/location/indonesian-search.png`});
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button',{name:'Cari lokasi',exact:true})).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(target(page,'location.results').getByRole('button',{name:/Kota Bandung/})).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(target(page,'location.confirm')).toBeVisible();
  expect(fixture.saves()).toBe(0);
  expect(fixture.requests()).toBe(0);
  await page.screenshot({path:`${evidence}/location/manual-confirmation.png`});
  await target(page,'location.confirm').click();
  await expect(target(page,'weather.current')).toContainText(/28\s*°/);
  expect(fixture.writes).toEqual([{source:'manual',locationId:'fixture-1'}]);
  await expect(target(page,'weather.hourly')).toBeVisible();
  const hourly=target(page,'weather.hourly');
  await expect(hourly.getByRole('listitem')).toHaveCount(12);
  await hourly.getByRole('button',{name:/hingga 24 jam/}).click();
  await expect(hourly.getByRole('listitem')).toHaveCount(24);
  await hourly.getByRole('button',{name:/12 jam/}).click();
  await expect(hourly.getByRole('listitem')).toHaveCount(12);
  await expect(target(page,'weather.daily').getByRole('listitem')).toHaveCount(7);
  await expect(target(page,'weather.source').getByRole('link',{name:'Open-Meteo',exact:true})).toHaveAttribute('href','https://open-meteo.com/');
  await expect(target(page,'weather.source').getByRole('link',{name:/Prakiraan resmi BMKG/})).toBeVisible();
  await target(page,'weather.current').scrollIntoViewIfNeeded();
  await page.screenshot({path:`${evidence}/weather-ui/current.png`});
  await target(page,'weather.hourly').scrollIntoViewIfNeeded();
  await page.screenshot({path:`${evidence}/weather-ui/hourly.png`});
  await target(page,'weather.daily').scrollIntoViewIfNeeded();
  await page.screenshot({path:`${evidence}/weather-ui/daily.png`});
  const details=page.getByRole('heading',{name:'Detail cuaca'});
  await details.scrollIntoViewIfNeeded();
  await expect(details.locator('..')).toContainText('Matahari terbit');
  await page.screenshot({path:`${evidence}/weather-ui/details.png`});
  await target(page,'weather.source').scrollIntoViewIfNeeded();
  await page.screenshot({path:`${evidence}/provider/attribution.png`});
  await target(page,'weather.advisory').scrollIntoViewIfNeeded();
  await page.screenshot({path:`${evidence}/advisory/plant-inspection.png`});
  await page.keyboard.press('Escape');
  await expect(target(page,'home.weather-summary')).toContainText('28');
  await expect(page.locator('.environment-sky')).toHaveAttribute('data-weather-visual','clear');
  await skyShot(page,'clear-day');

  await target(page,'navigation.schedule').click();
  await expect(target(page,'schedule.weather-summary')).toBeVisible();
  await expect(target(page,'schedule.weather-advisory')).toBeVisible();
  await page.screenshot({path:`${evidence}/schedule/today.png`,fullPage:true});
  const strip=target(page,'schedule.week-strip');
  await strip.locator('[data-date="2026-12-03"]').click();
  await expect(target(page,'schedule.weather-summary')).toBeVisible();
  await page.screenshot({path:`${evidence}/schedule/future.png`,fullPage:true});
  await strip.locator('[data-date="2026-12-01"]').click();
  await expect(target(page,'schedule.weather-summary')).toHaveCount(0);

  await target(page,'navigation.home').click();
  await page.reload();
  await expect(target(page,'home.weather-summary')).toContainText('28');
  fixture.setStatus('stale');
  await openWeather(page);
  await target(page,'weather.refresh').click();
  await expect(target(page,'weather.advisory')).toHaveCount(0);
  await expect(target(page,'weather.page')).toContainText(/tersimpan|terakhir|belum diperbarui/i);
  await page.screenshot({path:`${evidence}/weather-ui/stale.png`});
  await page.keyboard.press('Escape');
  await target(page,'navigation.profile').click();
  await expect(target(page,'profile.weather-location')).toContainText(location.label);
  await expect(target(page,'profile.cultivation-timezone')).toContainText(/WIB|Jakarta/);
  await page.screenshot({path:`${evidence}/location/profile-saved.png`,fullPage:true});
  await target(page,'profile.weather-location').click();
  await target(page,'location.remove').click();
  await target(page,'location.remove').click();
  expect(fixture.settings.location).toBeNull();
  await expect(target(page,'profile.cultivation-timezone')).toContainText(/WIB|Jakarta/);
  await target(page,'navigation.home').click();
  await expect(target(page,'home.pet-interaction')).toBeVisible();
});

test('location search distinguishes an empty result from a temporary outage and retries the same query', async ({page, context}) => {
  await page.setViewportSize({width: 390, height: 844});
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({latitude: -6.9721, longitude: 107.6491});
  const fixture = await setup(page, {saved: false});
  const queries: string[] = [];
  await page.route('**/api/v1/member/weather/location/search', async route => {
    const {query} = route.request().postDataJSON();
    queries.push(query);
    if (query === 'Tempat tidak dikenal') return route.fulfill({json: {success: true, data: {results: []}}});
    expect(query).toBe('Bojongsoang');
    if (queries.length === 2) return route.fulfill({status: 503, json: {success: false, error: {
      code: 'WEATHER_UNAVAILABLE', message: 'Layanan cuaca belum dapat dihubungi.',
    }}});
    return route.fulfill({json: {success: true, data: {results: [{
      locationId: '42', name: 'Bojongsoang', label: 'Bojongsoang, Kabupaten Bandung, Jawa Barat',
      administrativeArea: 'Kabupaten Bandung, Jawa Barat', timezone: 'Asia/Jakarta', countryCode: 'ID',
    }]}}});
  });
  await page.goto('/?screen=beranda');
  await openWeather(page);
  await target(page, 'weather.change-location').click();
  await target(page, 'location.search').click();
  const search = page.getByRole('searchbox', {name: 'Nama kota, kecamatan, atau desa'});
  await search.fill('Tempat tidak dikenal');
  const empty = page.getByText('Lokasi belum ditemukan.', {exact: false});
  await expect(empty).toContainText('Gunakan lokasi saya');
  await expect(target(page, 'location.results')).toHaveCount(0);
  await target(page, 'location.device').click();
  await expect(page.getByText('Area lokasi perangkat', {exact: true})).toBeVisible();
  await page.getByRole('button', {name: 'Cari lokasi lain'}).click();
  expect(fixture.writes).toEqual([]);

  await search.fill('Bojongsoang');
  await expect(page.getByRole('alert')).toHaveText('Pencarian lokasi sedang terganggu. Coba lagi beberapa saat.');
  await expect(empty).toHaveCount(0);
  await page.getByRole('button', {name: 'Coba cari lagi'}).click();
  await expect(search).toBeFocused();
  await expect(search).toHaveValue('Bojongsoang');
  const result = target(page, 'location.results').getByRole('button', {name: /Bojongsoang.*Kabupaten Bandung/});
  await result.click();
  await expect(page.getByText('Bojongsoang, Kabupaten Bandung, Jawa Barat', {exact: true})).toBeVisible();
  expect(fixture.writes).toEqual([]);
  await target(page, 'location.confirm').click();
  await expect(target(page, 'weather.current')).toBeVisible();
  expect(queries).toEqual(['Tempat tidak dikenal', 'Bojongsoang', 'Bojongsoang']);
  expect(fixture.writes).toEqual([{source: 'manual', locationId: '42'}]);
});

test('device location is rounded, discarded on cancel, and sent only after confirmation',async({page})=>{
  await page.addInitScript(()=>{
    navigator.geolocation.getCurrentPosition=ok=>ok({coords:{latitude:-6.91567,longitude:107.62497},timestamp:Date.now()} as GeolocationPosition);
  });
  const fixture=await setup(page,{saved:false});
  let saveAttempts = 0;
  await page.route('**/api/v1/member/weather/location', route => {
    if (route.request().method() === 'PUT' && ++saveAttempts === 1) {
      return route.fulfill({status: 503, json: {success: false, error: {code: 'WEATHER_UNAVAILABLE'}}});
    }
    return route.fallback();
  });
  await page.goto('/?screen=beranda');
  await openWeather(page);
  await target(page,'weather.change-location').click();
  await target(page,'location.device').click();
  await expect(target(page,'location.confirm')).toBeVisible();
  await expect(page.getByText('-6.91567')).toHaveCount(0);
  expect(fixture.writes).toEqual([]);
  await page.getByRole('button',{name:'Batal',exact:true}).click();
  expect(fixture.saves()).toBe(0);
  if(!await target(page,'location.device').isVisible()){
    if(!await target(page,'weather.page').isVisible())await openWeather(page);
    await target(page,'weather.change-location').click();
  }
  await target(page,'location.device').click();
  await page.getByLabel('Nama lokasi (opsional)').fill('Kebun uji');
  await target(page,'location.confirm').click();
  await expect(page.getByRole('alert')).toContainText('Lokasi belum tersimpan.');
  await expect(page.getByLabel('Nama lokasi (opsional)')).toHaveValue('Kebun uji');
  expect(fixture.writes).toEqual([]);
  await target(page,'location.confirm').click();
  await expect(target(page,'weather.location')).toContainText('Kebun uji');
  expect(fixture.writes).toEqual([{source:'device',latitude:-6.92,longitude:107.62,label:'Kebun uji',confirmed:true}]);
  expect(await page.evaluate(()=>Object.keys(localStorage).some(key=>localStorage.getItem(key)?.includes('Kebun uji')))).toBe(false);
});

test('chat checks weather only for a single opted-in question and disables sharing when stale',async({page})=>{
  const fixture=await setup(page);
  await page.setViewportSize({width:390,height:844});
  await page.route('**/member/chat/capabilities',route=>route.fulfill({json:{success:true,data:{externalEnabled:true,imageAnalysis:true,connectionVerified:false,localFallback:true}}}));
  const bodies:Record<string,unknown>[]=[];
  await page.route('**/member/chat/conversations/*/messages',async route=>{
    bodies.push(route.request().postDataJSON());
    await route.fallback();
  });
  await page.goto('/?screen=chat_ai');
  const weatherControl=target(page,'chat.weather-context');
  const consent=page.getByRole('checkbox',{name:'Sertakan cuaca kebun'});
  await expect(weatherControl).toHaveAttribute('aria-expanded','false');
  await weatherControl.click();
  await expect(consent).not.toBeChecked();
  await consent.check();
  await page.screenshot({path:`${evidence}/ai-context/opt-in.png`});
  await consent.uncheck();
  const send=async(text:string)=>{
    await page.getByRole('textbox',{name:'Tulis pertanyaan'}).fill(text);
    await page.getByRole('button',{name:'Kirim pertanyaan'}).click();
    await expect(page.getByRole('button',{name:'Salin jawaban'}).last()).toBeVisible();
    await expect(page.getByRole('textbox',{name:'Tulis pertanyaan'})).toHaveValue('');
  };
  await send('Bagaimana cara memeriksa kelembapan media?');
  await expect(weatherControl).toHaveAttribute('aria-expanded','false');
  await weatherControl.click();
  await expect(consent).not.toBeChecked();
  await consent.focus();
  await page.keyboard.press('Space');
  await send('Apakah kondisi cuaca perlu dipertimbangkan?');
  await weatherControl.click();
  await expect(consent).not.toBeChecked();
  expect(bodies[0]).not.toHaveProperty('include_weather');
  expect(bodies[1]).toHaveProperty('include_weather',true);
  expect(JSON.stringify(bodies)).not.toMatch(/Bandung|latitude|longitude|temperatureC/);
  fixture.setStatus('stale');
  await page.reload();
  await weatherControl.click();
  await expect(consent).toBeDisabled();
  await expect(page.getByText('Prakiraan kebun terbaru belum tersedia.')).toBeVisible();
});

for (const width of [390,1365]) {
  test(`the weather disclosure works with photo consultation at ${width}px`,async({page},info)=>{
    await setup(page);
    await page.setViewportSize({width,height:width===390?844:768});
    await page.route('**/member/chat/capabilities',route=>route.fulfill({json:{data:{
      externalEnabled:true,imageAnalysis:true,connectionVerified:false,localFallback:true,
    }}}));
    const bodies:Record<string,unknown>[]=[];
    await page.route('**/member/chat/conversations/*/messages',route=>{
      bodies.push(route.request().postDataJSON());
      return route.fallback();
    });
    await page.goto('/?screen=chat_ai');
    const control=target(page,'chat.weather-context');
    const consent=page.getByRole('checkbox',{name:'Sertakan cuaca kebun'});
    await expect(control).toHaveAttribute('aria-expanded','false');
    await expect(consent).toBeHidden();
    await page.screenshot({path:info.outputPath('chat-weather-collapsed.png')});
    await control.press('Enter');
    await expect(consent).toBeEnabled();
    await page.screenshot({path:info.outputPath('chat-weather-expanded.png')});
    await consent.press('Escape');
    await expect(control).toBeFocused();
    for (const enabled of [false,true]) {
      await page.locator('input[type=file]').last().setInputFiles('public/assets/generated/kangkung.png');
      await expect(page.getByRole('heading',{name:'Lengkapi keterangan foto'})).toBeVisible();
      await expect(control).toHaveAttribute('aria-expanded','false');
      await control.click();
      if (enabled) await consent.check();
      await page.getByRole('button',{name:'Analisis foto'}).click();
      await expect(page.getByRole('article',{name:'Jawaban Dewi Sri'})).toHaveCount(enabled?2:1);
      await expect(control).toHaveAttribute('aria-expanded','false');
    }
    expect(bodies[0]).not.toHaveProperty('include_weather');
    expect(bodies[1]).toMatchObject({include_weather:true,media_id:'1'});
  });
}

test('night sky stays moonlit with rain and respects reduced motion',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const fixture=await setup(page,{at:night});
  await page.goto('/?screen=beranda');
  const sky=page.locator('.environment-sky');
  await expect(sky).toHaveAttribute('data-sky-phase','night');
  await expect(sky).toHaveAttribute('data-weather-visual','clear');
  await skyShot(page,'moonlit-night');
  await openWeather(page);
  fixture.setWeather('rain');
  await target(page,'weather.refresh').click();
  await page.keyboard.press('Escape');
  await expect(sky).toHaveAttribute('data-weather-visual','rain');
  await expect(sky).toHaveAttribute('data-sky-phase','night');
  await skyShot(page,'rain-night');
  await page.emulateMedia({reducedMotion:'reduce'});
  const hasMotion=await sky.evaluate(el=>el.getAnimations({subtree:true}).some(animation=>animation.playState==='running'));
  expect(hasMotion).toBe(false);
});

test('overcast and rain layer changes keep the day scene readable',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const fixture=await setup(page,{condition:'overcast'});
  await page.goto('/?screen=beranda');
  const sky=page.locator('.environment-sky');
  await expect(sky).toHaveAttribute('data-weather-visual','overcast');
  await skyShot(page,'overcast');
  fixture.setWeather('rain');
  await openWeather(page);
  await target(page,'weather.refresh').click();
  await page.keyboard.press('Escape');
  await expect(sky).toHaveAttribute('data-weather-visual','rain');
  await skyShot(page,'rain-day');
});

test('provider outage without cache leaves Pet, navigation and notifications available',async({page})=>{
  const fixture=await setup(page);
  fixture.setStatus('unavailable');
  await page.goto('/?screen=beranda');
  await expect(target(page,'home.pet-interaction')).toBeVisible();
  await expect(target(page,'notifications.bell')).toBeVisible();
  await openWeather(page);
  await expect(target(page,'weather.current')).toHaveCount(0);
  await expect(target(page,'weather.page')).toContainText(/belum tersedia|belum dapat dimuat|gagal/i);
  await page.screenshot({path:`${evidence}/weather-ui/unavailable.png`});
  await page.keyboard.press('Escape');
  await target(page,'navigation.schedule').click();
  await expect(target(page,'schedule.week-strip')).toBeVisible();
});

for(const [width,height] of sizes)test(`weather layout and keyboard at ${width} × ${height}`,async({page})=>{
  await page.setViewportSize({width,height});
  await setup(page,{textSize:[341,390,1440].includes(width)?'large':'medium'});
  await page.goto('/?screen=beranda');
  await expect(target(page,'home.weather-summary')).toBeVisible();
  const opener=target(page,'home.weather');
  await opener.focus();
  await page.keyboard.press('Enter');
  const weather=target(page,'weather.page');
  await expect(weather).toBeVisible();
  await expect(target(page,'weather.current')).toBeVisible({timeout:12_000});
  const fit=await weather.evaluate(el=>{
    const rect=el.getBoundingClientRect();
    return {document:document.documentElement.scrollWidth<=innerWidth+1,
      panel:rect.left>=-1&&rect.right<=innerWidth+1,content:el.scrollWidth<=el.clientWidth+1};
  });
  expect(fit).toEqual({document:true,panel:true,content:true});
  await page.screenshot({path:`${evidence}/responsive/${width}x${height}.png`,animations:'disabled'});
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
});

for(const slug of species)test(`${slug} keeps the same animation when the forecast changes`,async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const fixture=await setup(page,{slug});
  await page.goto('/?screen=beranda');
  const scene=target(page,'home.pet-interaction').locator('svg[data-pet-clip]');
  await expect(scene).toHaveAttribute('data-pet-motion','playing',{timeout:12_000});
  await scene.evaluate(el=>el.setAttribute('data-weather-test-mark','unchanged'));
  await openWeather(page);
  await expect(scene).toHaveAttribute('data-pet-motion','paused');
  fixture.setWeather('rain');
  await target(page,'weather.refresh').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.environment-sky')).toHaveAttribute('data-weather-visual','rain');
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await scene.scrollIntoViewIfNeeded();
  await expect(scene).toHaveAttribute('data-weather-test-mark','unchanged');
  await expect(scene).toHaveAttribute('data-pet-motion','playing');
  await page.screenshot({path:`${evidence}/dynamic-sky/animations/${slug}.png`,fullPage:true});
});
