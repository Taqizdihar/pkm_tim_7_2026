import {z} from 'zod';
import {validDate, validTime, validTimezone} from './recurrence.js';

export const timezoneInput = z.string().refine(validTimezone, 'Pilih zona waktu IANA yang valid.');
export const dateInput = z.string().refine(validDate, 'Tanggal mulai tidak valid.');
export const ruleFields = {
  label: z.string().trim().max(160).optional(),
  taskKind: z.enum(['direct','check']).default('direct'),
  recurrence: z.enum(['daily','weekly','interval']).default('daily'),
  time: z.string().refine(validTime, 'Jam tidak valid.'),
  weekdaysMask: z.number().int().min(1).max(127).nullish(),
  intervalDays: z.number().int().min(1).max(365).nullish(),
  graceMinutes: z.number().int().min(0).max(1440).default(120),
  priority: z.enum(['routine','important','essential']).default('routine'),
  reasonCode: z.string().regex(/^[a-z][a-z0-9_-]{0,59}$/).nullish(),
  instructions: z.string().trim().max(3000).optional(),
};

export function recurrenceOptions(rule: {recurrence: string; weekdaysMask?: number | null; intervalDays?: number | null}) {
  return (rule.recurrence === 'weekly') === (rule.weekdaysMask != null)
    && (rule.recurrence === 'interval') === (rule.intervalDays != null);
}
