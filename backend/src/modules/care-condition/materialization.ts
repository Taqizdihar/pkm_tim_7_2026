import type {PoolConnection} from 'mysql2/promise';
import {json,orderedIds,rows} from '../member/shared.js';
import {operationalDefinitions,type OperationalDefinition} from '../care-planning/plans.js';
import {localToUtc,validDate} from '../care-planning/recurrence.js';
import {HttpError} from '../../utils/http.js';
import {DAY_MS,MAX_AGENDA_DAYS,POLICY_VERSION,parseUtc,sqlUtc} from './policy.js';
import {definitionFingerprint,definitionSnapshot,generationWindows,occurrenceCandidates,type DefinitionSnapshot,type GenerationWindow} from './occurrence-generator.js';

export interface MaterializationScope {cultivationIds?:string[];from?:string;to?:string}
const rowWindow = `JSON_TABLE(?, '$[*]' COLUMNS (
  pet_id BIGINT UNSIGNED PATH '$.petId', start_at DATETIME(3) PATH '$.start',
  end_at DATETIME(3) PATH '$.end', start_date DATE PATH '$.firstDate', end_date DATE PATH '$.lastDate'
)) AS windows`;

function requestedWindow(now:number,scope:MaterializationScope):GenerationWindow|undefined {
  const {from,to}=scope;
  if (!from&&!to) return;
  if (!from||!to||!validDate(from)||!validDate(to)||from>to) {
    throw new HttpError(422,'Pilih tanggal awal dan akhir yang valid.','AGENDA_RANGE_INVALID');
  }
  const first=Date.parse(`${from}T00:00:00Z`), last=Date.parse(`${to}T00:00:00Z`);
  if (last-first>=(MAX_AGENDA_DAYS)*DAY_MS || last>now+MAX_AGENDA_DAYS*DAY_MS) {
    throw new HttpError(422,'Rentang jadwal maksimal 31 hari.','AGENDA_RANGE_INVALID');
  }
  // One extra UTC day on each side covers the same requested local dates in every zone.
  return {start:first-DAY_MS,end:last+2*DAY_MS};
}

const sourceKey=(pet:string,key:string)=>`${pet}:${key}`;
const dayKey=(pet:string,key:string,day:string)=>`${sourceKey(pet,key)}:${day}`;
const revisionDate=(id:string,date:string)=>`${id}:${date}`;
const asDate=(value:number)=>new Date(value).toISOString().slice(0,10);
const utcFromMs=(value:number)=>sqlUtc(new Date(value));

async function synchronizeRevisions(db:PoolConnection, petIds:string[], definitions:OperationalDefinition[], now:Date) {
  const clock=sqlUtc(now);
  const current=await rows(db,`SELECT id,user_cultivation_id,source_key,definition_fingerprint
    FROM care_schedule_revisions WHERE user_cultivation_id IN (?) AND effective_until_utc IS NULL
    ORDER BY user_cultivation_id,source_key FOR UPDATE`,[petIds]);
  const open=new Map(current.map(r=>[sourceKey(String(r.user_cultivation_id),r.source_key),r]));
  const next=definitions.map(d=>{
    const snapshot=definitionSnapshot(d);
    return {key:sourceKey(d.cultivationId,d.key),snapshot,fingerprint:definitionFingerprint(snapshot),definition:d};
  });
  const upcoming=new Map(next.map(d=>[d.key,d]));
  const closed=current.filter(r=>upcoming.get(sourceKey(String(r.user_cultivation_id),r.source_key))?.fingerprint!==r.definition_fingerprint)
    .map(r=>String(r.id));
  if (closed.length) {
    await db.query(`UPDATE care_schedule_revisions SET effective_until_utc=GREATEST(effective_from_utc,?) WHERE id IN (?)`,[clock,closed]);
    await db.query(`UPDATE care_schedule_occurrences o JOIN care_schedule_revisions r ON r.id=o.revision_id
      SET o.state='cancelled',o.cancelled_at_utc=r.effective_until_utc,o.cancellation_reason='definition-changed'
      WHERE o.revision_id IN (?) AND o.state='open' AND o.due_at_utc>=r.effective_until_utc`,[closed]);
  }
  const created=next.filter(d=>open.get(d.key)?.definition_fingerprint!==d.fingerprint);
  if (!created.length) return;
  const previous=await rows(db,`SELECT user_cultivation_id,source_key,MAX(revision_number) AS last_version,
      DATE_FORMAT(MAX(effective_until_utc),'%Y-%m-%d %H:%i:%s.%f') AS last_end
    FROM care_schedule_revisions WHERE user_cultivation_id IN (?) AND source_key IN (?)
    GROUP BY user_cultivation_id,source_key FOR SHARE`,
  [[...new Set(created.map(d=>d.definition.cultivationId))],[...new Set(created.map(d=>d.definition.key))]]);
  const last=new Map(previous.map(r=>[sourceKey(String(r.user_cultivation_id),r.source_key),r]));
  const values=created.map(({key,snapshot,fingerprint,definition:d})=>{
    const prior=last.get(key);
    const earliest=Math.max(now.getTime(),prior?.last_end?parseUtc(prior.last_end).getTime():-Infinity,
      d.confirmedAtUtc?parseUtc(d.confirmedAtUtc).getTime():-Infinity);
    return [d.cultivationId,d.key,d.source,d.scheduleId??null,d.templateId??null,d.profileId??null,d.profileVersion??null,
      d.speciesCareActionId,JSON.stringify(snapshot),fingerprint,Number(prior?.last_version??0)+1,utcFromMs(earliest)];
  });
  await db.query(`INSERT INTO care_schedule_revisions (user_cultivation_id,source_key,source_type,care_schedule_id,
    default_schedule_id,care_profile_id,profile_version,species_care_action_id,definition_json,definition_fingerprint,
    revision_number,effective_from_utc) VALUES ?`,[values]);
}

