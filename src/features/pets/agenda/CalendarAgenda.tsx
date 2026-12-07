import {useEffect,useMemo,useRef,useState,type KeyboardEvent,type ReactNode} from 'react';
import {CalendarDays,ChevronLeft,ChevronRight} from 'lucide-react';
import type {CareOccurrence} from '../../../api/careConditionTypes.ts';
import type {Cultivation} from '../../../api/memberTypes.ts';
import {localDay,timezoneLabel} from '../../care-planning/rules.tsx';
import {PetDialogFrame} from '../PetDialogs.tsx';
import {OccurrenceList} from '../condition/OccurrenceList.tsx';
import {activityByDate,activityFilters,addDays,calendarDate,calendarMonth,filterActivity,firstOfMonth,
  monthDates,moveMonth,weekDates,weekday,type ActivityFilter} from './calendar.ts';
import {useAgendaRange} from './useAgendaRange.ts';
import {AgendaWeather} from './AgendaWeather.tsx';
import {useTutorialScene} from '../../tutorial/tutorialScene.ts';

function NavButton({direction,label,onClick,disabled,target}:{direction:'previous'|'next';label:string;
  onClick:()=>void;disabled?:boolean;target?:string}){
  const Icon=direction==='previous'?ChevronLeft:ChevronRight;
  return <button type="button" className="agenda-nav-button" aria-label={label} data-tour={target}
    onClick={onClick} disabled={disabled}><Icon size={19} aria-hidden="true"/></button>;
}

function Days({dates,selected,today,maxDate,counts,month,onSelect,grid=false,tutorialDate}:{
  dates:string[];selected:string;today:string;maxDate:string;counts:Map<string,number>;
  month:string;onSelect:(date:string)=>void;grid?:boolean;tutorialDate?:string;
}){
  const focusDate=useRef<string|undefined>(undefined);
  const root=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(focusDate.current){
      root.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDate.current}"]`)?.focus();
      focusDate.current=undefined;
    }
  },[selected]);
  const keys=(event:KeyboardEvent<HTMLButtonElement>,date:string)=>{
    const movement:Record<string,number>={ArrowLeft:-1,ArrowRight:1,...(grid?{ArrowUp:-7,ArrowDown:7}:{})};
    if(!movement[event.key])return;
    const next=addDays(date,movement[event.key]);
    if(next>maxDate)return;
    event.preventDefault();
    focusDate.current=next;
    onSelect(next);
  };
  return <div ref={root} className={grid?'agenda-month-grid':'agenda-week-strip'} data-tour={grid?undefined:'schedule.week-strip'}
    role="group" aria-label={grid?'Tanggal di kalender':'Tanggal dalam minggu'}>
    {dates.map(date=>{
      const count=counts.get(date);
      return <button type="button" key={date} data-date={date} aria-pressed={date===selected} disabled={date>maxDate}
        data-tour={date===tutorialDate?'schedule.tutorial-date':date===selected&&!grid?'schedule.selected-date':undefined} aria-current={date===today?'date':undefined}
        aria-label={calendarDate(date)+(date===today?', hari ini':'')+(count?`, ${count} kegiatan`:'')}
        className={`agenda-day ${date===selected?'is-selected':''} ${date===today?'is-today':''} ${date.slice(0,7)!==month?'is-adjacent':''}`}
        onKeyDown={event=>keys(event,date)} onClick={()=>onSelect(date)}>
        {!grid&&<span>{weekday(date)}</span>}<strong>{Number(date.slice(-2))}</strong>
        <span className="agenda-day-marker" aria-hidden="true">{count||''}</span>
      </button>;
    })}
  </div>;
}

