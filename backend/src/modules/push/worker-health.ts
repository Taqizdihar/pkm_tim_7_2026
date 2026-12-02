import type {Pool} from 'mysql2/promise';
import {careNotes,rows} from '../member/shared.js';
import type {PushConfig} from './config.js';
import {pushSchemaStatus} from './schema.js';

const heartbeatKey='push_worker_status_v1';

interface Heartbeat {
  at:string;
  cursor:string;
  vapidKeyId:string;
  degraded:boolean;
  lastSuccessfulEvaluation?:string;
  lastSuccessfulDelivery?:string;
}

async function readHeartbeat(pool:Pool) {
  const [row]=await rows(pool,'SELECT value_json FROM app_settings WHERE setting_key=? AND is_public=0',[heartbeatKey]);
  return careNotes(row?.value_json);
}

export async function readWorkerCursor(pool:Pool,keyId:string) {
  const {cursor,vapidKeyId}=await readHeartbeat(pool);
  return vapidKeyId===keyId&&typeof cursor==='string'&&/^\d{1,20}$/.test(cursor)?cursor:'0';
}

export async function writeWorkerHeartbeat(pool:Pool,value:Heartbeat) {
  await pool.execute(`INSERT INTO app_settings (setting_key,value_json,description,is_public) VALUES (?,CAST(? AS JSON),?,0)
    ON DUPLICATE KEY UPDATE value_json=IF(JSON_UNQUOTE(JSON_EXTRACT(value_json,'$.vapidKeyId'))=?,
      JSON_MERGE_PATCH(value_json,VALUES(value_json)),VALUES(value_json)),is_public=0`,
  [heartbeatKey,JSON.stringify(value),'Dewi Sri background push worker',value.vapidKeyId]);
}

export interface PushWorkerHealth {
  workerStatus:'running'|'stopped'|'unknown';
  degraded:boolean;
  lastSuccessfulEvaluation?:string;
  lastSuccessfulDelivery?:string;
  counts?:{pending:number;retry:number;failed:number};
}

function timestamp(value:unknown) {
  if(typeof value!=='string'||value.length!==24||!Number.isFinite(Date.parse(value)))return undefined;
  const iso=new Date(value).toISOString();
  return iso===value?iso:undefined;
}

export async function readPushWorkerHealth(pool:Pool,config:PushConfig,now=new Date(),
  options:{verifiedSchema?:boolean;includeCounts?:boolean}={}):Promise<PushWorkerHealth> {
  if(!config.workerEnabled)return {workerStatus:'stopped',degraded:false};
  if(config.status!=='configured'||!config.vapid)return {workerStatus:'unknown',degraded:false};
  try {
    if(!options.verifiedSchema&&await pushSchemaStatus(pool)!=='ready')return {workerStatus:'unknown',degraded:false};
    const heartbeat=await readHeartbeat(pool);
    const saved=heartbeat.vapidKeyId===config.vapid.keyId?heartbeat:{};
    const at=timestamp(saved.at);
    const age=at?now.getTime()-Date.parse(at):Infinity;
    const validWindow=Math.max(120_000,config.intervalMs*3+config.leaseSeconds*1000);
    const health:PushWorkerHealth={workerStatus:age>=-5000&&age<=validWindow?'running':'stopped',degraded:saved.degraded===true,
      lastSuccessfulEvaluation:timestamp(saved.lastSuccessfulEvaluation),lastSuccessfulDelivery:timestamp(saved.lastSuccessfulDelivery)};
    if(options.includeCounts!==false) {
      const [counts]=await rows(pool,`SELECT SUM(state IN ('queued','retry','processing')) AS pending,
        SUM(state='retry') AS retry,SUM(state='failed') AS failed FROM member_push_deliveries
        WHERE state IN ('queued','retry','processing','failed')`);
      health.counts={pending:Number(counts?.pending??0),retry:Number(counts?.retry??0),failed:Number(counts?.failed??0)};
    }
    return health;
  } catch {
    return {workerStatus:'unknown',degraded:false};
  }
}
