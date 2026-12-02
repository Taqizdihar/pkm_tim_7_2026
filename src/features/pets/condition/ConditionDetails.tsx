import type {CareOccurrence,PetCareCondition} from '../../../api/careConditionTypes.ts';
import type {Cultivation} from '../../../api/memberTypes.ts';
import {timezoneLabel} from '../../care-planning/rules.tsx';
import {conditionLabels} from './presentation.ts';

const positiveCopy={
  unknown:'Catatan rutinitas yang tersedia masih terbatas. Anda bisa meninjau rencana perawatan di bawah.',
  'up-to-date':'Rutinitas saat ini sudah tercatat.',
  due:'Ada kegiatan yang sudah waktunya dicatat.',
  'needs-care':'Tinjau rutinitas yang belum tercatat.',
  'needs-attention':'Tinjau rutinitas dan laporan pemeriksaan yang masih terbuka.',
};

export function ConditionDetails({pet,condition,items,openOccurrence,onPhoto,stale}:{
  pet:Cultivation;condition:PetCareCondition;items:CareOccurrence[];
  openOccurrence?:(item:CareOccurrence)=>void;onPhoto:()=>void;stale?:boolean;
}) {
  const next=condition.summary.nextActivity;
  const adherence=condition.adherence;
  const hasConcern=condition.reasons.some(reason=>reason.kind==='concern');
  const byId=new Map(items.map(item=>[item.id,item]));
  return <section className="condition-details" aria-label="Kondisi dan catatan perawatan">
    <section className="condition-surface" data-tour="pet-detail.condition-summary">
      <h3>Kondisi saat ini</h3>
      <strong className={`condition-emphasis condition-emphasis--${condition.status}`}>{conditionLabels[condition.status]}</strong>
      <p>{positiveCopy[condition.status]}</p>
      <small>{stale?'Catatan terakhir · Menunggu sambungan':'Berdasarkan jadwal dan catatan perawatan'}</small>
    </section>
    {condition.reasons.length>0&&<section className="condition-surface" data-tour="pet-detail.condition-reasons">
      <h3>Kebutuhan perawatan</h3>
      <ul className="condition-items">{condition.reasons.map((reason,index)=>{
        const item=reason.occurrenceId?byId.get(reason.occurrenceId):undefined;
        return <li key={reason.occurrenceId??`${reason.code}:${index}`}>
          <p>{reason.message}</p>{reason.note&&<p className="pet-help">Catatan Anda · {reason.note}</p>}
          {item&&openOccurrence&&(item.canComplete||item.canResolveConcern)&&
            <button type="button" className="text-button" onClick={()=>openOccurrence(item)}>
              {reason.kind==='concern'?'Tinjau laporan':item.taskKind==='check'?'Catat pemeriksaan':'Catat perawatan'}
            </button>}
        </li>;
      })}</ul>
      {hasConcern&&<button type="button" className="app-button app-button--secondary" onClick={onPhoto}>Tanya Tani</button>}
    </section>}
    {next&&<section className="condition-surface" data-tour="pet-detail.next-care">
      <h3>Perawatan berikutnya</h3><p>{next.time} {timezoneLabel(next.timezone)} · {next.label}</p>
    </section>}
    <details className="condition-surface condition-adherence" data-tour="pet-detail.adherence">
      <summary>Keteraturan perawatan</summary>
      <p>Berdasarkan catatan {adherence.windowDays} hari terakhir.</p>
      {adherence.sampleSize===0?<p>Belum cukup catatan.</p>:<>
        {adherence.overall!==null&&<p><strong>{adherence.overall}%</strong> keseluruhan · {adherence.sampleSize} kegiatan terjadwal</p>}
        <dl>{pet.species.careActions.map(action=>{
          const key=action.slot.replace('action','stat') as 'stat1'|'stat2'|'stat3';
          return <div key={action.associationId}><dt>{action.label}</dt><dd>{adherence[key]==null?'—':`${adherence[key]}%`}</dd></div>;
        })}</dl>
      </>}
    </details>
  </section>;
}
