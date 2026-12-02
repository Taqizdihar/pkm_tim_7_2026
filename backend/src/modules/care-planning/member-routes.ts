import type {Router,Response} from 'express';
import type {Pool,PoolConnection} from 'mysql2/promise';
import {id} from '../member-auth/validation.js';
import {requirePlanning} from './schema.js';
import {acceptInput,acceptPlan,changeMode,contextPatch,getCarePlan,modeInput,updatePlan} from './plans.js';
import {synchronizeConditionMutation} from '../care-condition/mutation.js';

export function mountCarePlanning(
  router: Router,pool: Pool,
  mutate: <T>(res: Response,action:(db:PoolConnection)=>Promise<T>)=>Promise<T>,
  result: (res:Response)=>Promise<unknown>,
  clock=()=>new Date(),
) {
  const planPath='/cultivations/:id/care-plan',effectivePath='/cultivations/:id/effective-schedules';
  router.use([planPath,effectivePath],async(_req,_res,next)=>{await requirePlanning(pool);next();});
  router.get(planPath,async(req,res)=>{
    res.json({success:true,data:await getCarePlan(pool,res.locals.member.id,id.parse(req.params.id))});
  });
  router.get(effectivePath,async(req,res)=>{
    const {effective}=await getCarePlan(pool,res.locals.member.id,id.parse(req.params.id));
    res.json({success:true,data:effective});
  });
  router.post(`${planPath}/accept`,async(req,res)=>{
    const petId=id.parse(req.params.id),input=acceptInput.parse(req.body);
    const user=res.locals.member.id;
    await mutate(res,db=>synchronizeConditionMutation(db,user,[petId],now=>acceptPlan(db,user,petId,input,now),clock()));
    await result(res);
  });
  router.patch(`${planPath}/context`,async(req,res)=>{
    const petId=id.parse(req.params.id),input=contextPatch.parse(req.body);
    const user=res.locals.member.id;
    await mutate(res,db=>synchronizeConditionMutation(db,user,[petId],()=>updatePlan(db,user,petId,input),clock()));
    await result(res);
  });
  router.put(`${planPath}/actions/:actionId`,async(req,res)=>{
    const petId=id.parse(req.params.id),action=id.parse(req.params.actionId),{mode}=modeInput.parse(req.body);
    const user=res.locals.member.id;
    await mutate(res,db=>synchronizeConditionMutation(db,user,[petId],()=>changeMode(db,user,petId,action,mode),clock()));
    await result(res);
  });
}
