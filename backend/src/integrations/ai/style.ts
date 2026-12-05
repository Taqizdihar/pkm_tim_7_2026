import { fallbackTimezone, utcToLocal } from '../../modules/care-planning/recurrence.js';
import type { ConsultationRequest } from './types.js';

export const replyStyle = `Mulai dengan inti jawaban dalam bahasa Indonesia yang ramah dan mudah dipahami. Untuk pertanyaan sederhana, gunakan satu hingga tiga paragraf pendek. Jika perlu merinci pemeriksaan atau pilihan, gunakan butir bertanda hubung. Gunakan nomor untuk langkah yang perlu diikuti berurutan. Tulis satu butir per baris tanpa baris kosong antarbutir. Pisahkan paragraf dan daftar dengan satu baris kosong. Gunakan teks biasa dan penekanan tebal seperlunya. Tulis satu tanda akhir per kalimat, rapat dengan kata sebelumnya. Hindari salam pembuka, perkenalan, pujian, pengantar seremonial, dan pertanyaan penutup generik. Tanggapi sapaan pengguna secara wajar dan minta keterangan yang spesifik bila perlu. Jenis budidaya adalah subjek, bukan nama atau sapaan pengguna.`;
export const photoQuestion = 'Apa yang terlihat pada foto ini dan apa yang perlu diperiksa?';

const opening = /^(?:\*\*)?(?:(?:halo|hai|selamat (?:pagi|siang|sore|malam))(?:[, ]+(?:bu|ibu|pak|bapak(?:\/ibu)?))?|salam hangat (?:untuk|kepada) [^\n.!?]+)(?:[!.](?:\*\*)?(?=\s|$)|(?=\r?\n|$))/i;
const ceremony = /^(?:pengalaman dan kerja keras bapak\/ibu di lapangan selalu jadi teladan|pengalaman bapak\/ibu di lapangan merupakan inspirasi bagi kami|terima kasih atas semangat luar biasa dalam membangun pertanian)[.!]?(?=\s|$)/i;
const referenceMarkers = /(?:\\?\[\s*)+R\d+(?:(?:\s*\\?\])*\s*[,;–—-]\s*(?:\\?\[\s*)*R\d+)*(?:\s*\\?\])+/gi;
const emptyMarkup = /^[ \t]*(?:(?:[-*]|\d+[.)]|#{1,3})[ \t]+)?[,.;:!? \t]*$/;

export function cleanReply(text: string, onReference?: (id: string) => void) {
  const withoutReferences = text.replace(referenceMarkers, marker => {
    if (onReference) {
      for (const id of marker.match(/R\d+/gi) ?? []) onReference(id.toUpperCase());
    }
    return ' ';
  });
  return withoutReferences.replace(/\r\n?/g, '\n').split('\n')
    .map(line => line.replace(/\([ \t]*\)/g, ''))
    .filter(line => !line.trim() || !emptyMarkup.test(line))
    .map(line => line
      .replace(/[ \t]+(?=[,;:!?]|\.(?!\.))/g, '')
      .replace(/[,;:]+([.!?])(?=\p{Lu})/gu, '$1 ')
      .replace(/[,;:]+(?=[.!?])/g, '')
      .replace(/([.!?])[,;]+(?=[ \t]|$)/g, '$1')
      .replace(/([,;])\1+/g, '$1')
      .replace(/(?<![\d.])\.\.(?![\d.])/g, '.')
      .replace(/\.(?:[ \t]+\.(?!\.))+/g, '.')
      .replace(/([!?])(?:[!?]|\.(?!\.))+/g, '$1')
      .replace(/(?<=\S)[ \t]{2,}(?=\S)/g, ' ')
      .trimEnd())
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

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
