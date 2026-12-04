import {expect, test} from '@playwright/test';
import {memberFixture} from './memberFixture';

test('dashboard shows catalog and configuration readiness without testing external providers', async ({page}) => {
  await page.setViewportSize({width:320,height:900});
  const requests: string[] = [];
  await page.route('**/api/v1/admin/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    requests.push(pathname);
    const data = pathname.endsWith('/auth/me') ? {id:'1',name:'Pengelola',csrfToken:'fixture'} : {
      species:3,categories:2,published:3,draft:0,guides:0,recent:[],memberPets:{ready:true,active:9,archived:2,individual:8,group:1,unconfirmed:0},
      readiness:{activeMembers:4,publishedSpecies:[{slug:'sorgum',normal:'/assets/generated/sorgum.webp'},
        {slug:'petelur',normal:'/api/v1/media/other.webp'}],knowledge:{state:'ready',documents:41},
        ai:{enabled:true,mode:'full_first',external:true,localFallback:true,ragConfigured:false,geminiConfigured:false},
        database:'schema-not-ready',push:'disabled'},
    };
    return route.fulfill({json:{success:true,data}});
  });
  await page.goto('/admin');
  const panel = page.getByRole('region',{name:'Kesiapan aplikasi'});
  for (const copy of ['1 dari 2 jenis tampil','41 dokumen','Layanan eksternal belum dikonfigurasi','Skema belum sesuai','Tidak aktif']) {
    await expect(panel.getByText(copy,{exact:true})).toBeVisible();
  }
  await expect(page.getByRole('region',{name:'Pet milik anggota'})).toContainText('9 aktif · 8 individual · 1 kelompok · 2 arsip');
  await expect(panel.getByRole('link',{name:'Anggota KWT aktif'})).toHaveAttribute('href','/admin/members');
  await expect(panel.getByRole('link',{name:'Tutorial Budidaya animasi'})).toHaveAttribute('href','/admin/guides/tutorials');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect([...new Set(requests)]).toEqual(['/api/v1/admin/auth/me','/api/v1/admin/dashboard']);
});

test('Tanya Tani privacy help is keyboard accessible and makes no consultation request', async ({page}) => {
  await memberFixture(page);
  await page.setViewportSize({width:320,height:844});
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' && /\/member\/chat\//.test(request.url())) writes.push(request.url());
  });
  await page.goto('/?screen=chat_ai');
  const trigger = page.getByRole('button',{name:'Privasi Tanya Tani'});
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog',{name:'Privasi Tanya Tani'});
  await expect(dialog.getByText(/foto Anda dapat diproses oleh layanan AI eksternal/)).toBeVisible();
  await expect(dialog.getByText(/petugas perikanan, atau dokter hewan/)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);
});
