import type {Pool, PoolConnection, RowDataPacket} from 'mysql2/promise';
import {transaction} from '../admin/provision.js';
import {fallbackTimezone, localToUtc, utcToLocal} from '../care-planning/recurrence.js';
import {lockMember} from '../member-auth/service.js';
import {owned, rows, typeMap, type DB} from '../member/shared.js';
import {evaluateCondition, presentOccurrences} from './condition-engine.js';
import type {CareOccurrence, PetCareCondition, StoredOccurrence} from './condition-types.js';
import {materializeCare} from './materialization.js';
import {retryCareDeadlock} from './mutation.js';
import {ADHERENCE_WINDOW_DAYS, CURRENT_LOOKBACK_DAYS, DAY_MS, FUTURE_HORIZON_DAYS,
  parseUtc, resolveClock, sqlUtc, type ConditionClock} from './policy.js';
import {conditionSchemaStatus} from './schema.js';

type SchemaStatus = Awaited<ReturnType<typeof conditionSchemaStatus>>;

interface ConditionOptions {
  schemaStatus?: SchemaStatus;
  cultivationId?: string;
  from?: string;
  to?: string;
  categories?: ReadonlyMap<string,string|null>;
  onFullEvaluation?: (db:PoolConnection,data:MemberConditionData)=>Promise<void>;
}

export interface MemberConditionData {
  conditionEngineReady: boolean;
  conditionEngineStatus: SchemaStatus;
  evaluatedAt?: string;
  nextEvaluationAt?: string;
  historyIncomplete: boolean;
  careConditions: Record<string,PetCareCondition>;
  careOccurrences: CareOccurrence[];
  earliestTrackingDate?: string;
}

const fromUtc = (value: string|null) => value ? parseUtc(value).toISOString() : undefined;
const stringOrUndefined = (value: unknown) => value==null?undefined:String(value);

function storedOccurrence(r: RowDataPacket): StoredOccurrence {
  return {
    id:String(r.id),revisionId:String(r.revision_id),cultivationId:String(r.user_cultivation_id),
    speciesCareActionId:String(r.species_care_action_id),sourceKey:r.source_key,source:r.source_type,
    scheduleId:stringOrUndefined(r.care_schedule_id),templateId:stringOrUndefined(r.default_schedule_id),
    actionCode:r.snapshot_action_code??r.action_code,slot:r.snapshot_slot??r.slot_key,nickname:r.nickname,
    localDate:r.local_day,time:String(r.local_time).slice(0,5),timezone:r.timezone,dueAt:fromUtc(r.due_utc)!,
    graceDeadlineAt:fromUtc(r.grace_utc)!,label:r.label,taskKind:r.task_kind,priority:r.priority,
    reasonCode:stringOrUndefined(r.reason_code),instructions:stringOrUndefined(r.instructions),state:r.state,
    outcome:r.outcome??undefined,careLogId:stringOrUndefined(r.care_log_id),performedAt:fromUtc(r.performed_utc),
    recordedAt:fromUtc(r.recorded_utc),note:stringOrUndefined(r.completion_note),concernResolvedAt:fromUtc(r.resolved_utc),
    cancelledAt:fromUtc(r.cancelled_utc),cancellationReason:stringOrUndefined(r.cancellation_reason),
    revisionOpen:r.effective_until_utc==null,petEligible:r.pet_status==='active'&&Boolean(Number(r.ownership_confirmed)),
    actionEligible:Boolean(Number(r.belongs_to_species))&&Boolean(Number(r.action_active))&&Boolean(Number(r.association_active)),
  };
}

const occurrenceJoins = `FROM care_schedule_occurrences o
  JOIN care_schedule_revisions r ON r.id=o.revision_id
  JOIN user_cultivations p ON p.id=o.user_cultivation_id
  JOIN species s ON s.id=p.species_id
  JOIN species_care_actions sca ON sca.id=o.species_care_action_id
  JOIN care_actions ca ON ca.id=sca.care_action_id`;

