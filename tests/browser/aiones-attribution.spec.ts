import { expect, test, type Page } from '@playwright/test';
import type { ConsultationDisplay, ConsultationMetadata } from '../../src/types/index';
import { memberFixture } from './memberFixture';

const filename = 'KB-T02_' + 'PanduanKangkung'.repeat(9) + '_v0.1-pilot.txt';
const base = { provider: 'gemini', imageAnalyzed: false, fallbackUsed: false, ragStatus: 'active' } as const;
const replies: { label: string; metadata?: ConsultationMetadata }[] = [
  { label: 'Aiones — Terkoneksi', metadata: { ...base, provider: 'rag', generationMode: 'aiones_full', fullRag: { status: 'success' } } },
  { label: 'Aiones — Terkoneksi melalui Hybrid RAG', metadata: { ...base, imageAnalyzed: true, generationMode: 'hybrid_rag',
    retrieval: { status: 'success' }, sourceAttribution: 'supplied_context', sources: [filename], performance: { totalMs: 2438 } } },
  { label: 'Aiones — Gagal, respons asli Gemini', metadata: { ...base, generationMode: 'gemini_only', fallbackUsed: true, retrieval: { status: 'timeout' } } },
  { label: 'Aiones — Referensi relevan tidak ditemukan', metadata: { ...base, generationMode: 'gemini_only', fallbackUsed: true, retrieval: { status: 'no_relevant_results' } } },
  { label: 'Panduan lokal — Layanan AI tidak tersedia', metadata: { ...base, provider: 'local', generationMode: 'local', fallbackUsed: true } },
  { label: 'Respons Gemini', metadata: { ...base, generationMode: 'gemini_only', ragStatus: 'disabled', retrieval: { status: 'disabled' } } },
];

async function openConversation(page: Page, ragDisplay: ConsultationDisplay) {
  const { states } = await memberFixture(page);
  states.a.profile.textSize = 'large';
  states.a.chats.push({
    id: '57', title: 'Uji provenance', snippet: 'Periksa tanaman.', updatedAt: new Date().toISOString(),
    messages: [
      { id: '0', sender: 'user', text: 'Bagaimana merawat kangkung?', timestamp: '07.00' },
      ...[...replies,{metadata:undefined}].map(({ metadata }, index) => ({
        id: String(index + 1), sender: 'assistant', text: 'Periksa tanaman.', timestamp: '07.01', providerMetadata: metadata,
      })),
    ],
  });
  await page.route('**/api/v1/catalog', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/v1/member/chat/capabilities', route => route.fulfill({ json: { success: true,
    data: { externalEnabled: true, imageAnalysis: true, localFallback: true, ragDisplay } } }));
  await page.goto('/?screen=chat_history');
  await page.getByRole('button', { name: 'Buka percakapan Uji provenance' }).click();
}

test('saved answers show truthful attribution, measured latency and keyboard-operable sources at all widths', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await openConversation(page, { status: true, latency: true, sources: true });
  await expect(page.locator('html')).toHaveCSS('font-size', '18px');
  for (const { label } of replies) await expect(page.getByText(label, { exact: true })).toBeVisible();
  await expect(page.getByText('Waktu pemrosesan AI 2,4 detik')).toBeVisible();
  await expect(page.getByText('Dianalisis menggunakan AI')).toBeVisible();
  await expect(page.getByRole('article',{name:'Jawaban Dewi Sri'}).last()).not.toContainText(/Aiones|Gemini|Referensi pengetahuan/);
  const sources = page.getByText('Referensi pengetahuan', { exact: true });
  await sources.press('Enter');
  await expect(page.getByText(filename, { exact: true })).toBeVisible();
  await expect(page.getByText('Dokumen yang diberikan ke Gemini sebagai konteks')).toBeVisible();
  await expect(page.getByRole('link', { name: filename })).toHaveCount(0);
  for (const width of [320, 360, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    await sources.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    const sourceBounds = await page.getByText(filename, { exact: true }).boundingBox();
    expect(sourceBounds!.x + sourceBounds!.width).toBeLessThanOrEqual(width);
    if ([320, 1440].includes(width)) {
      await page.getByRole('article').filter({ has: sources }).screenshot({ path: `.artifacts/tanya-tani-review/rag-${width}.png` });
    }
  }
  await sources.press('Space');
  await expect(page.getByText(filename, { exact: true })).toBeHidden();
});

test('runtime flags hide technical details on historical messages and preserve image and local attribution', async ({ page }) => {
  await openConversation(page, { status: false, latency: false, sources: false });
  await expect(page.getByText(/Aiones —|Waktu pemrosesan AI|Referensi pengetahuan/)).toHaveCount(0);
  await expect(page.locator('.consultation-attribution').getByText('Panduan umum dari aplikasi', { exact: true })).toBeVisible();
  await expect(page.getByText('Dianalisis menggunakan AI')).toBeVisible();
});

