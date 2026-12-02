import type {PoolConnection, ResultSetHeader, RowDataPacket} from 'mysql2/promise';
import {HttpError} from '../../utils/http.js';
import {fallbackTimezone, utcToLocal} from '../care-planning/recurrence.js';
import {assertCareEligible, careNotes, orderedIds, rows, type DB} from '../member/shared.js';
import {careFingerprint, hasOperationalFields, legacyCareFingerprint, type CareRequest,
  type ConcernResolutionInput, type OccurrenceCompletionInput} from './care-request.js';
import {actualPerformance, explicitOpportunity, latestDirectOpportunities,
  type CareOutcome, type MatchableOccurrence, type PerformedLocal} from './matching.js';
import {materializeCare} from './materialization.js';
import {DAY_MS, EARLY_MATCH_MINUTES, MINUTE_MS, RETROSPECTIVE_DAYS, sqlUtc} from './policy.js';
import {requireConditionSchema} from './schema.js';

export {concernResolutionInput, occurrenceCompletionInput} from './care-request.js';

type ActivityOutcome = CareOutcome | 'concern-resolved';
interface ActivityResult {
  cultivationId: string;
  occurrenceId?: string;
  careLogId?: string;
  outcome: ActivityOutcome;
}

interface CareResult {
  batchId: string | null;
  affectedPetCount: number;
  representedQuantity: number | null;
  updatedCultivationIds: string[];
  actionCode?: string;
  alreadyCompleted?: boolean;
  completedOccurrenceCount?: number;
  unscheduledCareCount?: number;
  results?: ActivityResult[];
}

interface Occurrence extends MatchableOccurrence {
  cultivationId: string;
  speciesCareActionId: string;
  timezone: string;
}

interface PhysicalCare {
  pet: RowDataPacket;
  performed: Date;
  timezone: string;
  match?: Occurrence;
}

const utcFormat = '%Y-%m-%dT%H:%i:%s.%fZ';
const markers = (values: unknown[]) => values.map(() => '?').join(',');

export function conditionWriteUnavailable(status:'absent'|'incompatible') {
  return new HttpError(503, 'Pencatatan jadwal baru belum tersedia. Hubungi pengelola.',
    status==='absent'?'CARE_CONDITION_SCHEMA_NOT_READY':'CARE_CONDITION_SCHEMA_INCOMPATIBLE');
}

function conflict() {
  return new HttpError(409, 'ID perawatan sudah dipakai untuk kegiatan atau Pet berbeda.', 'REQUEST_CONFLICT');
}

async function existingResults(db: DB, user: string, event: string) {
  const [logs, occurrences] = await Promise.all([
    rows(db,`SELECT cl.id,cl.user_cultivation_id,cl.schedule_id,cl.quantity_at_care,cl.batch_id,cl.notes,
        sca.slot_key,ca.code AS action_code
      FROM care_logs cl JOIN user_cultivations uc ON uc.id=cl.user_cultivation_id
      JOIN species_care_actions sca ON sca.id=cl.species_care_action_id JOIN care_actions ca ON ca.id=sca.care_action_id
      WHERE uc.user_id=? AND (cl.client_event_id=? OR cl.batch_id=?) ORDER BY cl.user_cultivation_id`,[user,event,event]),
    rows(db,`SELECT o.id,o.user_cultivation_id,o.outcome,o.care_log_id,
        o.completion_request_id,o.completion_fingerprint,o.concern_resolution_request_id,o.concern_resolution_fingerprint
      FROM care_schedule_occurrences o JOIN user_cultivations uc ON uc.id=o.user_cultivation_id
      WHERE uc.user_id=? AND (o.completion_request_id=? OR o.concern_resolution_request_id=?) ORDER BY o.user_cultivation_id,o.id`,[user,event,event]),
  ]);
  return {
    logs,
    completions: occurrences.filter(r => r.completion_request_id === event),
    resolutions: occurrences.filter(r => r.concern_resolution_request_id === event),
  };
}

function physicalResult(logs: Record<string,unknown>[], records: ActivityResult[], actionCode: string): CareResult {
  const cultivationIds = records.map(r => r.cultivationId);
  const completed = records.filter(r => r.occurrenceId).length;
  return {
    batchId: logs[0]?.batch_id ? String(logs[0].batch_id) : null,
    affectedPetCount: logs.length,
    representedQuantity: logs.every(r => r.quantity_at_care != null)
      ? logs.reduce((sum,r) => sum + Number(r.quantity_at_care),0) : null,
    updatedCultivationIds: cultivationIds, actionCode,
    completedOccurrenceCount: completed, unscheduledCareCount: logs.length-completed, results: records,
  };
}

