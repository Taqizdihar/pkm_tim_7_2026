import { createHash } from 'node:crypto';
import type { ConsultationRequest, KnowledgeExcerpt } from '../types.js';
import { analyze, farmTerms, generic, namedSpecies, normalized, tokens, unrelated, unsupportedSubject } from './language.js';
import { chunkDocuments } from './corpus.js';
import type { Chunk, Document, RankedChunk, SearchResult } from './types.js';

export interface SearchLimits { topK: number; maxExcerpts: number; maxChars: number; timeoutMs: number }
const identifier = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const versionKey = (version: string) => version.toLowerCase().replace(/(?:\.0)+$/, '');
const topicalPriority = {audited:2.5,tutorial:0,cms:1};

function frequency(words: string[]) {
  const result = new Map<string, number>();
  for (const word of words) result.set(word,(result.get(word) ?? 0)+1);
  return result;
}

function passage(chunk: Chunk) {
  return chunk.content.replace(/\[([A-Za-z0-9][\w.-]{1,79})\]/g, (marker, id) =>
    chunk.references.some(ref => ref.id === id) ? '' : marker)
    .replace(/^(?:Spesies|Kategori):.*\n/gm,'').replace(/[ \t]+\n/g,'\n').trim();
}

export function assembleContext(candidates: RankedChunk[], query: SearchResult['query'], limits: SearchLimits) {
  const selected: RankedChunk[] = [], excerpts: KnowledgeExcerpt[] = [];
  const represented = new Set<string>();
  const choose = query.comparison ? query.species.flatMap(slug =>
    candidates.find(item => (item.chunk.section.species ?? item.chunk.document.species).length === 1 &&
      (item.chunk.section.species ?? item.chunk.document.species).includes(slug)) ?? []) : [];
  const seen = new Set<string>();
  for (const candidate of [...choose,...candidates]) {
    if (selected.length >= limits.maxExcerpts) break;
    const {chunk} = candidate;
    if (seen.has(chunk.id)) continue;
    seen.add(chunk.id);
    const full = passage(chunk);
    const text = normalized(full);
    if ([...represented].some(other => other.includes(text) || text.includes(other))) continue;
    const document = chunk.document;
    const heading = `Dokumen ${document.id}, versi ${document.version} · ${chunk.section.title}\nCakupan: ${document.scope}\nStatus: ${document.review}`;
    const content = `${heading}\n\n${full}`;
    const excerpt = {id:`R${selected.length+1}`,sourceId:chunk.id,documentName:`${document.id} · ${document.title}`.slice(0,200),content};
    if (JSON.stringify([...excerpts,excerpt]).length > limits.maxChars) continue;
    represented.add(text);
    selected.push(candidate);
    excerpts.push(excerpt);
  }
  return {selected,excerpts};
}