const occurrenceSelect = `SELECT o.id,o.revision_id,o.user_cultivation_id,o.species_care_action_id,o.local_time,
    o.timezone,o.label,o.task_kind,o.priority,o.reason_code,o.instructions,o.state,o.outcome,o.care_log_id,
    o.completion_note,o.cancellation_reason,r.source_key,r.source_type,r.care_schedule_id,r.default_schedule_id,
    r.effective_until_utc,
    NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.definition_json,'$.actionCode')),'null') AS snapshot_action_code,
    NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.definition_json,'$.slot')),'null') AS snapshot_slot,
    DATE_FORMAT(o.local_date,'%Y-%m-%d') AS local_day,
    DATE_FORMAT(o.due_at_utc,'%Y-%m-%d %H:%i:%s.%f') AS due_utc,
    DATE_FORMAT(o.grace_deadline_utc,'%Y-%m-%d %H:%i:%s.%f') AS grace_utc,
    DATE_FORMAT(o.performed_at_utc,'%Y-%m-%d %H:%i:%s.%f') AS performed_utc,
    DATE_FORMAT(o.recorded_at_utc,'%Y-%m-%d %H:%i:%s.%f') AS recorded_utc,
    DATE_FORMAT(o.concern_resolved_at_utc,'%Y-%m-%d %H:%i:%s.%f') AS resolved_utc,
    DATE_FORMAT(o.cancelled_at_utc,'%Y-%m-%d %H:%i:%s.%f') AS cancelled_utc,
    COALESCE(NULLIF(p.nickname,''),s.name) AS nickname,p.status AS pet_status,
    (p.ownership_confirmed_at IS NOT NULL) AS ownership_confirmed,sca.slot_key,ca.code AS action_code,
    (sca.species_id=p.species_id) AS belongs_to_species,ca.is_active AS action_active,sca.is_active AS association_active
  ${occurrenceJoins}`;

async function selectOccurrences(db:DB,user:string,cultivationId:string|undefined,clause:string,params:unknown[],order='o.due_at_utc,o.id') {
  const result=await rows(db,`${occurrenceSelect} WHERE p.user_id=? ${cultivationId?'AND p.id=?':''}
    AND ${clause} ORDER BY ${order}`,[user,...(cultivationId?[cultivationId]:[]),...params]);
  return result.map(storedOccurrence);
}

function nextMidnight(now: Date, timezone: string) {
  const local=utcToLocal(now,timezone).date;
  const tomorrow=new Date(Date.parse(`${local}T00:00:00Z`)+DAY_MS).toISOString().slice(0,10);
  return localToUtc(tomorrow,'00:00',timezone)?.getTime();
}

async function readWithin(db:PoolConnection,user:string,now:Date,options:ConditionOptions):Promise<MemberConditionData> {
  if(options.cultivationId)await owned(db,'user_cultivations',options.cultivationId,user);
  const {historyIncomplete}=await materializeCare(db,user,now,{
    cultivationIds:options.cultivationId?[options.cultivationId]:undefined,from:options.from,to:options.to,
  });
  const conditionFrom=sqlUtc(new Date(now.getTime()-Math.max(CURRENT_LOOKBACK_DAYS,ADHERENCE_WINDOW_DAYS)*DAY_MS));
  const conditionTo=sqlUtc(new Date(now.getTime()+FUTURE_HORIZON_DAYS*DAY_MS));
  const tracking=await rows(db,`SELECT t.user_cultivation_id,t.policy_version,s.category_id,COALESCE(cp.timezone,up.timezone) AS cultivation_timezone,
    DATE_FORMAT(t.tracking_started_at_utc,'%Y-%m-%d %H:%i:%s.%f') AS tracking_utc
    FROM cultivation_condition_tracking t JOIN user_cultivations p ON p.id=t.user_cultivation_id
    JOIN species s ON s.id=p.species_id LEFT JOIN cultivation_care_plans cp ON cp.user_cultivation_id=p.id
    LEFT JOIN user_preferences up ON up.user_id=p.user_id WHERE p.user_id=? ${options.cultivationId?'AND p.id=?':''}`,
  [user,...(options.cultivationId?[options.cultivationId]:[])]);
  const [recent,oldConcerns]=tracking.length?await Promise.all([
    selectOccurrences(db,user,options.cultivationId,'o.due_at_utc BETWEEN ? AND ?',[conditionFrom,conditionTo]),
    selectOccurrences(db,user,options.cultivationId,`o.due_at_utc<? AND p.status='active'
      AND o.state='completed' AND o.outcome='checked-concern' AND o.concern_resolved_at_utc IS NULL`,[conditionFrom]),
  ]):[[],[]];
  const byCultivation=new Map<string,StoredOccurrence[]>();
  for(const occurrence of [...recent,...oldConcerns]){
    const list=byCultivation.get(occurrence.cultivationId)??[];
    list.push(occurrence);
    byCultivation.set(occurrence.cultivationId,list);
  }
  const catalogTypes=options.categories||!tracking.length?{}:await typeMap(db);
  const actionables=new Set<string>(), conditions:Record<string,PetCareCondition>={};
  let nextEvaluation=Infinity;
  for(const row of tracking) {
    const key=String(row.user_cultivation_id);
    const {condition,actionableIds}=evaluateCondition({trackingStartedAt:fromUtc(row.tracking_utc)!,
      policyVersion:row.policy_version,category:options.categories?.get(key)??catalogTypes[String(row.category_id)]??null,
      occurrences:byCultivation.get(key)??[],now});
    conditions[key]={...condition,timezone:fallbackTimezone(row.cultivation_timezone)};
    if(condition.nextEvaluationAt)nextEvaluation=Math.min(nextEvaluation,Date.parse(condition.nextEvaluationAt));
    for(const id of actionableIds)actionables.add(id);
  }
  const agenda=options.from&&options.to?await selectOccurrences(db,user,options.cultivationId,
    'o.local_date BETWEEN ? AND ?',[options.from,options.to]):[...recent,...oldConcerns];
  for(const zone of new Set(recent.filter(value=>value.petEligible&&value.revisionOpen).map(value=>value.timezone))){
    const midnight=nextMidnight(now,zone);
    if(midnight&&midnight>now.getTime())nextEvaluation=Math.min(nextEvaluation,midnight);
  }
  const presented=presentOccurrences(agenda,now,actionables);
  const items=options.from&&options.to?presented:presented.filter((item,index)=>
    agenda[index].petEligible&&(item.isToday||item.isActionable));
  items.sort((a,b)=>a.dueAt.localeCompare(b.dueAt)||a.id.localeCompare(b.id,undefined,{numeric:true}));
  const earliestTrackingDate=tracking.map(row=>utcToLocal(new Date(fromUtc(row.tracking_utc)!),
    fallbackTimezone(row.cultivation_timezone)).date).sort()[0];
  const data={conditionEngineReady:true,conditionEngineStatus:'ready' as const,evaluatedAt:now.toISOString(),
    nextEvaluationAt:Number.isFinite(nextEvaluation)?new Date(nextEvaluation).toISOString():undefined,
    careConditions:conditions,careOccurrences:items,historyIncomplete,earliestTrackingDate};
  if(!options.from&&!options.to&&!options.cultivationId)await options.onFullEvaluation?.(db,data);
  return data;
}

