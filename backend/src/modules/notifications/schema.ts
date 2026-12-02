import {rows,type DB} from '../member/shared.js';
import type {NotificationSchemaStatus} from './types.js';

const table="'member_notifications'";
const expected:Record<string,Record<string,string>>={
  column:{
    id:'bigint unsigned:NO',user_id:'bigint unsigned:NO',occurrence_id:'bigint unsigned:NO',
    notification_kind:"enum('care_due','care_overdue','care_concern'):NO",
    priority:"enum('routine','important','essential'):NO",title:'varchar(160):NO',body:'varchar(500):NO',
    triggered_at_utc:'datetime(3):NO',created_at_utc:'datetime(3):NO',read_at_utc:'datetime(3):YES',
    dismissed_at_utc:'datetime(3):YES',resolved_at_utc:'datetime(3):YES',
    resolution_reason:"enum('completed','superseded','cancelled','no_longer_actionable','concern_resolved'):YES",
  },
  index:{
    PRIMARY:'0:id',uq_mn_occurrence_kind:'0:user_id,occurrence_id,notification_kind',
    idx_mn_user_history:'1:user_id,created_at_utc,id',
    idx_mn_user_active:'1:user_id,dismissed_at_utc,resolved_at_utc,created_at_utc',
    idx_mn_user_unread:'1:user_id,read_at_utc,dismissed_at_utc,resolved_at_utc',
    idx_mn_occurrence:'1:occurrence_id,resolved_at_utc',
  },
  reference:{user_id:'users:id:CASCADE',occurrence_id:'care_schedule_occurrences:id:CASCADE'},
  check:{
    chk_mn_dismissal_time:'dismissed_at_utcisnullordismissed_at_utc>=created_at_utc',
    chk_mn_read_time:'read_at_utcisnullorread_at_utc>=created_at_utc',
    chk_mn_resolution_metadata:'resolved_at_utcisnull=resolution_reasonisnull',
    chk_mn_resolution_time:'resolved_at_utcisnullorresolved_at_utc>=created_at_utc',
    chk_mn_trigger_time:'triggered_at_utc<=created_at_utc',
  },
};
const legacyResolution='resolved_at_utcisnullandresolution_reasonisnullorresolved_at_utcisnotnullandresolution_reasonisnotnull';

export async function inspectNotificationSchema(db:DB):Promise<{status:NotificationSchemaStatus;issues:string[]}>{
  const structure=await rows(db,`
    SELECT 'column' AS kind,COLUMN_NAME AS field,CONCAT(COLUMN_TYPE,':',IS_NULLABLE) AS details,EXTRA AS extra
      FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=${table}
    UNION ALL
    SELECT 'index',INDEX_NAME,CONCAT(NON_UNIQUE,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX)),''
      FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=${table} GROUP BY INDEX_NAME,NON_UNIQUE
    UNION ALL
    SELECT 'reference',k.COLUMN_NAME,CONCAT(k.REFERENCED_TABLE_NAME,':',k.REFERENCED_COLUMN_NAME,':',r.DELETE_RULE),''
      FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r
      ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME
      WHERE k.TABLE_SCHEMA=DATABASE() AND k.TABLE_NAME=${table} AND k.REFERENCED_TABLE_SCHEMA=DATABASE()
    UNION ALL
    SELECT 'check',t.CONSTRAINT_NAME,c.CHECK_CLAUSE,''
      FROM information_schema.TABLE_CONSTRAINTS t JOIN information_schema.CHECK_CONSTRAINTS c
      ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
      WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME=${table} AND t.ENFORCED='YES' AND t.CONSTRAINT_TYPE='CHECK'
  `);
  if(!structure.length)return {status:'absent',issues:['member_notifications missing']};
  const actual=new Map(structure.map(part=>[`${part.kind}:${String(part.field).replace(/^chk_c9d_notice_/,'chk_mn_')}`,
    part.kind==='check'?String(part.details).toLowerCase().replace(/[\s`()]/g,''):part.details]));
  const issues:string[]=[];
  for(const [kind,fields] of Object.entries(expected)){
    for(const [field,definition] of Object.entries(fields)){
      const value=actual.get(`${kind}:${field}`);
      if(value!==definition&&!(field==='chk_mn_resolution_metadata'&&value===legacyResolution)) {
        issues.push(`member_notifications ${kind} ${field} expects ${definition}`);
      }
    }
  }
  const id=structure.find(part=>part.kind==='column'&&part.field==='id');
  if(id?.extra!=='auto_increment')issues.push('member_notifications id requires auto_increment');
  return {status:issues.length?'incompatible':'ready',issues};
}

export async function notificationSchemaStatus(db:DB) {
  return (await inspectNotificationSchema(db)).status;
}
