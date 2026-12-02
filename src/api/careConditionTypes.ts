import type {CareSlot} from '../data/care.ts';

export type PetConditionStatus='unknown'|'up-to-date'|'due'|'needs-care'|'needs-attention';
export type CareTaskKind='direct'|'check';
export type CarePriority='routine'|'important'|'essential';
export type CareOutcome='care-performed'|'checked-ok'|'checked-concern';
export type OccurrenceStatus='upcoming'|'due'|'overdue'|'completed-on-time'|'completed-late'|'missed'|'cancelled';

export interface PetConditionReason {
  code:string;kind:'due'|'overdue'|'concern';message:string;
  occurrenceId?:string;speciesCareActionId?:string;taskKind?:CareTaskKind;
  priority?:CarePriority;activityLabel?:string;dueAt?:string;graceDeadlineAt?:string;note?:string;
}

export interface PetCareCondition {
  status:PetConditionStatus;visualState:'normal'|'wilted'|'sick';
  reasons:PetConditionReason[];evaluatedAt:string;nextEvaluationAt?:string;trackingStartedAt:string;
  policyVersion:string;timezone?:string;
  summary:{dueCount:number;overdueCount:number;nextDueAt?:string;nextActivity?:{id:string;label:string;time:string;timezone:string;dueAt:string}};
  adherence:{stat1:number|null;stat2:number|null;stat3:number|null;overall:number|null;sampleSize:number;windowDays:number};
}

export interface CareOccurrence {
  id:string;revisionId:string;cultivationId:string;speciesCareActionId:string;
  sourceKey:string;source:'default'|'custom';scheduleId?:string;templateId?:string;
  actionCode:string;slot:CareSlot;nickname:string;localDate:string;time:string;timezone:string;
  dueAt:string;graceDeadlineAt:string;label:string;taskKind:CareTaskKind;priority:CarePriority;
  reasonCode?:string;instructions?:string;state:'open'|'completed'|'cancelled';status:OccurrenceStatus;
  outcome?:CareOutcome;performedAt?:string;recordedAt?:string;careLogId?:string;
  note?:string;concernResolvedAt?:string;cancelledAt?:string;cancellationReason?:string;
  isToday:boolean;isActionable:boolean;canComplete:boolean;canResolveConcern?:boolean;
}

export interface CareResult {
  batchId:string|null;affectedPetCount:number;representedQuantity:number|null;updatedCultivationIds:string[];
  alreadyCompleted?:boolean;actionCode?:string;completedOccurrenceCount?:number;unscheduledCareCount?:number;
  results?:{cultivationId:string;occurrenceId?:string;careLogId?:string;outcome:CareOutcome;conditionStatus?:PetConditionStatus}[];
}
export interface InspectionPage {items:CareOccurrence[];total:number;hasMore:boolean}
