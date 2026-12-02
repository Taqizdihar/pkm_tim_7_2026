import {utcToLocal} from '../care-planning/recurrence.js';
import {careAdherence} from './adherence.js';
import type {CareOccurrence, CareOccurrenceSnapshot, OccurrenceStatus, PetCareCondition, PetConditionReason, StoredOccurrence} from './condition-types.js';
import {ATTENTION_DOMAIN_THRESHOLD,CURRENT_LOOKBACK_DAYS,DAY_MS,EARLY_MATCH_MINUTES,MINUTE_MS,PRIORITY_WEIGHT,RETROSPECTIVE_DAYS} from './policy.js';

const activeRule = (value: StoredOccurrence) => value.petEligible&&value.actionEligible&&value.revisionOpen&&value.state!=='cancelled';
const unresolvedConcern = (value: CareOccurrenceSnapshot) => value.state==='completed'&&value.outcome==='checked-concern'&&!value.concernResolvedAt;
const domain = (value: StoredOccurrence) => `${value.speciesCareActionId}:${value.taskKind}`;

function latestOpportunities(occurrences: readonly StoredOccurrence[], now: number) {
  const latest=new Map<string,number>();
  for(const value of occurrences) {
    const due=Date.parse(value.dueAt);
    const completedEarly=value.state==='completed'&&value.performedAt!==undefined&&Date.parse(value.performedAt)<=now;
    if(!activeRule(value)||(due>now&&!completedEarly)||due<now-CURRENT_LOOKBACK_DAYS*DAY_MS)continue;
    const key=domain(value);
    if(due>(latest.get(key)??-Infinity))latest.set(key,due);
  }
  return occurrences.filter(value=>activeRule(value)&&latest.get(domain(value))===Date.parse(value.dueAt)&&
    (Date.parse(value.dueAt)<=now||value.state==='completed'));
}

export function occurrenceStatus(value: CareOccurrenceSnapshot, now: Date, actionable: boolean): OccurrenceStatus {
  if(value.state==='cancelled')return 'cancelled';
  const deadline=Date.parse(value.graceDeadlineAt);
  if(value.state==='completed')return value.performedAt&&Date.parse(value.performedAt)<=deadline?'completed-on-time':'completed-late';
  if(now.getTime()<Date.parse(value.dueAt))return 'upcoming';
  if(!actionable)return 'missed';
  return now.getTime()<=deadline?'due':'overdue';
}

export function presentOccurrences(
  occurrences: readonly StoredOccurrence[], now: Date, actionableIds: ReadonlySet<string>,
): CareOccurrence[] {
  const evaluatedAt=now.getTime();
  const days=new Map<string,string>();
  return occurrences.map(({revisionOpen: _revisionOpen,petEligible,actionEligible,...value})=>{
    if(!days.has(value.timezone))days.set(value.timezone,utcToLocal(now,value.timezone).date);
    const due=Date.parse(value.dueAt),isActionable=actionableIds.has(value.id);
    const status=occurrenceStatus(value,now,isActionable);
    return {...value,status,isToday:days.get(value.timezone)===value.localDate,isActionable,
      canComplete:value.state==='open'&&petEligible&&actionEligible&&evaluatedAt>=due-EARLY_MATCH_MINUTES*MINUTE_MS&&evaluatedAt<=due+RETROSPECTIVE_DAYS*DAY_MS,
      canResolveConcern:petEligible&&unresolvedConcern(value)};
  });
}

const defaultReason: Record<string,string> = {
  beri_makan:'food-needed', siram:'water-check', beri_minum:'water-check', beri_pupuk:'nutrient-check',
  cek_cahaya:'light-check', ganti_air:'water-quality-check', bersihkan_kolam:'cleanliness-check', bersihkan_kandang:'cleanliness-check',
};

function reason(value: StoredOccurrence, kind: PetConditionReason['kind']): PetConditionReason {
  const activity=`“${value.label}”`;
  const message=kind==='concern'? `Anda melaporkan hal yang perlu diperhatikan saat ${activity}.`:
    kind==='due'? `${activity} dapat Anda lakukan sekarang.`: `${activity} belum tercatat.`;
  return {kind,code:kind==='concern'?'care-check-concern':value.reasonCode||defaultReason[value.actionCode??'']||'generic-care-needed',
    occurrenceId:value.id,speciesCareActionId:value.speciesCareActionId,taskKind:value.taskKind,
    priority:value.priority,activityLabel:value.label,message,dueAt:value.dueAt,graceDeadlineAt:value.graceDeadlineAt,
    note:kind==='concern'?value.note:undefined};
}

