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
  fallbackReason?: string;
  fullRag?: Attempt;
  gemini?: Attempt;
  local?: Attempt;
  retrieval?: Attempt & { chunksRetrieved?: number; chunksSelected?: number; chunksUsed?: number; cacheHit?: boolean; latencyMs?: number; serverRetrievalMs?: number };
  performance?: { fullRagAttemptMs?: number; retrievalMs?: number; contextSelectionMs?: number; geminiGenerationMs?: number; localFallbackMs?: number; totalMs: number };
  requestMs?: number;
  references?: { documentName: string; score?: number; page?: number; section?: string; attribution: string }[];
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

export function PlaygroundDiagnostics({ answer, display }: { answer: TestAnswer; display: ConsultationDisplay }) {
  const attempts = [
    ['Aiones Full RAG', answer.fullRag], ['Pencarian Aiones', answer.retrieval],
    ['Gemini', answer.gemini], ['Panduan lokal', answer.local],
  ] as const;
  const timing = [
    ['Percobaan Full RAG', answer.performance?.fullRagAttemptMs], ['Pencarian dari backend', answer.performance?.retrievalMs],
    ['Pemrosesan di Aiones', answer.retrieval?.serverRetrievalMs], ['Seleksi konteks', answer.performance?.contextSelectionMs],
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
  </div>;
}
