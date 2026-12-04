import {Router,type Response} from 'express';
import {z} from 'zod';
import type {Pool,PoolConnection} from 'mysql2/promise';
import type {MemberAuth} from '../member-auth/service.js';
import {id} from '../member-auth/validation.js';
import {HttpError} from '../../utils/http.js';
import {bootstrap} from './data.js';
import {rows,requirePetSchema} from './shared.js';
import {archivePet,archiveReasons,confirmPetInput,createPet,createPetInput,listPets,petInfo,restorePet,savePet,selectionInput,selectPet} from './pets.js';
import {bulkInput,individualCareInput,performCare,recordCare} from './care.js';
import {disableSchedule,saveSchedule,scheduleInput,schedules} from './scheduling.js';
import {mountCarePlanning} from '../care-planning/member-routes.js';
import {completeOccurrence,concernResolutionInput,occurrenceCompletionInput,resolveConcern} from '../care-condition/completion.js';
import {conditionSchemaStatus} from '../care-condition/schema.js';
import {materializeCare} from '../care-condition/materialization.js';
import {mountConditionReads} from '../care-condition/read-routes.js';
import {retryCareDeadlock,synchronizeConditionMutation} from '../care-condition/mutation.js';
import {loadMemberConditions} from '../care-condition/reader.js';

