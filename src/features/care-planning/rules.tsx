import type {CareRule,Recurrence} from '../../api/memberTypes.ts';
import {SettingsChoice} from '../../components/ui/SettingsChoice.tsx';

export const weekdays = ['Sen','Sel','Rab','Kam','Jum','Sab','Min'];
export const priorityLabels = {routine:'Rutin', important:'Penting', essential:'Utama'};
export const zones: Record<string,string> = {'Asia/Jakarta':'WIB','Asia/Makassar':'WITA','Asia/Jayapura':'WIT'};
export const timezoneLabel = (zone:string) => zones[zone] || zone;
export const timezoneName = (zone:string) => zones[zone] ? `${zones[zone]} · ${zone}` : zone;
const timezoneOptions = [
  ...Object.keys(zones).map(value=>({value,label:timezoneName(value)})),
  {value:'other',label:'Zona waktu lain'},
];
export const localDay = (now: Date, timeZone: string) => new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
export const longDate = (date: string) => new Intl.DateTimeFormat('id-ID',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'}).format(new Date(`${date}T12:00:00Z`));

export function recurrenceLabel(rule: Pick<CareRule,'recurrence'|'weekdaysMask'|'intervalDays'>) {
  if (rule.recurrence==='weekly') return weekdays.filter((_,i)=>Boolean((rule.weekdaysMask||0)&(1<<i))).join(', ');
  if (rule.recurrence==='interval') return `Setiap ${rule.intervalDays} hari`;
  return 'Setiap hari';
}

export function defaultRule(): CareRule {
  return {label:'',taskKind:'direct',time:'07:00',recurrence:'daily',graceMinutes:120,priority:'routine'};
}

export function RuleFields({rule,onChange,member=false,anchor=false}:{
  rule:CareRule;onChange:(changes:Partial<CareRule>)=>void;member?:boolean;anchor?:boolean;
}) {
  const recurrence=(value:Recurrence)=>onChange({recurrence:value,weekdaysMask:value==='weekly'?1:null,intervalDays:value==='interval'?3:null});
  return <>
    <label>Jenis kegiatan<select value={rule.taskKind} onChange={e=>onChange({taskKind:e.target.value as CareRule['taskKind']})}>
      <option value="direct">Perawatan langsung</option><option value="check">Pemeriksaan kondisi</option>
    </select></label>
    <label>Jam setempat<input type="time" required value={rule.time} onChange={e=>onChange({time:e.target.value})}/></label>
    <label data-tour={member?'schedule.recurrence':undefined}>Pengulangan<select value={rule.recurrence} onChange={e=>recurrence(e.target.value as Recurrence)}>
      <option value="daily">Setiap hari</option><option value="weekly">Hari tertentu</option><option value="interval">Setiap beberapa hari</option>
    </select></label>
    {rule.recurrence==='weekly'&&<fieldset className="care-weekdays" data-tour={member?'schedule.weekdays':undefined}>
      <legend>Hari dalam seminggu</legend>
      {weekdays.map((day,i)=><label key={day}><input type="checkbox" checked={Boolean((rule.weekdaysMask||0)&(1<<i))}
        onChange={()=>onChange({weekdaysMask:(rule.weekdaysMask||0)^(1<<i)})}/>{day}</label>)}
    </fieldset>}
    {rule.recurrence==='interval'&&<label data-tour={member?'schedule.interval':undefined}>Ulangi setiap berapa hari?<input type="number" min={1} max={365}
      required value={rule.intervalDays??''} onChange={e=>onChange({intervalDays:e.target.valueAsNumber||null})}/></label>}
    {anchor&&rule.recurrence!=='daily'&&<label>Tanggal mulai<input type="date" min="1000-01-01" max="9999-12-31" required
      value={rule.effectiveFrom??''} onChange={e=>onChange({effectiveFrom:e.target.value})}/></label>}
  </>;
}

export function GraceFields({rule,onChange,member=false}:{rule:CareRule;onChange:(changes:Partial<CareRule>)=>void;member?:boolean}) {
  return <>
    <label data-tour={member?'schedule.grace-period':undefined}>Toleransi pengingat (menit)<input type="number" required min={0} max={1440}
      value={Number.isNaN(rule.graceMinutes)?'':rule.graceMinutes} onChange={e=>onChange({graceMinutes:e.target.valueAsNumber})}/></label>
    <label>Prioritas<select value={rule.priority} onChange={e=>onChange({priority:e.target.value as CareRule['priority']})}>
      {Object.entries(priorityLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
  </>;
}

export function TimezoneField({value,onChange,kind,disabled=false}:{value:string;onChange:(value:string)=>void;
  kind:'schedule'|'profile'|'plan';disabled?:boolean}) {
  const selected=Object.hasOwn(zones,value)?value:'other';
  const choose=(zone:string)=>onChange(zone==='other'?'':zone);
  return <div className="care-timezone-field" data-tour={kind==='schedule'?'schedule.timezone':kind==='profile'?'profile.cultivation-timezone':undefined}>
    {kind==='profile'?<SettingsChoice label="Zona waktu perawatan" value={selected} options={timezoneOptions} onChange={choose} disabled={disabled}/>:
      <label>Zona waktu perawatan
        <select value={selected} disabled={disabled} onChange={event=>choose(event.target.value)}>
          {timezoneOptions.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>}
    {selected==='other'&&<label>Nama zona waktu IANA<input disabled={disabled} required maxLength={64} value={value}
      placeholder="Contoh Asia/Singapore" onChange={e=>onChange(e.target.value)}/></label>}
  </div>;
}
