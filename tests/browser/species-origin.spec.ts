import {expect,test,type Page} from '@playwright/test';
import {fixtureCatalog,fixturePet,memberFixture} from './memberFixture.ts';

test.use({serviceWorkers:'block'});

const catalog={
  categories:[...fixtureCatalog.categories,
    {id:'4',parentId:'1',slug:'sayuran',name:'Sayuran',habitatKey:null},
    {id:'5',parentId:'1',slug:'bijian',name:'Biji-bijian',habitatKey:null},
    {id:'6',parentId:null,slug:'hewan-ternak',name:'Hewan Ternak',habitatKey:'ternak'},
    {id:'7',parentId:'6',slug:'unggas',name:'Unggas',habitatKey:null}],
  species:[...fixtureCatalog.species.map(s=>({...s,additional:false,
    categoryId:s.slug==='sawi'?'4':s.slug==='sorgum'?'5':s.categoryId})),
    ...[['pakcoy','Pakcoy','4'],['tomat','Tomat','4'],['bebek','Bebek','7']].map(([slug,name,categoryId])=>({
      slug,name,categoryId,additional:true,description:`Deskripsi ${name} dari katalog.`,shortNote:'Pilihan untuk pekarangan.',
      guides:[],careActions:[],media:[{stateKey:'normal',storagePath:`/assets/generated/${slug}.webp`}],
    }))],
};

async function openCatalog(page:Page) {
  await page.getByRole('button',{name:'Tambah Pet',exact:true}).click();
  return page.getByRole('dialog',{name:'Tambah Pet'});
}

test.beforeEach(async ({page})=>{
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:catalog}}));
});

const sizes=[[320,568],[360,800],[375,812],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]] as const;