async function insertOccurrences(db:PoolConnection,windows:Map<string,GenerationWindow[]>) {
  const scope=JSON.stringify([...windows].flatMap(([petId,parts])=>parts.map(w=>({petId,
    start:utcFromMs(w.start),end:utcFromMs(w.end),firstDate:asDate(w.start-DAY_MS),lastDate:asDate(w.end+DAY_MS),
  }))));
  const revisions=await rows(db,`SELECT DISTINCT r.id,r.user_cultivation_id,r.source_key,r.definition_json,
    DATE_FORMAT(r.effective_from_utc,'%Y-%m-%d %H:%i:%s.%f') AS revision_start,
    DATE_FORMAT(r.effective_until_utc,'%Y-%m-%d %H:%i:%s.%f') AS revision_end
    FROM ${rowWindow}
    JOIN care_schedule_revisions r ON r.user_cultivation_id=windows.pet_id
      AND r.effective_from_utc<windows.end_at
      AND (r.effective_until_utc IS NULL OR r.effective_until_utc>windows.start_at)
    ORDER BY revision_start,r.id FOR SHARE OF r`,[scope]);
  if (!revisions.length) return;
  const saved=await rows(db,`SELECT DISTINCT o.revision_id,o.user_cultivation_id,o.state,r.source_key,
      JSON_UNQUOTE(JSON_EXTRACT(r.definition_json,'$.routineKey')) AS routine_key,
      DATE_FORMAT(o.local_date,'%Y-%m-%d') AS occurrence_date
    FROM ${rowWindow}
    JOIN care_schedule_occurrences o ON o.user_cultivation_id=windows.pet_id
      AND o.local_date BETWEEN windows.start_date AND windows.end_date
    JOIN care_schedule_revisions r ON r.id=o.revision_id FOR SHARE OF o,r`,[scope]);
  const inserted=new Set(saved.map(r=>revisionDate(String(r.revision_id),r.occurrence_date)));
  const assigned=new Set(saved.filter(r=>r.state!=='cancelled').map(r=>
    dayKey(String(r.user_cultivation_id),r.routine_key??r.source_key,r.occurrence_date)));
  const conversions=new Map<string,Date|null>();
  const convert=(date:string,time:string,zone:string)=>{
    const key=`${zone}:${date}:${time}`;
    if (!conversions.has(key)) conversions.set(key,localToUtc(date,time,zone));
    return conversions.get(key)??null;
  };
  let candidates:(string|null)[][]=[];
  const flush=async()=>{
    if(!candidates.length)return;
    await db.query(`INSERT INTO care_schedule_occurrences (revision_id,user_cultivation_id,species_care_action_id,
      local_date,local_time,timezone,due_at_utc,grace_deadline_utc,label,task_kind,priority,reason_code,instructions)
      VALUES ? ON DUPLICATE KEY UPDATE id=care_schedule_occurrences.id`,[candidates]);
    candidates=[];
  };
  for (const row of revisions) {
    const id=String(row.id),petId=String(row.user_cultivation_id);
    const definition=json<DefinitionSnapshot>(row.definition_json,{} as DefinitionSnapshot);
    const effective={start:parseUtc(row.revision_start).getTime(),end:row.revision_end?parseUtc(row.revision_end).getTime():Infinity};
    for(const range of windows.get(petId)??[]){
      for(const c of occurrenceCandidates(definition,effective,range,convert)){
        const daily=dayKey(petId,definition.routineKey??row.source_key,c.date),key=revisionDate(id,c.date);
        // A routine that already served this date keeps its historical expectation.
        if(inserted.has(key)||assigned.has(daily))continue;
        inserted.add(key);assigned.add(daily);
        candidates.push([id,petId,definition.speciesCareActionId,c.date,definition.time,definition.timezone,
          sqlUtc(c.due),sqlUtc(c.graceDeadline),definition.label,definition.taskKind,definition.priority,
          definition.reasonCode,definition.instructions]);
        if(candidates.length>=500)await flush();
      }
    }
  }
  await flush();
}

