import { expect, test } from '@playwright/test';

test('admin playground keeps a responsive temporary thread with real controls and expandable diagnostics', async ({page})=>{
  let calls=0;
  const submitted:string[]=[];
  let allow!:()=>void;
  const wait=new Promise<void>(resolve=>{allow=resolve;});
  await page.route('**/api/v1/admin/auth/me',route=>route.fulfill({json:{success:true,data:{id:'1',name:'Admin Uji',csrfToken:'fixture'}}}));
  await page.route('**/api/v1/admin/ai/playground/**',async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.endsWith('/config'))return route.fulfill({json:{success:true,data:{
      species:[{slug:'kangkung',name:'Kangkung'}],mode:'full_first',external:true,display:{status:true,latency:true,sources:true},
    }}});
    if(route.request().method()==='DELETE')return route.fulfill({json:{success:true}});
    calls++;
    const body=route.request().postDataJSON();
    submitted.push(body.conversationId);
    await wait;
    return route.fulfill({json:{success:true,data:{
      state:'success',text:'Periksa **drainase** media tanam.',generationMode:'hybrid_rag',
      fullRag:{status:'circuit_open'},retrieval:{status:'success',cacheHit:false,chunksRetrieved:3,chunksSelected:1,chunksUsed:1,latencyMs:900},
      gemini:{status:'success'},performance:{retrievalMs:900,geminiGenerationMs:877,totalMs:1777},requestMs:1800,
      references:[{documentName:'PanduanKangkung'.repeat(14)+'.txt',attribution:'supplied',score:.62,page:2}],
    }}});
  });
  await page.setViewportSize({width:320,height:800});
  await page.goto('/admin/ai-playground');
  await expect(page.getByRole('heading',{name:'Uji Tanya Tani'})).toBeVisible();
  expect(calls).toBe(0);
  await page.getByText('Konteks simulasi',{exact:true}).press('Enter');
  await expect(page.getByLabel('Mode pengujian')).toHaveValue('app');
  await page.getByLabel('Jenis budidaya').selectOption('kangkung');
  await page.getByLabel('Zona waktu simulasi').selectOption('Asia/Makassar');
  await page.getByLabel(/Izinkan bahan uji/).check();
  const question=page.getByLabel('Pertanyaan uji');
  const send=page.getByRole('button',{name:'Kirim pesan uji'});
  await question.fill('Bagaimana cara merawat kangkung?');
  await send.press('Enter');
  await expect(page.getByRole('article',{name:'Pesan uji Anda'})).toContainText('Bagaimana cara merawat kangkung?');
  await expect(page.locator('.assistant-typing')).toBeVisible();
  await expect(send).toBeDisabled();
  allow();
  await expect(page.getByText('Aiones — Terkoneksi melalui Hybrid RAG',{exact:true})).toBeVisible();
  await expect(page.getByText('drainase',{exact:true})).toBeVisible();
  await page.getByText('Jalur pemrosesan',{exact:true}).press('Enter');
  await expect(page.getByText('Sirkuit sedang terbuka',{exact:true})).toBeVisible();
  await page.getByText('Rincian waktu',{exact:true}).press('Enter');
  await page.getByText('Referensi pengetahuan',{exact:true}).press('Enter');
  await expect(page.getByText(/Disertakan sebagai konteks/)).toBeVisible();
  for(const width of [320,360,390,430,768,1024,1440]){
    await page.setViewportSize({width,height:900});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    if(width===390||width===1440)await page.screenshot({path:`.artifacts/phase-10e-playground-${width}.png`,fullPage:true});
  }
  await question.fill('Kalau daunnya menguning?');
  await send.click();
  await expect(page.getByRole('article',{name:'Hasil uji Tanya Tani'})).toHaveCount(2);
  expect(submitted[0]).toBe(submitted[1]);
  await page.getByRole('button',{name:'Percakapan baru',exact:true}).click();
  await expect(page.getByRole('article',{name:'Hasil uji Tanya Tani'})).toHaveCount(0);
  await question.fill('Bagaimana menyiramnya?');
  await send.click();
  await expect(page.getByRole('article',{name:'Hasil uji Tanya Tani'})).toHaveCount(1);
  expect(submitted[2]).not.toBe(submitted[0]);
  await page.getByRole('button',{name:'Bersihkan percakapan'}).click();
  await expect(page.getByRole('article',{name:'Pesan uji Anda'})).toHaveCount(0);
});
