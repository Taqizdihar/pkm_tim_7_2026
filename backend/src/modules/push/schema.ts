import {inspectConditionSchema} from '../care-condition/schema.js';
import {planningReady} from '../care-planning/schema.js';
import {rows,type DB} from '../member/shared.js';
import {inspectNotificationSchema} from '../notifications/schema.js';

export type PushSchemaStatus='absent'|'incompatible'|'ready';
interface PushStorageStatus {
  status:PushSchemaStatus;
  issues:string[];
  subscriptionsReady:boolean;
  deliveriesReady:boolean;
}
const subscriptions='member_push_subscriptions';
const deliveries='member_push_deliveries';
const tables=`'${subscriptions}','${deliveries}'`;
const id='bigint unsigned:NO';
const utc='datetime(3):NO';
const optionalUtc='datetime(3):YES';
const definitions={
  [subscriptions]:{
    column:{
      id,user_id:id,endpoint_hash:'binary(32):NO',credentials:'varbinary(8192):YES',
      credential_version:'tinyint unsigned:NO',vapid_key_id:'char(64):NO',session_hash:'char(64):YES',
      installation_id:'char(36):NO',device_label:'varchar(80):NO',platform_hint:'varchar(32):YES',
      browser_hint:'varchar(32):YES',expires_at:optionalUtc,activated_at:utc,last_confirmed_at:utc,
      revoked_at:optionalUtc,revocation_reason:'varchar(48):YES',last_test_at:optionalUtc,
      active_endpoint_hash:'binary(32):YES',active_installation_id:'char(36):YES',
    },
    index:{
      PRIMARY:'0:id',uq_mps_active_endpoint:'0:active_endpoint_hash',uq_mps_active_installation:'0:user_id,active_installation_id',
      idx_mps_member_active:'1:user_id,revoked_at,id',idx_mps_active_scan:'1:revoked_at,user_id,expires_at',
      idx_mps_session:'1:user_id,session_hash,revoked_at',
    },
    reference:{user_id:'users:id:CASCADE'},
    check:{
      chk_mps_credentials:'revoked_atisnull=credentialsisnotnull',
      chk_mps_session:'revoked_atisnull=session_hashisnotnull',
      chk_mps_revocation:'revoked_atisnull=revocation_reasonisnull',
      chk_mps_confirmation:'last_confirmed_at>=activated_at',
    },
  },
  [deliveries]:{
    column:{
      id,notification_id:id,subscription_id:id,state:"enum('queued','processing','retry','accepted','skipped','failed'):NO",
      attempt_count:'tinyint unsigned:NO',queued_at:utc,next_attempt_at:utc,expires_at:utc,lease_owner:'char(36):YES',
      lease_expires_at:optionalUtc,last_attempt_at:optionalUtc,accepted_at:optionalUtc,
      last_http_status:'smallint unsigned:YES',last_failure_code:'varchar(48):YES',
    },
    index:{
      PRIMARY:'0:id',uq_mpd_delivery:'0:notification_id,subscription_id',
      idx_mpd_claim:'1:state,next_attempt_at,id',idx_mpd_lease:'1:state,lease_expires_at,id',
      idx_mpd_expiry:'1:state,expires_at,id',idx_mpd_subscription:'1:subscription_id,state,id',
    },
    reference:{notification_id:'member_notifications:id:CASCADE',subscription_id:'member_push_subscriptions:id:CASCADE'},
    check:{
      chk_mpd_lease_state:"state='processing'=lease_ownerisnotnull",
      chk_mpd_lease_metadata:'lease_ownerisnull=lease_expires_atisnull',
      chk_mpd_acceptance:"state='accepted'=accepted_atisnotnull",
      chk_mpd_expiry:'expires_at>queued_at',
    },
  },
};

const normalize=(value:unknown)=>String(value).toLowerCase()
  .replace(/_utf8mb4\\?'([a-z]+)\\?'/g,"'$1'").replace(/[\s`()]/g,'');

export async function inspectPushStorage(db:DB):Promise<PushStorageStatus> {
  const structure=await rows(db,`
    SELECT 'column' AS kind,TABLE_NAME AS table_name,COLUMN_NAME AS field,CONCAT(COLUMN_TYPE,':',IS_NULLABLE) AS details,
      EXTRA AS extra,GENERATION_EXPRESSION AS expression
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (${tables})
    UNION ALL
    SELECT 'index',TABLE_NAME,INDEX_NAME,CONCAT(NON_UNIQUE,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)),'',''
      FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (${tables})
      GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE
    UNION ALL
    SELECT 'reference',k.TABLE_NAME,k.COLUMN_NAME,CONCAT(k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE),'',''
      FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
      ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
      WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME IN (${tables}) AND k.REFERENCED_TABLE_SCHEMA=DATABASE()
    UNION ALL
    SELECT 'check',t.TABLE_NAME,t.CONSTRAINT_NAME,c.CHECK_CLAUSE,'',''
      FROM information_schema.TABLE_CONSTRAINTS t JOIN information_schema.CHECK_CONSTRAINTS c
      ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
      WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME IN (${tables}) AND t.ENFORCED='YES' AND t.CONSTRAINT_TYPE='CHECK'
  `);
  const present=new Set(structure.map(item=>item.table_name));
  const actual=new Map(structure.map(item=>[`${item.table_name}:${item.kind}:${item.field}`,item]));
  const issues:string[]=[];
  for (const [table,groups] of Object.entries(definitions)) {
    if (!present.has(table)) { issues.push(`${table} missing`); continue; }
    for (const [kind,fields] of Object.entries(groups)) {
      for (const [field,expected] of Object.entries(fields)) {
        const found=actual.get(`${table}:${kind}:${field}`)?.details;
        if ((kind==='check'?normalize(found):found)!==expected) issues.push(`${table} ${kind} ${field} expects ${expected}`);
      }
    }
    if (actual.get(`${table}:column:id`)?.extra!=='auto_increment') issues.push(`${table} id requires auto_increment`);
  }
  if (present.has(subscriptions)) {
    for (const [field,source] of [['active_endpoint_hash','endpoint_hash'],['active_installation_id','installation_id']]) {
      const generated=actual.get(`${subscriptions}:column:${field}`);
      if (generated?.extra!=='STORED GENERATED'||normalize(generated?.expression)!==`ifrevoked_atisnull,${source},null`) {
        issues.push(`${subscriptions} ${field} requires the active-row stored expression`);
      }
    }
  }
  const ready=(table:string)=>present.has(table)&&!issues.some(issue=>issue.startsWith(table+' '));
  return {status:!present.size?'absent':issues.length?'incompatible':'ready',issues,
    subscriptionsReady:ready(subscriptions),deliveriesReady:ready(deliveries)};
}

export async function inspectPushSchema(db:DB) {
  const [storage,planning,condition,notifications]=await Promise.all([
    inspectPushStorage(db),planningReady(db),inspectConditionSchema(db),inspectNotificationSchema(db),
  ]);
  const issues=[
    ...storage.issues,
    ...(!planning?['Phase 9B care planning tables are incomplete']:[]),
    ...condition.issues.map(issue=>`Phase 9C ${issue}`),
    ...notifications.issues.map(issue=>`Phase 9D ${issue}`),
  ];
  const status:PushSchemaStatus=storage.status==='absent'?'absent':issues.length?'incompatible':'ready';
  return {status,ready:status==='ready',issues,planningReady:planning,conditionStatus:condition.status,notificationStatus:notifications.status};
}

export async function pushSchemaStatus(db:DB) {
  return (await inspectPushSchema(db)).status;
}
