import { createHash } from 'node:crypto';
import type { Env } from '../../../config/env.js';
import type { ConsultationRequest, KnowledgeExcerpt } from '../types.js';
import type { RetrievedChunk } from './schemas.js';

const speciesPatterns = new Map<string, RegExp>([
  ['sorgum', /\b(?:sorgum|sorghum)\b/], ['kangkung', /\b(?:kangkung|kangkong)\b/],
  ['sawi', /\b(?:sawi|pakcoy|pak choi|bok choy|caisim)\b/], ['selada', /\bselada\b/],
  ['melon', /\bmelon\b/], ['semangka', /\bsemangka\b/], ['cabai', /\b(?:cabai|cabe|caberawit)\b/],
  ['lele', /\blele\b/], ['nila', /\b(?:ikan nila|nila|tilapia)\b/],
  ['ikan mas', /\b(?:ikan mas|ikan emas|koi)\b/], ['ayam petelur', /\b(?:ayam petelur|ayam layer)\b/],
]);
const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[_-]/g, ' ').replace(/\s+/g, ' ').trim();
const speciesIn = (text: string) => [...speciesPatterns].filter(([, pattern]) => pattern.test(normalize(text))).map(([name]) => name);
const common = new Set('yang atau dari untuk pada dengan dalam cara bisa apa bagaimana menurut panduan dewi sri saya budidaya apakah jika kalau mana dokumen basis pengetahuan ini itu ketika perlu saja'.split(' '));
const words = (text: string) => new Set((normalize(text).match(/[\p{L}]{4,}/gu) ?? []).filter(word => !common.has(word)));
const projectTopic = /\b(?:proyek|project|aplikasi|program pkm|kwt|kelompok wanita tani)\b/;
const farmTopic = /\b(?:\w*tanam\w*|budidaya|kebun|pupuk|media tanam|pot|daun\w*|hama|\w*panen\w*|kolam|ikan|ayam|kandang|pakan|\w*semai\w*|penyakit|perawatan|merawat|air|minum|drainase|kompos|vertikultur|pestisida|benih|bibit|ternak|tanah|irigasi|penyuluh|pertanian|akar|gulma|hidroponik)\b/;
const followUp = /\b(?:kalau|jika|lalu|terus|tadi|tersebut|selanjutnya|bagaimana dengan)\b|\b\w+(?:nya)\b/;

export interface KnowledgeQuery { text: string; species: string[]; aboutProject: boolean }

export function knowledgeQuery(request: ConsultationRequest, speciesAware: boolean): KnowledgeQuery | undefined {
  const question = request.imageOnly ? '' : request.question.trim();
  const normalized = normalize(question);
  const explicit = speciesIn(question);
  const aboutProject = explicit.length === 0 && projectTopic.test(normalized) && !farmTopic.test(normalized);
  const prior = [...request.context].reverse().find(turn => turn.role === 'user' && speciesIn(turn.text).length);
  const inferred = explicit.length || aboutProject ? explicit : speciesIn(request.species ?? '');
  const species = speciesAware ? (inferred.length ? inferred :
    followUp.test(normalized) && prior ? speciesIn(prior.text) : []) : explicit;

  if (!question && !species.length) return undefined;
  if (request.image && !species.length && !aboutProject && !farmTopic.test(normalized)) return undefined;
  const suffix = speciesAware && species.some(name => !explicit.includes(name)) ? `\nJenis budidaya: ${species.join(', ')}.` : '';
  return { text: (question || 'Panduan pemeriksaan kondisi budidaya.').slice(0, 4000) + suffix, species, aboutProject };
}

export function isConsultationTopic(query: KnowledgeQuery) {
  return query.aboutProject || query.species.length > 0 || farmTopic.test(normalize(query.text));
}

const cacheTerms = new Set(('apa apakah bagaimana cara merawat perawatan menanam budidaya panduan pemeriksaan kondisi ' +
  'tanaman tanaman sayur media tanam komposisi tanah kompos pupuk kandang matang sekam pot darat air minum bersih ' +
  'kualitas parameter lele kolam ikan mas nila ayam petelur pakan sorgum kangkung sawi selada melon semangka cabai cabe ' +
  'panen daun kuning menguning yang harus perlu diperiksa saja ketika diberi makan menurut dewi sri berdasarkan basis ' +
  'pengetahuan kode versi dokumen kapan berapa lama selama pada di dalam untuk dan atau dengan hanya diberikan').split(/\s+/));

