import {expect,test} from '@playwright/test';
import {readFileSync} from 'node:fs';
import {additionalSpecies,livestockCategory} from '../fixtures/additionalSpecies.ts';
import {fixtureCatalog,fixturePet,memberFixture} from './memberFixture.ts';

test.use({serviceWorkers:'block'});

const parentIds={unggas:'5',ruminansia:'6','hewan-kecil':'7',sayuran:'8',bijian:'9',buah:'10'};
const groupNames={unggas:'Unggas',ruminansia:'Ruminansia','hewan-kecil':'Hewan Kecil',sayuran:'Sayuran',bijian:'Biji-bijian',buah:'Buah'};
const canonical=[['sorgum','Sorgum',parentIds.bijian],['kangkung','Kangkung',parentIds.sayuran],['sawi','Sawi',parentIds.sayuran],
  ['selada','Selada',parentIds.sayuran],['cabai','Cabai',parentIds.sayuran],['melon','Melon',parentIds.buah],['semangka','Semangka',parentIds.buah],
  ['lele','Lele','2'],['nila','Nila','2'],['mas','Ikan Mas','2'],['petelur','Ayam Petelur','3']];
const catalog={
  categories:[...fixtureCatalog.categories,{id:'4',parentId:null,slug:'hewan-ternak',name:'Hewan Ternak',habitatKey:'kandang'},
    ...Object.entries(parentIds).map(([slug,id])=>({id,slug,name:groupNames[slug as keyof typeof groupNames],
      parentId:['unggas','ruminansia','hewan-kecil'].includes(slug)?'4':'1',habitatKey:['unggas','ruminansia','hewan-kecil'].includes(slug)?'kandang':'kebun'}))],
  species:[...canonical.map(([slug,name,categoryId])=>({slug,name,categoryId,additional:false,shortNote:'Jenis budidaya',description:null,
    guides:[],careActions:[],media:[{stateKey:'normal',storagePath:fixturePet(slug,slug).species.images.normal}]})),
    ...additionalSpecies.map(([slug,name,category])=>({slug,name,categoryId:parentIds[category],
    additional:true,shortNote:`Ilustrasi dan catatan perawatan ${name}.`,description:`Deskripsi ${name} dari katalog.`,guides:[],careActions:[],
    media:[{stateKey:'normal',storagePath:`/assets/generated/${slug}.webp`}] }))],
};
const preparation='Panduan budidaya khusus untuk spesies ini sedang disiapkan.';
const devices=[{name:'phone',width:360,height:800},{name:'tablet',width:768,height:900},{name:'desktop',width:1440,height:900}];