function MonthPicker({selected,today,maxDate,petId,version,onChoose,onClose}:{
  selected:string;today:string;maxDate:string;petId:string;version:CareOccurrence[];onChoose:(date:string)=>void;onClose:()=>void;
}){
  const tutorial=useTutorialScene();
  const [draft,setDraft]=useState(selected);
  const from=firstOfMonth(draft),to=addDays(moveMonth(from,1),-1);
  const range=useAgendaRange(from,to>maxDate?maxDate:to,petId,version,from<=maxDate);
  const dates=monthDates(draft),counts=activityByDate(range.data?.items??[]);
  const choose=(date:string)=>setDraft(date>maxDate?maxDate:date);
  return <PetDialogFrame title="Pilih tanggal" onClose={onClose}>
    <section data-tour="schedule.month-calendar" className="agenda-month-picker">
      <div className="agenda-period">
        <NavButton direction="previous" label="Bulan sebelumnya di kalender" onClick={()=>choose(moveMonth(draft,-1))}/>
        <h3>{calendarMonth(draft)}</h3>
        <NavButton direction="next" label="Bulan berikutnya di kalender" onClick={()=>choose(moveMonth(draft,1))} disabled={moveMonth(from,1)>maxDate}/>
      </div>
      <label className="agenda-jump">Lompat ke bulan dan tahun<input type="month" value={draft.slice(0,7)}
        max={maxDate.slice(0,7)} onChange={event=>{if(/^\d{4}-\d{2}$/.test(event.target.value))choose(event.target.value+'-01');}}/></label>
      <div className="agenda-month-weekdays" aria-hidden="true">{dates.slice(0,7).map(day=><span key={day}>{weekday(day)}</span>)}</div>
      <Days dates={dates} selected={draft} today={today} maxDate={maxDate} counts={counts} month={draft.slice(0,7)} onSelect={choose} grid
        tutorialDate={tutorial?.stepId==='schedule.choose-date'?addDays(selected,1):undefined}/>
      {range.error&&<p role="status" className="pet-help">Jumlah kegiatan belum dapat dimuat. <button className="text-button" onClick={range.retry}>Coba lagi</button></p>}
      <div className="pet-button-row">
        <button type="button" className="app-button app-button--secondary" onClick={()=>choose(today)}>Hari ini</button>
        <button type="button" className="app-button" onClick={()=>onChoose(draft)}>Pilih tanggal</button>
      </div>
    </section>
  </PetDialogFrame>;
}

const timelineOrder=(a:CareOccurrence,b:CareOccurrence)=>a.dueAt.localeCompare(b.dueAt)||a.id.localeCompare(b.id,undefined,{numeric:true});