function inspectionResult(occurrenceId: string, cultivationId: string, outcome: ActivityOutcome): CareResult {
  return {batchId:null,affectedPetCount:1,representedQuantity:null,updatedCultivationIds:[cultivationId],
    completedOccurrenceCount: outcome === 'concern-resolved' ? 0 : 1,unscheduledCareCount:0,
    results:[{cultivationId,occurrenceId,outcome}]};
}

type Previous = Awaited<ReturnType<typeof existingResults>>;

function replayPhysical(previous: Previous, ids: string[], fingerprint: string, input?: CareRequest) {
  const {logs, completions, resolutions} = previous;
  if (!logs.length && !completions.length && !resolutions.length) return;
  if (logs.length !== ids.length || logs.some((r,i) => String(r.user_cultivation_id) !== ids[i]) || resolutions.length) throw conflict();
  const hashes = logs.map(r => careNotes(r.notes).fingerprint);
  const matching = hashes.every(hash => hash === fingerprint);
  const priorClient = input && !hasOperationalFields(input);
  const oldWithoutHash = priorClient && input.operation !== 'bulk' && logs.length === 1 && !logs[0].batch_id &&
    logs[0].slot_key === input.slot && (!input.scheduleId || String(logs[0].schedule_id) === input.scheduleId);
  if (!matching && !(priorClient && (hashes.every(hash => hash === legacyCareFingerprint(input)) ||
    (oldWithoutHash && hashes.every(hash => !hash))))) throw conflict();
  const occurrencesByLog = new Map(completions.map(r => [String(r.care_log_id),String(r.id)]));
  if (completions.some(r => r.completion_fingerprint !== fingerprint || r.outcome !== 'care-performed' ||
    !logs.some(log => String(log.id) === String(r.care_log_id) && String(log.user_cultivation_id) === String(r.user_cultivation_id)))) throw conflict();
  return physicalResult(logs, logs.map(r => ({
    cultivationId:String(r.user_cultivation_id),careLogId:String(r.id),
    occurrenceId:occurrencesByLog.get(String(r.id)),outcome:'care-performed',
  })), logs[0].action_code);
}

async function lockPets(db: PoolConnection,user: string,ids: string[]) {
  const pets = await rows(db,`SELECT uc.*,s.name AS species_name,p.timezone AS plan_timezone,
    DATE_FORMAT(uc.started_at,'${utcFormat}') AS started_utc,DATE_FORMAT(uc.ownership_confirmed_at,'${utcFormat}') AS confirmed_utc
    FROM user_cultivations uc JOIN species s ON s.id=uc.species_id
    LEFT JOIN cultivation_care_plans p ON p.user_cultivation_id=uc.id
    WHERE uc.user_id=? AND uc.id IN (${markers(ids)}) ORDER BY uc.id FOR UPDATE OF uc`,[user,...ids]);
  if (pets.length !== ids.length) throw new HttpError(404,'Pet tidak ditemukan.');
  for (const pet of pets) assertCareEligible(pet);
  return pets;
}

async function getAction(db: DB,speciesId: string,column: 'slot'|'catalog'|'association', key: string) {
  const fields = {slot:'sca.slot_key',catalog:'ca.id',association:'sca.id'};
  const [action] = await rows(db,`SELECT sca.id,ca.code AS action_code
    FROM species_care_actions sca JOIN care_actions ca ON ca.id=sca.care_action_id
    WHERE sca.species_id=? AND ${fields[column]}=? AND sca.is_active=1 AND ca.is_active=1
    ORDER BY sca.sort_order,sca.id LIMIT 1 FOR SHARE OF sca,ca`,[speciesId,key]);
  if (!action) throw new HttpError(422,'Tindakan tidak tersedia untuk jenis ini.');
  return action;
}

async function ownedOccurrences(db: DB,user: string,ids: string[]) {
  if (!ids.length) return [];
  const records = await rows(db,`SELECT o.id,o.user_cultivation_id,o.species_care_action_id,o.timezone
    FROM care_schedule_occurrences o JOIN user_cultivations uc ON uc.id=o.user_cultivation_id
    WHERE uc.user_id=? AND o.id IN (${markers(ids)})`,[user,...ids]);
  if (records.length !== ids.length) throw new HttpError(404,'Jadwal tidak ditemukan.');
  return records;
}