for (const {name,width,height} of devices) {
  test(`additional Pets can be browsed and added on ${name}`,async ({page},info)=>{
    await page.setViewportSize({width,height});
    if(name==='phone') {
      test.setTimeout(90_000);
      await page.emulateMedia({reducedMotion:'reduce'});
    }
    await memberFixture(page);
    await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:catalog}}));
    await page.route('**/api/v1/member/cultivation-tutorial/progress',route=>
      route.fulfill({json:{success:true,data:{schemaVersion:1,tutorials:{}}}}));
    let sent=0;
    await page.route('**/api/v1/member/cultivations',async route=>{
      if(route.request().method()==='POST') sent++;
      await route.fallback();
    });
    await page.goto('/?screen=pet_saya');
    const open=page.getByRole('button',{name:'Tambah Pet',exact:true});
    await open.click();
    const form=page.getByRole('dialog',{name:'Tambah Pet'});
    const category=(label:string)=>form.getByRole('radio',{name:label,exact:true});
    const species=(label:string)=>form.getByRole('radio',{name:label,exact:true});
    for (const label of ['Tanaman','Ikan','Ayam','Hewan Ternak']) await expect(category(label)).toBeVisible();
    const viewport=await form.boundingBox();
    expect(viewport?.width).toBeLessThanOrEqual(width);

    const verifyGroup=async (label:string,livestock:boolean)=>{
      await category(label).check();
      const preview=form.getByRole('region',{name:'Pratinjau Pet'});
      for (const [slug,speciesName,group] of additionalSpecies.filter(([, , group])=>livestockCategory(group)===livestock)) {
        await species(speciesName).check();
        const img=preview.getByRole('img',{name:speciesName,exact:true});
        await expect(img).toHaveAttribute('src',`/assets/generated/${slug}.webp`);
        await expect.poll(()=>img.evaluate((el:HTMLImageElement)=>el.naturalWidth)).toBeGreaterThan(0);
        await expect(preview.locator('svg[data-pet-species]')).toHaveCount(0);
      }
    };
    if(name==='phone') {
      await verifyGroup('Tanaman',false);
      await verifyGroup('Hewan Ternak',true);
    }
    const plant=name==='tablet';
    const chosen=plant?'Kacang Panjang':'Bebek';
    await category(plant?'Tanaman':'Hewan Ternak').check();
    const search=form.getByRole('searchbox',{name:'Cari jenis budidaya'});
    const cardImages=form.locator('.pet-species-options img');
    await expect(cardImages).toHaveCount(plant?15:6);
    await expect.poll(()=>cardImages.evaluateAll(images=>images.every(image=>(image as HTMLImageElement).naturalWidth>0))).toBe(true);
    await search.scrollIntoViewIfNeeded();
    await form.screenshot({path:info.outputPath('species-cards.png'),animations:'disabled'});
    await search.fill('tidak ditemukan');
    await expect(form.getByRole('status')).toHaveText('Jenis budidaya tidak ditemukan. Coba kata kunci atau kategori lain.');
    await expect(form.getByRole('button',{name:'Tambahkan Pet',exact:true})).toBeDisabled();
    await search.fill(chosen);
    await species(chosen).check();
    await expect(form.locator('.pet-species-options').getByText('TAMBAHAN',{exact:true})).toBeVisible();
    const preview=form.getByRole('region',{name:'Pratinjau Pet'});
    await expect(preview).toContainText(plant?'Tanaman · Sayuran':'Hewan Ternak · Unggas');
    await expect(preview.getByText('TAMBAHAN',{exact:true})).toBeVisible();
    await expect(preview).toContainText(`Deskripsi ${chosen} dari katalog.`);
    await expect(form.getByText(preparation)).toBeVisible();
    const field=form.getByRole('textbox',{name:'Nama Pet',exact:true});
    await expect(field).toHaveValue('');
    await expect(field).toHaveAttribute('placeholder',chosen);
    await form.getByRole('checkbox').check();
    await form.screenshot({path:info.outputPath('catalog.png'),animations:'disabled'});
    await form.getByRole('button',{name:'Tambahkan Pet',exact:true}).evaluate((button:HTMLButtonElement)=>{
      button.form!.requestSubmit(button);
      button.form!.requestSubmit(button);
    });
    await expect(form).toBeHidden();
    expect(sent).toBe(1);
    await expect(page.getByText('Pet ditambahkan.',{exact:true})).toBeVisible();
    await expect(page.getByRole('button',{name:/Sorgum/})).toBeVisible();
    await page.getByRole('button',{name:new RegExp(chosen)}).click();
    const detail=page.getByRole('dialog',{name:chosen,exact:true});
    await expect(detail.getByText(preparation)).toBeVisible();
    await expect(detail.getByRole('button',{name:'Jadwal Pet ini'})).toBeEnabled();
    if(name==='tablet') {
      await detail.getByRole('button',{name:'Jadwal Pet ini'}).click();
      await expect(page.getByRole('heading',{name:'Jadwal',exact:true})).toBeVisible();
      await page.getByRole('button',{name:'Tambah jadwal',exact:true}).click();
      const schedule=page.getByRole('dialog',{name:'Tambah jadwal'});
      await expect(schedule.getByRole('combobox',{name:'Pet'}).locator('option:checked')).toContainText(chosen);
      await expect(schedule.getByRole('combobox',{name:'Perawatan'})).toBeEnabled();
      await page.keyboard.press('Escape');
      await page.goto('/?screen=pet_saya');
      await page.getByRole('button',{name:new RegExp(chosen)}).click();
    }
    await detail.getByRole('button',{name:'Pelajari cara budidaya'}).click();
    await expect(page.getByRole('heading',{name:chosen})).toBeVisible();
    await expect(page.getByText(preparation)).toBeVisible();
    if(name==='desktop') {
      await page.getByRole('main').getByRole('button',{name:'Tanya Tani'}).click();
      const question=page.getByRole('textbox',{name:'Tulis pertanyaan'});
      await expect(question).toHaveValue('Apa yang perlu saya perhatikan saat merawat bebek?');
      await question.fill('Apa yang perlu saya periksa hari ini?');
      const sentQuestion=page.waitForRequest(req=>req.method()==='POST'&&req.url().endsWith('/messages'));
      await page.getByRole('button',{name:'Kirim pertanyaan'}).click();
      expect((await sentQuestion).postDataJSON().species).toBe('bebek');
    }
  });
}

