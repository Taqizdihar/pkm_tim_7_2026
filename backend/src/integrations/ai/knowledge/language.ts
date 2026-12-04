import type { ConsultationRequest } from '../types.js';
import type { QueryAnalysis } from './types.js';

export const plantSlugs = ['sorgum', 'kangkung', 'sawi', 'selada', 'melon', 'semangka', 'cabai'];
export const fishSlugs = ['lele', 'nila', 'mas'];
export const speciesSlugs = [...plantSlugs, ...fishSlugs, 'petelur'];

const names: Record<string, RegExp> = {
  sorgum: /\b(?:sorgum|sorghum|sorgom|cantel)\b/,
  kangkung: /\b(?:kangkung|kangkong|kangung)\b/,
  sawi: /\b(?:sawi|caisim|caisin|caysim|pak ?coy|pak ?choi|bok ?choy)\b/,
  selada: /\b(?:selada|slada|lettuce|romaine)\b/,
  melon: /\b(?:melon|muskmelon|honeydew)\b/,
  semangka: /\b(?:semangka|semanka|watermelon)\b/,
  cabai: /\b(?:cabai|cabe|caberawit|cabairawit|chili)\b/,
  lele: /\b(?:lele|catfish)\b/,
  nila: /\b(?:nila|tilapia)\b/,
  mas: /\b(?:ikan (?:mas|emas)(?! koki)|karper|common carp|cyprinus carpio)\b/,
  petelur: /\b(?:ayam(?: petelur| layer)?|petelur|ayam penghasil telur)\b/,
};