function performance(pet: RowDataPacket,local: PerformedLocal | undefined, timezone: string,now: Date) {
  return actualPerformance(local,timezone,now,Math.max(Date.parse(pet.started_utc),Date.parse(pet.confirmed_utc)));
}

async function prepareOccurrenceRange(db: PoolConnection,user: string,now: Date,ids: string[],timing: {performed:Date;timezone:string}[]) {
  const dates = timing.map(item => utcToLocal(item.performed,item.timezone).date).sort();
  await materializeCare(db,user,now,{cultivationIds:ids,from:dates[0],to:dates.at(-1)});
}

async function lockCandidates(db: PoolConnection,ids: string[],actionId: string, now:Date, explicitIds: string[]): Promise<Occurrence[]> {
  const from = new Date(now.getTime()-RETROSPECTIVE_DAYS*DAY_MS);
  const until = new Date(now.getTime()+EARLY_MATCH_MINUTES*MINUTE_MS);
  const extra = explicitIds.length ? ` OR o.id IN (${markers(explicitIds)})` : '';
  const records = await rows(db,`SELECT o.id,o.user_cultivation_id,o.species_care_action_id,o.state,o.task_kind,o.timezone,
    c.id AS schedule_id,DATE_FORMAT(o.due_at_utc,'${utcFormat}') AS due,
    DATE_FORMAT(r.effective_from_utc,'${utcFormat}') AS revision_start,DATE_FORMAT(r.effective_until_utc,'${utcFormat}') AS revision_end
    FROM care_schedule_occurrences o JOIN care_schedule_revisions r ON r.id=o.revision_id
    LEFT JOIN care_schedules c ON c.id=r.care_schedule_id AND c.user_cultivation_id=o.user_cultivation_id
      AND c.species_care_action_id=o.species_care_action_id
    WHERE o.user_cultivation_id IN (${markers(ids)}) AND o.species_care_action_id=?
      AND (o.due_at_utc BETWEEN ? AND ?${extra})
    ORDER BY o.user_cultivation_id,o.id FOR UPDATE OF o`,[...ids,actionId,sqlUtc(from),sqlUtc(until),...explicitIds]);
  return records.map(r => ({id:String(r.id),cultivationId:String(r.user_cultivation_id),
    speciesCareActionId:String(r.species_care_action_id),state:r.state,taskKind:r.task_kind,timezone:fallbackTimezone(r.timezone),
    careScheduleId:r.schedule_id ? String(r.schedule_id) : undefined,
    due:Date.parse(r.due),revisionStart:Date.parse(r.revision_start),
    revisionEnd:r.revision_end ? Date.parse(r.revision_end) : undefined}));
}

async function saveCompletion(
  db: PoolConnection, occurrenceId: string, outcome: CareOutcome, event: string, fingerprint: string,
  performed: Date, note: string | undefined, careLogId: string | null, recordedAt?: string,
) {
  const [result] = await db.execute<ResultSetHeader>(`UPDATE care_schedule_occurrences
    SET state='completed',outcome=?,performed_at_utc=?,recorded_at_utc=COALESCE(?,UTC_TIMESTAMP(3)),
        completion_request_id=?,completion_fingerprint=?,completion_note=?,care_log_id=?
    WHERE id=? AND state='open'`,[outcome,sqlUtc(performed),recordedAt ?? null,event,fingerprint,note || null,careLogId,occurrenceId]);
  if (result.affectedRows !== 1) throw new HttpError(409,'Kegiatan sudah tercatat atau jadwal telah berubah.','OCCURRENCE_CHANGED');
}

