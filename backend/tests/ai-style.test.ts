import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatReply, replyStyle } from '../src/integrations/ai/style.js';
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
