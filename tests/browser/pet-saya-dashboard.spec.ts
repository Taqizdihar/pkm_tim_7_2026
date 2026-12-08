import {expect,test} from '@playwright/test';
import {fixtureCatalog,fixturePet,memberFixture} from './memberFixture.ts';

test.beforeEach(async ({page})=>{
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:fixtureCatalog}}));
});

const viewports = [[320,568],[360,800],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]] as const;
const longNickname='Kelompok tanaman di pekarangan belakang bersama anggota KWT Dewi Sri';
const longSpecies='Jagung manis untuk kebun percontohan';
const info=[['Pet aktif','6'],['Jenis budidaya','5'],['Pet individual','3'],['Pet kelompok','3'],
  ['Tanaman dan hewan terwakili','33'],['Pet perlu konfirmasi','1']];

for (const [width,height] of viewports) {
  test(`Pet Saya displays accurate statistics without overflow at ${width}×${height}`,async ({page},run)=>{
    await page.setViewportSize({width,height});
    const {states}=await memberFixture(page);
    if (width===320) states.a.profile.textSize='large';
    const legacy=fixturePet('16','jagung',{petMode:'group',quantity:4,ownershipConfirmed:false});
    legacy.species.name=longSpecies;
    states.a.cultivations=[fixturePet('11','sorgum',{nickname:longNickname}),fixturePet('12','lele'),
      fixturePet('13','petelur',{nickname:'Ayam satu',petMode:'group',quantity:20}),fixturePet('14','petelur',{nickname:'Ayam dua'}),
      fixturePet('15','bebek',{nickname:'Bebek Tengah',petMode:'group',quantity:6}),legacy,
      fixturePet('17','kambing',{nickname:'Kambing arsip',status:'archived',petMode:'group',quantity:789})];
    await page.goto('/?screen=pet_saya');
    const main=page.getByRole('main');
    const summary=main.getByRole('region',{name:'Ringkasan Pet aktif'});
    await expect(summary).toBeVisible();
    for (const [label,value] of info) {
      await expect(summary.locator('dl>div').filter({has:page.getByText(label,{exact:true})}).locator('dd')).toHaveText(value);
    }
    const cards=main.locator('.pet-card');
    await expect(cards).toHaveCount(6);
    await expect(cards.filter({hasText:'Bebek Tengah'}).locator('img')).toHaveAttribute('src','/assets/generated/bebek.webp');
    await expect(cards.filter({hasText:longSpecies})).toContainText('Perlu konfirmasi');
    await expect(cards.filter({hasText:longNickname})).toBeVisible();
    await expect.poll(()=>main.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    const columns=await summary.locator('.pet-stat-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    expect(columns).toBe(width<1024?2:4);
    for (const button of await main.getByRole('group',{name:'Kategori Pet'}).getByRole('button').all()) {
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    if ([320,768,1440].includes(width)) {
      await page.screenshot({path:run.outputPath('pet-saya.png'),animations:'disabled',fullPage:true});
    }
    const livestock=main.getByRole('group',{name:'Kategori Pet'}).getByRole('button',{name:'Hewan Ternak'});
    await livestock.focus();
    await page.keyboard.press('Enter');
    await expect(livestock).toHaveAttribute('aria-pressed','true');
    expect(await livestock.evaluate(el=>getComputedStyle(el).outlineWidth)).toBe('2px');
    await expect(cards).toHaveCount(1);
    await main.getByRole('searchbox',{name:'Cari Pet'}).fill('sorgum');
    await expect(cards).toHaveCount(0);
    await main.getByRole('searchbox',{name:'Cari Pet'}).fill('tengah');
    await expect(cards).toHaveCount(1);
    await main.getByRole('searchbox',{name:'Cari Pet'}).clear();
    await main.getByRole('group',{name:'Status Pet'}).getByRole('button',{name:'Arsip'}).click();
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toContainText('Kambing arsip');
    await expect(summary.getByText('33',{exact:true})).toBeVisible();
  });
}

test('empty Pet Saya shows zero and the first individual Pet updates each relevant count',async ({page})=>{
  await page.setViewportSize({width:360,height:800});
  await memberFixture(page,true,{empty:true});
  await page.goto('/?screen=pet_saya');
  const summary=page.getByRole('region',{name:'Ringkasan Pet aktif'});
  const totals=summary.locator('dd');
  await expect(totals).toHaveText(['0','0','0','0','0']);
  const add=page.getByRole('button',{name:'Tambah Pet',exact:true});
  await add.click();
  const form=page.getByRole('dialog',{name:'Tambah Pet'});
  await page.keyboard.press('Escape');
  await expect(add).toBeFocused();
  await add.press('Enter');
  await form.getByRole('radio',{name:'Ikan',exact:true}).check();
  await form.getByRole('radio',{name:'Lele',exact:true}).check();
  await form.getByRole('textbox',{name:'Nama Pet'}).focus();
  await page.setViewportSize({width:360,height:480});
  await form.getByRole('checkbox').check();
  await form.getByRole('button',{name:'Tambahkan Pet',exact:true}).press('Enter');
  await expect(form).toBeHidden();
  await expect(totals).toHaveText(['1','1','1','0','1']);
  await page.reload();
  await expect(totals).toHaveText(['1','1','1','0','1']);
});