export function CalendarAgenda({version,pets,petId,timezone,evaluatedAt,initialDate,stale,onOpen,petFilter}:{
  version:CareOccurrence[];pets:Cultivation[];petId:string;timezone:string;evaluatedAt?:string;initialDate?:string;
  stale?:boolean;onOpen:(item:CareOccurrence)=>void;petFilter:ReactNode;
}){
  const [date,setDate]=useState(initialDate),[filter,setFilter]=useState<ActivityFilter>('all'),[picker,setPicker]=useState(false);
  const tutorial=useTutorialScene();
  const now=evaluatedAt?new Date(evaluatedAt):new Date();
  const today=localDay(now,timezone),maxDate=addDays(now.toISOString().slice(0,10),31);
  const selected=tutorial?addDays(today,tutorial.calendarOffset):date??today,dates=weekDates(selected);
  const end=dates[6]>maxDate?maxDate:dates[6];
  const range=useAgendaRange(dates[0],end,petId,version,dates[0]<=end&&pets.length>0);
  const items=range.data?.items??[];
  const counts=useMemo(()=>activityByDate(items),[items]);
  const daysActivities=items.filter(item=>item.localDate===selected).sort(timelineOrder);
  const kept=daysActivities.filter(item=>item.state!=='cancelled');
  const complete=kept.filter(item=>item.state==='completed').length;
  const shown=daysActivities.filter(item=>filterActivity(item,filter));
  const older=selected===today?version.filter(item=>(!petId||item.cultivationId===petId)&&item.localDate<selected&&
    item.isActionable&&item.status==='overdue').sort(timelineOrder):[];
  const missingHistory=!daysActivities.length&&!!range.data?.earliestTrackingDate&&selected<range.data.earliestTrackingDate;
  const incomplete=!!range.data?.historyIncomplete&&selected<addDays(today,-29);
  const forwardWeek=addDays(selected,7),forwardMonth=moveMonth(selected,1);
  const choose=(next:string)=>setDate(next>maxDate?maxDate:next);
  const future=selected>today;
  const mixedZones=!petId&&new Set(daysActivities.map(item=>item.timezone)).size>1;

  return <div className="calendar-agenda">
    <section className="agenda-date-column" aria-labelledby="agenda-pet-heading">
    <div className="agenda-pet-heading"><h2 id="agenda-pet-heading">Jadwal Pet</h2>{petFilter}</div>
    <section className="agenda-calendar" aria-label="Kalender jadwal">
      <div className="agenda-period" data-tour="schedule.month-navigation">
        <NavButton direction="previous" label="Bulan sebelumnya" onClick={()=>choose(moveMonth(selected,-1))}/>
        <h2>{calendarMonth(selected)}</h2>
        <NavButton direction="next" label="Bulan berikutnya" onClick={()=>choose(forwardMonth)} disabled={firstOfMonth(forwardMonth)>maxDate}/>
        <button type="button" className="agenda-nav-button" data-tour="schedule.calendar-picker" aria-label="Buka kalender bulanan" onClick={()=>setPicker(true)}>
          <CalendarDays size={19} aria-hidden="true"/>
        </button>
      </div>
      <div className="agenda-week-navigation">
        <NavButton direction="previous" label="Minggu sebelumnya" target="schedule.previous-week" onClick={()=>choose(addDays(selected,-7))}/>
        <button type="button" className="text-button" data-tour="schedule.today" disabled={selected===today} onClick={()=>setDate(undefined)}>Hari ini</button>
        <NavButton direction="next" label="Minggu berikutnya" target="schedule.next-week" onClick={()=>choose(forwardWeek)} disabled={weekDates(forwardWeek)[0]>maxDate}/>
      </div>
      <Days dates={dates} selected={selected} today={today} maxDate={maxDate} counts={counts} month={selected.slice(0,7)} onSelect={choose}/>
    </section>
    <AgendaWeather selected={selected} today={today} petId={petId} pets={pets} activities={daysActivities}/>
    <section className="agenda-progress" data-tour="schedule.progress" aria-labelledby="agenda-date">
      <h2 id="agenda-date">{calendarDate(selected)} <small>{mixedZones?'Zona tiap Pet':timezoneLabel(timezone)}</small></h2>
      {range.pending?<p role="status">Memuat kegiatan…</p>:
        range.error?<p role="alert">Jadwal belum dapat dimuat. <button type="button" className="text-button" onClick={range.retry}>Coba lagi</button></p>:
        missingHistory?<p>Riwayat jadwal belum tersedia untuk tanggal ini.</p>:
        incomplete?<p>Riwayat tanggal ini masih disiapkan.</p>:
        !pets.length?<p>Tambahkan Pet untuk mulai mengatur jadwal perawatan.</p>:
        !range.data?null:
        !kept.length?<p>{daysActivities.length?'Kegiatan pada tanggal ini dibatalkan.':'Tidak ada jadwal pada tanggal ini.'}</p>:
        future?<p>{kept.length} kegiatan terjadwal.</p>:
        <><p><strong>{complete} dari {kept.length}</strong> kegiatan selesai</p>
          <progress aria-label="Kegiatan selesai pada tanggal terpilih" max={kept.length} value={complete}/></>}
      {stale&&<p className="pet-help">Menunggu sambungan untuk memeriksa perubahan.</p>}
    </section>
    </section>
    <div className="agenda-task-column">
    <section className="agenda-activities" data-tour="schedule.occurrence-list" aria-labelledby="agenda-activities">
      <div className="agenda-section-heading"><h2 id="agenda-activities">Kegiatan terjadwal</h2>
        <label data-tour="schedule.activity-filter">Status kegiatan<select value={filter} onChange={event=>setFilter(event.target.value as ActivityFilter)}>
          {activityFilters.map(([value,label])=><option key={value} value={value}>{label}</option>)}
        </select></label>
      </div>
      {mixedZones&&<p className="pet-help">Waktu mengikuti zona tiap Pet.</p>}
      {shown.length>0?<div data-tour="schedule.timeline"><OccurrenceList items={shown} onOpen={onOpen} timeline/></div>:
        range.data&&daysActivities.length>0?<p className="pet-help">Tidak ada kegiatan dengan status ini.</p>:null}
    </section>
    {older.length>0&&(filter==='all'||filter==='open'||filter==='overdue')&&<section className="agenda-activities" aria-label="Kegiatan sebelumnya">
      <h2>Sebelumnya, masih perlu dicatat</h2><OccurrenceList items={older} onOpen={onOpen} timeline/>
    </section>}
    </div>
    {(picker||tutorial?.panel==='calendar')&&<MonthPicker selected={selected} today={today} maxDate={maxDate} petId={petId} version={version}
      onChoose={value=>{setDate(value);setPicker(false);}} onClose={()=>setPicker(false)}/>}
  </div>;
}
