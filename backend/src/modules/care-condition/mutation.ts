import type {PoolConnection} from 'mysql2/promise';
import {HttpError} from '../../utils/http.js';
import {conditionSchemaStatus} from './schema.js';
import {materializeCare} from './materialization.js';

export async function retryCareDeadlock<T>(runTransaction:()=>Promise<T>):Promise<T> {
  try {return await runTransaction();}
  catch (error) {
    if ((error as {code?:string}|null)?.code!=='ER_LOCK_DEADLOCK') throw error;
  }
  // The first transaction has rolled back. Start a new one for the single retry.
  return runTransaction();
}

export async function synchronizeConditionMutation<T>(
  db:PoolConnection,userId:string,cultivationIds:string[],
  mutate:(now:Date)=>Promise<T>, now=new Date(),
):Promise<T> {
  const schema=await conditionSchemaStatus(db);
  if(schema==='incompatible') throw new HttpError(503,'Skema kondisi perawatan perlu diperbarui.','CARE_CONDITION_SCHEMA_INCOMPATIBLE');
  const tracked=schema==='ready'&&cultivationIds.length>0;
  if(tracked)await materializeCare(db,userId,now,{cultivationIds});
  const result=await mutate(now);
  if(tracked)await materializeCare(db,userId,now,{cultivationIds});
  return result;
}
