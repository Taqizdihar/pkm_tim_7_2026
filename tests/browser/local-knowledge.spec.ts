import { expect, test } from '@playwright/test';

test('CMS exposes six strategies and a separate keyboard-operable search with no generation',async({page})=>{
  const requests:string[]=[];
  const ok=(data:unknown)=>({json:{success:true,data}});
  await page.route('**/api/v1/admin/auth/me',route=>route.fulfill(ok({id:'1',name:'Admin Uji',csrfToken:'fixture'})));
  await page.route('**/api/v1/admin/ai/playground/**',route=>{
    const path=new URL(route.request().url()).pathname;
    requests.push(path);
    if(path.endsWith('/config')) return route.fulfill(ok({species:[{slug:'kangkung',name:'Kangkung'}],mode:'full_first',
      external:true,display:{status:true,latency:true,sources:true}}));
    if(path.endsWith('/knowledge'))return route.fulfill(ok({
      state:'ready',corpusVersion:'1.0-fixture',bundledVersion:'1.0',expected:30,updatedAt:'2026-12-04T00:00:00Z',
      bundledCount:30,tutorialCount:11,cmsCount:0,cmsStatus:'ready',documentCount:41,chunkCount:279,skipped:[],
      coverage:[{slug:'kangkung',coverage:'full',documents:['KB-T02A','KB-T02B']}],
      documents:[{id:'KB-T02A',version:'1.0',title:'Panduan Kangkung',species:['kangkung'],scope:'Kangkung darat',
        type:'audited',chunkCount:7,review:'Menunggu peninjauan KWT'}],
    }));
    if(path.endsWith('/knowledge/search')) return route.fulfill(ok({
      state:'relevant',explanation:'species_and_terms_match',corpusVersion:'1.0-fixture',durationMs:4.6,contextMs:.4,
      query:{species:['kangkung'],method:'wadah'},references:[{chunkId:'KB-T02A-media',documentName:'KB-T02A · Panduan Kangkung',
        section:'Media dalam polybag',score:8,matched:['media','polybag'],selected:true,excerpt:'Siapkan media gembur dengan drainase.',
        references:[{id:'KB-T02-R01',text:'Sumber budidaya yang diperiksa'}]}],
    }));
    return route.fulfill(ok({
      state:'success',text:'Periksa drainase.',generationMode:'local_rag',generationProvider:'gemini',
      localRetrieval:{provider:'local_kb',status:'success',documentCount:41,chunkCount:279,corpusVersion:'1.0-fixture',chunksUsed:1},
      performance:{localRetrievalMs:5,geminiGenerationMs:35,totalMs:40},
      localReferences:[{documentName:'KB-T02A',section:'Media',excerpt:'Periksa drainase media.',attribution:'supplied'}],
    }));
  });
  await page.setViewportSize({width:320,height:800});
  await page.goto('/admin/ai-playground');
  await page.getByText('Konteks simulasi',{exact:true}).press('Enter');
  const strategy=page.getByRole('combobox',{name:'Mode pengujian'});
  await expect(strategy.locator('option')).toHaveCount(6);
  await strategy.selectOption('local_rag');
  await expect(strategy).toHaveValue('local_rag');
  const panel=page.getByRole('region',{name:'Pengetahuan lokal'});
  await panel.getByText('Periksa indeks dan cuplikan',{exact:true}).press('Enter');
  await expect(panel.getByText('30 dari 30 · V1.0')).toBeVisible();
  await panel.getByLabel('Pertanyaan pencarian').fill('Media tanam kangkung di polybag?');
  await panel.getByRole('button',{name:'Cari saja'}).press('Enter');
  await expect(panel.getByText('Jenis dan istilah budidaya cocok',{exact:true})).toBeVisible();
  await panel.getByText('KB-T02A · Panduan Kangkung · Terpilih',{exact:true}).press('Enter');
  await expect(panel.getByText('Siapkan media gembur dengan drainase.')).toBeVisible();
  expect(requests.every(path=>!path.endsWith('/messages'))).toBe(true);
  await panel.getByText('Daftar dokumen dan status tinjauan',{exact:true}).press('Enter');
  await panel.getByRole('searchbox',{name:'Cari dokumen'}).fill('KB-T02A');
  await expect(panel.getByText('Menunggu peninjauan KWT')).toBeVisible();
  for (const width of [320,390,768,1024,1440]) {
    await page.setViewportSize({width,height:800});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
  await page.getByLabel(/Izinkan bahan uji/).check();
  await page.getByLabel('Pertanyaan uji').fill('Bagaimana menyiapkan media tanam kangkung?');
  await page.getByRole('button',{name:'Kirim pesan uji'}).click();
  await expect(page.getByText('Jawaban Gemini dengan pengetahuan lokal')).toBeVisible();
  await page.getByText('Cuplikan pengetahuan lokal',{exact:true}).click();
  await expect(page.getByText('Periksa drainase media.')).toBeVisible();
  await page.screenshot({path:'.artifacts/phase-11b/admin-pengetahuan.png',fullPage:true});
});
