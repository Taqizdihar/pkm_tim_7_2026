import type {CareOccurrence} from '../../../api/careConditionTypes.ts';

const locale='id-ID';
const millisPerDay=86_400_000;
const formatDay = new Intl.DateTimeFormat(locale,{dateStyle:'full',timeZone:'UTC'});
const formatMonth = new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
const formatWeekday = new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'});
const atUtc=(date:string)=>new Date(date+'T00:00:00Z');
const iso=(value:Date)=>value.toISOString().slice(0,10);
export const addDays=(date:string,days:number)=>iso(new Date(atUtc(date).getTime()+days*millisPerDay));
export const calendarDate=(date:string)=>formatDay.format(atUtc(date));
export const calendarMonth=(date:string)=>formatMonth.format(atUtc(date));
export const weekday=(date:string)=>formatWeekday.format(atUtc(date));
export const firstOfMonth=(date:string)=>date.slice(0,7)+'-01';

export function moveMonth(date:string,offset:number) {
  const value=atUtc(date),day=value.getUTCDate();
  value.setUTCDate(1);
  value.setUTCMonth(value.getUTCMonth()+offset);
  const lastDay=atUtc(iso(value));
  lastDay.setUTCMonth(lastDay.getUTCMonth()+1,0);
  value.setUTCDate(Math.min(day,lastDay.getUTCDate()));
  return iso(value);
}

export function weekDates(date:string) {
  const monday=addDays(date,-(atUtc(date).getUTCDay()+6)%7);
  return Array.from({length:7},(_,index)=>addDays(monday,index));
}

export function monthDates(date:string) {
  const month=firstOfMonth(date),first=weekDates(month)[0];
  const last=addDays(moveMonth(month,1),-1);
  const rows=addDays(first,34)>=last?35:42;
  return Array.from({length:rows},(_,index)=>addDays(first,index));
}

export function activityByDate(items:CareOccurrence[]) {
  const days=new Map<string,number>();
  for(const item of items)if(item.state!=='cancelled')days.set(item.localDate,(days.get(item.localDate)??0)+1);
  return days;
}

export function timelineGroups(items:CareOccurrence[]){
  const groups=new Map<string,CareOccurrence[]>();
  for(const item of items){
    const key=[item.dueAt,item.timezone,item.time].join('|');
    const group=groups.get(key)??[];
    group.push(item);
    groups.set(key,group);
  }
  return [...groups.values()];
}

export const activityFilters=[
  ['all','Semua'],['open','Belum selesai'],['completed','Selesai'],['upcoming','Berikutnya'],
  ['due','Waktunya merawat'],['overdue','Belum tercatat'],['missed','Terlewat'],
  ['cancelled','Dibatalkan'],['concern','Perlu perhatian'],
] as const;
export type ActivityFilter=typeof activityFilters[number][0];

export function filterActivity(item:CareOccurrence,filter:ActivityFilter) {
  if(filter==='all')return true;
  if(filter==='completed')return item.state==='completed';
  if(filter==='open')return item.state==='open';
  if(filter==='concern')return item.outcome==='checked-concern'&&!item.concernResolvedAt;
  return item.status===filter;
}
