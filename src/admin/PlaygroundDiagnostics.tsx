import { AnswerAttribution } from '../components/consultation/AnswerAttribution.tsx';
import type { ConsultationDisplay, ConsultationMetadata } from '../types/index.ts';

type Attempt = { status?: string; reason?: string };
export interface TestAnswer {
  state: string;
  text?: string;
  generationMode?: ConsultationMetadata['generationMode'];
  imageAnalyzed?: boolean;
  guidance?: 'local';
  refused?: boolean;
  model?: string;
  generationProvider?: string;
  correlationId?: string;
  fallbackReason?: string;
  fullRag?: Attempt;
  gemini?: Attempt;
  local?: Attempt;
  retrieval?: Attempt & { chunksRetrieved?: number; chunksSelected?: number; chunksUsed?: number; cacheHit?: boolean; latencyMs?: number; serverRetrievalMs?: number };
  localRetrieval?: Attempt & {provider?: string; explanation?: string; corpusVersion?: string; documentCount?: number;
    chunkCount?: number; chunksRetrieved?: number; chunksSelected?: number; chunksUsed?: number; latencyMs?: number};
  performance?: { fullRagAttemptMs?: number; retrievalMs?: number; contextSelectionMs?: number; geminiGenerationMs?: number;
    localFallbackMs?: number; localRetrievalMs?: number; localContextMs?: number; totalMs: number };
  requestMs?: number;
  references?: { documentName: string; score?: number; page?: number; section?: string; attribution: string }[];
  localReferences?: {documentName:string;section?:string;score?:number;excerpt:string;attribution:string;chunkId?:string}[];
}

const statusLabels: Record<string, string> = {
  success:'Berhasil', failed:'Gagal', not_attempted:'Dilewati', not_used:'Ditemukan, belum dipakai', disabled:'Dinonaktifkan',
  timeout:'Waktu tunggu habis', circuit_open:'Sirkuit sedang terbuka', safety_refusal:'Permintaan ditolak layanan',
  no_relevant_results:'Referensi relevan tidak ditemukan', not_configured:'Belum dikonfigurasi',
  upstream_error:'Gangguan layanan penyedia', rate_limited:'Kuota sedang dibatasi', quota_exhausted:'Kuota habis',
  invalid_response:'Respons belum valid', unauthorized:'Kredensial ditolak', forbidden:'Akses ditolak',
  busy:'Kapasitas uji sedang terpakai', unsupported_modality:'Jenis masukan tidak didukung',
  unavailable:'Layanan belum tersedia', network:'Koneksi bermasalah', invalid_credentials:'Kredensial Gemini ditolak',
  invalid_model:'Model tidak tersedia', primary_unavailable:'Kredensial utama belum tersedia',
};
export const testStateLabel = (state?: string) => state ? statusLabels[state] ?? 'Uji belum berhasil' : 'Dilewati';
const attributionLabels: Record<string, string> = {
  cited:'Dirujuk oleh Gemini', supplied:'Disertakan sebagai konteks', selected:'Terpilih dalam pencarian', provider_reported:'Dilaporkan Aiones',
};
const milliseconds = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const score = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 4 });
const ms = (value?: number) => value === undefined ? '—' : `${milliseconds.format(value)} ms`;
export const relevanceLabels: Record<string,string> = {
  photo_without_species:'Jenis pada foto belum diketahui',outside_knowledge_scope:'Pertanyaan di luar cakupan',
  no_agricultural_signal:'Topik atau tindakan belum jelas',code_or_version_unavailable:'Kode atau versi belum ditemukan',
  no_matching_section:'Tidak ada bagian yang cocok',context_budget:'Cuplikan melebihi batas konteks',
  comparison_coverage:'Konteks belum mencakup semua jenis',document_code_match:'Kode dokumen cocok',
  virtual_status_match:'Bagian indikator Pet cocok',species_and_terms_match:'Jenis dan istilah budidaya cocok',
  retrieval_deadline:'Batas waktu pencarian tercapai',unavailable:'Indeks belum tersedia',
  disabled:'Pengetahuan lokal dinonaktifkan',timeout:'Waktu pencarian habis',
};

