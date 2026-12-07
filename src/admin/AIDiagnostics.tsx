import { AdminLink } from './AdminLink.tsx';
import { useEffect, useState } from 'react';
import { api } from './api.ts';

const labels: Record<string, string> = {
  not_configured: 'Belum dikonfigurasi', not_tested: 'Belum diuji', verified: 'Berhasil diuji',
  configuration_error: 'Kesalahan konfigurasi', invalid_credentials: 'Kunci atau izin tidak sesuai',
  unauthorized: 'Kredensial ditolak', forbidden: 'Akses ditolak', invalid_model: 'Model tidak tersedia',
  rate_limited: 'Akses dibatasi kuota', quota_exhausted: 'Kuota habis', unavailable: 'Gangguan sementara',
  upstream_error: 'Gangguan layanan penyedia', network: 'Koneksi bermasalah', timeout: 'Waktu tunggu habis',
  busy: 'Layanan sedang sibuk', disabled: 'Dinonaktifkan', invalid_response: 'Jawaban belum valid',
  safety_refusal: 'Permintaan ditolak layanan', ready: 'Tersedia untuk diuji', no_relevant_results: 'Rujukan relevan tidak ditemukan',
  circuit_open: 'Panggilan ditunda', open: 'Panggilan ditunda', closed: 'Panggilan diizinkan',
  half_open: 'Menunggu hasil satu percobaan',
  full_first: 'Full RAG lebih dulu', hybrid_first: 'Hybrid RAG lebih dulu', local_first:'Local RAG lebih dulu',
  gemini_only: 'Gemini', local: 'Panduan lokal',
};
const checks = [
  { target: 'full', name: 'Aiones Full RAG', action: 'Uji Full RAG' },
  { target: 'retrieval', name: 'Pencarian Knowledge Base', action: 'Uji Retrieval Aiones' },
  { target: 'hybrid', name: 'Hybrid RAG', action: 'Uji Hybrid RAG' },
  { target: 'gemini', name: 'Gemini', action: 'Uji Gemini' },
] as const;
type Target = typeof checks[number]['target'];
type TestResult = { state: string; latencyMs: number; at: string; chunksSelected?: number; serverRetrievalMs?: number };
type AionesStage = { lastSuccess?: string; circuit: { state: string; retryAt?: string } };
interface Status {
  enabled: boolean;
  externalMode: string;
  effectiveMode: string;
  localFallback: boolean;
  gemini: { configured: boolean; state: string; model: string; keys: { slot: string; state: string }[]; lastSuccess?: { at: string } | null; circuit?: AionesStage['circuit'] };
  rag: {
    configured: boolean; enabled: boolean; mode: string; knowledgeBaseId: string;
    full?: AionesStage; retrieval?: AionesStage;
    hybrid?: { lastSuccess?: string };
    cache?: { enabled: boolean; entries: number; hits: number; misses: number; evictions: number; maxEntries: number; ttlSeconds: number };
  };
  lastTests: Partial<Record<Target, TestResult>>;
}
const date = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'medium', timeZone: 'Asia/Jakarta' });
const label = (value: string) => labels[value] ?? 'Belum diketahui';
const stamp = (value: string) => date.format(new Date(value));
const getStatus = async (): Promise<Status> => {
  const value = await api('/ai/status');
  if (!value?.gemini || !value.rag) throw new Error('Status AI belum tersedia.');
  return value;
};

