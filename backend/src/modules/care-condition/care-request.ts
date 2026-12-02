import {createHash} from 'node:crypto';
import {z} from 'zod';
import {id} from '../member-auth/validation.js';
import {orderedIds} from '../member/shared.js';
import {validDate, validTime} from '../care-planning/recurrence.js';
import type {CareOutcome, PerformedLocal} from './matching.js';

const clientEvent = z.string().uuid().transform(value => value.toLowerCase());
const activityFields = {
  client_event_id: clientEvent,
  performed_local: z.object({date:z.string().refine(validDate),time:z.string().refine(validTime)}).strict().optional(),
  note: z.string().max(500).trim().transform(value => value.normalize('NFC')).optional(),
};

export const individualCareInput = z.object({
  ...activityFields,
  slot:z.enum(['action1','action2','action3']),
  confirmed:z.literal(true).optional(),
  occurrence_id:id.optional(),
}).strict().refine(input => !(input.performed_local || input.occurrence_id || input.note) || input.confirmed === true,
  'Konfirmasikan kegiatan perawatan yang sudah dilakukan.');

export const bulkInput = (limit = 50) => z.object({
  ...activityFields,
  cultivation_ids:z.array(id).min(1).max(limit).refine(ids => new Set(ids).size === ids.length, 'Pilih setiap Pet satu kali.'),
  care_action_id:id,
  confirmed:z.literal(true),
  occurrence_ids:z.record(id,id).optional(),
}).strict().refine(input => !input.occurrence_ids ||
  Object.keys(input.occurrence_ids).every(key => input.cultivation_ids.includes(key)), 'Pilih jadwal dari Pet yang dirawat.');

export const occurrenceCompletionInput = z.object({
  ...activityFields,
  confirmed:z.literal(true),
  outcome:z.enum(['care-performed','checked-ok','checked-concern']),
  allow_unscheduled:z.literal(true).optional(),
}).strict().refine(input => !input.allow_unscheduled || input.outcome === 'care-performed',
  'Kegiatan tambahan harus berupa tindakan perawatan yang dilakukan.');

export const concernResolutionInput = z.object({
  client_event_id:clientEvent,
  confirmed:z.literal(true),
}).strict();

export type OccurrenceCompletionInput = z.infer<typeof occurrenceCompletionInput>;
export type ConcernResolutionInput = z.infer<typeof concernResolutionInput>;

export interface CareRequest {
  ids: string[];
  event: string;
  operation: 'individual' | 'bulk' | 'schedule';
  slot?: string;
  actionId?: string;
  scheduleId?: string;
  occurrenceId?: string;
  occurrenceIds?: Record<string,string>;
  performedLocal?: PerformedLocal;
  note?: string;
}

type RequestIdentity = Omit<CareRequest, 'operation'> & {
  operation: CareRequest['operation'] | 'occurrence' | 'resolve-concern';
  outcome?: CareOutcome;
  allowUnscheduled?: boolean;
};

export function careFingerprint(input: RequestIdentity) {
  const map = input.occurrenceIds ?? {};
  return createHash('sha256').update(JSON.stringify({
    version: 1,
    operation: input.operation,
    ids: orderedIds(input.ids),
    slot: input.slot || null,
    actionId: input.actionId || null,
    scheduleId: input.scheduleId || null,
    occurrenceId: input.occurrenceId || null,
    occurrenceIds: orderedIds(Object.keys(map)).map(key => [key,map[key]]),
    outcome: input.outcome ?? (input.operation === 'resolve-concern' ? 'concern-resolved' : 'care-performed'),
    performed: input.performedLocal ? [input.performedLocal.date,input.performedLocal.time] : 'now',
    note: input.note?.trim().normalize('NFC') || null,
    allowUnscheduled: input.allowUnscheduled === true,
  })).digest('hex');
}

export function legacyCareFingerprint(input: CareRequest) {
  return createHash('sha256').update(JSON.stringify({
    operation:input.operation,ids:orderedIds(input.ids),slot:input.slot||null,
    actionId:input.actionId||null,scheduleId:input.scheduleId||null,
  })).digest('hex');
}

export const hasOperationalFields = (input: CareRequest) =>
  Boolean(input.performedLocal || input.note || input.occurrenceId || Object.keys(input.occurrenceIds ?? {}).length);
