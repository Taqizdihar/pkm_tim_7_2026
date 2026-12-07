import { fallbackTimezone, utcToLocal } from '../../modules/care-planning/recurrence.js';
import type { ConsultationRequest } from './types.js';
import { cleanReply } from './replyText.js';

export { cleanReply, emptyReply, memberReply } from './replyText.js';

export const replyStyle = `Mulai dengan inti jawaban dalam bahasa Indonesia yang ramah dan mudah dipahami. Untuk pertanyaan sederhana, gunakan satu hingga tiga paragraf pendek. Jika perlu merinci pemeriksaan atau pilihan, gunakan butir bertanda hubung. Gunakan nomor untuk langkah yang perlu diikuti berurutan. Tulis satu butir per baris tanpa baris kosong antarbutir. Pisahkan paragraf dan daftar dengan satu baris kosong. Gunakan Markdown sederhana untuk penekanan tebal dan miring seperlunya. Hindari HTML, gambar, dan tautan dalam jawaban. Tulis satu tanda akhir per kalimat, rapat dengan kata sebelumnya. Hindari salam pembuka, perkenalan, pujian, pengantar seremonial, dan pertanyaan penutup generik. Tanggapi sapaan pengguna secara wajar dan minta keterangan yang spesifik bila perlu. Jenis budidaya adalah subjek, bukan nama atau sapaan pengguna.`;
export const photoQuestion = 'Apa yang terlihat pada foto ini dan apa yang perlu diperiksa?';

const opening = /^(?:\*\*)?(?:(?:halo|hai|selamat (?:pagi|siang|sore|malam))(?:[, ]+(?:bu|ibu|pak|bapak(?:\/ibu)?))?|salam hangat (?:untuk|kepada) [^\n.!?]+)(?:[!.](?:\*\*)?(?=\s|$)|(?=\r?\n|$))/i;
const ceremony = /^(?:pengalaman dan kerja keras bapak\/ibu di lapangan selalu jadi teladan|pengalaman bapak\/ibu di lapangan merupakan inspirasi bagi kami|terima kasih atas semangat luar biasa dalam membangun pertanian)[.!]?(?=\s|$)/i;
export function formatReply(text: string, request: ConsultationRequest, now = new Date()) {
  let answer = cleanReply(text);
  if (!request.style || !answer) return answer;
  const species = request.species?.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const wrongAddress = species && new RegExp(`^(?:halo|hai|selamat (?:pagi|siang|sore|malam))[, ]+${species}[!.](?=\\s|$)`,'i');
  let body = wrongAddress ? answer.replace(wrongAddress,'').trimStart() : answer;
  for (let line=0;line<4;line++) {
    const rest=body.replace(opening,'').replace(ceremony,'').trimStart();
    if(rest===body) break;
    body=rest;
  }
  if (body) answer = body;
  if (!request.style.isFirstAssistantTurn || !body) return answer;
  const hour = Number(utcToLocal(now, fallbackTimezone(request.style.timezone)).time.slice(0, 2));
  const greeting = hour < 4 || hour >= 18 ? 'malam' : hour < 11 ? 'pagi' : hour < 15 ? 'siang' : 'sore';
  return `Selamat ${greeting}!\n\n${answer}`;
}
