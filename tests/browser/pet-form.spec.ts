import {test,expect,type Page} from '@playwright/test';
import {memberFixture,fixtureCatalog,fixturePet} from './memberFixture';

async function setup(page:Page){
  const fixture=await memberFixture(page);
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:fixtureCatalog}}));
  await page.goto('/?screen=pet_saya');
  await page.getByRole('button',{name:'Tambah Pet',exact:true}).click();
  return fixture;
}

test('draft preview follows catalog choices and individual mode saves quantity one without an input',async({page})=>{
  await page.setViewportSize({width:390,height:844});
  const fixture=await setup(page),dialog=page.getByRole('dialog'),preview=dialog.getByRole('region',{name:'Pratinjau Pet'});
  await expect(preview.getByRole('img',{name:'Sorgum',exact:true})).toBeVisible();
  await expect(dialog.getByRole('spinbutton')).toHaveCount(0);
  await expect(preview).toContainText('Satu tanaman · 1 tanaman');
  await dialog.getByRole('radio',{name:'Sawi',exact:true}).check();
  await expect(preview.getByRole('img',{name:'Sawi',exact:true})).toBeVisible();
  await dialog.getByLabel('Nama Pet',{exact:true}).fill('Sawi Teras');
  await expect(preview.locator('strong')).toHaveText('Sawi Teras');
  await dialog.getByRole('radio',{name:'Ikan',exact:true}).check();
  await expect(preview.getByRole('img',{name:'Lele',exact:true})).toBeVisible();
  await dialog.getByRole('radio',{name:/Kelompok (tanaman|budidaya)/}).check();
  const quantity=dialog.getByRole('spinbutton',{name:'Jumlah hewan',exact:true});
  await quantity.fill('12');await expect(preview).toContainText('Kelompok · 12 ekor');
  await dialog.getByRole('radio',{name:'Ayam',exact:true}).check();
  await expect(preview.getByRole('img',{name:'Ayam petelur',exact:true})).toBeVisible();
  await expect(preview).toContainText('Kelompok · 12 ekor');
  await dialog.getByRole('radio',{name:/^Satu (tanaman|ekor)$/}).check();
  await expect(dialog.getByRole('spinbutton')).toHaveCount(0);await expect(preview).toContainText('Satu ekor · 1 ekor');
  expect(fixture.states.a.cultivations).toHaveLength(3);
  await dialog.getByLabel('Nama Pet',{exact:true}).fill('Ayam Depan');await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button',{name:'Tambahkan Pet',exact:true}).click();await expect(dialog).toHaveCount(0);
  expect(fixture.states.a.cultivations.at(-1)).toMatchObject({nickname:'Ayam Depan',petMode:'individual',quantity:1});
});

test('edit preview reflects draft mode and quantity while preserving the owned Pet identity',async({page})=>{
  const fixture=await memberFixture(page);Object.assign(fixture.states.a.cultivations[0],{petMode:'group',quantity:8});
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:fixtureCatalog}}));
  await page.goto('/?screen=pet_saya');await page.getByRole('button',{name:/Sorgum/}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Ubah Pet',exact:true}).click();
  const dialog=page.getByRole('dialog'),preview=dialog.getByRole('region',{name:'Pratinjau Pet'});
  await expect(preview).toContainText('Kelompok · 8 tanaman');await dialog.getByLabel('Jumlah tanaman',{exact:true}).fill('5');await expect(preview).toContainText('Kelompok · 5 tanaman');
  await dialog.getByRole('radio',{name:/^Satu (tanaman|ekor)$/}).check();await expect(dialog.getByRole('spinbutton')).toHaveCount(0);await expect(preview).toContainText('Satu tanaman · 1 tanaman');
  await dialog.getByRole('button',{name:'Simpan perubahan'}).click();await expect(page.getByRole('dialog').getByRole('heading',{name:'Sorgum',exact:true})).toBeVisible();
  expect(fixture.states.a.cultivations[0]).toMatchObject({id:'1',petMode:'individual',quantity:1,metrics:{stat1:40,stat2:40,stat3:40}});
});

