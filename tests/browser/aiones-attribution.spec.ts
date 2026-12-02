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
  { label: 'Jawaban tersimpan' },
];

async function openConversation(page: Page, ragDisplay: ConsultationDisplay) {
  const { states } = await memberFixture(page);
  states.a.profile.textSize = 'large';
  states.a.chats.push({
    id: '57', title: 'Uji provenance', snippet: 'Periksa tanaman.', updatedAt: new Date().toISOString(),
    messages: [
      { id: '0', sender: 'user', text: 'Bagaimana merawat kangkung?', timestamp: '07.00' },
      ...replies.map(({ metadata }, index) => ({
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
  await expect(page.locator('.consultation-attribution').getByText('Panduan lokal', { exact: true })).toBeVisible();
  await expect(page.getByText('Dianalisis menggunakan AI')).toBeVisible();
});

test('loading feedback is truthful and the composer guards a pending request', async ({ page }) => {
  await memberFixture(page);
  let sent = 0;
  let release!: () => void;
  const waitForReply = new Promise<void>(resolve => { release = resolve; });
  await page.route('**/api/v1/catalog', route => route.fulfill({ status: 503, json: {} }));
  await page.route('**/api/v1/member/chat/conversations/*/messages', async route => {
    sent++;
    await waitForReply;
    await route.fulfill({ json: { success: true, data: {
      id: '1', title: 'Saran', messages: [{ id: '1', sender: 'assistant', text: 'Periksa kangkung.', timestamp: '07.00' }],
    } } });
  });
  await page.goto('/?screen=chat_ai');
  const composer = page.getByLabel('Tulis pertanyaan', { exact: true });
  const submit = page.getByRole('button', { name: 'Kirim pertanyaan' });
  await composer.fill('Bagaimana merawat kangkung?');
  await submit.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Tanya Tani sedang menyiapkan jawaban' })).toBeVisible();
  await expect(submit).toBeDisabled();
  await composer.press('Enter');
  await expect.poll(() => sent).toBe(1);
  release();
  await expect(page.getByText('Periksa kangkung.', { exact: true })).toBeVisible();
  expect(sent).toBe(1);
});
