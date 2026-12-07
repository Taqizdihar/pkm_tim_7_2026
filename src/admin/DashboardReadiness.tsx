import { AdminLink } from './AdminLink.tsx';
import {findCultivationTutorial} from '../../backend/src/content/cultivation.ts';
import {getPetAnimationPackage} from '../features/pets/animation/registry.ts';

export interface DashboardReadinessData {
  activeMembers: number | null;
  publishedSpecies: {slug: string; normal: string | null}[] | null;
  knowledge: {state: 'ready' | 'disabled' | 'degraded'; documents: number} | null;
  database: 'ready' | 'schema-not-ready' | 'unavailable';
  ai: {enabled: boolean; mode?: string; localFallback: boolean; external: boolean; ragConfigured: boolean; geminiConfigured: boolean};
  push: 'disabled' | 'invalid-config' | 'configured' | 'schema-not-ready' | 'worker-check' | 'unavailable';
}

const number = new Intl.NumberFormat('id-ID');
const status = {
  ready: 'Siap', disabled: 'Tidak aktif', degraded: 'Perlu pemeriksaan',
  'invalid-config': 'Konfigurasi belum lengkap', configured: 'Worker terpantau',
  'schema-not-ready': 'Skema belum sesuai', 'worker-check': 'Periksa worker', unavailable: 'Belum dapat diperiksa',
};
const modes: Record<string, string> = {
  full_first: 'Full RAG lebih dulu', hybrid_first: 'Hybrid RAG lebih dulu',
  local_first: 'Local RAG lebih dulu', gemini_only: 'Gemini', local: 'Panduan lokal',
};

export function DashboardReadiness({data}: {data: DashboardReadinessData}) {
  const {activeMembers, publishedSpecies, knowledge, database, ai, push} = data;
  const animations = publishedSpecies?.filter(item =>
    getPetAnimationPackage({slug: item.slug, images: {normal: item.normal ?? ''}})).length;
  const tutorials = publishedSpecies?.filter(item => findCultivationTutorial(item.slug)).length;
  const aiStatus = !ai.enabled ? status.disabled : !ai.external ? ai.localFallback ? 'Panduan lokal' : status.disabled
    : ai.ragConfigured || ai.geminiConfigured ? 'Layanan eksternal dikonfigurasi' : 'Layanan eksternal belum dikonfigurasi';
  return <section className="admin-panel admin-readiness" aria-labelledby="app-readiness-heading">
    <h2 id="app-readiness-heading">Kesiapan aplikasi</h2>
    <dl>
      <div><dt><AdminLink href="/admin/members">Anggota KWT aktif</AdminLink></dt><dd>{activeMembers === null ? status.unavailable : number.format(activeMembers)}</dd></div>
      <div><dt><AdminLink href="/admin/pets">Jenis tampil di aplikasi</AdminLink></dt><dd>{publishedSpecies ? number.format(publishedSpecies.length) : status.unavailable}</dd></div>
      <div><dt><AdminLink href="/admin/pet-animation-preview">Animasi Pet</AdminLink></dt><dd>{publishedSpecies && animations !== undefined ? `${animations} dari ${publishedSpecies.length} jenis tampil` : status.unavailable}</dd></div>
      <div><dt><AdminLink href="/admin/guides/tutorials">Tutorial Budidaya animasi</AdminLink></dt><dd>{tutorials === undefined ? status.unavailable : `${tutorials} jenis tampil`}</dd></div>
      <div><dt><AdminLink href="/admin/ai-playground#playground-knowledge">Pengetahuan lokal</AdminLink></dt><dd>{knowledge ? status[knowledge.state] : status.unavailable}{knowledge && knowledge.state !== 'disabled' && <small>{number.format(knowledge.documents)} dokumen</small>}</dd></div>
      <div><dt><AdminLink href="/admin/ai-playground">Konfigurasi Tanya Tani</AdminLink></dt><dd><span>{aiStatus}</span>{ai.enabled && ai.mode && modes[ai.mode] && <small>{modes[ai.mode]}</small>}</dd></div>
      <div><dt><AdminLink href="/admin/settings#schedule-readiness">Skema perawatan dan pengingat</AdminLink></dt><dd>{status[database]}</dd></div>
      <div><dt><AdminLink href="/admin/settings#schedule-readiness">Notifikasi perangkat</AdminLink></dt><dd>{status[push]}</dd></div>
    </dl>
  </section>;
}