test('catalog recovers from a failed load and the missing image has a readable fallback',async ({page})=>{
  await page.setViewportSize({width:360,height:780});
  await memberFixture(page);
  let release=()=>{};
  const pending=new Promise<void>(resolve=>{release=resolve;});
  let pauseNext=false;
  await page.route('**/api/v1/catalog',async route=>{
    if(pauseNext) {
      pauseNext=false;
      await pending;
      await route.fulfill({status:503,json:{success:false,error:{message:'Katalog sedang tidak tersedia.'}}});
    } else await route.fulfill({json:{success:true,data:catalog}});
  });
  await page.route('**/assets/generated/bebek.webp',route=>route.abort());
  await page.goto('/?screen=pet_saya');
  const open=page.getByRole('button',{name:'Tambah Pet',exact:true});
  await expect(open).toBeVisible();
  pauseNext=true;
  await open.click();
  const form=page.getByRole('dialog',{name:'Tambah Pet'});
  try {
    await expect(form.getByText('Memuat katalog…')).toBeVisible();
    await expect(form.getByRole('button',{name:'Tambahkan Pet',exact:true})).toBeDisabled();
  } finally {release();}
  await expect(form.getByRole('alert')).toHaveText('Katalog sedang tidak tersedia.');
  await form.getByRole('button',{name:'Muat ulang katalog'}).click();
  await form.getByRole('radio',{name:'Hewan Ternak',exact:true}).check();
  await form.getByRole('radio',{name:'Bebek',exact:true}).check();
  const preview=form.getByRole('region',{name:'Pratinjau Pet'});
  await expect(preview.locator('.pet-visual__fallback')).toHaveText('Bebek');
  await expect(preview.getByRole('img')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(form).toBeHidden();
  await expect(open).toBeFocused();
});

test('legacy kandang taxonomy discovers 25 species and filters subcategories from the API',async ({page},info)=>{
  await page.setViewportSize({width:390,height:844});
  const snapshot=process.env.PHASE11G1_CATALOG_SNAPSHOT;
  const responseCatalog: typeof catalog=snapshot ? JSON.parse(readFileSync(snapshot,'utf8')).data :
    {...catalog,species:catalog.species.map(species=>({...species,additional:false}))};
  await memberFixture(page);
  await page.route('**/api/v1/catalog',route=>route.fulfill({json:{success:true,data:responseCatalog}}));
  await page.goto('/?screen=pet_saya');
  await page.getByRole('button',{name:'Tambah Pet',exact:true}).click();
  const form=page.getByRole('dialog',{name:'Tambah Pet'});
  const selectCategory=(name:string)=>form.getByRole('radio',{name,exact:true}).check();
  const choices=form.locator('.pet-species-options input');
  const slugs=()=>choices.evaluateAll(inputs=>inputs.map(input=>(input as HTMLInputElement).value));
  const seen=[];
  for (const [category,count] of [['Tanaman',15],['Ikan',3],['Ayam',1],['Hewan Ternak',6]] as const) {
    await selectCategory(category);
    await expect(choices).toHaveCount(count);
    seen.push(...await slugs());
  }
  expect(seen.sort()).toEqual(catalog.species.map(species=>species.slug).sort());
  const markedLivestock = responseCatalog.species.filter(species=>species.additional && additionalSpecies.some(
    ([slug,,category])=>slug===species.slug && livestockCategory(category)));
  const additionalSection=form.getByRole('region',{name:'Spesies Tambahan',exact:true});
  await expect(additionalSection.getByRole('radio')).toHaveCount(markedLivestock.length);
  await expect(additionalSection.getByText('TAMBAHAN',{exact:true})).toHaveCount(markedLivestock.length);
  if (markedLivestock.length) {
    await additionalSection.scrollIntoViewIfNeeded();
    await expect.poll(()=>additionalSection.locator('img').evaluateAll(images=>
      images.length>0 && images.every(image=>(image as HTMLImageElement).naturalWidth>0))).toBe(true);
    await form.screenshot({path:info.outputPath('default-tambahan.png'),animations:'disabled'});
  }
  const group=form.getByRole('group',{name:'Subkategori'});
  await group.getByRole('button',{name:'Ruminansia'}).click();
  await expect.poll(slugs).toEqual(expect.arrayContaining(['kambing','domba','sapi']));
  await expect(choices).toHaveCount(3);
  await group.getByRole('button',{name:'Hewan Kecil'}).click();
  await expect.poll(slugs).toEqual(['kelinci']);
  await selectCategory('Tanaman');
  await group.getByRole('button',{name:'Biji-bijian'}).click();
  await form.getByRole('searchbox').fill('jagu');
  await expect.poll(slugs).toEqual(['jagung']);
  await form.getByRole('radio',{name:'Jagung',exact:true}).check();
  await expect(form.getByRole('region',{name:'Pratinjau Pet'})).toContainText('Tanaman · Biji-bijian');
  await expect(form.getByText(preparation)).toBeVisible();
});
