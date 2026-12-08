import {expect,test} from '@playwright/test';
import type {CareOccurrence} from '../../src/api/careConditionTypes';
import {fixtureCatalog,fixturePet,memberFixture} from './memberFixture';

const at='2026-12-07T06:00:00.000Z';
const longName='Kangkung di bedeng panjang belakang rumah bersama KWT Dewi Sri';
const longActivity='Periksa kelembapan media dan kondisi daun bagian bawah';
const occurrence: CareOccurrence={
  id:'11',revisionId:'1',cultivationId:'1',speciesCareActionId:'1',sourceKey:'schedule:1',source:'custom',
  actionCode:'siram',slot:'action1',nickname:longName,localDate:'2026-12-07',time:'13:00',timezone:'Asia/Jakarta',
  dueAt:at,graceDeadlineAt:'2026-12-07T08:00:00.000Z',label:longActivity,taskKind:'direct',
  priority:'routine',instructions:'Periksa media sebelum menyiram.',state:'open',status:'due',
  isToday:true,isActionable:true,canComplete:true,
};

test.use({serviceWorkers:'block'});
test.afterEach(async({page})=>{
  expect(await page.pageErrors()).toEqual([]);
});

for (const width of [390,1365]) {
  test.describe(`Member refinement at ${width}px`,()=>{
    test.use({viewport:{width,height:width===390?844:768},hasTouch:width===390});

    test('notification focus, service recovery and repeated opening',async({page},info)=>{
      await memberFixture(page);
      let calls=0;
      const data={status:'ready',unreadCount:0,remindersEnabled:true,items:[]};
      await page.route('**/api/v1/catalog',route=>route.fulfill({json:{data:fixtureCatalog}}));
      await page.route('**/api/v1/member/notifications**',route=>{
        if (route.request().url().includes('?')&&++calls===1) {
          return route.fulfill({status:503,json:{error:{message:'Notifikasi belum dapat dimuat.'}}});
        }
        return route.fulfill({json:{data}});
      });
      await page.goto('/?screen=beranda');
      const bell=page.getByRole('button',{name:'Buka notifikasi'});
      await bell.press('Enter');
      const inbox=page.getByRole('dialog',{name:'Notifikasi'});
      await expect(inbox.getByRole('alert')).toContainText('Notifikasi belum dapat dimuat.');
      if(width===390) {
        await expect(inbox.getByRole('heading',{name:'Notifikasi'})).toBeFocused();
        await expect(inbox.locator('.dialog-sheet-handle')).toHaveCSS('outline-style','none');
      }
      await inbox.screenshot({path:info.outputPath('notification-error.png')});
      await inbox.getByRole('button',{name:'Coba lagi'}).press('Enter');
      await expect(inbox.getByRole('heading',{name:'Belum ada notifikasi'})).toBeVisible();
      await expect(inbox.getByRole('heading',{name:'Notifikasi',exact:true})).toBeFocused();
      await inbox.screenshot({path:info.outputPath('notification-recovered.png')});
      await page.keyboard.press('Escape');
      await expect(inbox).toHaveCount(0);
      await expect(bell).toBeFocused();
      if(width===390) await bell.tap(); else await bell.click();
      await inbox.getByRole('button',{name:'Tutup notifikasi'}).click();
      await expect(inbox).toHaveCount(0);
      await expect(bell).toBeFocused();
    });

    test('login and registration place the existing logo in the brand',async({page},info)=>{
      await memberFixture(page,false);
      await page.route('**/api/v1/catalog',route=>route.fulfill({json:{data:fixtureCatalog}}));
      for (const [path,title] of [['login','Selamat datang kembali'],['register','Buat akun baru']]) {
        await page.goto('/'+path);
        const heading=page.getByRole('heading',{name:title});
        const logo=page.locator('.member-auth-header .app-brand').getByRole('img',{name:'Logo KWT Dewi Sri'});
        await expect(logo).toBeVisible();
        await expect(page.locator('.member-auth-header img')).toHaveCount(1);
        await expect(page.locator('.member-auth-header .app-brand__mark')).toHaveCount(0);
        await expect(logo).toHaveAttribute('src','/assets/generated/logo-kwt-dewi-sri.png');
        await expect(heading).toBeFocused();
        await expect(heading).toHaveCSS('outline-style','none');
        await page.screenshot({path:info.outputPath(path+'.png')});
      }
    });

    test('catalog spelling and optional nicknames preserve existing saved names',async({page},info)=>{
      const {states}=await memberFixture(page);
      const existing=fixturePet('20','kangkung',{nickname:'Kangkun 1'});
      states.a.cultivations.push(existing);
      const species={slug:'kangkung',name:'Kangkun',categoryId:'1',
        media:[{stateKey:'normal',storagePath:'/assets/generated/kangkung.webp'}]};
      await page.route('**/api/v1/catalog',route=>route.fulfill({json:{data:{...fixtureCatalog,species:[species,...fixtureCatalog.species]}}}));
      await page.goto('/?screen=pet_saya');
      await page.getByRole('button',{name:'Tambah Pet',exact:true}).click();
      const form=page.getByRole('dialog',{name:'Tambah Pet'});
      await form.getByRole('radio',{name:'Kangkung',exact:true}).check();
      const field=form.getByRole('textbox',{name:'Nama Pet'});
      await expect(field).toHaveValue('');
      await expect(field).toHaveAttribute('placeholder','Kangkung');
      await field.scrollIntoViewIfNeeded();
      await form.screenshot({path:info.outputPath('pet-kangkung.png')});
      await form.getByRole('radio',{name:'Kelompok tanaman'}).check();
      await expect(field).toHaveValue('');
      await expect(field).toHaveAttribute('placeholder','Kangkung');
      await field.fill('Kangkung untuk rapat');
      await form.getByRole('checkbox').check();
      await form.getByRole('button',{name:'Tambahkan Pet'}).click();
      await expect(page.getByRole('button',{name:/Kangkung untuk rapat/})).toBeVisible();
      await expect(page.getByRole('button',{name:/Kangkun 1/})).toBeVisible();
    });

    test('schedule groups its calendar and keeps long activity names and actions readable',async({page},info)=>{
      await page.clock.setFixedTime(new Date(at));
      const {states}=await memberFixture(page);
      Object.assign(states.a,{conditionEngineReady:true,conditionEngineStatus:'ready',evaluatedAt:at,careOccurrences:[
        occurrence,{...occurrence,id:'12',label:'Perawatan pagi',state:'completed',status:'completed-on-time',
          canComplete:false,isActionable:false,performedAt:at},
        {...occurrence,id:'13',label:'Pemeriksaan esok',localDate:'2026-12-08',dueAt:'2026-12-08T06:00:00.000Z',
          isToday:false,status:'upcoming',canComplete:false},
      ]});
      states.a.cultivations[0].nickname=longName;
      await page.route('**/api/v1/catalog',route=>route.fulfill({json:{data:fixtureCatalog}}));
      await page.goto('/?screen=jadwal');
      const calendar=page.getByRole('region',{name:'Jadwal Pet'});
      const activities=page.getByRole('region',{name:'Kegiatan terjadwal'});
      await expect(calendar.getByRole('combobox',{name:'Pet'})).toBeVisible();
      const activity=activities.locator('article').filter({has:page.getByRole('heading',{name:longActivity})});
      await expect(activity.getByRole('heading',{name:longActivity})).toBeVisible();
      await expect(activity.getByText(longName,{exact:true})).toBeVisible();
      await expect(activities.getByText('Perawatan langsung · Jadwal sendiri')).toHaveCount(0);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({path:info.outputPath('jadwal.png'),fullPage:true});
      await activities.getByRole('button',{name:'Catat perawatan'}).click();
      const occurrenceDialog=page.getByRole('dialog');
      await expect(occurrenceDialog.getByText('Periksa media sebelum menyiram.')).toBeVisible();
      await occurrenceDialog.screenshot({path:info.outputPath('schedule-popup.png')});
      await page.keyboard.press('Escape');
      await expect(occurrenceDialog).toHaveCount(0);
      await calendar.locator('[data-date="2026-12-08"]').click();
      await expect(activities.getByRole('heading',{name:'Pemeriksaan esok'})).toBeVisible();
      await calendar.locator('[data-date="2026-12-09"]').click();
      await expect(calendar.getByText('Tidak ada jadwal pada tanggal ini.')).toBeVisible();
    });
  });
}