export function PlaygroundDiagnostics({ answer, display }: { answer: TestAnswer; display: ConsultationDisplay }) {
  const attempts = [
    ['Aiones Full RAG', answer.fullRag], ['Pencarian Aiones', answer.retrieval],
    ['Pencarian pengetahuan lokal', answer.localRetrieval], ['Gemini', answer.gemini], ['Panduan lokal', answer.local],
  ] as const;
  const timing = [
    ['Percobaan Full RAG', answer.performance?.fullRagAttemptMs], ['Pencarian dari backend', answer.performance?.retrievalMs],
    ['Pemrosesan di Aiones', answer.retrieval?.serverRetrievalMs], ['Seleksi konteks', answer.performance?.contextSelectionMs],
    ['Pencarian lokal',answer.performance?.localRetrievalMs],['Penyusunan konteks lokal',answer.performance?.localContextMs],
    ['Generasi Gemini', answer.performance?.geminiGenerationMs], ['Panduan lokal', answer.performance?.localFallbackMs],
    ['Total pemrosesan AI', answer.performance?.totalMs], ['Total permintaan backend', answer.requestMs],
  ] as const;
  return <div className="playground-diagnostics">
    <AnswerAttribution display={{status:display.status,latency:false,sources:false}} metadata={{
      generationMode:answer.generationMode, guidance:answer.guidance, imageAnalyzed:Boolean(answer.imageAnalyzed),
      refused:answer.refused, fallbackUsed:Boolean(answer.fallbackReason),
      fullRag:answer.fullRag?.status ? {status:answer.fullRag.status} : undefined,
      retrieval:answer.retrieval?.status ? {status:answer.retrieval.status} : undefined,
    }}/>
    {display.status && <details>
      <summary>Jalur pemrosesan</summary>
      <dl>{attempts.map(([name, attempt])=><div key={name}><dt>{name}</dt>
        <dd>{testStateLabel(attempt?.reason ?? attempt?.status)}</dd></div>)}
        {answer.retrieval?.chunksRetrieved !== undefined && <div><dt>Potongan ditemukan / terpilih / dipakai</dt>
          <dd>{answer.retrieval.chunksRetrieved} / {answer.retrieval.chunksSelected} / {answer.retrieval.chunksUsed}</dd></div>}
        {answer.model && <div><dt>Model</dt><dd>{answer.model}</dd></div>}
        {answer.generationProvider && <div><dt>Pembuat jawaban</dt><dd>{{gemini:'Gemini',rag:'Aiones',local:'Panduan lokal'}[answer.generationProvider] ?? answer.generationProvider}</dd></div>}
        {answer.fallbackReason && <div><dt>Alasan beralih jalur</dt><dd>{testStateLabel(answer.fallbackReason)}</dd></div>}
        {answer.correlationId && <div><dt>ID permintaan</dt><dd>{answer.correlationId}</dd></div>}
        {answer.localRetrieval?.corpusVersion && <div><dt>Versi indeks lokal</dt><dd>{answer.localRetrieval.corpusVersion}</dd></div>}
        {answer.localRetrieval?.documentCount !== undefined && <div><dt>Dokumen dan potongan lokal</dt>
          <dd>{answer.localRetrieval.documentCount} dokumen · {answer.localRetrieval.chunkCount} potongan</dd></div>}
        {answer.localRetrieval?.chunksSelected !== undefined && <div><dt>Potongan lokal ditemukan / terpilih / dipakai</dt>
          <dd>{answer.localRetrieval.chunksRetrieved} / {answer.localRetrieval.chunksSelected} / {answer.localRetrieval.chunksUsed}</dd></div>}
        {answer.localRetrieval?.explanation && <div><dt>Relevansi cuplikan</dt>
          <dd>{relevanceLabels[answer.localRetrieval.explanation] ?? answer.localRetrieval.explanation}</dd></div>}
      </dl>
    </details>}
    {display.latency && <details>
      <summary>Rincian waktu</summary>
      <dl>{timing.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{ms(value)}</dd></div>)}
        {answer.retrieval?.latencyMs !== undefined && <div><dt>Cache pencarian</dt><dd>{answer.retrieval.cacheHit?'Hit':'Miss'}</dd></div>}
      </dl>
    </details>}
    {display.sources && Boolean(answer.references?.length) && <details>
      <summary>Referensi pengetahuan</summary>
      <ul>{answer.references?.map((reference,index)=><li key={index}><strong>{reference.documentName}</strong>
        <span>{[attributionLabels[reference.attribution],reference.page !== undefined ? `Halaman ${reference.page}` : undefined,
          reference.section,reference.score !== undefined ? `Skor ${score.format(reference.score)}` : undefined].filter(Boolean).join(' · ')}</span>
      </li>)}</ul>
    </details>}
    {display.sources && !!answer.localReferences?.length && <details>
      <summary>Cuplikan pengetahuan lokal</summary>
      <ul>{answer.localReferences.map((reference,i)=><li key={reference.chunkId??i}>
        <strong>{reference.documentName}</strong>
        <span>{reference.section} · {attributionLabels[reference.attribution]}</span>
        <p className="playground-excerpt">{reference.excerpt}</p>
      </li>)}</ul>
    </details>}
  </div>;
}