export function createKnowledgeIndex(documents: Document[]) {
  const start = performance.now();
  const chunks = chunkDocuments(documents);
  const vocabulary = new Map<string,number>();
  const entries = chunks.map(chunk => {
    const words = tokens(chunk.content);
    const counts = frequency(words);
    const heading = new Set(tokens(chunk.section.title));
    const title = new Set(tokens(chunk.document.title));
    for (const term of counts.keys()) vocabulary.set(term,(vocabulary.get(term) ?? 0)+1);
    return {chunk,counts,heading,title,length:words.length};
  });
  const average = entries.reduce((sum,entry)=>sum+entry.length,0)/Math.max(1,entries.length) || 1;
  const fingerprint = createHash('sha256').update(JSON.stringify(documents)).digest('hex').slice(0,16);
  const memoryBytes = Buffer.byteLength(JSON.stringify(documents)) +
    entries.reduce((bytes,entry)=>bytes+Buffer.byteLength(entry.chunk.content)+entry.counts.size*48+
      (entry.heading.size+entry.title.size)*24+160,0)+vocabulary.size*48;
  const stats = {fingerprint, chunkCount:chunks.length, documentCount:documents.length, memoryBytes,
    indexMs:performance.now()-start,
    documents:documents.map(({id,parentId,title,version,type,species,scope,review,references}) =>
      ({id,parentId,title,version,type,species,scope,review,references:references.length,chunkCount:chunks.filter(chunk=>chunk.document.id===id).length})),
  };

  function search(request: ConsultationRequest, limits: SearchLimits, corpusVersion: string): SearchResult {
    const started = performance.now(), query = analyze(request);
    const result = (state: SearchResult['state'], explanation: string, candidates: RankedChunk[] = [], selected: RankedChunk[] = [],
      excerpts: KnowledgeExcerpt[] = [], contextMs = 0): SearchResult => ({
      state,explanation,query,candidates,selected,excerpts,corpusVersion,contextMs,
      durationMs:performance.now()-started,documentCount:documents.length,chunkCount:chunks.length,
    });
    if (request.imageOnly && !query.species.length) return result('insufficient','photo_without_species');
    if (unrelated(request.question)) return result('insufficient','outside_knowledge_scope');
    if (!query.documentCode && unsupportedSubject(request.question) && !namedSpecies(request.question).length) {
      return result('insufficient','no_matching_section');
    }
    const useful = query.terms.filter(term => !generic.has(term) && farmTerms.has(term));
    const genericIntent = query.species.length > 0 && query.terms.some(term=>generic.has(term) || term === 'rawat');
    const virtual = query.terms.includes('terawat') || query.terms.includes('virtual') || /\bstatus\s+pet\b/i.test(request.question);
    const isSymptom = query.terms.some(term=>['sakit','gejala','keriting','layu','bercak','lesu','kuning','mati','luka','busuk','rusak','penyebab'].includes(term)) ||
      request.imageOnly;
    const symptomTerms=useful.filter(term=>['keriting','layu','bercak','lesu','kuning','mati','luka','busuk','rusak','lubang'].includes(term));
    if (!query.documentCode && !virtual && !useful.length && !genericIntent && !(request.image && query.species.length)) {
      return result('insufficient','no_agricultural_signal');
    }
    const waterQuality = /\b(?:kualitas|mutu|kondisi) air\b/.test(normalized(request.question));
    const developingFruit = query.terms.includes('buah') && query.terms.includes('rawat') &&
      !query.terms.some(term=>['matang','panen','busuk'].includes(term));
    const genericSymptom = isSymptom && !useful.length && !request.image;
    const implied = waterQuality ? ['oksigen','amonia','nitrit','aerasi'] : useful.length ? [] : isSymptom
      ? ['gejala','penyebab','periksa'] : genericIntent ? ['rawat','budidaya'] : [];
    const scored: RankedChunk[] = [];
    const original = new Set(query.terms);
    for (const entry of entries) {
      if (performance.now()-started >= limits.timeoutMs) return result('timeout','retrieval_deadline');
      const {chunk,counts,heading,title,length} = entry;
      const doc = chunk.document;
      const species = chunk.section.species ?? doc.species;
      if (query.documentCode && ![doc.id,doc.parentId].includes(query.documentCode)) continue;
      if (query.version && versionKey(query.version) !== versionKey(doc.version)) continue;
      if (virtual && doc.id !== 'KB-G05') continue;
      if (!virtual && doc.id === 'KB-G05' && !query.documentCode &&
        !query.terms.some(term=>['pet','jadwal','pengingat','catat'].includes(term))) continue;
      if (query.species.length && !species.some(slug=>query.species.includes(slug))) continue;
      const how = chunk.section.method;
      if (query.method && how && query.method !== how &&
        !(new Set([query.method,how]).size <= 2 && ['tanah','wadah'].includes(query.method) && ['tanah','wadah'].includes(how))) continue;
      const narrow = species.length === 1 && query.species.includes(species[0]);
      const fromSpeciesSpecificDocument = doc.species.length === 1 && narrow;
      const matched = [...new Set([...query.terms,...implied])].filter(term => counts.has(term) || heading.has(term) || title.has(term));
      const anchor = useful.filter(term => heading.has(term) || counts.has(term));
      const headAnchor = anchor.filter(term=>heading.has(term));
      if (!query.documentCode && !virtual) {
        if (!query.species.length && doc.species.length===1) continue;
        if (useful.length && !anchor.length) continue;
        if (!useful.length && !narrow) continue;
        if (!narrow && !headAnchor.length && anchor.length < 2) continue;
        if (!query.species.length && useful.length > 1 && anchor.length < 2 && !headAnchor.length) continue;
      }
      let score = 0;
      for (const term of matched) {
        const count = counts.get(term) ?? 0;
        const frequency = vocabulary.get(term) ?? 0;
        const idf = Math.log(1 + (entries.length-frequency+.5)/(frequency+.5));
        const tf = count*2.2/(count+1.2*(.25+.75*length/average));
        const broad = generic.has(term) || !original.has(term) ? .42 : 1;
        score += broad * (idf * tf + (heading.has(term) ? 2.6 : 0) + (title.has(term) ? .5 : 0));
      }
      score += (narrow ? 5 : 0) + (fromSpeciesSpecificDocument ? 1.5 : 0) + topicalPriority[doc.type] +
        (query.method && how === query.method ? 4 : 0) + (query.documentCode && doc.id === query.documentCode ? 8 : 0);
      if (isSymptom && /(?:gejala|penanganan awal|observasi visual)/i.test(doc.title)) score += 2.75;
      if (symptomTerms.some(term=>heading.has(term))) score += 5;
      if (!isSymptom && /(?:budidaya dan perawatan)/i.test(doc.title)) score += 1;
      if (waterQuality && ['oksigen','amonia','nitrit','kualitas'].some(term=>heading.has(term))) score += 6;
      if (developingFruit && (heading.has('panen') || heading.has('matang'))) score -= 7;
      if (genericSymptom && /herpesvirus|koi|parasit|bintik putih/i.test(chunk.section.title)) score -= 10;
      if (genericSymptom && /gejala|pembanding|penyebab|pencegahan|riwayat|eskalasi|mutu air/i.test(chunk.section.title)) score += 3;
      if (!query.documentCode && /dokumentasi|foto|eskalasi/i.test(chunk.section.title) && !original.has('foto')) score -= 2;
      if (virtual && /status virtual/i.test(chunk.section.title)) score += 7;
      if (query.documentCode && !useful.length && doc.sections[0] === chunk.section) score += 3;
      scored.push({chunk,score:Number(score.toFixed(3)),matched});
    }
    scored.sort((a,b)=>b.score-a.score||identifier(a.chunk.id).localeCompare(identifier(b.chunk.id)));
    const preferred = query.comparison ? query.species.flatMap(slug =>
      scored.find(item => (item.chunk.section.species ?? item.chunk.document.species).length === 1 &&
        (item.chunk.section.species ?? item.chunk.document.species).includes(slug)) ?? []) : [];
    const candidates = [...new Set([...preferred,...scored])].slice(0,limits.topK);
    if (!candidates.length) return result('insufficient',query.documentCode?'code_or_version_unavailable':'no_matching_section');
    const contextStart = performance.now();
    const {selected,excerpts} = assembleContext(candidates,query,limits);
    if (!selected.length) return result('insufficient','context_budget',candidates);
    if (query.comparison && query.species.some(slug => !selected.some(item => (item.chunk.section.species ??
        item.chunk.document.species).includes(slug)))) return result('insufficient','comparison_coverage',candidates);
    return result('relevant',query.documentCode?'document_code_match':virtual?'virtual_status_match':'species_and_terms_match',
      candidates,selected,excerpts,performance.now()-contextStart);
  }
  return {search,stats};
}