test('optimistic feedback precedes conversation creation and generation, and a pending turn preserves the next draft', async ({ page }) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await memberFixture(page);
  let sent = 0;
  let create!: () => void;
  let release!: () => void;
  const waitForConversation = new Promise<void>(resolve => { create = resolve; });
  const waitForReply = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/v1/catalog', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/v1/member/chat/conversations', async route => {
    if(route.request().method()==='POST') await waitForConversation;
    await route.fallback();
  });
  await page.route('**/api/v1/member/chat/conversations/*/messages', async route => {
    sent++;
    await waitForReply;
    const id = route.request().postDataJSON().client_request_id;
    await route.fulfill({ json: { success: true, data: {
      id: '1', title: 'Saran', snippet:'Periksa kangkung.', messages: [
        {id:'1',sender:'user',text:'Bagaimana merawat kangkung?',timestamp:'07.00',request:{client_request_id:id,state:'completed',intent:'condition'}},
        {id:'2',sender:'assistant',text:'Periksa kangkung.',timestamp:'07.00'},
      ],
    } } });
  });
  await page.goto('/?screen=chat_ai');
  const composer = page.getByLabel('Tulis pertanyaan', { exact: true });
  const submit = page.getByRole('button', { name: 'Kirim pertanyaan' });
  await composer.fill('Bagaimana merawat kangkung?');
  await page.evaluate(()=>{
    document.querySelector('.consultation-send')?.addEventListener('click',()=>{
      const start=performance.now();
      const watch=new MutationObserver(()=>{
        if(!document.querySelector('.consultation-message--user')||!document.querySelector('.assistant-typing'))return;
        performance.measure('optimistic-render',{start,end:performance.now()});
        watch.disconnect();
      });
      watch.observe(document.body,{childList:true,subtree:true});
    },{once:true});
  });
  await submit.press('Enter');
  await expect(page.getByRole('article',{name:'Pesan Anda'})).toContainText('Bagaimana merawat kangkung?');
  await expect(page.getByRole('status').filter({ hasText: 'Sedang menyiapkan jawaban' })).toBeVisible();
  await expect(page.locator('.assistant-typing-dots i').first()).toHaveCSS('animation-name','none');
  await expect(composer).toHaveValue('');
  expect(sent).toBe(0);
  await expect(submit).toBeDisabled();
  await composer.fill('Apakah pot perlu drainase?');
  await composer.press('Enter');
  create();
  await expect.poll(() => sent).toBe(1);
  release();
  await expect(page.getByText('Periksa kangkung.', { exact: true })).toBeVisible();
  await expect(page.getByRole('article',{name:'Pesan Anda'})).toHaveCount(1);
  await expect(composer).toHaveValue('Apakah pot perlu drainase?');
  const render = await page.evaluate(()=>performance.getEntriesByName('optimistic-render')[0]?.duration);
  expect(render).toBeDefined();
  console.log('Optimistic message and waiting indicator, browser fixture', Math.round(render!), 'ms');
  expect(sent).toBe(1);
});

test('CHAT_PENDING recovers from the saved turn without posting another generation request', async ({page})=>{
  const {states}=await memberFixture(page);
  let rounds=0, posts=0;
  await page.route('**/api/v1/catalog',route=>route.fulfill({status:503,json:{}}));
  await page.route('**/api/v1/member/chat/conversations/1/messages',route=>{
    posts++;
    const id=route.request().postDataJSON().client_request_id;
    states.a.chats[0].messages=[{id:'10',text:'Periksa kangkung?',sender:'user',timestamp:'07.00',
      request:{client_request_id:id,state:'pending',intent:'condition'}}];
    return route.fulfill({status:409,json:{success:false,error:{code:'CHAT_PENDING',message:'Pertanyaan sedang disiapkan.'}}});
  });
  await page.route('**/api/v1/member/chat/conversations/1',async route=>{
    if(++rounds===2){
      const chat=states.a.chats[0];
      chat.messages[0].request.state='completed';
      chat.messages.push({id:'11',sender:'assistant',text:'Periksa kondisi media.',timestamp:'07.00'});
    }
    await route.fallback();
  });
  await page.goto('/?screen=chat_ai');
  await page.getByLabel('Tulis pertanyaan',{exact:true}).fill('Periksa kangkung?');
  await page.getByRole('button',{name:'Kirim pertanyaan'}).click();
  await expect(page.getByText('Periksa kondisi media.',{exact:true})).toBeVisible();
  await expect(page.getByRole('article',{name:'Pesan Anda'})).toHaveCount(1);
  expect(posts).toBe(1);
  expect(rounds).toBe(2);
});

test('a late reply stays out of a different conversation',async({page})=>{
  await memberFixture(page);
  let entered=false;
  let release!:()=>void;
  const wait=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/api/v1/catalog',route=>route.fulfill({status:503,json:{}}));
  await page.route('**/api/v1/member/chat/conversations/1/messages',async route=>{
    entered=true;
    await wait;
    await route.fulfill({json:{success:true,data:{id:'1',title:'Saran',snippet:'Balasan dari percakapan lama.',messages:[
      {id:'1',sender:'assistant',text:'Balasan dari percakapan lama.',timestamp:'07.00'},
    ]}}});
  });
  await page.goto('/?screen=chat_ai');
  await page.getByLabel('Tulis pertanyaan',{exact:true}).fill('Periksa kangkung?');
  await page.getByRole('button',{name:'Kirim pertanyaan'}).click();
  await expect(page.getByRole('article',{name:'Pesan Anda'})).toBeVisible();
  await expect.poll(()=>entered).toBe(true);
  await page.getByRole('button',{name:'Percakapan baru',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Ada yang bisa dibantu?'})).toBeVisible();
  release();
  await expect(page.getByText('Balasan dari percakapan lama.',{exact:true})).toHaveCount(0);
});
