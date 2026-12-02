import type {PoolConnection} from 'mysql2/promise';
import type {MemberConditionData} from '../care-condition/reader.js';
import {rows} from '../member/shared.js';
import {notificationCandidates} from './candidate-resolver.js';
import {countUnread,storeReconciliation} from './repository.js';
import type {NotificationSummary} from './types.js';

export async function remindersEnabled(db:PoolConnection,user:string){
  const [preference]=await rows(db,'SELECT reminder_enabled FROM user_preferences WHERE user_id=?',[user]);
  return Boolean(Number(preference?.reminder_enabled));
}

export async function reconcileNotifications(db:PoolConnection,user:string,data:MemberConditionData):Promise<NotificationSummary>{
  const enabled=await remindersEnabled(db,user);
  if(!data.conditionEngineReady||!data.evaluatedAt)return {status:data.conditionEngineStatus,unreadCount:0,remindersEnabled:enabled};
  await storeReconciliation(db,user,notificationCandidates(data),enabled,new Date(data.evaluatedAt));
  return {status:'ready',unreadCount:await countUnread(db,user,enabled),remindersEnabled:enabled};
}
