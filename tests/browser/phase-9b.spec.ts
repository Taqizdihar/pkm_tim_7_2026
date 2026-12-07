import {expect,test,type Page} from '@playwright/test';
import {fixturePet,memberFixture} from './memberFixture';

const artifacts='.artifacts/phase-9b';
const suffix=process.env.PHASE9B_BROWSER_SUFFIX;
const fixturePassword='phase 9b browser fixture password';

async function connectFixture(page:Page) {
  await page.route('**/api/v1/**',async route=>{
    const url=new URL(route.request().url());
    const response=await route.fetch({url:'http://127.0.0.1:3101'+url.pathname+url.search});
    await route.fulfill({response});
  });
}

test('admin publishes a reviewed fixture and member confirms and overrides it through the UI',async({page,browser})=>{
  test.skip(!suffix,'Run with the isolated Phase 9B browser backend and synthetic accounts.');
  test.setTimeout(90_000);
  await connectFixture(page);
  await page.setViewportSize({width:1366,height:768});
  await page.goto('/admin/care-profiles');
  await page.getByLabel('Email',{exact:true}).fill(`phase9b-ui-admin-${suffix}@example.test`);
  await page.getByLabel('Kata sandi',{exact:true}).fill(fixturePassword);
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await page.getByRole('link',{name:'Standar Perawatan'}).click();
  await page.getByLabel('Cari jenis').fill('Sorgum');
  const sorgum=page.locator('.care-admin-list li').filter({hasText:'Sorgum'}).getByRole('button');
  await expect(sorgum).toBeVisible();
  await page.screenshot({path:`${artifacts}/admin/overview.png`,fullPage:true});
  await sorgum.click();
  await expect(page.getByRole('heading',{name:/Sorgum · Versi/})).toBeVisible();
  if(await page.getByRole('heading',{name:/Sorgum · Versi .* · Terbit/}).isVisible()) {
    await page.getByRole('button',{name:'Salin ke draf baru'}).click();
    await expect(page.getByRole('heading',{name:/Sorgum · Versi .* · Draf/})).toBeVisible();
  }
  await page.getByRole('button',{name:'Pratinjau untuk anggota'}).click();
  await expect(page.getByRole('button',{name:'Terbitkan standar'})).toBeDisabled();
  await page.getByLabel(/Saya telah meninjau/).check();
  await page.screenshot({path:`${artifacts}/admin/editor-and-preview.png`,fullPage:true});
  await page.getByRole('button',{name:'Terbitkan standar'}).click();
  await expect(page.getByRole('status')).toContainText('Standar diterbitkan.');
  await expect(page.getByRole('textbox',{name:'Catatan penerapan',exact:true})).toBeDisabled();
  await page.screenshot({path:`${artifacts}/admin/published.png`,fullPage:true});

  await page.setViewportSize({width:390,height:844});
  await page.goto('/login');
  await page.getByLabel('Nomor HP, email, atau username').fill(`phase9b-ui-member-${suffix}@example.test`);
  await page.getByLabel('Kata sandi',{exact:true}).fill(fixturePassword);
  await page.getByRole('button',{name:'Masuk',exact:true}).click();
  await page.getByRole('button',{name:/^Pet Saya/}).click();
  await page.locator('[data-tour="pet-list.add-pet"]').click();
  await page.getByRole('radio',{name:/Sorgum/}).check();
  await page.getByLabel(/Saya benar-benar memiliki/).check();
  await page.locator('[data-tour="add-pet.submit"]').click();
  let dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('heading',{name:'Jadwal rekomendasi tersedia'})).toBeVisible();
  await expect(dialog.getByRole('button',{name:'Gunakan jadwal rekomendasi'})).toBeDisabled();
  await page.screenshot({path:`${artifacts}/member-care-plan/recommendation.png`});
  await dialog.getByRole('combobox',{name:'Zona waktu perawatan'}).selectOption('Asia/Makassar');
  await dialog.getByLabel(/Gunakan versi/).check();
  await dialog.getByRole('button',{name:'Gunakan jadwal rekomendasi'}).click();
  await expect(dialog.getByRole('heading',{name:/Jadwal bawaan · Versi/})).toBeVisible();
  await expect(dialog.getByText(/WITA/).first()).toBeVisible();
  await page.screenshot({path:`${artifacts}/member-care-plan/accepted.png`});

  await dialog.getByRole('button',{name:'Atur sendiri',exact:true}).click();
  dialog=page.getByRole('dialog',{name:'Tambah jadwal'});
  await dialog.getByRole('combobox',{name:'Perawatan',exact:true}).selectOption('action1');
  await dialog.getByRole('combobox',{name:'Jenis kegiatan'}).selectOption('direct');
  await dialog.getByLabel('Jam setempat').fill('06:15');
  await dialog.getByRole('combobox',{name:'Pengulangan'}).selectOption('weekly');
  await dialog.getByLabel('Rab',{exact:true}).check();
  await dialog.getByText('Pengaturan tambahan',{exact:true}).click();
  await expect(dialog.getByRole('combobox',{name:'Zona waktu perawatan'})).toHaveValue('Asia/Makassar');
  await dialog.getByLabel('Nama kegiatan (opsional)').fill('Siram pot uji');
  await dialog.getByLabel('Toleransi pengingat (menit)').fill('45');
  await page.screenshot({path:`${artifacts}/schedules/weekly-editor.png`});
  await dialog.getByRole('button',{name:'Simpan jadwal'}).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading',{name:/Siram pot uji/})).toBeVisible();
  await expect(page.getByRole('heading',{name:/Tinjau rencana nutrisi/})).toBeVisible();
  await expect(page.getByRole('heading',{name:/Periksa kelembapan media/})).toHaveCount(0);
  await page.screenshot({path:`${artifacts}/schedules/hybrid.png`,fullPage:true});

  await page.getByRole('button',{name:/Atur rencana perawatan/}).click();
  dialog=page.getByRole('dialog');
  const action=dialog.locator('.care-mode-list li').filter({hasText:/^Siram/}).first();
  await action.locator('select').selectOption('paused');
  await action.getByRole('button',{name:'Simpan pilihan'}).click();
  await expect(action.getByRole('button',{name:'Simpan pilihan'})).toHaveCount(0);
  await expect(action.locator('select')).toHaveValue('paused');
  await action.locator('select').selectOption('inherit');
  await action.getByRole('button',{name:'Simpan pilihan'}).click();
  await expect(action.getByRole('button',{name:'Simpan pilihan'})).toHaveCount(0);
  await expect(action.locator('select')).toHaveValue('inherit');
  await expect(dialog.getByRole('button',{name:/Tutup rencana perawatan/})).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading',{name:/Periksa kelembapan media/})).toBeVisible();
  await expect(page.getByRole('heading',{name:/Siram pot uji/})).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Sudah dirawat',exact:true})).toHaveCount(0);

  await page.locator('[data-tour="navigation.profile"]').click();
  await expect(page.getByRole('heading',{name:'Profil',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Zona waktu perawatan',exact:true}).click();
  await page.getByRole('button',{name:'WIT · Asia/Jayapura',exact:true}).click();
  await page.getByRole('button',{name:'Simpan zona waktu'}).click();
  await expect(page.getByText(/Tersimpan · WIT/)).toBeVisible();
  await page.screenshot({path:`${artifacts}/responsive/profile-zone-390.png`,fullPage:true});
  const travel=await browser.newContext({timezoneId:'America/New_York',storageState:await page.context().storageState()});
  const otherDevice=await travel.newPage();
  try {
    await connectFixture(otherDevice);
    await otherDevice.goto('http://localhost:3000/?screen=jadwal');
    const definition=otherDevice.locator('.pet-schedule').filter({hasText:'Periksa kelembapan media'}).last();
    await expect(definition).toContainText('WITA');
  } finally {
    await otherDevice.unrouteAll({behavior:'wait'});
    await travel.close();
    await page.unrouteAll({behavior:'wait'});
  }
});

for(const slug of ['petelur','sorgum','lele','cabai','melon','semangka']){
  test(`habitat ${slug} keeps the background fade below the 2D rig`,async({page})=>{
    const fixture=await memberFixture(page,true,{empty:true});
    const pet=fixturePet('focus',slug);
    fixture.states.a.cultivations=[pet];
    fixture.states.a.activePetType=pet.species.type;
    fixture.states.a.selectedCultivations[pet.species.type]=pet.id;
    await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:{categories:[],species:[]}}}));
    await page.setViewportSize({width:390,height:844});
    await page.goto('/?screen=beranda');
    const scene=page.locator('.gh-pet-scene'),rig=scene.locator('svg.layered-pet');
    await expect(rig).toHaveAttribute('data-pet-motion','playing',{timeout:12000});
    const geometry=await scene.evaluate(el=>{
      const subject=el.querySelector('button')!,visual=el.querySelector('svg.layered-pet')!;
      const sceneBounds=el.getBoundingClientRect(),visualBounds=visual.getBoundingClientRect();
      return {height:sceneBounds.height,width:sceneBounds.width,rigWidth:visualBounds.width,
        top:visualBounds.top-sceneBounds.top,bottom:sceneBounds.bottom-visualBounds.bottom,
        mask:getComputedStyle(el.querySelector('.environment-habitat')!).maskImage,
        subjectMask:getComputedStyle(subject).maskImage,opacity:getComputedStyle(visual).opacity};
    });
    expect(geometry.height).toBeGreaterThanOrEqual(320);
    expect(geometry.height).toBeLessThanOrEqual(370);
    expect(geometry.top).toBeGreaterThanOrEqual(24);
    expect(geometry.bottom).toBeGreaterThanOrEqual(24);
    expect(geometry.rigWidth).toBeLessThanOrEqual(geometry.width);
    expect(geometry.mask).toContain('linear-gradient');
    expect(geometry.subjectMask).toBe('none');
    expect(geometry.opacity).toBe('1');
    await page.screenshot({path:`${artifacts}/habitat-before-after/${slug}-after.png`,fullPage:true});
    await scene.getByRole('button').press('Enter');
    await expect(scene.locator('[data-expression="petting"]')).toBeVisible();
    const bubble=(await scene.locator('[data-expression="petting"]').boundingBox())!,bounds=(await scene.boundingBox())!;
    expect(bubble.x).toBeGreaterThanOrEqual(bounds.x);
    expect(bubble.x+bubble.width).toBeLessThanOrEqual(bounds.x+bounds.width);
  });
}
