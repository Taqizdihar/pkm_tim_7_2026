import {Check,Clock3} from 'lucide-react';
import type {CareOccurrence} from '../../../api/careConditionTypes.ts';
import {timezoneLabel} from '../../care-planning/rules.tsx';
import {actualTime,occurrenceLabels} from './presentation.ts';

export function OccurrenceList({items,onOpen,compact=false}:{items:CareOccurrence[];onOpen:(item:CareOccurrence)=>void;compact?:boolean}) {
  return <div className="pet-schedule-list occurrence-list">{items.map(item=>{
    const complete=item.state==='completed';
    const concern=item.outcome==='checked-concern'&&!item.concernResolvedAt;
    return <article key={item.id} className="pet-schedule occurrence-row" data-occurrence-status={item.status}>
      <span className="pet-schedule-time"><Clock3 size={18} aria-hidden="true"/>{item.time}<small>{timezoneLabel(item.timezone)}</small></span>
      <div className="pet-schedule-copy">
        <h3>{item.label} · {item.nickname}</h3>
        {!item.isToday&&<p><time dateTime={item.localDate}>{item.localDate.split('-').reverse().join('/')}</time></p>}
        <p className="occurrence-state">{complete&&<Check size={15} aria-hidden="true"/>}{occurrenceLabels[item.status]}
          {complete&&item.performedAt&&` · ${actualTime(item.performedAt,item.timezone)}`}</p>
        {concern&&<p>Perlu perhatian · dilaporkan anggota</p>}
        {!compact&&!complete&&item.instructions&&<p>{item.instructions}</p>}
      </div>
      {(item.canComplete||concern)&&<div className="pet-schedule-actions">
        <button type="button" data-tour="schedule.occurrence-complete" data-occurrence-id={item.id} className="app-button app-button--secondary"
          onClick={()=>onOpen(item)}>{concern?'Tinjau laporan':item.taskKind==='check'?'Catat pemeriksaan':'Catat perawatan'}</button>
      </div>}
    </article>;
  })}</div>;
}