const kindOrder={concern:0,overdue:1,due:2};
function compareReasons(a: PetConditionReason,b: PetConditionReason) {
  return kindOrder[a.kind]-kindOrder[b.kind]||PRIORITY_WEIGHT[b.priority]-PRIORITY_WEIGHT[a.priority]||
    a.dueAt.localeCompare(b.dueAt)||a.occurrenceId.localeCompare(b.occurrenceId,undefined,{numeric:true});
}

interface ConditionInput {
  trackingStartedAt: string;
  policyVersion: string;
  category: string|null;
  occurrences: readonly StoredOccurrence[];
  now: Date;
}

export function evaluateCondition({trackingStartedAt,policyVersion,category,occurrences:loaded,now}:ConditionInput) {
  const trackingStart=Date.parse(trackingStartedAt);
  const occurrences=loaded.filter(value=>Date.parse(value.dueAt)>=trackingStart);
  const evaluatedAt=now.getTime(),latest=latestOpportunities(occurrences,evaluatedAt);
  const open=latest.filter(value=>value.state==='open');
  const due=open.filter(value=>evaluatedAt<=Date.parse(value.graceDeadlineAt));
  const overdue=open.filter(value=>evaluatedAt>Date.parse(value.graceDeadlineAt));
  const concerns=occurrences.filter(value=>value.petEligible&&unresolvedConcern(value));
  const important=overdue.filter(value=>value.priority!=='routine');
  const independentlyOverdue=new Set(important.map(value=>value.speciesCareActionId)).size;
  const currentDomains=new Set(occurrences.filter(activeRule).map(domain));
  const hasRecordedCurrentCare=latest.some(value=>value.state==='completed')||occurrences.some(value=>
    value.petEligible&&value.state==='completed'&&currentDomains.has(domain(value))&&!!value.performedAt&&
    Date.parse(value.performedAt)<=evaluatedAt&&Date.parse(value.dueAt)>=evaluatedAt-CURRENT_LOOKBACK_DAYS*DAY_MS);
  const status:PetCareCondition['status']=concerns.length||independentlyOverdue>=ATTENTION_DOMAIN_THRESHOLD?'needs-attention':
    important.length?'needs-care':due.length?'due':hasRecordedCurrentCare?'up-to-date':'unknown';
  const visualState:PetCareCondition['visualState']=status==='needs-attention'||status==='needs-care'?(category==='tunas'?'wilted':'sick'):'normal';
  const upcoming=occurrences.filter(value=>activeRule(value)&&value.state==='open'&&Date.parse(value.dueAt)>evaluatedAt)
    .sort((a,b)=>a.dueAt.localeCompare(b.dueAt)||a.id.localeCompare(b.id,undefined,{numeric:true}));
  const next=upcoming[0];
  const transitions=[...upcoming.flatMap(value=>[Date.parse(value.dueAt)-EARLY_MATCH_MINUTES*MINUTE_MS,Date.parse(value.dueAt)]),
    ...due.map(value=>Date.parse(value.graceDeadlineAt)+1),
    ...latest.map(value=>Date.parse(value.dueAt)+CURRENT_LOOKBACK_DAYS*DAY_MS+1)];
  const nextEvaluation=Math.min(...transitions.filter(value=>value>evaluatedAt));
  const condition:PetCareCondition={status,visualState,evaluatedAt:now.toISOString(),
    nextEvaluationAt:Number.isFinite(nextEvaluation)?new Date(nextEvaluation).toISOString():undefined,
    trackingStartedAt,policyVersion,
    reasons:[...concerns.map(value=>reason(value,'concern')),...overdue.map(value=>reason(value,'overdue')),
      ...due.map(value=>reason(value,'due'))].sort(compareReasons),
    summary:{dueCount:due.length,overdueCount:overdue.length,nextDueAt:next?.dueAt,
      nextActivity:next?{id:next.id,label:next.label,time:next.time,timezone:next.timezone,dueAt:next.dueAt}:undefined},
    adherence:careAdherence(occurrences,trackingStartedAt,now)};
  return {condition,actionableIds:new Set([...open,...concerns].map(value=>value.id))};
}