// Call inside the authenticated mutation transaction or an evaluation transaction holding the member lock.
export async function materializeCare(db:PoolConnection,user:string,now:Date,scope:MaterializationScope={}){
  const window=requestedWindow(now.getTime(),scope);
  if(scope.cultivationIds?.length===0)return {historyIncomplete:false};
  const scoped=scope.cultivationIds?' AND uc.id IN (?)':'';
  const pets=await rows(db,`SELECT uc.id,uc.species_id,uc.status,uc.ownership_confirmed_at,
    DATE_FORMAT(uc.ownership_confirmed_at,'%Y-%m-%d %H:%i:%s.%f') AS confirmed_utc,
    DATE_FORMAT(t.tracking_started_at_utc,'%Y-%m-%d %H:%i:%s.%f') AS tracking_start,
    DATE_FORMAT(t.generated_through_utc,'%Y-%m-%d %H:%i:%s.%f') AS generated_through
    FROM user_cultivations uc LEFT JOIN cultivation_condition_tracking t ON t.user_cultivation_id=uc.id
    WHERE uc.user_id=?${scoped} AND (t.user_cultivation_id IS NOT NULL OR
      (uc.status='active' AND uc.ownership_confirmed_at IS NOT NULL)) ORDER BY uc.id`,
    scope.cultivationIds?[user,scope.cultivationIds]:[user]);
  if (!pets.length) return {historyIncomplete:false};
  const active=pets.filter(p=>p.status==='active'&&p.ownership_confirmed_at);
  const species=orderedIds([...new Set(active.map(p=>String(p.species_id)))]);
  if(species.length)await rows(db,'SELECT id FROM species WHERE id IN (?) ORDER BY id FOR SHARE',[species]);
  const definitions=await operationalDefinitions(db,active.map(p=>({id:String(p.id),speciesId:String(p.species_id)})));
  const pending=pets.filter(p=>!p.tracking_start).map(p=>{
    const start=utcFromMs(Math.max(now.getTime(),parseUtc(p.confirmed_utc).getTime()));
    p.tracking_start=start;p.generated_through=start;
    return [String(p.id),start,start,POLICY_VERSION];
  });
  if(pending.length)await db.query(`INSERT INTO cultivation_condition_tracking
    (user_cultivation_id,tracking_started_at_utc,generated_through_utc,policy_version) VALUES ?`,[pending]);
  await synchronizeRevisions(db,pets.map(p=>String(p.id)),definitions,now);
  let historyIncomplete=false;
  const windows=new Map<string,GenerationWindow[]>(), progress:[string,string][]=[];
  for(const pet of pets){
    const key=String(pet.id),watermark=parseUtc(pet.generated_through).getTime();
    const plan=generationWindows(parseUtc(pet.tracking_start).getTime(),watermark,now.getTime(),window);
    if(plan.windows.length)windows.set(key,plan.windows);
    historyIncomplete ||= plan.historyIncomplete;
    if(plan.generatedThrough>watermark)progress.push([key,utcFromMs(plan.generatedThrough)]);
  }
  if(windows.size)await insertOccurrences(db,windows);
  if(progress.length)await db.execute(`UPDATE cultivation_condition_tracking t
    JOIN JSON_TABLE(?, '$[*]' COLUMNS (pet_id BIGINT UNSIGNED PATH '$[0]', generated_until DATETIME(3) PATH '$[1]')) AS p
      ON p.pet_id=t.user_cultivation_id
    SET t.generated_through_utc=p.generated_until,t.updated_at=?`,[JSON.stringify(progress),sqlUtc(now)]);
  return {historyIncomplete};
}