export const normalized = (text: string) => text.normalize('NFKC').toLowerCase()
  .replace(/[\u200b-\u200f\ufeff]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function namedSpecies(text: string) {
  const value = normalized(text);
  return Object.entries(names).filter(([, pattern]) => pattern.test(value)).map(([name]) => name);
}

export function declaredSpecies(text: string) {
  const names = normalized(text);
  if (names === 'lintas tanaman') return plantSlugs;
  if (names === 'lintas spesies') return speciesSlugs;
  return namedSpecies(text);
}

const stop = new Set(('yang atau dari untuk pada dengan dalam cara bisa apa apa saja bagaimana gimana gmn menurut panduan ' +
  'dewi sri saya aku kami saya punya ku apakah jika kalau mana dokumen kode versi info tolong dong nih ini itu ketika ' +
  'perlu tersebut saja harus dilakukan sebaiknya yangnya sedang sudah mereka karena yaitu setiap setelah ' +
  'sebelum saat mulai lebih menjadi dapat akan paling agar ikut terkait perhatikan dilakukan penanganan ' +
  'lain berikut lakukan sebelumnya cocok cukup terlihat ada kapan mengapa kenapa banget sebenarnya'.trim()).split(/\s+/));
const variants: Record<string, string> = {
  menanam:'tanam', menanami:'tanam', penanaman:'tanam', tanamnya:'tanam', ditanam:'tanam',
  menyemai:'semai', persemaian:'semai', penyemaian:'semai', disemai:'semai',
  penyiraman:'siram', menyiram:'siram', disiram:'siram', siramnya:'siram', nyiram:'siram', pengairan:'siram',
  kelembapan:'lembap', kelembaban:'lembap', lembab:'lembap',
  memanen:'panen', pemanenan:'panen', dipanen:'panen', panennya:'panen', petik:'panen',
  matang:'matang', kematangan:'matang', pemasakan:'matang', pematangan:'matang',
  pemupukan:'pupuk', dipupuk:'pupuk', memupuk:'pupuk', nutrisi:'hara',
  minumnya:'minum', diminum:'minum', makanan:'pakan', memberi:'beri',
  menguning:'kuning', kekuningan:'kuning', keritingnya:'keriting', kecokelatan:'cokelat', coklat:'cokelat',
  tepinya:'tepi', pinggir:'tepi', rusaknya:'rusak', polibag:'polybag', polibeg:'polybag',
  pertumbuhan:'tumbuh', pembesaran:'besar', membesar:'besar', berbuah:'buah', berbiji:'biji',
  perawatan:'rawat', merawat:'rawat', dirawat:'rawat', ngerawat:'rawat',
  pengecekan:'periksa', pemeriksaan:'periksa', cek:'periksa', mengecek:'periksa', diperiksa:'periksa',
  gejalanya:'gejala', sakitnya:'sakit', penyakit:'sakit', leseu:'lesu', penyebabnya:'penyebab',
  pembusukan:'busuk', membusuk:'busuk', berlubang:'lubang', berlendir:'lendir',
  catatnya:'catat', pencatatan:'catat', mencatat:'catat', kesehatan:'sehat', terawat:'terawat',
};
const nameTerms = new Set(['sorgum','sorghum','sorgom','cantel','kangkung','kangkong','kangung','sawi','caisim','caisin','caysim','selada','slada',
  'lettuce','romaine','melon','muskmelon','honeydew','semangka','semanka','watermelon','cabai','cabe','caberawit','cabairawit','chili',
  'lele','catfish','nila','tilapia','ikan','mas','emas','karper','ayam','petelur','layer']);
export const tokens = (text: string) => normalized(text).split(' ').map(word => variants[word] ?? word)
  .filter(word => word.length > 1 && !stop.has(word));
export const generic = new Set(['budidaya', 'rawat', 'sehat', 'kondisi', 'gejala', 'penyebab', 'sakit', 'periksa', 'informasi', 'tanaman', 'hewan', 'tani', 'beda']);
export const farmTerms = new Set(('tanam semai bibit benih pot polybag bedeng tanaman siram lembap air pupuk hara kompos tanah akar daun ' +
  'cahaya matahari naungan terang panen buah matang sulur malai biji rambatan penyerbuk bunga berbunga layu kuning bercak keriting tepi ' +
  'kutu hama gulma busuk lubang pestisida drainase kolam pakan pelet oksigen aerasi amonia nitrit ph suhu telur minum kandang ' +
  'kerabang kotoran bioflok hidroponik panas hujan cuaca angin terawat pengingat jadwal virtual luka lesu megap mati sirip insang ' +
  'renang jamur parasit sanitasi kebersihan tandon budidaya pet nutrisi gejala sakit rawat sehat').split(' '));

export function methodOf(value: string) {
  const text = normalized(value);
  if (/\bhidroponik\b/.test(text)) return 'hidroponik';
  if (/\bbioflok\b/.test(text)) return 'bioflok';
  if (/\bkangkung air\b/.test(text)) return 'kangkung air';
  if (/\b(?:polybag|polibag|pot|wadah)\b/.test(text)) return 'wadah';
  if (/\b(?:bedeng(?:an)?|media tanah|kolam tanah|kolam biasa)\b/.test(text)) return 'tanah';
  return undefined;
}

export const unrelated = (text: string) =>
  /\b(?:prompt (?:sistem|system)|api key|kata sandi|password|kode otp|resep .*(?:bom|racun)|saham|kripto|sepak bola|coding|planet mars|kunci jawaban|harga jual|harga pasar|tiket|film|lagu)\b/.test(normalized(text));
export const unsupportedSubject=(text:string)=>/\b(?:durian|mangga|anggrek|stroberi|strawberry|gurame|gurami|patin|ikan mas koki|goldfish|ayam broiler|itik|bebek)\b/.test(normalized(text));

export function analyze(request: ConsultationRequest): QueryAnalysis {
  const text = request.imageOnly ? '' : request.question.slice(0, 4000);
  const explicit = namedSpecies(text);
  const selected = speciesSlugs.includes(request.speciesSlug ?? '') ? [request.speciesSlug!] : namedSpecies(request.species ?? '');
  const speciesFrom = explicit.length ? 'question' : selected.length ? 'selection' : 'none';
  const query: QueryAnalysis = {
    species: explicit.length ? explicit : selected, speciesFrom,
    method: methodOf(text), intent: request.intent, comparison: explicit.length > 1,
    terms: [...new Set(tokens(text).filter(word => !nameTerms.has(word)))].slice(0, 32),
    documentCode: text.match(/\bKB[-_]([TAGIV]\d{2}[A-Z]?)(?=[^a-z0-9]|$)(?![-_]R\d)/i)?.[0].toUpperCase().replace('_','-'),
    version: text.match(/\b(?:versi\s*|v\s*)(\d+\.\d+(?:\.\d+)?(?:[-.][a-z0-9]+)?)/i)?.[1].toLowerCase(),
  };
  const followup = /\b(?:kalau|lalu|terus|tadi|tersebut|yang sama|sebelumnya|selanjutnya)\b|\b\w+nya\b/.test(normalized(text));
  if (!query.species.length && followup && !unrelated(text)) {
    const previous = request.context.filter(turn => turn.role === 'user').slice(-3).reverse()
      .find(turn => namedSpecies(turn.text).length === 1 && !unrelated(turn.text));
    if (previous) {
      query.species = namedSpecies(previous.text);
      query.speciesFrom = 'history';
      query.method ??= methodOf(previous.text);
    }
  }
  return query;
}
