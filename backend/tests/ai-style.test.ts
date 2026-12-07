import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanReply, emptyReply, formatReply, memberReply, replyStyle } from '../src/integrations/ai/style.js';
import type { ConsultationRequest } from '../src/integrations/ai/types.js';

const request: ConsultationRequest = {
  question:'Apa kode panduan kangkung?', context:[], intent:'grow', species:'Kangkung',
  style:{isFirstAssistantTurn:true,timezone:'Asia/Jakarta'},
};

test('greeting follows IANA timezone and invalid input falls back to Asia/Jakarta',()=>{
  const time = new Date('2026-12-02T20:00:00Z');
  for (const [timezone,word] of [['Asia/Jakarta','malam'],['Asia/Makassar','pagi'],['Asia/Jayapura','pagi'],['Asia/Invalid','malam']]) {
    assert.equal(formatReply('KB-T02, versi 0.1-pilot.',{...request,style:{isFirstAssistantTurn:true,timezone}},time),
      `Selamat ${word}!\n\nKB-T02, versi 0.1-pilot.`);
  }
  for (const [hour,word] of [['03','malam'],['04','pagi'],['10','pagi'],['11','siang'],['14','siang'],['15','sore'],['17','sore'],['18','malam']]) {
    assert.match(formatReply('Periksa media.',{...request,style:{isFirstAssistantTurn:true,timezone:'UTC'}},
      new Date(`2026-12-03T${hour}:00:00Z`)),new RegExp(`^Selamat ${word}!`));
  }
});

test('known ceremonial openings and species salutations are removed without trimming meaningful guidance',()=>{
  const followup = {...request,style:{isFirstAssistantTurn:false}};
  const advice = 'Periksa drainase. Bila gejala memburuk, hubungi penyuluh.';
  assert.equal(formatReply(`Halo! Salam hangat untuk KWT Dewi Sri. Pengalaman dan kerja keras Bapak/Ibu di lapangan selalu jadi teladan.\n\n${advice}`,followup),advice);
  assert.equal(formatReply(`Halo, Kangkung!\n\n${advice}`,followup),advice);
  assert.equal(formatReply(`Periksa daun terlebih dahulu.\n\n${advice}`,followup),`Periksa daun terlebih dahulu.\n\n${advice}`);
  assert.match(replyStyle,/Jenis budidaya adalah subjek/);
});

test('removes grouped references and stray punctuation while keeping paragraphs and lists',()=>{
  const text='Periksa daun tua [[R1], [R2], [r4]].\r\n\r\n' +
    '- **Media:** Hindari genangan [R2], . Pastikan drainase [[R3]] .\r\n' +
    '- [R1],.\r\n- Jangan langsung menambah pupuk ,.\r\n\r\n' +
    'Periksa akar. [[R1]]..\r\nPeriksa kembali ([R2,\nR3]).';
  const expected='Periksa daun tua.\n\n' +
    '- **Media:** Hindari genangan. Pastikan drainase.\n' +
    '- Jangan langsung menambah pupuk.\n\n' +
    'Periksa akar.\nPeriksa kembali.';
  const ids = new Set<string>();
  assert.equal(cleanReply(text,id=>ids.add(id)),expected);
  assert.deepEqual([...ids],['R1','R2','R4','R3']);
  assert.equal(cleanReply(expected),expected);
  assert.equal(cleanReply('[[R1], [R2]], .'), '');
  assert.equal(cleanReply('Periksa media \\[R1\\],.Periksa akar.'), 'Periksa media. Periksa akar.');
});

test('preserves verified document codes, measurements, and meaningful punctuation',()=>{
  const text='Lihat [KB-T02], versi 0.1, untuk media tanam.\n\n' +
    '1. Periksa 0,5 cm dan rasio 2:1.\n2. Cek varietas R1 dan biarkan media mengering ...\n\n' +
    'Pakailah panduan lokal jika ragu. [email dihapus]';
  assert.equal(cleanReply(text),text);
});

test('whitespace-separated references and empty markup do not break list formatting', () => {
  const raw = 'Periksa daun??Lihat bagian bawah.\n\n- Amati batang [, bukan kode].\n- **[[R1] [R2]]**\n' +
    '- Ukur 0,5 cm (  ) , , lalu periksa [R3 R4],.\n\n1. Baca [panduan](https://contoh.test/KB-T02?ref=R1).\n2.\n';
  const answer = 'Periksa daun? Lihat bagian bawah.\n\n- Amati batang [, bukan kode].\n' +
    '- Ukur 0,5 cm, lalu periksa.\n\n1. Baca [panduan](https://contoh.test/KB-T02?ref=R1).';
  assert.equal(cleanReply(raw), answer);
  assert.equal(cleanReply(answer), answer);
  assert.equal(memberReply('- [[R1] [R2]], .'), emptyReply);
  assert.equal(cleanReply('Lihat daun.Periksa akar!!'), 'Lihat daun. Periksa akar!');
  assert.equal(cleanReply('Periksa .. ,Lalu ukur 0.5 cm dan catat [KB.Versi2].'), 'Periksa. Lalu ukur 0.5 cm dan catat [KB.Versi2].');
});

test('member answers preserve formatting while hiding source sections and retrieval fields', () => {
  const raw = '### Pemeriksaan\n\n• **Periksa** media ［R1］,.\n' +
    '  – Catat *hasilnya* &lbrack;R2&rbrack; .\n' +
    '- __[R3], .__\n\n3) Baca [panduan](https://example.invalid/retrieval/fixture).\n' +
    '4) Lihat [KB-T02].\n\n<!-- fixture-internal -->\n' +
    'chunkId: fixture-internal\n\n**Daftar sumber:**\nCuplikan internal fixture';
  const visible = '### Pemeriksaan\n\n- **Periksa** media.\n' +
    '  - Catat *hasilnya*.\n\n3) Baca panduan.\n4) Lihat [KB-T02].';
  assert.equal(memberReply(raw), visible);
  assert.equal(memberReply(visible), visible);
  assert.equal(memberReply('### Referensi\n- Sumber internal'), emptyReply);
  assert.equal(memberReply('Periksa media.\n\n```json\n{\n"retrievalScope":"fixture-internal",\n"raw":"Cuplikan fixture"\n}\n```'), 'Periksa media.');
  assert.equal(memberReply('Periksa media.<retrieval_context>Cuplikan internal fixture</retrieval_context>'), 'Periksa media.');
  assert.equal(memberReply('Periksa media.\n\nSumber air harus bersih.'), 'Periksa media.\n\nSumber air harus bersih.');
});
