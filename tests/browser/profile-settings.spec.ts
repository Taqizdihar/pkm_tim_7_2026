import {expect,test,type Locator} from '@playwright/test';
import {fixtureCatalog,memberFixture} from './memberFixture';

test.use({serviceWorkers:'block'});

test('profile fields use a single neutral focus border with a mouse or keyboard',async({page})=>{
  await page.setViewportSize({width:360,height:800});
  await page.route('https://fonts.googleapis.com/**',route=>route.abort());
  await memberFixture(page);
  await page.goto('/?screen=edit_profile',{waitUntil:'domcontentloaded'});
  const name=page.getByRole('textbox',{name:/Nama panggilan/});
  const region=page.getByRole('textbox',{name:/Daerah tempat tinggal/});
  const frame=region.locator('..');
  async function checkRegionFocus(){
    await expect(region).toBeFocused();
    await expect(region).toHaveCSS('outline-style','none');
    await expect(frame).toHaveCSS('outline-color','rgb(75, 85, 99)');
    await expect(frame).toHaveCSS('outline-offset','-2px');
  }
  await region.click();
  await checkRegionFocus();
  await name.focus();
  await page.keyboard.press('Tab');
  await checkRegionFocus();
  const phone=page.getByRole('textbox',{name:'Nomor HP',exact:true});
  await phone.click();
  await expect(phone).toHaveCSS('outline-color','rgb(75, 85, 99)');
  await expect(phone).toHaveCSS('outline-offset','-2px');
});

for(const calendar of [true,false])test(`Jadwal hides the two labels and keeps its filter available (${calendar?'calendar':'legacy'})`,async({page})=>{
  await page.setViewportSize({width:360,height:800});
  await page.route('https://fonts.googleapis.com/**',route=>route.abort());
  const {states}=await memberFixture(page);
  if(calendar)Object.assign(states.a,{conditionEngineReady:true,conditionEngineStatus:'ready',careOccurrences:[]});
  await page.goto('/?screen=jadwal',{waitUntil:'domcontentloaded'});
  const filter=page.getByRole('combobox',{name:'Pet',exact:true});
  await expect(filter).toBeVisible();
  await expect(page.getByRole('heading',{name:'Jadwal Pet',exact:true})).toHaveCount(0);
  await expect(page.getByText('Pet',{exact:true})).toHaveCount(0);
  await expect(filter.locator('option:checked')).toHaveText('Semua Pet');
  await filter.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(filter).toBeFocused();
  await expect(filter).toHaveCSS('outline-color','rgb(75, 85, 99)');
  await filter.selectOption('2');
  await expect(filter.locator('option:checked')).toContainText('Lele');
  await expect(page.getByRole('button',{name:'Buka kalender bulanan'})).toHaveCount(calendar?1:0);
});

