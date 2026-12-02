import type {PRIORITY_WEIGHT} from './policy.js';

export type CarePriority = keyof typeof PRIORITY_WEIGHT;
export type TaskKind = 'direct'|'check';
export type OccurrenceState = 'open'|'completed'|'cancelled';
export type OccurrenceOutcome = 'care-performed'|'checked-ok'|'checked-concern';
export type OccurrenceStatus = 'upcoming'|'due'|'overdue'|'completed-on-time'|'completed-late'|'missed'|'cancelled';

export interface CareOccurrenceSnapshot {
  id: string;
  revisionId: string;
  cultivationId: string;
  speciesCareActionId: string;
  sourceKey: string;
  source: 'default'|'custom';
  scheduleId?: string;
  templateId?: string;
  actionCode?: string;
  slot?: string;
  nickname: string;
  localDate: string;
  time: string;
  timezone: string;
  dueAt: string;
  graceDeadlineAt: string;
  label: string;
  taskKind: TaskKind;
  priority: CarePriority;
  reasonCode?: string;
  instructions?: string;
  state: OccurrenceState;
  outcome?: OccurrenceOutcome;
  performedAt?: string;
  recordedAt?: string;
  careLogId?: string;
  note?: string;
  concernResolvedAt?: string;
  cancelledAt?: string;
  cancellationReason?: string;
}

export interface StoredOccurrence extends CareOccurrenceSnapshot {
  revisionOpen: boolean;
  petEligible: boolean;
  actionEligible: boolean;
}

export interface CareOccurrence extends CareOccurrenceSnapshot {
  status: OccurrenceStatus;
  isToday: boolean;
  isActionable: boolean;
  canComplete: boolean;
  canResolveConcern: boolean;
}

export type PetConditionStatus = 'unknown'|'up-to-date'|'due'|'needs-care'|'needs-attention';
export interface PetConditionReason {
  kind: 'due'|'overdue'|'concern';
  code: string;
  occurrenceId: string;
  speciesCareActionId: string;
  taskKind: TaskKind;
  priority: CarePriority;
  activityLabel: string;
  message: string;
  dueAt: string;
  graceDeadlineAt: string;
  note?: string;
}

export interface CareAdherence {
  stat1: number|null;
  stat2: number|null;
  stat3: number|null;
  overall: number|null;
  sampleSize: number;
  windowDays: number;
}

export interface PetCareCondition {
  status: PetConditionStatus;
  visualState: 'normal'|'wilted'|'sick';
  reasons: PetConditionReason[];
  evaluatedAt: string;
  nextEvaluationAt?: string;
  trackingStartedAt: string;
  policyVersion: string;
  timezone?: string;
  summary: {
    dueCount: number;
    overdueCount: number;
    nextDueAt?: string;
    nextActivity?: {id:string;label:string;time:string;timezone:string;dueAt:string};
  };
  adherence: CareAdherence;
}