for(const [width,height] of sizes){
  test(`species origin stays readable at ${width}×${height}`,async ({page},info)=>{
    await page.setViewportSize({width,height});
    await page.emulateMedia({reducedMotion:'reduce'});
    const {states}=await memberFixture(page);
    if(width===320) states.a.profile.textSize='large';
    const duck=fixturePet('17','bebek',{nickname:'Bebek di pekarangan milik KWT Dewi Sri',petMode:'group',quantity:12});
    states.a.cultivations.push(duck);
    await page.goto('/?screen=pet_saya');
    const library=page.getByRole('main');
    const cards=library.locator('.pet-card');
    await expect(cards).toHaveCount(4);
    await expect(cards.filter({hasText:'Sorgum'}).getByText('UTAMA',{exact:true})).toBeVisible();
    await expect(cards.filter({hasText:duck.nickname}).getByText('TAMBAHAN',{exact:true})).toBeVisible();
    const readWidth=()=>library.evaluate(element=>element.scrollWidth-element.clientWidth);
    await expect.poll(readWidth).toBeLessThanOrEqual(1);
    if(width===390||width===1440) await page.screenshot({path:info.outputPath(width===390?'pet-saya-mobile.png':'pet-saya-desktop.png'),fullPage:true});
    const form=await openCatalog(page);
    const category=form.locator('.pet-category-options');
    const main=form.getByRole('region',{name:'Spesies Utama',exact:true});
    const extra=form.getByRole('region',{name:'Spesies Tambahan',exact:true});
    await expect(main.getByRole('radio',{name:'Sawi',exact:true})).toBeVisible();
    await expect(extra.getByRole('radio',{name:'Pakcoy',exact:true})).toBeVisible();
    await expect(main.getByText('UTAMA',{exact:true})).toHaveCount(2);
    await expect(extra.getByText('TAMBAHAN',{exact:true})).toHaveCount(2);
    expect(await category.evaluate(element=>getComputedStyle(element).gridTemplateColumns.split(' ').length)).toBe(width<=600?2:4);
    expect(await category.locator('label').evaluateAll(labels=>Math.min(...labels.map(label=>label.getBoundingClientRect().height)))).toBeGreaterThanOrEqual(44);
    await expect.poll(()=>form.evaluate(element=>element.scrollWidth-element.clientWidth)).toBeLessThanOrEqual(1);
    const cardsFit=()=>form.locator('.pet-species-options>label').evaluateAll(labels=>labels.every(label=>label.scrollWidth<=label.clientWidth+1));
    await expect.poll(cardsFit).toBe(true);
    const visibleImages=form.locator('.pet-species-options img');
    await expect(visibleImages).toHaveCount(4);
    await expect.poll(()=>visibleImages.evaluateAll(images=>images.every(img=>(img as HTMLImageElement).naturalWidth>0))).toBe(true);
    if(width===390) await form.screenshot({path:info.outputPath('tambah-pet-tanaman.png'),animations:'disabled'});
    await form.getByRole('radio',{name:'Hewan Ternak',exact:true}).check();
    await expect(main).toHaveCount(0);
    await expect(extra.getByRole('radio',{name:'Bebek',exact:true})).toBeChecked();
    if(width===390) {
      await expect.poll(()=>extra.locator('img').evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
      await form.screenshot({path:info.outputPath('tambah-pet-ternak.png'),animations:'disabled'});
    }
    await form.getByRole('radio',{name:'Ikan',exact:true}).check();
    await expect(main.getByRole('radio',{name:'Lele',exact:true})).toBeChecked();
    await expect(extra).toHaveCount(0);
    await form.getByRole('radio',{name:'Ayam',exact:true}).check();
    await expect(main.getByRole('radio',{name:'Ayam petelur',exact:true})).toBeChecked();
    await expect(extra).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(library.getByRole('button',{name:'Tambah Pet',exact:true})).toBeFocused();
  });
}

test('search includes both origins and restores the subcategory when cleared',async ({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await memberFixture(page);
  await page.goto('/?screen=pet_saya');
  const form=await openCatalog(page);
  const subgroup=form.getByRole('group',{name:'Subkategori'});
  await subgroup.getByRole('button',{name:'Biji-bijian'}).click();
  await expect(form.getByRole('radio',{name:'Sorgum',exact:true})).toBeVisible();
  const search=form.getByRole('searchbox',{name:'Cari jenis budidaya'});
  await search.fill('sayur');
  const results=form.locator('.pet-species-options');
  await expect(results.getByText('UTAMA',{exact:true})).toHaveCount(1);
  await expect(results.getByText('TAMBAHAN',{exact:true})).toHaveCount(2);
  await expect(form.getByRole('radio',{name:'Tanaman',exact:true})).toBeChecked();
  await expect(subgroup).toHaveCount(0);
  await expect.poll(()=>results.locator('img').evaluateAll(images=>images.every(img=>(img as HTMLImageElement).naturalWidth>0))).toBe(true);
  await form.screenshot({path:info.outputPath('hasil-cari-kedua-kelompok.png'),animations:'disabled'});
  const pakcoy=form.getByRole('radio',{name:'Pakcoy',exact:true});
  await pakcoy.focus();
  await page.keyboard.press('Space');
  await expect(pakcoy).toBeChecked();
  expect(await pakcoy.evaluate(input=>getComputedStyle(input.closest('label')!).outlineWidth)).toBe('2px');
  const preview=form.getByRole('region',{name:'Pratinjau Pet'});
  await expect(preview.getByText('TAMBAHAN',{exact:true})).toBeVisible();
  await expect(preview.getByText('Tanaman · Sayuran',{exact:true})).toBeVisible();
  await expect(preview.getByText('Spesies tambahan yang dapat Anda rawat di Virtual Farm.',{exact:true})).toBeVisible();
  await expect(preview.getByText('Panduan budidaya khusus untuk spesies ini sedang disiapkan.',{exact:true})).toBeVisible();
  const artwork=preview.getByRole('img',{name:'Pakcoy'});
  await expect(artwork).toHaveAttribute('src','/assets/generated/pakcoy.webp');
  await expect.poll(()=>artwork.evaluate(img=>(img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await preview.screenshot({path:info.outputPath('pratinjau-spesies-tambahan.png'),animations:'disabled'});
  await search.clear();
  await expect(subgroup.getByRole('button',{name:'Biji-bijian'})).toHaveAttribute('aria-pressed','true');
  await expect(form.getByRole('radio',{name:'Pakcoy',exact:true})).toHaveCount(0);
  await search.fill('tidak tersedia');
  await expect(form.getByRole('status')).toHaveText('Jenis budidaya tidak ditemukan. Coba kata kunci atau kategori lain.');
});

test('creation and editing retain origin through refresh, archive and restore',async ({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  await page.emulateMedia({reducedMotion:'reduce'});
  const {states}=await memberFixture(page);
  await page.goto('/?screen=pet_saya');
  const form=await openCatalog(page);
  await form.getByRole('radio',{name:'Hewan Ternak',exact:true}).check();
  await form.getByRole('textbox',{name:'Nama Pet',exact:true}).fill('Bebek Halaman');
  await form.getByRole('checkbox').check();
  await form.getByRole('textbox',{name:'Nama Pet',exact:true}).focus();
  await page.evaluate(()=>{
    const viewport=window.visualViewport!;
    Object.defineProperties(viewport,{height:{configurable:true,value:340},offsetTop:{configurable:true,value:20}});
    viewport.dispatchEvent(new Event('resize'));
  });
  await expect(form).toHaveAttribute('data-viewport-fit','true');
  const submit=form.getByRole('button',{name:'Tambahkan Pet',exact:true});
  await submit.scrollIntoViewIfNeeded();
  expect(await submit.evaluate(button=>button.getBoundingClientRect().bottom)).toBeLessThan(361);
  await submit.click();
  await expect(form).toBeHidden();
  await page.reload();
  const card=page.getByRole('button',{name:/Bebek Halaman/});
  await expect(card.locator('img')).toHaveAttribute('src','/assets/generated/bebek.webp');
  await expect(card.getByText('TAMBAHAN',{exact:true})).toBeVisible();
  const totals=page.getByRole('region',{name:'Ringkasan Pet aktif'}).locator('dd');
  const before=await totals.allTextContents();
  await card.click();
  const detail=page.getByRole('dialog',{name:'Bebek Halaman',exact:true});
  await expect(detail.getByText('Spesies Tambahan',{exact:true})).toBeVisible();
  await detail.screenshot({path:info.outputPath('detail-spesies-tambahan.png'),animations:'disabled'});
  await detail.getByRole('button',{name:'Ubah Pet',exact:true}).click();
  const edit=page.getByRole('dialog',{name:'Ubah Pet',exact:true});
  await expect(edit.getByRole('region',{name:'Pratinjau Pet'}).getByText('TAMBAHAN',{exact:true})).toBeVisible();
  await edit.getByRole('button',{name:'Simpan perubahan',exact:true}).click();
  await detail.getByRole('button',{name:'Arsipkan Pet',exact:true}).click();
  await page.getByRole('dialog',{name:'Arsipkan Pet',exact:true}).getByRole('button',{name:'Arsipkan Pet',exact:true}).click();
  await expect(card).toBeHidden();
  const status=page.getByRole('group',{name:'Status Pet'});
  await status.getByRole('button',{name:'Arsip',exact:true}).click();
  await expect(card.getByText('TAMBAHAN',{exact:true})).toBeVisible();
  await card.click();
  await detail.getByRole('button',{name:'Pulihkan Pet',exact:true}).click();
  await expect(detail).toBeHidden();
  await status.getByRole('button',{name:'Aktif',exact:true}).click();
  await expect(card.getByText('TAMBAHAN',{exact:true})).toBeVisible();
  await expect(totals).toHaveText(before);
  expect(states.a.cultivations.find((pet:{nickname:string})=>pet.nickname==='Bebek Halaman').species.additional).toBe(true);
});
