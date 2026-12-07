import type {PoolConnection} from 'mysql2/promise';
import {parseUtc,sqlUtc} from '../care-condition/policy.js';
import {rows,type DB} from '../member/shared.js';
import {HttpError} from '../../utils/http.js';
import type {MemberNotification,NotificationCandidate,NotificationFilter} from './types.js';

const base=`FROM member_notifications n JOIN care_schedule_occurrences o ON o.id=n.occurrence_id
  JOIN user_cultivations p ON p.id=o.user_cultivation_id AND p.user_id=n.user_id`;
const current='n.dismissed_at_utc IS NULL AND n.resolved_at_utc IS NULL';
const utc="%Y-%m-%d %H:%i:%s.%f";
const toIso=(value:string|null)=>value?parseUtc(value).toISOString():undefined;
const rank=`CASE WHEN n.notification_kind='care_concern' THEN 0
  WHEN n.notification_kind='care_overdue' AND n.priority='essential' THEN 1
  WHEN n.notification_kind='care_overdue' AND n.priority='important' THEN 2
  WHEN n.notification_kind='care_due' THEN 3 ELSE 4 END`;

const projection=`n.id,n.occurrence_id,n.notification_kind,n.priority,n.title,n.body,n.resolution_reason,
    o.user_cultivation_id,DATE_FORMAT(o.local_date,'%Y-%m-%d') AS local_day,p.nickname,
    DATE_FORMAT(n.triggered_at_utc,'${utc}') AS triggered,DATE_FORMAT(n.created_at_utc,'${utc}') AS created,
    DATE_FORMAT(n.read_at_utc,'${utc}') AS read_time,DATE_FORMAT(n.dismissed_at_utc,'${utc}') AS dismissed,
    DATE_FORMAT(n.resolved_at_utc,'${utc}') AS resolved`;

function notification(row:Awaited<ReturnType<typeof rows>>[number],enabled:boolean):MemberNotification{
  const occurrenceId=String(row.occurrence_id),cultivationId=String(row.user_cultivation_id);
  return {id:String(row.id),occurrenceId,cultivationId,petName:row.nickname,kind:row.notification_kind,
    priority:row.priority,title:row.title,body:row.body,triggeredAt:toIso(row.triggered)!,createdAt:toIso(row.created)!,
    readAt:toIso(row.read_time),dismissedAt:toIso(row.dismissed),resolvedAt:toIso(row.resolved),
    resolutionReason:row.resolution_reason??undefined,actionable:enabled&&!row.dismissed&&!row.resolved,
    target:{type:'care-occurrence',occurrenceId,cultivationId,localDate:row.local_day}};
}

export async function getNotification(db:DB,user:string,id:string,enabled:boolean){
  const [record]=await rows(db,`SELECT ${projection} ${base} WHERE n.user_id=? AND n.id=?`,[user,id]);
  return record?notification(record,enabled):null;
}