export function deterministicAnswer(request: ConsultationRequest, result: SearchResult) {
  if (result.state !== 'relevant' || !result.selected.length) return undefined;
  const candidates = result.query.comparison ? result.query.species.flatMap(slug =>
    result.selected.find(item => (item.chunk.section.species ?? item.chunk.document.species).includes(slug)) ?? []) :
    result.selected.slice(0,1);
  const used: RankedChunk[] = [];
  const sections: string[] = [];
  for (const item of new Set(candidates)) {
    const {chunk} = item;
    if (chunk.document.type==='cms' && !chunk.references.length && /\b(?:dosis|obat|pestisida|antibiotik|probiotik)\b/i.test(chunk.content)) continue;
    const paragraphs = passage(chunk).split(/\n{2,}/).filter(text=>text.length > 28 && text.length <= 1250);
    const ranked = paragraphs.map((text,index)=>{
      const words=new Set(tokens(text));
      return {text,index,score:item.matched.filter(term=>!generic.has(term)&&words.has(term)).length};
    }).sort((a,b)=>b.score-a.score||a.index-b.index);
    const text = ranked[0]?.text.replace(/^\*\*([^*]+)\*\*\s*/, '$1 ').replace(/\*([^*]+)\*/g,'$1');
    if (!text) continue;
    const header = result.query.documentCode
      ? `${chunk.document.id} · versi ${chunk.document.version}. ${chunk.document.review}`
      : chunk.section.title;
    sections.push(`${header}\n\n${text}`);
    used.push(item);
  }
  if (!sections.length) return undefined;
  const urgent = /\b(?:mati mendadak|kematian|megap megap|sulit bernapas|berdarah|keracunan|paparan kimia)\b/.test(normalized(request.question));
  const followup = urgent ? 'Segera hubungi petugas perikanan, dokter hewan, atau penyuluh sesuai jenis budidaya.' :
    !result.query.documentCode && (request.image || result.query.intent==='cause' ||
      /\b(?:sakit|gejala)\b/i.test(request.question)) ? 'Sejak kapan perubahan terlihat, dan berapa tanaman atau hewan yang terdampak?' : '';
  return {
    text:[request.image ? 'Untuk sementara, foto belum dapat dianalisis. Berdasarkan keterangan yang tersedia:' : 'Untuk sementara, berikut panduan budidaya yang tersedia.',
      ...sections,followup].filter(Boolean).join('\n\n'),
    used,
  };
}
