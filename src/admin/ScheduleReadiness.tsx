import { useState } from 'react';
import { api } from './api.ts';

type Inspection = { status: string; issues: string[] };
type Readiness = { planning: boolean; publishedCareProfiles?: number | null; condition: Inspection; notifications: Inspection; push: Inspection };
const readinessLabel: Record<string,string> = { ready:'Siap', incompatible:'Kontrak belum sesuai', absent:'Tabel belum tersedia' };

export function ScheduleReadiness() {
  const [result,setResult]=useState<Readiness>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function check() {
    setBusy(true);setError('');
    try {setResult(await api('/database/readiness'));}
    catch(issue){setError((issue as Error).message);}
    finally{setBusy(false);}
  }
  return <section className="admin-panel" aria-labelledby="schedule-readiness">
    <h2 id="schedule-readiness">Kesiapan jadwal dan pengingat</h2>
    <button type="button" disabled={busy} onClick={()=>void check()}>{busy?'Memeriksa…':'Periksa kesiapan basis data'}</button>
    {error && <p role="alert" className="admin-error">{error}</p>}
    {result && <div role="status">
      <p>Skema standar perawatan · {result.planning?'Siap':'Tabel belum tersedia'}</p>
      {typeof result.publishedCareProfiles==='number' && <p>{result.publishedCareProfiles===0
        ? 'Belum ada standar perawatan terbit.'
        : `${result.publishedCareProfiles} profil standar perawatan terbit.`}</p>}
      {([['Kondisi dan jadwal',result.condition],['Tabel notifikasi',result.notifications],['Penyimpanan dan dependensi Web Push',result.push]] as const)
        .map(([label,stage])=><details key={label}>
          <summary>{label} · {readinessLabel[stage.status] ?? 'Belum diketahui'}</summary>
          {stage.issues.length ? <ul>{stage.issues.map(issue=><li key={issue}>{issue}</li>)}</ul> : <p>Kontrak tabel sesuai.</p>}
        </details>)}
    </div>}
  </section>;
}