test('a new catalog species without media has a correctly named draft preview',async({page})=>{
  await memberFixture(page);
  const catalog={...fixtureCatalog,species:[...fixtureCatalog.species,{slug:'jenis-tambahan',name:'Jenis tambahan',categoryId:'1',shortNote:'',media:[],careActions:[]}]};
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:catalog}}));
  await page.goto('/?screen=pet_saya');await page.getByRole('button',{name:'Tambah Pet',exact:true}).click();
  const dialog=page.getByRole('dialog'),preview=dialog.getByRole('region',{name:'Pratinjau Pet'});
  await dialog.getByRole('radio',{name:'Jenis tambahan',exact:true}).check();
  await expect(preview.locator('.pet-visual__fallback')).toContainText('Jenis tambahan');await expect(preview.getByRole('img')).toHaveCount(0);
});

for(const width of [320,390,768,1440])test(`Pet form preview fits at ${width}px with enlarged text`,async({page})=>{
  await page.setViewportSize({width,height:900});await setup(page);
  const dialog=page.getByRole('dialog'),preview=dialog.getByRole('region',{name:'Pratinjau Pet'});
  await expect(preview.getByRole('img')).toBeVisible();await preview.scrollIntoViewIfNeeded();
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.screenshot({path:`.artifacts/ui-refinement/phase-9a/add-pet/preview-${width}.png`});
  await page.evaluate(()=>{document.documentElement.style.fontSize='20px';});
  await dialog.getByLabel('Nama Pet',{exact:true}).fill('Tanaman di pekarangan belakang bersama kelompok wanita tani');
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await dialog.getByRole('radio',{name:/Kelompok (tanaman|budidaya)/}).check();await expect(dialog.getByRole('spinbutton',{name:'Jumlah tanaman',exact:true})).toBeVisible();
  await page.screenshot({path:`.artifacts/ui-refinement/phase-9a/add-pet/large-${width}.png`});
  await page.keyboard.press('Escape');await expect(dialog).toHaveCount(0);
});