export async function storeReconciliation(db:PoolConnection,user:string,candidates:NotificationCandidate[],enabled:boolean,now:Date){
  const keys=JSON.stringify(candidates.map(({occurrenceId,kind})=>({occurrenceId,kind})));
  const candidateSource=candidates.length
    ? `JSON_TABLE(?, '$[*]' COLUMNS (
        occurrence_id BIGINT UNSIGNED PATH '$.occurrenceId', kind VARCHAR(20) PATH '$.kind'
      ))`
    : '(SELECT NULL AS occurrence_id, NULL AS kind)';
  // Only a complete evaluation for this member may resolve an omitted candidate.
  await db.query(`UPDATE member_notifications n
    JOIN care_schedule_occurrences o ON o.id=n.occurrence_id
    JOIN user_cultivations p ON p.id=o.user_cultivation_id AND p.user_id=n.user_id
    LEFT JOIN ${candidateSource} candidate ON candidate.occurrence_id=o.id AND (
      candidate.kind=n.notification_kind OR (n.notification_kind='care_due' AND candidate.kind='care_overdue'))
    SET n.resolved_at_utc=GREATEST(n.created_at_utc,?),
      n.resolution_reason=CASE
        WHEN o.state='cancelled' THEN 'cancelled'
        WHEN n.notification_kind='care_concern' AND o.concern_resolved_at_utc IS NOT NULL THEN 'concern_resolved'
        WHEN n.notification_kind<>'care_concern' AND o.state='completed' THEN 'completed'
        WHEN n.notification_kind='care_due' AND candidate.kind='care_overdue' THEN 'superseded'
        ELSE 'no_longer_actionable' END
    WHERE n.user_id=? AND n.resolved_at_utc IS NULL AND (candidate.kind IS NULL OR candidate.kind<>n.notification_kind)`,
  [...(candidates.length?[keys]:[]),sqlUtc(now),user]);
  if(!enabled||!candidates.length)return;
  for(let start=0;start<candidates.length;start+=300){
    const entries=candidates.slice(start,start+300).map(item=>[user,item.occurrenceId,item.kind,item.priority,
      item.title,item.body,sqlUtc(new Date(item.triggeredAt))]);
    await db.query(`INSERT INTO member_notifications (user_id,occurrence_id,notification_kind,priority,title,body,
      triggered_at_utc) VALUES ?
      ON DUPLICATE KEY UPDATE id=member_notifications.id`,[entries]);
  }
}

export async function countUnread(db:DB,user:string,enabled:boolean){
  if(!enabled)return 0;
  const [result]=await rows(db,`SELECT COUNT(*) AS total ${base}
    WHERE n.user_id=? AND n.read_at_utc IS NULL AND ${current}`,[user]);
  return Number(result.total);
}

export interface InboxCursor {at:string;id:string;rank:number}

export async function listNotifications(db:DB,user:string,enabled:boolean,filter:NotificationFilter,limit:number,cursor?:InboxCursor){
  const priority=filter==='active'?rank:'0';
  const where=filter==='active'?enabled?current:'FALSE':filter==='unread'?'n.dismissed_at_utc IS NULL AND n.read_at_utc IS NULL':'n.dismissed_at_utc IS NULL';
  const values:unknown[]=[user];
  if(cursor)values.push(cursor.rank,cursor.rank,sqlUtc(new Date(cursor.at)),sqlUtc(new Date(cursor.at)),cursor.id);
  values.push(limit+1);
  const records=await rows(db,`SELECT ${projection},(${priority}) AS display_rank ${base}
    WHERE n.user_id=? AND (${where})
      ${cursor?`AND ((${priority})>? OR ((${priority})=? AND
        (n.triggered_at_utc<? OR (n.triggered_at_utc=? AND n.id<?))))`:''}
    ORDER BY display_rank,n.triggered_at_utc DESC,n.id DESC LIMIT ?`,values);
  const page=records.slice(0,limit);
  const items=page.map(row=>notification(row,enabled));
  const last=page.at(-1);
  const nextCursor=records.length>limit&&last?Buffer.from(JSON.stringify({
    at:toIso(last.triggered),id:String(last.id),rank:Number(last.display_rank),
  })).toString('base64url'):undefined;
  return {items,nextCursor};
}

export async function changeReadState(db:DB,user:string,action:'read'|'read-all'|'dismiss',now:Date,id?:string){
  if(id){
    const owned=await rows(db,`SELECT n.id ${base} WHERE n.user_id=? AND n.id=? FOR UPDATE OF n`,[user,id]);
    if(!owned.length)throw new HttpError(404,'Notifikasi tidak ditemukan.');
  }
  const column=action==='dismiss'?'dismissed_at_utc':'read_at_utc';
  await db.query(`UPDATE member_notifications n JOIN care_schedule_occurrences o ON o.id=n.occurrence_id
    JOIN user_cultivations p ON p.id=o.user_cultivation_id AND p.user_id=n.user_id
    SET n.${column}=GREATEST(n.created_at_utc,?)
    WHERE n.user_id=? AND n.${column} IS NULL ${id?'AND n.id=?':'AND n.dismissed_at_utc IS NULL'}`,
  [sqlUtc(now),user,...(id?[id]:[])]);
}
