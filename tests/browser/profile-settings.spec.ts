import {expect,test,type Locator} from '@playwright/test';
import {fixtureCatalog,memberFixture} from './memberFixture';

test.use({serviceWorkers:'block'});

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