export function retrievalCacheKey(query: KnowledgeQuery, request: ConsultationRequest, config: Env, endpoint: string) {
  const normalized = normalize(request.question);
  if (!config.RAG_CACHE_ENABLED || !request.retrievalScope || request.image || request.context.length || normalized.length > 220 ||
      !/^[a-z ?,./-]+$/.test(normalized) || normalized.match(/[a-z]+/g)?.some(word => !cacheTerms.has(word))) return undefined;
  return createHash('sha256').update(JSON.stringify([request.retrievalScope, config.RAG_KNOWLEDGE_BASE_ID,
    endpoint, config.RAG_TOP_K, normalize(query.text), query.species])).digest('hex');
}

function isProjectMetadata(chunk: RetrievedChunk) {
  return /^doc-seed-info-/i.test(chunk.documentId) || /^info project\b/i.test(chunk.documentName);
}

function coherentExcerpt(content: string, limit: number) {
  if (content.length <= limit) return content;
  const prefix = content.slice(0, limit);
  const boundary = Math.max(prefix.lastIndexOf('\n'), prefix.lastIndexOf('. ')+1,
    prefix.lastIndexOf('? ')+1, prefix.lastIndexOf('! ')+1);
  return boundary >= Math.min(80, limit / 2) ? prefix.slice(0, boundary).trim() : '';
}

export function selectContext(chunks: RetrievedChunk[], relevant: boolean | undefined, query: KnowledgeQuery, config: Env) {
  if (relevant === false) return [];
  const terms = words(query.text);
  const ranked = chunks.flatMap(chunk => {
    const metadata = isProjectMetadata(chunk);
    if (metadata && config.RAG_EXCLUDE_PROJECT_METADATA && !query.aboutProject) return [];
    const named = speciesIn(chunk.documentName);
    const matches = named.filter(name => query.species.includes(name));
    if (config.RAG_SPECIES_AWARE_RETRIEVAL && query.species.length && named.length && !matches.length) return [];
    const title = words(chunk.documentName);
    const body = words(chunk.content);
    const overlap = [...terms].filter(word => title.has(word) || body.has(word)).length;
    const speciesInBody = speciesIn(chunk.content).some(name => query.species.includes(name));
    const minOverlap = relevant === true && (!named.length || query.species.length) ? 1 : 2;
    if (!matches.length && !(query.aboutProject && metadata) &&
        (overlap < minOverlap || (query.species.length > 0 && !speciesInBody && overlap < 2))) return [];
    return [{ chunk, matches, priority: (query.aboutProject && metadata ? 30 : 0) +
      (config.RAG_SPECIES_AWARE_RETRIEVAL && matches.length ? 20 : 0) + Math.min(overlap, 8) + Math.max(-1, Math.min(1, chunk.score ?? 0)) }];
  }).sort((a, b) => b.priority - a.priority);

  const preferred = query.species.length > 1 ? [...new Set(query.species.flatMap(name => {
    const candidate = ranked.find(item => item.matches.includes(name));
    return candidate ? [candidate] : [];
  }))].slice(0, config.RAG_MAX_CONTEXT_CHUNKS) : [];
  const selected: KnowledgeExcerpt[] = [];
  const ids = new Set<string>();
  const texts: string[] = [];
  for (const [index, { chunk }] of [...preferred, ...ranked].entries()) {
    if (selected.length >= config.RAG_MAX_CONTEXT_CHUNKS) break;
    const key = JSON.stringify([chunk.documentId, chunk.chunkId]);
    const normalized = normalize(chunk.content);
    if (ids.has(key) || texts.some(previous => previous === normalized ||
        (Math.min(previous.length, normalized.length) >= 120 && (previous.includes(normalized) || normalized.includes(previous))))) continue;
    const excerpt = { id: `R${selected.length + 1}`, documentName: chunk.documentName, content: '' };
    const remaining = config.RAG_MAX_CONTEXT_CHARS - JSON.stringify(selected).length;
    const share = Math.floor(remaining / Math.max(1, preferred.length - index));
    const overhead = JSON.stringify([...selected, excerpt]).length - JSON.stringify(selected).length;
    const space = share - overhead;
    if (space <= 0) continue;
    excerpt.content = coherentExcerpt(chunk.content, space);
    while (excerpt.content && JSON.stringify(excerpt.content).length - 2 > space) {
      excerpt.content = coherentExcerpt(excerpt.content, excerpt.content.length -
        (JSON.stringify(excerpt.content).length - 2 - space));
    }
    if (!excerpt.content) continue;
    selected.push(excerpt);
    ids.add(key);
    texts.push(normalized);
  }
  return selected;
}
