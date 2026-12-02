export type Recurrence = 'daily' | 'weekly' | 'interval';

export interface RecurrenceRule {
  recurrence: Recurrence;
  weekdaysMask?: number | null;
  intervalDays?: number | null;
  effectiveFrom?: string | null;
}

const dayMs = 86_400_000;
export const validTime = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);

function calendarDay(value: string): number {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return NaN;
  const [year, month, day] = value.split('-').map(Number);
  const ms = Date.UTC(year, month - 1, day);
  return new Date(ms).toISOString().slice(0, 10) === value ? ms / dayMs : NaN;
}

export const validDate = (value: string) => Number.isFinite(calendarDay(value));

export function validRecurrence(rule: RecurrenceRule): boolean {
  const mask = rule.weekdaysMask, interval = rule.intervalDays;
  if (rule.effectiveFrom != null && !validDate(rule.effectiveFrom)) return false;
  switch (rule.recurrence) {
    case 'daily': return mask == null && interval == null;
    case 'weekly': return Number.isInteger(mask) && mask! >= 1 && mask! <= 127 && interval == null;
    case 'interval': return mask == null && Number.isInteger(interval) && interval! >= 1 && interval! <= 365 && !!rule.effectiveFrom;
    default: return false;
  }
}

export function weekdayBit(date: string): number {
  const day = calendarDay(date);
  return Number.isFinite(day) ? 1 << (((day + 3) % 7 + 7) % 7) : 0;
}

export function eligibleOn(rule: RecurrenceRule, date: string): boolean {
  if (!validRecurrence(rule) || !validDate(date) || (rule.effectiveFrom && date < rule.effectiveFrom)) return false;
  if (rule.recurrence === 'daily') return true;
  if (rule.recurrence === 'weekly') return Boolean(weekdayBit(date) & rule.weekdaysMask!);
  return (calendarDay(date) - calendarDay(rule.effectiveFrom!)) % rule.intervalDays! === 0;
}

export function nextLocalDate(rule: RecurrenceRule, from: string): string | null {
  if (!validDate(from) || !validRecurrence(rule)) return null;
  const start = rule.effectiveFrom && rule.effectiveFrom > from ? rule.effectiveFrom : from;
  const first = calendarDay(start);
  const horizon = rule.intervalDays ?? 7;
  for (let offset = 0; offset < horizon; offset++) {
    const date = new Date((first + offset) * dayMs).toISOString().slice(0, 10);
    if (eligibleOn(rule, date)) return date;
  }
  return null;
}

export function validTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[A-Za-z_]+(?:\/[A-Za-z0-9_+.-]+)*$/.test(value) || value.length > 64) return false;
  try { new Intl.DateTimeFormat('en', {timeZone: value}); return true; }
  catch { return false; }
}

export const fallbackTimezone = (value: unknown) => validTimezone(value) ? value : 'Asia/Jakarta';

export function utcToLocal(instant: Date, timezone: string) {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const parts = Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]));
  return {date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}`, second: Number(parts.second)};
}

export const localScheduledTime = (date: string, time: string) =>
  validDate(date) && validTime(time) ? `${date}T${time}:00` : null;

function wallTime(date: string, time: string, second = 0) {
  const [hour, minute] = time.split(':').map(Number);
  return calendarDay(date) * dayMs + ((hour * 60 + minute) * 60 + second) * 1000;
}

export function localToUtc(date: string, time: string, timezone: string): Date | null {
  if (!localScheduledTime(date, time) || !validTimezone(timezone)) return null;
  const wall = wallTime(date, time), matches: number[] = [];
  // Sample offsets on both sides of the date to distinguish DST gaps and folds.
  for (const hours of [-36, -12, 0, 12, 36]) {
    const sample = wall + hours * 3_600_000;
    const local = utcToLocal(new Date(sample), timezone);
    const candidate = wall - (wallTime(local.date, local.time, local.second) - sample);
    if (!Number.isFinite(candidate)) continue;
    const projected = utcToLocal(new Date(candidate), timezone);
    if (projected.date === date && projected.time === time && projected.second === 0) matches.push(candidate);
  }
  return matches.length ? new Date(Math.min(...matches)) : null;
}
