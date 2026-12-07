import {test,expect,type Page} from '@playwright/test';
import {memberFixture} from './memberFixture';

const longAnswer='### Yang perlu diperiksa\n\n**Periksa kelembapan** sebelum menyiram [[R1], [R2]], .\n\n' +
  '• Amati *permukaan media*.\n  - Catat perubahan.\n• Lihat sekeliling pot.\n\n' +
  '3) Amati bagian bawah daun [R3 R4].\n\n4) Pastikan drainase baik.\n\n' +
  'Baca [panduan](https://example.invalid/internal-fixture). ![Sumber](https://example.invalid/hidden-fixture.png)\n\n' +
  ('Catat perubahan daun dan minta bantuan penyuluh jika meluas.\n\n'.repeat(12)) +
  '<script>window.aiXss=true</script>\n\nchunkId: private-fixture\n\n**Daftar sumber:**\n- Cuplikan fixture privat.';
async function fixture(page:Page,retry=false,externalEnabled=true){
  const state=await memberFixture(page);let attempts=0;const ids:string[]=[],payloads:any[]=[];
  await page.route('**/api/v1/catalog',r=>r.fulfill({status:503,json:{}}));
  await page.route('**/api/v1/member/chat/capabilities',r=>r.fulfill({json:{success:true,data:{externalEnabled,imageAnalysis:externalEnabled,connectionVerified:false,localFallback:true}}}));
  await page.route('**/api/v1/member/chat/conversations/*/messages',async route=>{
    attempts++;const b=route.request().postDataJSON();ids.push(b.client_request_id);payloads.push(b);
    const c=state.states.a.chats.find((c:any)=>c.id===new URL(route.request().url()).pathname.split('/')[6]);
    if(!c.messages.some((m:any)=>m.request?.client_request_id===b.client_request_id))c.messages.push({id:'1',sender:'user',text:b.content,timestamp:'07.00',...(b.media_id?{photoUrl:'/assets/generated/kangkung.png'}:{}),request:{...b,state:'pending'}});
    if(retry&&attempts===1)return route.fulfill({status:503,json:{success:false,error:{code:'CONSULTATION_UNAVAILABLE',message:'Koneksi sedang bermasalah. Silakan coba lagi.'}}});
    await new Promise(resolve=>setTimeout(resolve,180));
    c.messages[0].request.state='completed';
    c.messages.push({id:'2',sender:'assistant',text:longAnswer,timestamp:'07.01',providerMetadata:{provider:externalEnabled?'gemini':'local',model:externalEnabled?'fixture-model':undefined,imageAnalyzed:Boolean(b.media_id&&externalEnabled),fallbackUsed:!externalEnabled}});c.snippet='Periksa kelembapan';
    return route.fulfill({json:{success:true,data:c}});
  });
  return {state,ids,payloads,get attempts(){return attempts;}};
}
const sizes=[[320,568],[341,760],[360,800],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]];
for(const [width,height] of sizes)test(`AI consultation reflows safely at ${width}×${height}`,async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  const f=await fixture(page);await page.setViewportSize({width,height});await page.goto('/?screen=chat_ai');
  await expect(page.getByRole('heading',{name:'Ada yang bisa dibantu?'})).toBeVisible();
  const header=page.locator('.consultation-header');
  const history=header.getByRole('button',{name:'Riwayat',exact:true});
  const privacy=header.getByRole('button',{name:'Privasi Tanya Tani',exact:true});
  await expect(history.getByText('Riwayat',{exact:true})).toBeVisible();
  await expect(privacy).toBeVisible();
  await expect(header.getByRole('button')).toHaveCount(2);
  for (const control of [history,privacy]) {
    const bounds=(await control.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.width).toBeGreaterThanOrEqual(44);
  }
  if([341,768,1440].includes(width))await page.screenshot({path:`.artifacts/tanya-tani-review/empty-${width}.png`});
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByLabel('Tulis pertanyaan',{exact:true}).fill('Mengapa daun sorgum saya menguning?\nDaun bawah mulai berubah sejak kemarin.');
  await page.getByRole('button',{name:'Kirim pertanyaan',exact:true}).click();
  await expect(page.getByRole('article',{name:'Jawaban Dewi Sri'})).toBeVisible();
  expect(f.payloads[0]).not.toHaveProperty('external_consent');
  await expect(page.locator('.consultation-answer h3')).toHaveText('Yang perlu diperiksa');
  await expect(page.locator('.consultation-answer strong')).toHaveText('Periksa kelembapan');
  await expect(page.locator('.consultation-answer em')).toHaveText('permukaan media');
  await expect(page.locator('.consultation-answer > ul')).toHaveCSS('list-style-type','disc');
  await expect(page.locator('.consultation-answer ul ul')).toHaveCSS('list-style-type','circle');
  await expect(page.locator('.consultation-answer ol')).toHaveCSS('list-style-type','decimal');
  await expect(page.locator('.consultation-answer ol')).toHaveAttribute('start','3');
  await expect(page.locator('.consultation-answer ol li')).toHaveText(['Amati bagian bawah daun.', 'Pastikan drainase baik.']);
  await expect(page.locator('.consultation-answer')).not.toContainText(/\bR\d+\b|,\s*\./);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  expect(await page.evaluate(()=>(window as any).aiXss)).toBeUndefined();
  await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
  await expect.poll(()=>page.locator('.consultation-copy').evaluate(element=>element.getBoundingClientRect().bottom<=document.querySelector('.consultation-composer')!.getBoundingClientRect().top)).toBe(true);
  if([341,768,1440].includes(width))await page.screenshot({path:`.artifacts/tanya-tani-review/answer-${width}.png`});
  expect(errors).toEqual([]);
});