test('member branding, schedule header and profile edits work at phone width',async({page})=>{
  await page.setViewportSize({width:343,height:755});
  const {states}=await memberFixture(page);
  await page.goto('/?screen=beranda');
  await expect(page.locator('.gh-masthead .app-brand small')).toHaveText('Virtual Farm');
  await expect(page.locator('.gh-schedule-bell')).toHaveCSS('border-radius','50%');
  await expect(page.getByRole('button',{name:/perjalanan tani|catat kunjungan/i})).toHaveCount(0);

  await page.getByRole('button',{name:'Jadwal',exact:true}).click();
  const header=page.locator('.member-section-header');
  await expect(header.getByRole('heading',{name:'Jadwal'})).toBeVisible();
  await expect(header.locator('.member-section-mark svg')).toBeVisible();
  await expect(header).toHaveCSS('border-bottom-width','1px');
  await header.getByRole('button',{name:'Tambah jadwal'}).click();
  await expect(page.getByRole('dialog').getByRole('heading',{name:/Tambah jadwal/i})).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Tanya Tani',exact:true}).click();
  await expect(header.getByRole('heading',{name:'Tanya Tani'})).toBeVisible();

  await page.getByRole('button',{name:'Profil',exact:true}).click();
  await expect(page.getByText(/Perjalanan merawat|Tersimpan pada akun Anda/)).toHaveCount(0);
  await page.getByRole('button',{name:/Tentang Virtual Farm/}).click();
  const about=page.getByRole('dialog',{name:'Tentang Virtual Farm'});
  await expect(about.getByText(/^Virtual Farm adalah aplikasi asisten/)).toBeVisible();
  await expect(about.getByRole('img',{name:'Logo KWT Dewi Sri'})).toHaveJSProperty('complete',true);
  await expect.poll(()=>about.getByRole('img').evaluate((img:HTMLImageElement)=>img.naturalWidth)).toBeGreaterThan(0);
  await about.getByRole('button',{name:'Mengerti'}).click();
  await page.getByRole('button',{name:'Ubah profil'}).click();

  const save=page.getByRole('button',{name:'Simpan perubahan'}), phone=page.getByLabel('Nomor HP'), username=page.getByLabel('Username');
  await expect(save).toBeDisabled();
  await expect(page.getByText(/Foto disimpan privat|Cukup nama kota|Hubungi pengelola untuk mengubah identitas/)).toHaveCount(0);
  await expect(username).toHaveValue('');
  await phone.fill('+62 812-3456-7890');
  await expect(save).toBeDisabled();
  await username.fill('sementara');
  await expect(save).toBeEnabled();
  await username.clear();
  await expect(save).toBeDisabled();
  await phone.fill('+62 812-4444-5555');
  await username.fill('Kebun.Tani');
  const [changed]=await Promise.all([page.waitForRequest('**/api/v1/member/profile'),save.click()]);
  expect(changed.postDataJSON()).toEqual({phone_number:'081244445555',username:'kebun.tani'});
  await expect(page.getByRole('heading',{name:'Profil',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Ubah profil'}).click();
  await expect(phone).toHaveValue('081244445555');
  await expect(username).toHaveValue('kebun.tani');
  await username.clear();
  const [cleared]=await Promise.all([page.waitForRequest('**/api/v1/member/profile'),save.click()]);
  expect(cleared.postDataJSON()).toEqual({username:null});
  await expect(page.getByRole('heading',{name:'Profil',exact:true})).toBeVisible();
  expect(states.a.profile.username).toBe('');
  await page.getByRole('button',{name:'Ubah profil'}).click();
  await page.getByLabel('Nama panggilan').fill('Anggota Kebun');
  await page.getByLabel('Pilih foto profil').setInputFiles('public/assets/generated/logo-kwt-dewi-sri.png');
  await save.click();
  await expect(page.getByRole('heading',{name:'Anggota Kebun'})).toBeVisible();
  expect(states.a.profile.avatarUrl).toBe('/assets/generated/logo-kwt-dewi-sri.png');
});

for (const width of [320,343,390,1365]) {
  test.describe(`Profile at ${width}px`,()=>{
    const hasTouch=width===390;
    test.use({hasTouch,viewport:{width,height:width===343?755:width===1365?768:844}});

    test('Profile choices fit their cards and save',async({page},info)=>{
      const activate=(target:Locator)=>hasTouch?target.tap():target.click();
      const {states}=await memberFixture(page);
      const profile=states.a.profile;
      Object.assign(profile,{textSize:width===320?'large':'medium',cultivationTimezone:'Asia/Jakarta',cultivationTimezoneConfirmed:true});
      const weather={location:null,enabled:true,skyMode:'device',onboardingDismissed:true};
      await page.route('**/api/v1/catalog',route=>route.fulfill({json:{data:fixtureCatalog}}));
      await page.route('**/api/v1/member/weather/location',route=>{
        if (route.request().method()==='PATCH') Object.assign(weather,route.request().postDataJSON());
        return route.fulfill({json:{data:weather}});
      });
      await page.goto('/?screen=pengaturan');
      await expect(page.getByRole('button',{name:/Kelola perangkat/})).toBeVisible();
      await expect(page.getByText(/Versi Dewi Sri/)).toHaveCount(0);

      for (const label of ['Animasi Pet','Zona waktu perawatan','Tampilan langit']) {
        const trigger=page.getByRole('button',{name:label,exact:true});
        await expect(trigger).toBeEnabled();
        if (width===343) await trigger.evaluate(el=>{
          const navTop=document.querySelector('.app-nav')!.getBoundingClientRect().top;
          scrollBy({top:el.getBoundingClientRect().bottom-navTop+8,behavior:'instant'});
        });
        await trigger.press('Enter');
        const options=page.getByRole('group',{name:label,exact:true});
        await expect(trigger).toHaveAttribute('aria-expanded','true');
        const bounds=await options.evaluate((el,mobile)=>{
          const card=el.closest('.sc-card')!.getBoundingClientRect();
          const list=el.getBoundingClientRect();
          const header=el.closest('.sc-settings')!.querySelector('.sc-header')!.getBoundingClientRect();
          const bottom=mobile?document.querySelector('.app-nav')!.getBoundingClientRect().top:innerHeight;
          return {
            inside:list.left>=card.left && list.right<=card.right && list.left>=0 && list.right<=innerWidth,
            unobstructed:list.top>=header.bottom && list.bottom<=bottom,
            rowsFit:[...el.querySelectorAll('button')].every(button=>button.getBoundingClientRect().height>=44 &&
              button.scrollWidth<=button.clientWidth),
            pageFits:document.documentElement.scrollWidth<=innerWidth,
          };
        },width<1024);
        expect(bounds).toEqual({inside:true,unobstructed:true,rowsFit:true,pageFits:true});
        if (width===343) await options.locator('..').screenshot({path:info.outputPath(`${label}.png`)});
        await page.keyboard.press('Tab');
        await expect(options.getByRole('button').first()).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(trigger).toBeFocused();
        await expect(options).toBeHidden();
      }

      const zone=page.getByRole('button',{name:'Zona waktu perawatan',exact:true});
      await activate(zone);
      await activate(page.getByRole('button',{name:'Zona waktu lain',exact:true}));
      await page.getByRole('textbox',{name:'Nama zona waktu IANA'}).fill('Asia/Singapore');
      await activate(page.getByRole('button',{name:'Simpan zona waktu'}));
      await expect(page.getByText(/Tersimpan.*Asia\/Singapore/)).toBeVisible();
      expect(profile.cultivationTimezone).toBe('Asia/Singapore');

      const sky=page.getByRole('button',{name:'Tampilan langit',exact:true});
      await activate(sky);
      await expect(sky).toHaveAttribute('aria-expanded','true');
      await activate(page.getByRole('button',{name:'Ikuti cuaca kebun',exact:true}));
      await expect(sky).toHaveText('Ikuti cuaca kebun');
      expect(weather.skyMode).toBe('garden');
    });
  });
}