export function petRouter(pool:Pool,auth:MemberAuth,bulkLimit=50,clock=()=>new Date()){
  const router=Router(),event=z.string().uuid();
  const user=(res:Response):string=>res.locals.member.id;
  const mutate=<T>(res:Response,action:(db:PoolConnection)=>Promise<T>)=>
    retryCareDeadlock(()=>auth.mutate(user(res),res.locals.memberToken,action));
  const change=<T>(res:Response,petId:string,action:(db:PoolConnection,now:Date)=>Promise<T>)=>
    mutate(res,db=>synchronizeConditionMutation(db,user(res),[petId],now=>action(db,now),clock()));
  const result=async(res:Response,extra:Record<string,unknown>={})=>{
    const data=await bootstrap(pool,user(res),clock);
    const careResult=extra.careResult as {results?:{cultivationId:string}[]}|undefined;
    if (careResult?.results) {
      const conditionByPet=new Map(data.cultivations.map(p=>[p.id,p.condition?.status]));
      extra={...extra,careResult:{...careResult,results:careResult.results.map(p=>({...p,conditionStatus:conditionByPet.get(p.cultivationId)}))}};
    }
    return res.json({success:true,data:{...data,bulkCareMaxPets:bulkLimit,...extra}});
  };
  router.use(['/cultivations','/schedules','/care-occurrences','/care-inspections'],async(_req,_res,next)=>{await requirePetSchema(pool);next();});
  mountCarePlanning(router,pool,mutate,result,clock);
  mountConditionReads(router,pool,auth,clock);
  router.get('/cultivations',async(_req,res)=>{
    const pets=await listPets(pool,user(res));
    const {careConditions}=await loadMemberConditions(pool,user(res),clock,{categories:new Map(pets.map(p=>[p.id,p.species.type]))});
    const data=pets.map(pet=>{
      const condition=careConditions[pet.id];
      return condition?{...pet,visualState:condition.visualState,condition}:pet;
    });
    res.json({success:true,data});
  });
  router.post('/cultivations',async(req,res)=>{
    const b=createPetInput.parse(req.body);
    const key=await mutate(res,async db=>{
      const schema=await conditionSchemaStatus(db);
      if(schema==='incompatible')throw new HttpError(503,'Skema kondisi perawatan perlu diperbarui.','CARE_CONDITION_SCHEMA_INCOMPATIBLE');
      const now=clock();
      const key=await createPet(db,user(res),b);const pet=(await listPets(db,user(res))).find(p=>p.id===key)!;
      if(pet.status==='active'&&pet.species.type)await selectPet(db,user(res),pet.species.type,key);
      if(schema==='ready')await materializeCare(db,user(res),now,{cultivationIds:[key]});
      return key;
    });
    await result(res,{createdCultivationId:key});
  });
  router.put('/cultivations/selection',async(req,res)=>{const b=selectionInput.parse(req.body);await mutate(res,db=>selectPet(db,user(res),b.type,b.cultivation_id));await result(res);});
  router.post('/cultivations/bulk-care',async(req,res)=>{
    const b=bulkInput(bulkLimit).parse(req.body);
    const careResult=await mutate(res,db=>recordCare(db,user(res),{ids:b.cultivation_ids,actionId:b.care_action_id,event:b.client_event_id,
      operation:'bulk',performedLocal:b.performed_local,note:b.note,occurrenceIds:b.occurrence_ids},clock()));
    await result(res,{careResult});
  });
  router.get('/cultivations/:id',async(req,res)=>{
    const key=id.parse(req.params.id);
    const pet=(await listPets(pool,user(res))).find(p=>p.id===key);
    if(!pet)throw new HttpError(404,'Pet tidak ditemukan.');
    const {careConditions}=await loadMemberConditions(pool,user(res),clock,{cultivationId:key,categories:new Map([[key,pet.species.type]])});
    const condition=careConditions[key];
    res.json({success:true,data:condition?{...pet,condition,visualState:condition.visualState}:pet});
  });
  router.patch('/cultivations/:id',async(req,res)=>{const key=id.parse(req.params.id),b=petInfo.parse(req.body);await mutate(res,db=>savePet(db,user(res),key,b));await result(res);});
  router.post('/cultivations/:id/confirm',async(req,res)=>{const key=id.parse(req.params.id),b=confirmPetInput.parse(req.body);await change(res,key,db=>savePet(db,user(res),key,b,true));await result(res);});
  router.post('/cultivations/:id/archive',async(req,res)=>{const key=id.parse(req.params.id),b=z.object({reason:z.enum(archiveReasons)}).strict().parse(req.body);await change(res,key,db=>archivePet(db,user(res),key,b.reason));await result(res);});
  router.post('/cultivations/:id/restore',async(req,res)=>{const key=id.parse(req.params.id);z.object({}).strict().parse(req.body);await change(res,key,db=>restorePet(db,user(res),key));await result(res);});
  router.post('/cultivations/:id/care-actions',async(req,res)=>{
    const key=id.parse(req.params.id),b=individualCareInput.parse(req.body);
    const careResult=await mutate(res,db=>recordCare(db,user(res),{ids:[key],slot:b.slot,event:b.client_event_id,operation:'individual',
      performedLocal:b.performed_local,note:b.note,occurrenceId:b.occurrence_id},clock()));
    await result(res,{careResult});
  });
  router.get('/schedules',async(_req,res)=>res.json({success:true,data:await schedules(pool,user(res),clock())}));
  router.post('/schedules',async(req,res)=>{
    const b=scheduleInput.parse(req.body);
    await change(res,b.cultivation_id,(db,now)=>saveSchedule(db,user(res),b,undefined,now));
    await result(res);
  });
  router.patch('/schedules/:id',async(req,res)=>{
    const key=id.parse(req.params.id);
    const disable=z.object({enabled:z.literal(false)}).strict().safeParse(req.body).success;
    if(disable)await mutate(res,async db=>{
      const [schedule]=await rows(db,`SELECT cs.user_cultivation_id FROM care_schedules cs
        JOIN user_cultivations uc ON uc.id=cs.user_cultivation_id WHERE cs.id=? AND uc.user_id=?`,[key,user(res)]);
      if(!schedule)throw new HttpError(404,'Jadwal tidak ditemukan.');
      await synchronizeConditionMutation(db,user(res),[String(schedule.user_cultivation_id)],()=>disableSchedule(db,user(res),key),clock());
    });
    else {
      const b=scheduleInput.parse(req.body);
      await change(res,b.cultivation_id,(db,now)=>saveSchedule(db,user(res),b,key,now));
    }
    await result(res);
  });
  router.post('/schedules/:id/complete',async(req,res)=>{
    const key=id.parse(req.params.id),b=z.object({client_event_id:event}).strict().parse(req.body);
    const careResult=await mutate(res,async db=>{
      const s=(await rows(db,`SELECT cs.user_cultivation_id,sca.slot_key FROM care_schedules cs JOIN user_cultivations uc ON uc.id=cs.user_cultivation_id JOIN species_care_actions sca ON sca.id=cs.species_care_action_id WHERE cs.id=? AND uc.user_id=?`,[key,user(res)]))[0];
      if(!s)throw new HttpError(404,'Jadwal tidak ditemukan.');return performCare(db,user(res),String(s.user_cultivation_id),s.slot_key,b.client_event_id,key,clock());
    });await result(res,{careResult});
  });
  router.post('/care-occurrences/:id/complete',async(req,res)=>{
    const key=id.parse(req.params.id),body=occurrenceCompletionInput.parse(req.body);
    const careResult=await mutate(res,db=>completeOccurrence(db,user(res),key,body,clock()));
    await result(res,{careResult});
  });
  router.post('/care-occurrences/:id/resolve-concern',async(req,res)=>{
    const key=id.parse(req.params.id),body=concernResolutionInput.parse(req.body);
    await mutate(res,db=>resolveConcern(db,user(res),key,body));
    await result(res);
  });
  return router;
}
