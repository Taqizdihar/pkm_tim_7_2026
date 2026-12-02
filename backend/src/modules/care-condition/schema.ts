import {rows,type DB} from '../member/shared.js';
import {HttpError} from '../../utils/http.js';

export type ConditionSchemaStatus = 'absent'|'incompatible'|'ready';

const tracking = 'cultivation_condition_tracking';
const revisions = 'care_schedule_revisions';
const occurrences = 'care_schedule_occurrences';
const tables = [tracking,revisions,occurrences];
const names = tables.map(table=>`'${table}'`).join(',');
const bigint='bigint unsigned', utc='datetime(3)', hash='char(64)', uuid='char(36)';
const columns: Record<string,Record<string,string>> = {
  [tracking]: {
    user_cultivation_id:bigint,tracking_started_at_utc:utc,generated_through_utc:utc,policy_version:'varchar(20)',
    created_at:utc,updated_at:utc,
  },
  [revisions]: {
    id:bigint,user_cultivation_id:bigint,source_key:'varchar(96)',source_type:"enum('custom','default')",
    care_schedule_id:bigint,default_schedule_id:bigint,care_profile_id:bigint,profile_version:'int unsigned',
    species_care_action_id:bigint,definition_json:'json',definition_fingerprint:hash,revision_number:'int unsigned',
    effective_from_utc:utc,effective_until_utc:utc,open_source_key:'varchar(96)',created_at:utc,
  },
  [occurrences]: {
    id:bigint,revision_id:bigint,user_cultivation_id:bigint,species_care_action_id:bigint,local_date:'date',local_time:'time',
    timezone:'varchar(64)',due_at_utc:utc,grace_deadline_utc:utc,label:'varchar(160)',task_kind:"enum('direct','check')",
    priority:"enum('routine','important','essential')",reason_code:'varchar(60)',instructions:'text',
    state:"enum('open','completed','cancelled')",outcome:"enum('care-performed','checked-ok','checked-concern')",
    care_log_id:bigint,performed_at_utc:utc,recorded_at_utc:utc,completion_request_id:uuid,
    completion_fingerprint:hash,completion_note:'varchar(500)',concern_resolved_at_utc:utc,
    concern_resolution_request_id:uuid,concern_resolution_fingerprint:hash,cancelled_at_utc:utc,
    cancellation_reason:'varchar(64)',created_at:utc,
  },
};
const indexes: Record<string,Record<string,string>> = {
  [tracking]: {PRIMARY:'0:user_cultivation_id'},
  [revisions]: {
    PRIMARY:'0:id',uq_c9c_revision_number:'0:user_cultivation_id,source_key,revision_number',
    uq_c9c_open_revision:'0:user_cultivation_id,open_source_key',
    idx_c9c_revision_window:'1:user_cultivation_id,effective_from_utc,effective_until_utc',
    idx_c9c_revision_action:'1:species_care_action_id,effective_until_utc',
  },
  [occurrences]: {
    PRIMARY:'0:id',uq_c9c_revision_local_date:'0:revision_id,local_date',
    uq_c9c_completion_request:'0:user_cultivation_id,completion_request_id',
    uq_c9c_concern_request:'0:user_cultivation_id,concern_resolution_request_id',uq_c9c_care_log:'0:care_log_id',
    idx_c9c_occurrence_agenda:'1:user_cultivation_id,local_date,due_at_utc',
    idx_c9c_occurrence_match:'1:user_cultivation_id,species_care_action_id,state,due_at_utc',
    idx_c9c_occurrence_state:'1:user_cultivation_id,state,due_at_utc',
    idx_c9c_occurrence_due:'1:user_cultivation_id,due_at_utc',
  },
};
const foreignKeys: Record<string,Record<string,string>> = {
  [tracking]:{user_cultivation_id:'user_cultivations:id'},
  [revisions]:{
    user_cultivation_id:'user_cultivations:id',species_care_action_id:'species_care_actions:id',
    care_schedule_id:'care_schedules:id',default_schedule_id:'species_default_schedules:id',care_profile_id:'species_care_profiles:id',
  },
  [occurrences]:{
    user_cultivation_id:'user_cultivations:id',species_care_action_id:'species_care_actions:id',
    revision_id:'care_schedule_revisions:id',care_log_id:'care_logs:id',
  },
};
const checks: Record<string,string[]> = {
  [tracking]:['chk_c9c_tracking_window'],
  [revisions]:['chk_c9c_revision_window','chk_c9c_revision_source'],
  [occurrences]:['chk_c9c_occurrence_grace','chk_c9c_occurrence_completion','chk_c9c_occurrence_cancel','chk_c9c_occurrence_concern'],
};

export async function inspectConditionSchema(db:DB):Promise<{status:ConditionSchemaStatus;issues:string[]}> {
  const structure = await rows(db,`
    SELECT 'column' AS kind,TABLE_NAME AS table_name,COLUMN_NAME AS field,COLUMN_TYPE AS details,EXTRA AS extra
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (${names})
    UNION ALL
    SELECT 'index',TABLE_NAME,INDEX_NAME,CONCAT(NON_UNIQUE,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)), ''
      FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (${names})
      GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE
    UNION ALL
    SELECT 'reference',TABLE_NAME,COLUMN_NAME,CONCAT(REFERENCED_TABLE_NAME,':',REFERENCED_COLUMN_NAME),''
      FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (${names})
        AND REFERENCED_TABLE_SCHEMA=DATABASE()
    UNION ALL
    SELECT 'check',TABLE_NAME,CONSTRAINT_NAME,ENFORCED,''
      FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (${names})
        AND CONSTRAINT_TYPE='CHECK'
  `);
  if (!structure.length) return {status:'absent',issues:tables.map(table=>`${table} missing`)};
  const actual = new Map(structure.map(part=>[`${part.kind}:${part.table_name}:${part.field}`,part]));
  const expected = [
    ['column',columns],['index',indexes],['reference',foreignKeys],
    ['check',Object.fromEntries(Object.entries(checks).map(([table,keys])=>[table,Object.fromEntries(keys.map(key=>[key,'YES']))]))],
  ] as const;
  const issues:string[]=[];
  for (const [kind,contract] of expected) {
    for (const [table,fields] of Object.entries(contract)) {
      for (const [field,type] of Object.entries(fields)) {
        if (actual.get(`${kind}:${table}:${field}`)?.details!==type) issues.push(`${table} ${kind} ${field} expects ${type}`);
      }
    }
  }
  if (!String(actual.get(`column:${revisions}:open_source_key`)?.extra).includes('STORED GENERATED')) {
    issues.push(`${revisions} open_source_key requires a stored expression`);
  }
  return {status:issues.length?'incompatible':'ready',issues};
}

export async function conditionSchemaStatus(db:DB) {
  return (await inspectConditionSchema(db)).status;
}

export async function requireConditionSchema(db: DB) {
  const status=await conditionSchemaStatus(db);
  if (status!=='ready') throw new HttpError(503,
    'Pencatatan jadwal menunggu pembaruan database. Hubungi pengelola.',
    status==='absent'?'CARE_CONDITION_SCHEMA_NOT_READY':'CARE_CONDITION_SCHEMA_INCOMPATIBLE');
}
