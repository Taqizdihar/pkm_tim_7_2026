import {createHash} from 'node:crypto';
import {localToUtc,nextLocalDate,utcToLocal} from '../care-planning/recurrence.js';
import type {OperationalDefinition} from '../care-planning/plans.js';
import {DAY_MS,MINUTE_MS,RETROSPECTIVE_DAYS,FUTURE_HORIZON_DAYS,MAX_AGENDA_DAYS} from './policy.js';

export interface GenerationWindow {
  start: number;
  end: number;
}

export function generationWindows(trackingStarted:number,watermark:number,now:number,requested?:GenerationWindow) {
  const catchupEnd=Math.min(now,watermark+MAX_AGENDA_DAYS*DAY_MS);
  const recentStart=Math.max(trackingStarted,now-RETROSPECTIVE_DAYS*DAY_MS);
  const generatedThrough=catchupEnd>=recentStart ? Math.max(watermark,now) : Math.max(watermark,catchupEnd);
  const windows: GenerationWindow[]=[{start:recentStart,end:now+FUTURE_HORIZON_DAYS*DAY_MS}];
  if (watermark<recentStart) windows.push({start:watermark,end:Math.min(catchupEnd,recentStart)});
  if (requested) windows.push({start:Math.max(trackingStarted,requested.start),end:requested.end});
  return {
    windows: windows.filter(w=>w.start<w.end),
    generatedThrough,
    historyIncomplete: generatedThrough<recentStart,
  };
}

export function definitionSnapshot(definition: OperationalDefinition) {
  return {
    key:definition.key, cultivationId:definition.cultivationId, source:definition.source,
    scheduleId:definition.scheduleId??null, templateId:definition.templateId??null,
    profileId:definition.profileId??null, profileVersion:definition.profileVersion??null,
    speciesCareActionId:definition.speciesCareActionId, actionCode:definition.actionCode, slot:definition.slot,
    label:definition.label,taskKind:definition.taskKind,recurrence:definition.recurrence,
    time:definition.time,timezone:definition.timezone,effectiveFrom:definition.effectiveFrom??null,
    weekdaysMask:definition.weekdaysMask??null,intervalDays:definition.intervalDays??null,
    graceMinutes:definition.graceMinutes,priority:definition.priority,
    reasonCode:definition.reasonCode??null,instructions:definition.instructions||null,
    usesActionLabel:definition.usesActionLabel===true,routineKey:definition.routineKey??definition.key,
  };
}
export type DefinitionSnapshot=ReturnType<typeof definitionSnapshot>;
export const definitionFingerprint=(snapshot:DefinitionSnapshot)=>
  createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');

const nextDate=(day:string)=>new Date(Date.parse(`${day}T00:00:00Z`)+DAY_MS).toISOString().slice(0,10);
export function* occurrenceCandidates(
  definition: DefinitionSnapshot, effective: GenerationWindow, requested: GenerationWindow,
  convert=(date:string,time:string,zone:string)=>localToUtc(date,time,zone),
) {
  const start=Math.max(effective.start,requested.start), end=Math.min(effective.end,requested.end);
  if (!(start<end)) return;
  const first=utcToLocal(new Date(start),definition.timezone).date;
  const last=utcToLocal(new Date(end-1),definition.timezone).date;
  for(let date=nextLocalDate(definition,first); date&&date<=last; date=nextLocalDate(definition,nextDate(date))) {
    const due=convert(date,definition.time,definition.timezone);
    if (due && due.getTime()>=start&&due.getTime()<end) {
      yield {date,due,graceDeadline:new Date(due.getTime()+definition.graceMinutes*MINUTE_MS)};
    }
  }
}