async function savePhysical(
  db: PoolConnection,input: PhysicalCare[],action: RowDataPacket,event: string,fingerprint: string,operation: string,note?: string,
): Promise<CareResult> {
  const batchId = operation === 'bulk' ? event : null;
  const values = input.flatMap(({pet,performed,match,timezone}) => [
    pet.id,action.id,match?.careScheduleId ?? null,event,batchId,pet.nickname || pet.species_name,pet.quantity,
    JSON.stringify({fingerprint,operation,petMode:pet.pet_mode,memberNote:note || undefined}),sqlUtc(performed),
    utcToLocal(performed,match?.timezone ?? timezone).date,
  ]);
  const placeholders = input.map(() => '(?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3))').join(',');
  await db.execute(`INSERT INTO care_logs (user_cultivation_id,species_care_action_id,schedule_id,client_event_id,
    batch_id,pet_name_at_care,quantity_at_care,notes,performed_at,local_date,created_at)
    VALUES ${placeholders}`,values);
  const cultivatedIds = input.map(({pet}) => String(pet.id));
  const logs = await rows(db,`SELECT id,user_cultivation_id,quantity_at_care,batch_id,
    DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s.%f') AS recorded_at FROM care_logs
    WHERE client_event_id=? AND user_cultivation_id IN (${markers(cultivatedIds)}) ORDER BY user_cultivation_id`,[event,...cultivatedIds]);
  const logsByPet = new Map(logs.map(row => [String(row.user_cultivation_id),row]));
  const records: ActivityResult[] = [];
  for (const {pet,match,performed} of input) {
    const cultivationId = String(pet.id);
    const log = logsByPet.get(cultivationId);
    if (!log) throw new Error('Recorded care log not found in current transaction');
    const careLogId = String(log.id);
    if (match) await saveCompletion(db,match.id,'care-performed',event,fingerprint,performed,note,careLogId,log.recorded_at);
    records.push({cultivationId,careLogId,occurrenceId:match?.id,outcome:'care-performed'});
  }
  return physicalResult(logs,records,action.action_code);
}

export async function recordOperationalCare(db: PoolConnection,user: string,input: CareRequest,now: Date): Promise<CareResult> {
  const ids = orderedIds(input.ids);
  const fingerprint = careFingerprint(input);
  const replay = replayPhysical(await existingResults(db,user,input.event),ids,fingerprint,input);
  if (replay) return replay;
  const pets = await lockPets(db,user,ids);
  if (new Set(pets.map(pet => String(pet.species_id))).size !== 1) {
    throw new HttpError(422,'Rawat Bersama hanya untuk satu jenis budidaya.');
  }
  const explicit = {...input.occurrenceIds,...(input.occurrenceId ? {[ids[0]]:input.occurrenceId} : {})};
  if (Object.keys(explicit).some(petId => !ids.includes(petId))) throw new HttpError(422,'Pilih jadwal dari Pet yang dirawat.');
  const explicitIds = Object.values(explicit);
  const explicitRows = await ownedOccurrences(db,user,[...new Set(explicitIds)]);
  const specifiedTimezones = new Map(explicitRows.map(row => [String(row.id),fallbackTimezone(row.timezone)]));
  const [preferences] = await rows(db,'SELECT timezone FROM user_preferences WHERE user_id=?',[user]);
  const timing = pets.map(pet => {
    const selected = explicit[String(pet.id)];
    const timezone = (selected && specifiedTimezones.get(selected)) || fallbackTimezone(pet.plan_timezone ?? preferences?.timezone);
    return {performed:performance(pet,input.performedLocal,timezone,now),timezone};
  });
  await prepareOccurrenceRange(db,user,now,ids,timing);
  const action = await getAction(db,String(pets[0].species_id),input.actionId ? 'catalog' : 'slot',(input.actionId ?? input.slot)!);
  const candidates = await lockCandidates(db,ids,String(action.id),now,explicitIds);
  const inputRows: PhysicalCare[] = [];
  for (const [index,pet] of pets.entries()) {
    const valid = candidates.filter(row => row.cultivationId === String(pet.id));
    const requested = explicit[String(pet.id)];
    const {performed,timezone} = timing[index];
    let match: Occurrence | undefined;
    if (requested) {
      match = valid.find(row => row.id === requested);
      if (!match) throw new HttpError(422,'Jadwal tidak cocok dengan Pet dan tindakan yang dipilih.','OCCURRENCE_ACTION_MISMATCH');
      explicitOpportunity(match,valid,performed.getTime(),now.getTime(),'care-performed',false);
    } else {
      const latest = latestDirectOpportunities(valid,performed.getTime());
      if (input.scheduleId) {
        const selected = latest.filter(row => row.careScheduleId === input.scheduleId);
        if (selected.length !== 1) throw new HttpError(409,'Buka Jadwal dan pilih kegiatan pada tanggal yang sesuai.','OCCURRENCE_REQUIRED');
        if (selected[0].state === 'completed') return {batchId:null,affectedPetCount:0,representedQuantity:0,updatedCultivationIds:[],
          completedOccurrenceCount:0,unscheduledCareCount:0,results:[],alreadyCompleted:true};
        match = selected[0];
      } else if (latest.length === 1 && latest[0].state === 'open') {
        match = latest[0];
      }
    }
    inputRows.push({pet,performed,timezone,match});
  }
  return savePhysical(db,inputRows,action,input.event,fingerprint,input.operation,input.note);
}