test('only the selected preview animates and rapid species changes cannot restore a stale package',async({page})=>{
  const fixture=await memberFixture(page);
  fixture.states.a.cultivations.push(fixturePet('4','sawi'));
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:fixtureCatalog}}));
  const mutations:string[]=[],manifests:string[]=[];
  page.on('request',request=>{
    const path=new URL(request.url()).pathname;
    if(request.method()!=='GET')mutations.push(path);
    if(path.endsWith('/manifest.json'))manifests.push(path);
  });
  await page.setViewportSize({width:390,height:844});
  await page.goto('/?screen=beranda');
  const home=page.locator('.gh-subject svg[data-pet-species="sorgum"]');
  await expect(home).toHaveAttribute('data-pet-motion','playing');
  await page.getByRole('button',{name:'Pilih Pet',exact:true}).click();
  await expect(home).toHaveAttribute('data-pet-motion','paused');
  await page.getByRole('dialog').getByRole('button',{name:'Tambah Pet',exact:true}).click();
  const dialog=page.getByRole('dialog'),preview=dialog.locator('[data-tour="add-pet.preview"]');
  await expect(preview.locator('svg[data-pet-species="sorgum"]')).toBeVisible();
  await dialog.getByRole('radio',{name:'Sawi',exact:true}).check();
  await dialog.getByRole('radio',{name:'Ikan',exact:true}).check();
  await expect(preview.locator('svg[data-pet-species="lele"]')).toBeVisible();
  await expect(preview.locator('svg[data-pet-species]')).toHaveCount(1);
  await expect(dialog.locator('.pet-species-options svg[data-pet-species]')).toHaveCount(0);
  await page.screenshot({path:'.artifacts/ui-refinement/phase-9a/add-pet/selected-lele.png'});
  await page.waitForTimeout(350);
  await expect(preview.locator('svg[data-pet-species]')).toHaveAttribute('data-pet-species','lele');
  expect(manifests.every(path=>/\/(sorgum|sawi|lele)\//.test(path))).toBe(true);
  expect(mutations).toEqual([]);
  expect(fixture.states.a.cultivations).toHaveLength(4);
  expect(fixture.states.a.careRecords).toHaveLength(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.pet-form-preview svg[data-pet-species]')).toHaveCount(0);
  await expect(home).toHaveAttribute('data-pet-motion','playing');
});

test('failed creation preserves the draft and retry identity; invalid quantity cannot create a Pet',async({page})=>{
  const fixture=await setup(page),dialog=page.getByRole('dialog');
  const requestIds:string[]=[];
  let fail=true;
  await page.route('**/api/v1/member/cultivations',async route=>{
    if(route.request().method()!=='POST')return route.fallback();
    requestIds.push(route.request().postDataJSON().client_request_id);
    if(fail){fail=false;return route.fulfill({status:503,json:{error:{message:'Penyimpanan belum berhasil.'}}});}
    return route.fallback();
  });
  await dialog.getByRole('radio',{name:'Kelompok tanaman',exact:true}).check();
  await dialog.getByLabel('Jumlah tanaman',{exact:true}).fill('0');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button',{name:'Tambahkan Pet',exact:true}).click();
  expect(requestIds).toEqual([]);
  await dialog.getByLabel('Jumlah tanaman',{exact:true}).fill('4');
  await dialog.getByLabel('Nama Pet',{exact:true}).fill('Sorgum teras');
  await dialog.getByRole('button',{name:'Tambahkan Pet',exact:true}).click();
  await expect(dialog.getByRole('alert')).toHaveText('Penyimpanan belum berhasil.');
  await expect(dialog.getByLabel('Nama Pet',{exact:true})).toHaveValue('Sorgum teras');
  expect(fixture.states.a.cultivations).toHaveLength(3);
  await dialog.getByRole('button',{name:'Tambahkan Pet',exact:true}).click();
  await expect(dialog).toHaveCount(0);
  expect(requestIds).toHaveLength(2);
  expect(requestIds[0]).toBe(requestIds[1]);
  expect(fixture.states.a.cultivations.at(-1)).toMatchObject({nickname:'Sorgum teras',quantity:4,petMode:'group'});
});

test('catalog failures can retry and an empty category cannot submit a Pet',async({page})=>{
  const fixture=await memberFixture(page);
  let catalogAvailable=false;
  await page.route('**/api/v1/catalog',route=>{
    return route.fulfill(!catalogAvailable?{status:503,json:{error:{message:'Katalog belum tersedia.'}}}:
      {json:{success:true,data:{...fixtureCatalog,species:fixtureCatalog.species.filter(species=>species.slug==='sorgum')}}});
  });
  await page.goto('/?screen=pet_saya');
  await page.getByRole('button',{name:'Tambah Pet',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toHaveText('Katalog belum tersedia.');
  await expect(dialog.getByRole('button',{name:'Tambahkan Pet',exact:true})).toBeDisabled();
  catalogAvailable=true;
  await dialog.getByRole('button',{name:'Muat ulang katalog',exact:true}).click();
  await expect(dialog.getByRole('radio',{name:'Sorgum',exact:true})).toBeVisible();
  await dialog.getByRole('radio',{name:'Ikan',exact:true}).check();
  await expect(dialog.getByRole('status')).toHaveText('Belum ada jenis tersedia di kategori ini.');
  await expect(dialog.locator('[data-tour="add-pet.preview"]')).toHaveCount(0);
  await expect(dialog.getByRole('button',{name:'Tambahkan Pet',exact:true})).toBeDisabled();
  expect(fixture.states.a.cultivations).toHaveLength(3);
});
