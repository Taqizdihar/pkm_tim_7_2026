import {Check,Clock3} from 'lucide-react';
import type {CareOccurrence} from '../../../api/careConditionTypes.ts';
import type {Cultivation} from '../../../api/memberTypes.ts';
import {timezoneLabel} from '../../care-planning/rules.tsx';
import {actualTime,occurrenceLabels} from './presentation.ts';
import {timelineGroups} from '../agenda/calendar.ts';
import {PetVisual} from '../PetVisual.tsx';

export function OccurrenceList({items,pets,onOpen,compact=false,timeline=false}:{items:CareOccurrence[];pets:Cultivation[];onOpen:(item:CareOccurrence)=>void;compact?:boolean;timeline?:boolean}) {
  const byId=new Map(pets.map(pet=>[pet.id,pet]));
  const render=(item:CareOccurrence,showTime=true)=>{
    const complete=item.state==='completed';
    const concern=item.outcome==='checked-concern'&&!item.concernResolvedAt;
    const pet=byId.get(item.cultivationId);
    return <article key={item.id} className="pet-schedule occurrence-row" data-occurrence-status={item.status}
      data-tour={timeline?'schedule.occurrence':undefined} data-occurrence-id={timeline?item.id:undefined}>
      {showTime?<span className="pet-schedule-time"><Clock3 size={18} aria-hidden="true"/>{item.time}<small>{timezoneLabel(item.timezone)}</small></span>:
        <span className="agenda-same-time">{item.time} {timezoneLabel(item.timezone)}</span>}
      <div className="pet-schedule-copy">
        <div className="pet-record-identity">{pet&&<PetVisual pet={pet} compact/>}<div>
          <h3>{timeline ? item.label : `${item.label} · ${item.nickname}`}</h3>
          {timeline&&<p className="occurrence-pet-name">{item.nickname}</p>}
        </div></div>
        {!item.isToday&&<p><time dateTime={item.localDate}>{item.localDate.split('-').reverse().join('/')}</time></p>}
        <p className="occurrence-state">{complete&&<Check size={15} aria-hidden="true"/>}{occurrenceLabels[item.status]}
          {complete&&item.performedAt&&` · ${actualTime(item.performedAt,item.timezone)}`}</p>
        {concern&&<p>Perlu perhatian · dilaporkan anggota</p>}
        {!compact&&!timeline&&!complete&&item.instructions&&<p>{item.instructions}</p>}
      </div>
      {(item.canComplete||concern||timeline)&&<div className="pet-schedule-actions">
        <button type="button" data-tour={item.canComplete||item.canResolveConcern?'schedule.occurrence-complete':undefined} data-occurrence-id={item.id} className="app-button app-button--secondary"
          onClick={()=>onOpen(item)}>{concern?'Tinjau laporan':!item.canComplete?'Lihat kegiatan':item.taskKind==='check'?'Catat pemeriksaan':'Catat perawatan'}</button>
      </div>}
    </article>;
  };
  return <div className={`pet-schedule-list occurrence-list${timeline?' agenda-timeline':''}`}>
    {timeline?timelineGroups(items).map(group=>group.length===1?render(group[0]):
      <div key={group[0].id} className="agenda-timeline-group" role="group" aria-label={`${group[0].time} ${timezoneLabel(group[0].timezone)}, ${group.length} kegiatan`}>
        {group.map((item,index)=>render(item,index===0))}
      </div>):items.map(item=>render(item))}
  </div>;
}