export function unavailableConditionData(status: Exclude<SchemaStatus,'ready'>):MemberConditionData {
  return {conditionEngineReady:false,conditionEngineStatus:status,historyIncomplete:false,careConditions:{},careOccurrences:[]};
}

export async function loadMemberConditions(db:DB,user:string,clock?:ConditionClock,options:ConditionOptions={}):Promise<MemberConditionData> {
  const status=options.schemaStatus??await conditionSchemaStatus(db);
  if(status!=='ready')return unavailableConditionData(status);
  if('getConnection'in db)return retryCareDeadlock(()=>transaction(db as Pool,async connection=>{
    await lockMember(connection,user);
    return readWithin(connection,user,resolveClock(clock),options);
  }));
  return readWithin(db as PoolConnection,user,resolveClock(clock),options);
}

const inspectionFilter=`o.state='completed' AND o.outcome IN ('checked-ok','checked-concern')`;
const inspectionPageSize=20;

export async function readInspections(db:DB,user:string,cultivationId:string|undefined,offset:number,now=new Date()) {
  if(cultivationId)await owned(db,'user_cultivations',cultivationId,user);
  const values=[user,...(cultivationId?[cultivationId]:[])],scope=`p.user_id=? ${cultivationId?'AND p.id=?':''}`;
  const [records,counts]=await Promise.all([
    rows(db,`${occurrenceSelect} WHERE ${scope} AND ${inspectionFilter}
      ORDER BY o.performed_at_utc DESC,o.id DESC LIMIT ? OFFSET ?`,[...values,inspectionPageSize,offset]),
    rows(db,`SELECT COUNT(*) AS total FROM care_schedule_occurrences o JOIN user_cultivations p ON p.id=o.user_cultivation_id
      WHERE ${scope} AND ${inspectionFilter}`,values),
  ]);
  const stored=records.map(storedOccurrence);
  const active=new Set(stored.filter(item=>item.petEligible&&item.outcome==='checked-concern'&&!item.concernResolvedAt).map(item=>item.id));
  const items=presentOccurrences(stored,now,active),total=Number(counts[0].total);
  return {items,total,hasMore:offset+items.length<total};
}
