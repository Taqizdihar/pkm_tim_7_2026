import {timezoneName,localDay} from '../../care-planning/rules.tsx';

export type PerformedLocal={date:string;time:string};
export type Recording={mode:'now'|'past';date:string;time:string;note:string};

export const newRecording=():Recording=>({mode:'now',date:'',time:'',note:''});
export function recordingPayload(recording:Recording) {
  return {
    ...(recording.mode==='past'&&{performed_local:{date:recording.date,time:recording.time}}),
    ...(recording.note.trim()&&{note:recording.note.trim()}),
  };
}

export function CareRecordingFields({value,onChange,timezone,evaluatedAt,inspection=false,otherTimezones=[]}:{
  value:Recording;onChange:(next:Recording)=>void;timezone:string;evaluatedAt?:string;inspection?:boolean;otherTimezones?:string[];
}) {
  const timeLabel=inspection?'Waktu pemeriksaan':'Waktu perawatan';
  const change=(patch:Partial<Recording>)=>onChange({...value,...patch});
  const now=evaluatedAt?new Date(evaluatedAt):new Date();
  const date=[timezone,...otherTimezones].map(zone=>localDay(now,zone)).sort()[0];
  return <div className="care-recording-fields" data-tour="care.performed-time">
    <label>{timeLabel}<select value={value.mode} onChange={e=>change({mode:e.target.value as Recording['mode']})}>
      <option value="now">Baru saja</option><option value="past">Sudah dilakukan sebelumnya</option>
    </select></label>
    {value.mode==='past'&&<div className="care-recording-date">
      <label>Tanggal kegiatan<input type="date" required max={date} value={value.date} onChange={e=>change({date:e.target.value})}/></label>
      <label>Jam setempat<input type="time" required value={value.time} onChange={e=>change({time:e.target.value})}/></label>
    </div>}
    <p className="pet-help">{otherTimezones.length?'Jam setempat mengikuti zona setiap Pet yang dipilih.':timezoneName(timezone)}
      {' '}Catatan sebelumnya dapat diisi hingga 30 hari ke belakang.</p>
    <label>Catatan (opsional)<textarea maxLength={500} rows={2} value={value.note} onChange={e=>change({note:e.target.value})}/></label>
  </div>;
}
