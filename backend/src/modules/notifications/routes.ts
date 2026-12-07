import type {Response,Router} from 'express';
import type {Pool,PoolConnection} from 'mysql2/promise';
import {z} from 'zod';
import {loadMemberConditions} from '../care-condition/reader.js';
import {conditionSchemaStatus} from '../care-condition/schema.js';
import {planningReady} from '../care-planning/schema.js';
import type {MemberAuth} from '../member-auth/service.js';
import {id} from '../member-auth/validation.js';
import {HttpError} from '../../utils/http.js';
import {notificationSchemaStatus} from './schema.js';
import {reconcileNotifications,remindersEnabled} from './reconciliation.js';
import {changeReadState,countUnread,getNotification,listNotifications} from './repository.js';
import {notificationFilters} from './types.js';

const query=z.object({filter:z.enum(notificationFilters).default('all'),
  limit:z.coerce.number().int().min(1).max(50).default(20),
  cursor:z.string().max(200).regex(/^[A-Za-z0-9_-]+$/).optional()}).strict();
const cursorInput=z.object({at:z.string().datetime(),id,rank:z.number().int().min(0).max(4)}).strict();
function decodeCursor(value?:string){
  if(!value)return undefined;
  try{return cursorInput.parse(JSON.parse(Buffer.from(value,'base64url').toString('utf8')));}
  catch{throw new HttpError(422,'Posisi daftar notifikasi tidak valid.');}
}

export function mountNotificationRoutes(router:Router,pool:Pool,auth:MemberAuth,clock:()=>Date){
  const actor=(res:Response):string=>res.locals.member.id;
  const run=<T>(res:Response,action:(db:PoolConnection,user:string,now:Date)=>Promise<T>)=>
    auth.mutate(actor(res),res.locals.memberToken,db=>action(db,actor(res),clock()));
  const reconcile=async(db:PoolConnection,user:string,now:Date,allowStored=false)=>{
    const schema=await notificationSchemaStatus(db);
    const status=schema==='ready'?await conditionSchemaStatus(db):schema;
    if(status!=='ready'||!await planningReady(db))return {
      status:status==='ready'?'incompatible' as const:status,unreadCount:0,remindersEnabled:await remindersEnabled(db,user),
    };
    const refresh=async()=>reconcileNotifications(db,user,await loadMemberConditions(db,user,now,{schemaStatus:'ready'}));
    if(!allowStored)return refresh();
    await db.query('SAVEPOINT notification_inbox_refresh');
    try {
      return await refresh();
    } catch(error) {
      const code=(error as {code?:unknown})?.code;
      console.warn('Notification inbox refresh failed', typeof code==='string'&&/^[A-Z0-9_]{1,64}$/.test(code)?code:'UNKNOWN');
      await db.query('ROLLBACK TO SAVEPOINT notification_inbox_refresh');
      const enabled=await remindersEnabled(db,user);
      return {status:'ready' as const,unreadCount:await countUnread(db,user,enabled),remindersEnabled:enabled};
    } finally {
      await db.query('RELEASE SAVEPOINT notification_inbox_refresh');
    }
  };
  router.get('/notifications/unread-count',async(_req,res)=>{
    res.json({success:true,data:await run(res,(db,user,now)=>reconcile(db,user,now,true))});
  });
  router.get('/notifications',async(req,res)=>{
    const {filter,limit,cursor}=query.parse(req.query),after=decodeCursor(cursor);
    const data=await run(res,async(db,user,now)=>{
      const summary=await reconcile(db,user,now,true);
      return {...summary,...(summary.status==='ready'?await listNotifications(db,user,summary.remindersEnabled,filter,limit,after):{items:[]})};
    });
    res.json({success:true,data});
  });
  router.get('/notifications/:id',async(req,res)=>{
    res.set('Cache-Control','private, no-store');
    const key=id.parse(req.params.id);
    const item=await run(res,async(db,user,now)=>{
      const summary=await reconcile(db,user,now);
      if(summary.status!=='ready')return null;
      return getNotification(db,user,key,summary.remindersEnabled);
    });
    if(!item)throw new HttpError(404,'Pengingat ini sudah tidak tersedia.');
    res.json({success:true,data:item});
  });
  const change=async(res:Response,action:'read'|'read-all'|'dismiss',key?:string)=>{
    const data=await run(res,async(db,user,now)=>{
      if(await notificationSchemaStatus(db)!=='ready'||await conditionSchemaStatus(db)!=='ready')
        throw new HttpError(503,'Notifikasi sedang disiapkan.','NOTIFICATION_SCHEMA_NOT_READY');
      await changeReadState(db,user,action,now,key);
      return reconcileNotifications(db,user,await loadMemberConditions(db,user,now,{schemaStatus:'ready'}));
    });
    res.json({success:true,data});
  };
  router.patch('/notifications/:id/read',async(req,res)=>change(res,'read',id.parse(req.params.id)));
  router.post('/notifications/read-all',async(_req,res)=>change(res,'read-all'));
  router.patch('/notifications/:id/dismiss',async(req,res)=>change(res,'dismiss',id.parse(req.params.id)));
}
