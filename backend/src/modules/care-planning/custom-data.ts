import {rows,type DB} from '../member/shared.js';
import {fallbackTimezone,validRecurrence,validTime,utcToLocal} from './recurrence.js';
import type {CareMode,DefinitionRule} from './effective.js';

export const customExtensionFields = `r.schedule_id AS rule_id,r.label,r.task_kind,
  DATE_FORMAT(r.effective_from,'%Y-%m-%d') AS effective_from,r.weekdays_mask,r.interval_days,r.grace_minutes,
  r.priority,r.condition_reason_code,r.instructions`;

export const ruleJoin = 'LEFT JOIN care_schedule_rules r ON r.schedule_id=cs.id';

export function readRule(r: Record<string,any>): DefinitionRule {
  const defaultLabel = r.task_kind==='check' && r.action_label ? `Periksa kondisi · ${r.action_label}` : r.action_label;
  return { label: r.label || defaultLabel || '',
    taskKind: r.task_kind ?? 'direct', recurrence: r.recurrence ?? 'daily', time: String(r.care_time).slice(0,5),
    effectiveFrom: r.effective_from ?? null, weekdaysMask: r.weekdays_mask??null, intervalDays: r.interval_days??null,
    graceMinutes: Number(r.grace_minutes??120), priority: r.priority??'routine',
    reasonCode: r.condition_reason_code??null, instructions: r.instructions??'' };
}

export function readyRule(r: Record<string,any>) {
  const rule = readRule(r);
  return validTime(rule.time) && validRecurrence(rule);
}

export function scheduleClock(r: Record<string,any>, now: Date) {
  return utcToLocal(now,fallbackTimezone(r.timezone));
}

export async function setMode(db: DB, petId: string, actionId: string, mode: CareMode) {
  await db.execute(`INSERT INTO cultivation_care_action_preferences (user_cultivation_id,species_care_action_id,mode)
    VALUES (?,?,?) AS incoming ON DUPLICATE KEY UPDATE mode=incoming.mode`,[petId,actionId,mode]);
}

export async function timezonePreference(db: DB,user: string) {
  const [p] = await rows(db,'SELECT timezone FROM user_preferences WHERE user_id=?',[user]);
  return fallbackTimezone(p?.timezone);
}