test('only assistant text is formatted and member copies omit source artifacts',async({page})=>{
  const f=await fixture(page);
  await page.setViewportSize({width:360,height:800});
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async(text:string)=>{Reflect.set(window,'copiedAnswer',text);}}});
  });
  await page.goto('/?screen=chat_ai');
  const question='**Catatan** *miring* [R1], .\n- Butir yang saya ketik';
  const input=page.getByLabel('Tulis pertanyaan',{exact:true});
  await input.fill(question);
  await expect(input).toHaveValue(question);
  await page.getByRole('button',{name:'Kirim pertanyaan',exact:true}).click();
  const sent=page.getByRole('article',{name:'Pesan Anda'}).locator('.consultation-bubble');
  await expect(sent.locator('p')).toHaveText(question);
  await expect(sent.locator('strong, em, ul, ol')).toHaveCount(0);
  expect(f.payloads[0].content).toBe(question);

  const reply=page.getByRole('article',{name:'Jawaban Dewi Sri'});
  const answer=reply.locator('.consultation-answer');
  await expect(answer).toContainText('Baca panduan.');
  await expect(answer).not.toContainText(/R\d+|,\s*\.|fixture|daftar sumber/i);
  await expect(answer.locator('a, img, script')).toHaveCount(0);
  await reply.getByRole('button',{name:'Salin jawaban'}).click();
  await expect.poll(()=>page.evaluate(()=>Reflect.get(window,'copiedAnswer'))).toContain('**Periksa kelembapan**');
  const copied=await page.evaluate(()=>Reflect.get(window,'copiedAnswer')) as string;
  expect(copied).not.toMatch(/R\d+|,\s*\.|fixture|daftar sumber|<script/i);

  await page.getByRole('button',{name:'Riwayat',exact:true}).click();
  await page.getByRole('button',{name:/Buka percakapan/}).click();
  await expect(page.locator('.consultation-answer em')).toHaveText('permukaan media');
  await expect(page.locator('.consultation-answer > ul')).toHaveCSS('list-style-type','disc');
});