export async function completeOccurrence(
  db: PoolConnection,user:string,occurrenceId:string,input:OccurrenceCompletionInput,now=new Date(),
): Promise<CareResult> {
  await requireConditionSchema(db);
  const [requested] = await ownedOccurrences(db,user,[occurrenceId]);
  const cultivationId = String(requested.user_cultivation_id);
  const fingerprint = careFingerprint({ids:[cultivationId],event:input.client_event_id,
    operation:'occurrence',occurrenceId,outcome:input.outcome,performedLocal:input.performed_local,
    note:input.note,allowUnscheduled:input.allow_unscheduled});
  const previous = await existingResults(db,user,input.client_event_id);
  if (input.outcome === 'care-performed') {
    const replay = replayPhysical(previous,[cultivationId],fingerprint);
    if (replay) return replay;
  } else if (previous.completions.length || previous.logs.length || previous.resolutions.length) {
    const [record] = previous.completions;
    if (previous.logs.length || previous.resolutions.length || previous.completions.length !== 1 ||
      String(record.id) !== occurrenceId || record.completion_fingerprint !== fingerprint) throw conflict();
    return inspectionResult(occurrenceId,cultivationId,input.outcome);
  }
  const [pet] = await lockPets(db,user,[cultivationId]);
  const timezone = fallbackTimezone(requested.timezone);
  const performed = performance(pet,input.performed_local,timezone,now);
  await prepareOccurrenceRange(db,user,now,[cultivationId],[{performed,timezone}]);
  const action = await getAction(db,String(pet.species_id),'association',String(requested.species_care_action_id));
  const alternatives = await lockCandidates(db,[cultivationId],String(action.id),now,[occurrenceId]);
  const selected = alternatives.find(row => row.id === occurrenceId);
  if (!selected) throw new HttpError(404,'Jadwal tidak ditemukan.');
  const matched = explicitOpportunity(selected,alternatives,performed.getTime(),now.getTime(),input.outcome,input.allow_unscheduled === true);
  if (input.outcome === 'care-performed') {
    return savePhysical(db,[{pet,performed,timezone,match:matched?selected:undefined}],action,
      input.client_event_id,fingerprint,'occurrence',input.note);
  }
  await saveCompletion(db,occurrenceId,input.outcome,input.client_event_id,fingerprint,performed,input.note,null);
  return inspectionResult(occurrenceId,cultivationId,input.outcome);
}

export async function resolveConcern(
  db: PoolConnection,user: string,occurrenceId: string,input: ConcernResolutionInput,
): Promise<CareResult> {
  await requireConditionSchema(db);
  const [requested] = await ownedOccurrences(db,user,[occurrenceId]);
  const cultivationId = String(requested.user_cultivation_id);
  const event = input.client_event_id;
  const fingerprint = careFingerprint({ids:[cultivationId],event,operation:'resolve-concern',occurrenceId});
  const previous = await existingResults(db,user,event);
  const response = () => inspectionResult(occurrenceId,cultivationId,'concern-resolved');
  if (previous.logs.length || previous.completions.length || previous.resolutions.length) {
    const [resolved] = previous.resolutions;
    if (previous.logs.length || previous.completions.length || previous.resolutions.length !== 1 ||
      String(resolved.id) !== occurrenceId || resolved.concern_resolution_fingerprint !== fingerprint) throw conflict();
    return response();
  }
  await lockPets(db,user,[cultivationId]);
  const [result] = await db.execute<ResultSetHeader>(`UPDATE care_schedule_occurrences
    SET concern_resolved_at_utc=GREATEST(recorded_at_utc,UTC_TIMESTAMP(3)),concern_resolution_request_id=?,concern_resolution_fingerprint=?
    WHERE id=? AND user_cultivation_id=? AND state='completed' AND outcome='checked-concern' AND concern_resolved_at_utc IS NULL`,
    [event,fingerprint,occurrenceId,cultivationId]);
  if (result.affectedRows !== 1) throw new HttpError(409,'Catatan ini tidak memiliki perhatian yang masih terbuka.','CONCERN_NOT_OPEN');
  return response();
}
