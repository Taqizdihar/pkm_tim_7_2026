import type {PetType,UserProfile} from '../types/index.ts';
import type {CareSlot} from '../data/care.ts';
import type {CareOccurrence,CareResult,PetCareCondition} from './careConditionTypes.ts';
export interface MemberSession {id:string;name:string;must_change_password:number;csrfToken:string}
export interface PetSpecies {
  id:string;slug:string;name:string;type:PetType|null;categoryName:string;status:string;images:Record<string,string>;
  careActions:{id:string;associationId:string;slot:CareSlot;code?:string;label:string;description:string;icon:string}[];
  guides:{title:string;bodyText:string}[];
}
export interface Cultivation {
  id:string;species:PetSpecies;nickname:string;petMode:'individual'|'group';quantity:number;locationLabel:string;
  visualState:string;metrics:{stat1:number;stat2:number;stat3:number};status:'active'|'archived';ownershipConfirmed:boolean;
  startedAt:string;archivedAt:string|null;archiveReason:string|null;
  condition?:PetCareCondition;
}
export interface InstanceSchedule {
  id:string;cultivationId:string;nickname:string;speciesName:string;quantity:number;petStatus:string;ownershipConfirmed:boolean;
  slot:CareSlot;actionLabel:string;time:string;enabled:boolean;doneOn?:string;
  speciesCareActionId?:string;timezone?:string;localDay?:string;rule?:CareRule;
  effective?:boolean;eligibleToday?:boolean;canComplete?:boolean;phase9b?:boolean;
}
export type Recurrence = 'daily'|'weekly'|'interval';
export type CareMode = 'inherit'|'custom'|'paused';
export interface CareRule {
  label:string;taskKind:'direct'|'check';time:string;recurrence:Recurrence;effectiveFrom?:string|null;
  weekdaysMask?:number|null;intervalDays?:number|null;graceMinutes:number;priority:'routine'|'important'|'essential';
  reasonCode?:string|null;instructions?:string;
}
export interface CareDefinition extends CareRule {
  key:string;cultivationId:string;speciesCareActionId:string;source:'recommended'|'default'|'custom';
  timezone:string;profileVersion?:number;templateId?:string;scheduleId?:string;isConfirmed:boolean;
}
export interface MemberCareProfile {
  id:string;version:number;status:'published'|'retired';title:string;applicability:string;
  cultivationMethod:string;growthStage:string;
}
export interface MemberCarePlan {
  timezone:string;actions:{id:string;slot:CareSlot;label:string;mode:CareMode}[];
  defaults:CareDefinition[];effective:CareDefinition[];
  accepted:(MemberCareProfile&{timezone:string;effectiveFrom:string;confirmedAt:string;context:Record<string,string>})|null;
  recommendation:(MemberCareProfile&{definitions:CareDefinition[]})|null;
}
export interface JournalEntry {
  id:string;cultivationId:string;petName:string;quantity:number|null;petMode:string|null;speciesName:string;speciesSlug:string;
  type:PetType|null;actionLabel:string;slot:CareSlot;createdAt:string;scheduleId:string|null;
  performedAt?:string;recordedAt?:string;note?:string;
}
export interface JournalActivity {id:string;batchId:string|null;createdAt:string;actionLabel:string;representedQuantity:number|null;entries:JournalEntry[]}
export interface JournalPage {items:JournalActivity[];total:number;hasMore:boolean}
export interface MemberBootstrap {
  profile:UserProfile;cultivations:Cultivation[];selectedCultivations:Record<PetType,string|null>;activePetType:PetType;
  schedules:InstanceSchedule[];careRecords:JournalActivity[];journalTotal:number;journalHasMore:boolean;multiPetReady:boolean;bulkCareMaxPets?:number;
  carePlanningReady?:boolean;defaultSchedules?:CareDefinition[];
  acceptedCarePlans?:{cultivationId:string;version:number;timezone:string}[];
  totalCareCount:number;totalPoints:number;streakDays:number;dailyRewardDate:string;createdCultivationId?:string;
  careResult?:CareResult;
  conditionEngineReady?:boolean;
  conditionEngineStatus?:'absent'|'incompatible'|'ready';
  careOccurrences?:CareOccurrence[];
  notificationSummary?:NotificationSummary;
  evaluatedAt?:string;
  nextEvaluationAt?:string;
}
import type {NotificationSummary} from './notificationTypes.ts';