test('a failed turn retries the same saved question and request ID',async({page})=>{
  const f=await fixture(page,true,false);await page.goto('/?screen=chat_ai');
  await page.getByLabel('Tulis pertanyaan',{exact:true}).fill('Bagaimana merawat sorgum?');await page.getByRole('button',{name:'Kirim pertanyaan',exact:true}).click();
  await expect(page.getByRole('button',{name:'Lanjutkan',exact:true})).toBeVisible();
  await expect(page.getByRole('article',{name:'Pesan Anda'})).toContainText('Bagaimana merawat sorgum?');
  await expect(page.getByLabel('Tulis pertanyaan',{exact:true})).toHaveValue('');
  await page.getByRole('button',{name:'Lanjutkan',exact:true}).click();await expect(page.locator('.consultation-attribution').getByText('Panduan umum dari aplikasi',{exact:true})).toBeVisible();
  expect(f.ids).toHaveLength(2);expect(f.ids[0]).toBe(f.ids[1]);expect(f.state.states.a.chats).toHaveLength(1);expect(f.state.states.a.chats[0].messages).toHaveLength(2);
});

test('unknown species photo submits directly to AI and reopens through private history',async({page})=>{
  const f=await fixture(page);await page.setViewportSize({width:360,height:800});await page.goto('/?screen=chat_ai');
  await page.locator('input[type=file]').last().setInputFiles('public/assets/generated/kangkung.png');
  await expect(page.getByLabel('Jenis tanaman atau hewan',{exact:true})).toHaveValue('');
  await page.getByLabel('Apa yang ingin diketahui?',{exact:true}).selectOption('identify');
  await expect(page.getByRole('checkbox')).toHaveCount(0);await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await page.screenshot({path:'.artifacts/tanya-tani-review/photo-360.png'});
  await page.getByRole('button',{name:'Analisis foto',exact:true}).evaluate(element=>element.scrollIntoView({block:'center',behavior:'instant'}));await page.screenshot({path:'.artifacts/tanya-tani-review/photo-submit-360.png'});
  await page.getByRole('button',{name:'Analisis foto',exact:true}).click();await expect(page.getByText('Dianalisis menggunakan AI',{exact:true})).toBeVisible();
  expect(f.payloads[0]).not.toHaveProperty('external_consent');
  await page.getByRole('button',{name:'Perbesar foto konsultasi',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Riwayat',exact:true}).click();await page.getByRole('searchbox').fill('Identifikasi');await expect(page.getByRole('button',{name:/Buka percakapan/})).toHaveCount(1);
  await page.reload();await page.getByRole('button',{name:/Buka percakapan/}).click();await expect(page.getByText('Dianalisis menggunakan AI',{exact:true})).toBeVisible();
});

test('a high-resolution phone camera photo is resized before analysis',async({page})=>{
  const f=await fixture(page);
  await page.setViewportSize({width:360,height:800});
  await page.goto('/?screen=chat_ai');
  const bytes=await page.evaluate(async()=>{
    const camera=document.createElement('canvas');
    camera.width=4000;
    camera.height=6000;
    const context=camera.getContext('2d')!;
    context.fillStyle='#508359';
    context.fillRect(0,0,4000,6000);
    const jpeg=await new Promise<Blob>(resolve=>camera.toBlob(value=>resolve(value!),'image/jpeg'));
    return Array.from(new Uint8Array(await jpeg.arrayBuffer()));
  });
  await page.getByLabel('Ambil foto dengan kamera').setInputFiles({name:'camera.jpg',mimeType:'image/jpeg',buffer:Buffer.from(bytes)});
  const preview=page.getByRole('img',{name:'Foto yang akan dilampirkan'});
  await expect.poll(()=>preview.evaluate((image:HTMLImageElement)=>[image.naturalWidth,image.naturalHeight])).toEqual([1067,1600]);
  const uploaded=page.waitForRequest(request=>request.url().endsWith('/api/v1/member/chat/media')&&request.method()==='POST');
  await page.getByRole('button',{name:'Analisis foto',exact:true}).click();
  const request=await uploaded;
  const multipart=new Response(new Uint8Array(request.postDataBuffer()!),{headers:{'Content-Type':request.headers()['content-type']}});
  const image=(await multipart.formData()).get('image') as File;
  expect(image.type).toBe('image/jpeg');
  expect(image.size).toBeLessThan(5*1024*1024);
  await expect(page.getByText('Dianalisis menggunakan AI',{exact:true})).toBeVisible();
  expect(f.payloads[0].media_id).toBe('1');
});
