import type { ConsultationDisplay, ConsultationMetadata } from '../../types/index.ts';
import './answerAttribution.css';

const seconds = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1, minimumFractionDigits: 1 });

function answerStatus(metadata: ConsultationMetadata) {
  if (metadata.refused) return { label: 'Permintaan ditolak layanan AI' };
  switch (metadata.generationMode) {
    case 'aiones_full':
      return { label: 'Aiones — Terkoneksi', detail: 'Full RAG', tone: 'success' };
    case 'hybrid_rag':
      return { label: 'Aiones — Terkoneksi melalui Hybrid RAG', detail: 'Aiones + Gemini', tone: 'success' };
    case 'local_rag':
      return {label:'Jawaban Gemini dengan pengetahuan lokal',detail:'Basis pengetahuan Dewi Sri',tone:'success'};
    case 'local':
      return metadata.fallbackUsed ? { label: 'Panduan lokal — Layanan AI tidak tersedia', tone: 'warning' } : { label: 'Panduan lokal' };
    case 'gemini_only': {
      const attempts = [metadata.fullRag?.status, metadata.retrieval?.status];
      if (attempts.some(status => status === 'failed' || status === 'timeout' || status === 'circuit_open') &&
          metadata.retrieval?.status !== 'no_relevant_results') {
        return { label: 'Aiones — Gagal, respons asli Gemini', tone: 'warning' };
      }
      if (attempts.includes('no_relevant_results')) {
        return { label: 'Aiones — Referensi relevan tidak ditemukan', detail: 'Respons Gemini tanpa referensi Aiones' };
      }
      return { label: 'Respons Gemini' };
    }
    default:
      return undefined;
  }
}

const referenceLabels = {
  provider_reported: 'Dokumen yang dilaporkan Aiones',
  model_referenced_context: 'Dokumen yang dirujuk dalam respons Gemini',
  supplied_context: 'Dokumen yang diberikan ke Gemini sebagai konteks',
};

export function AnswerAttribution({ metadata, display }: { metadata?: ConsultationMetadata; display?: ConsultationDisplay }) {
  const status = display?.status && metadata ? answerStatus(metadata) : undefined;
  const local = metadata?.guidance === 'local' || metadata?.provider === 'local';
  const basicLabel = local ? 'Panduan umum dari aplikasi' : metadata?.imageAnalyzed ? 'Dianalisis menggunakan AI' : undefined;
  const total = metadata?.performance?.totalMs;
  const attribution = metadata?.sourceAttribution;
  const sources = metadata?.sources ?? [];
  const showLatency = display?.latency && typeof total === 'number' && Number.isFinite(total) && total >= 0;
  const showSources = display?.sources && attribution && sources.length > 0;
  if (!status && !basicLabel && !showLatency && !showSources && typeof metadata?.weatherContextUsed !== 'boolean') return null;
  return <footer className="consultation-attribution">
    {status ? <div className="consultation-source-status" data-tone={status.tone}>
      <strong>{status.label}</strong>
      {status.detail && <p>{status.detail}</p>}
    </div> : basicLabel && <span>{basicLabel}</span>}
    {status && metadata?.imageAnalyzed && <p>Dianalisis menggunakan AI</p>}
    {showLatency && <p>Waktu pemrosesan AI {seconds.format(total / 1000)} detik</p>}
    {typeof metadata?.weatherContextUsed === 'boolean' &&
      <p>{metadata.weatherContextUsed ? 'Jawaban memakai konteks prakiraan cuaca kebun.' : 'Jawaban disiapkan tanpa konteks cuaca.'}</p>}
    {showSources && <details className="consultation-sources">
      <summary>Referensi pengetahuan</summary>
      <p>{local ? 'Dokumen yang dipakai untuk panduan lokal' : referenceLabels[attribution]}</p>
      <ul>{sources.map(source => <li key={source}>{source}</li>)}</ul>
    </details>}
  </footer>;
}
