import type {CareOccurrence,PetConditionStatus} from '../../../api/careConditionTypes.ts';
import {timezoneLabel} from '../../care-planning/rules.tsx';

export const conditionLabels:Record<PetConditionStatus,string>={
  unknown:'Kondisi belum diketahui','up-to-date':'Terawat',due:'Waktunya merawat',
  'needs-care':'Perlu dirawat','needs-attention':'Perlu perhatian',
};

export const occurrenceLabels:Record<CareOccurrence['status'],string>={
  upcoming:'Berikutnya',due:'Waktunya merawat',overdue:'Belum tercatat',missed:'Terlewat',
  'completed-on-time':'Selesai','completed-late':'Tercatat terlambat',cancelled:'Dibatalkan',
};

export function todayOccurrences(items:CareOccurrence[]) {
  return items.filter(item=>item.isToday&&item.state!=='cancelled');
}

export function homeOccurrences(items:CareOccurrence[]) {
  const order=(item:CareOccurrence)=>item.isActionable&&item.status==='overdue'?0:item.status==='due'?1:item.status==='upcoming'?2:3;
  return [...items].sort((a,b)=>order(a)-order(b)||a.dueAt.localeCompare(b.dueAt)).slice(0,2);
}

export function actualTime(instant:string,timezone:string,date=false) {
  const formatted=new Intl.DateTimeFormat('id-ID',{
    timeZone:timezone,hour:'2-digit',minute:'2-digit',...(date&&{day:'numeric',month:'short',year:'numeric'}),
  }).format(new Date(instant));
  return `${formatted} ${timezoneLabel(timezone)}`;
}