export function AIDiagnostics() {
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<Target>();
  useEffect(() => {
    let active = true;
    void getStatus().then(value => { if (active) setStatus(value); })
      .catch((issue: Error) => { if (active) setError(issue.message); });
    return () => { active = false; };
  }, []);

  async function runCheck(target: Target) {
    if (busy) return;
    setBusy(target);
    setError('');
    try {
      const result: TestResult = await api('/ai/test', 'POST', { target });
      setStatus(current => current ? { ...current, lastTests: { ...current.lastTests, [target]: result } } : current);
      setStatus(await getStatus());
    } catch (issue) { setError((issue as Error).message); }
    finally { setBusy(undefined); }
  }

  const enabled = status?.enabled && status.externalMode === 'demo';
  const ragEnabled = enabled && status.rag.enabled && status.rag.mode !== 'gemini_only';
  return <section className="admin-panel admin-ai" aria-labelledby="admin-ai-title">
    <h2 id="admin-ai-title">Integrasi AI &amp; RAG</h2>
    <p>Uji koneksi mengirim pertanyaan contoh dan memakai kuota penyedia.</p>
    <AdminLink href="/admin/ai-playground">Buka Uji Tanya Tani</AdminLink>
    {error && <p className="admin-error" role="alert">{error}</p>}
    {!status && !error && <p role="status">Memuat konfigurasi AI...</p>}
    {status && <>
      <dl>
        <div><dt>Mode pemrosesan anggota</dt><dd>{label(status.effectiveMode)}</dd></div>
        <div><dt>Konfigurasi Aiones</dt><dd>{status.rag.configured ? 'Dikonfigurasi' : 'Belum dikonfigurasi'} · {status.rag.enabled ? 'RAG aktif' : 'RAG nonaktif'}</dd></div>
        <div><dt>Mode RAG</dt><dd>{label(status.rag.mode)}</dd></div>
        <div><dt>Basis pengetahuan</dt><dd>{status.rag.knowledgeBaseId}</dd></div>
        <div><dt>Panduan lokal</dt><dd>{status.localFallback ? 'Tersedia' : 'Dinonaktifkan'}</dd></div>
        <div><dt>Gemini</dt><dd>{status.gemini.model} · {label(status.gemini.state)}</dd></div>
        <div><dt>Kredensial Gemini</dt><dd>{status.gemini.keys.map(key =>
          `${key.slot === 'primary' ? 'Utama' : 'Cadangan'}: ${label(key.state)}`).join(' · ') || 'Belum diisi'}</dd></div>
        {status.rag.cache && <div><dt>Cache pencarian</dt><dd>{status.rag.cache.enabled
          ? `${status.rag.cache.entries}/${status.rag.cache.maxEntries} entri · ${status.rag.cache.ttlSeconds} detik · ${status.rag.cache.hits} hit · ${status.rag.cache.misses} miss · ${status.rag.cache.evictions} entri tergeser`
          : 'Dinonaktifkan'}</dd></div>}
      </dl>
      <div className="admin-ai-checks">
        {checks.map(({ target, name, action }) => {
          const result = status.lastTests?.[target];
          const stage = target === 'full' || target === 'retrieval' ? status.rag[target] : undefined;
          const circuit = target === 'gemini' ? status.gemini.circuit : stage?.circuit;
          const lastSuccess = stage?.lastSuccess ?? (target === 'gemini' ? status.gemini.lastSuccess?.at :
            target === 'hybrid' ? status.rag.hybrid?.lastSuccess : undefined);
          const canTest = target === 'gemini' ? enabled && status.gemini.configured :
            ragEnabled && status.rag.configured && (target !== 'hybrid' || status.gemini.configured);
          const current = !enabled || (target !== 'gemini' && !ragEnabled) ? 'disabled' : canTest ? 'not_tested' : 'not_configured';
          return <section className="admin-ai-check" key={target}>
            <h3>{name}</h3>
            <p role="status">{result ? `Uji terakhir ${label(result.state).toLowerCase()} · ${result.latencyMs} ms · ${stamp(result.at)}` : label(current)}</p>
            {circuit && <p>Pemutus sirkuit · {label(circuit.state)}{circuit.retryAt && ` hingga ${stamp(circuit.retryAt)}`}</p>}
            {lastSuccess && <p>Koneksi berhasil pada {stamp(lastSuccess)}</p>}
            {result?.serverRetrievalMs !== undefined && <p>Pemrosesan di Aiones {Math.round(result.serverRetrievalMs)} ms</p>}
            <button type="button" disabled={Boolean(busy) || !canTest}
              onClick={() => void runCheck(target)}>{busy === target ? 'Sedang menguji…' : action}</button>
          </section>;
        })}
      </div>
      <p>Hasil uji tersimpan sampai backend dimulai ulang. Uji di sini menggunakan pertanyaan teks.</p>
    </>}
  </section>;
}
