import type {Response, Router} from 'express';
import type {Pool} from 'mysql2/promise';
import {z} from 'zod';
import {validDate} from '../care-planning/recurrence.js';
import type {MemberAuth} from '../member-auth/service.js';
import {id} from '../member-auth/validation.js';
import {HttpError} from '../../utils/http.js';
import {DAY_MS,MAX_AGENDA_DAYS} from './policy.js';
import {loadMemberConditions,readInspections} from './reader.js';
import {retryCareDeadlock} from './mutation.js';
import {requireConditionSchema} from './schema.js';
import {planningReady} from '../care-planning/schema.js';

const localDate=z.string().refine(validDate,'Tanggal tidak valid.');
const agendaQuery=z.object({from:localDate.optional(),to:localDate.optional(),cultivationId:id.optional()}).strict()
  .refine(value=>{
    if(!value.from||!value.to)return !value.from&&!value.to;
    const days=(Date.parse(value.to)-Date.parse(value.from))/DAY_MS+1;
    return days>0&&days<=MAX_AGENDA_DAYS;
  },`Pilih rentang hingga ${MAX_AGENDA_DAYS} hari.`);
const inspectionQuery=z.object({cultivationId:id.optional(),offset:z.coerce.number().int().min(0).max(1_000_000).default(0)}).strict();

export function mountConditionReads(router:Router,pool:Pool,auth:MemberAuth,clock:()=>Date=()=>new Date()) {
  const user=(res:Response):string=>res.locals.member.id;
  const requireReady=async()=>{
    await requireConditionSchema(pool);
    if(!await planningReady(pool))throw new HttpError(503,'Skema perencanaan perlu diperiksa pengelola.','CARE_CONDITION_SCHEMA_INCOMPATIBLE');
  };
  const read=(res:Response,options:{cultivationId?:string;from?:string;to?:string})=>
    retryCareDeadlock(()=>auth.mutate(user(res),res.locals.memberToken,db=>
      loadMemberConditions(db,user(res),clock(),{...options,schemaStatus:'ready'})));
  router.get('/cultivations/:id/condition',async(req,res)=>{
    const key=id.parse(req.params.id);
    await requireReady();
    const response=await read(res,{cultivationId:key});
    res.json({success:true,data:response.careConditions[key]??null});
  });
  router.get('/care-occurrences',async(req,res)=>{
    const options=agendaQuery.parse(req.query);
    await requireReady();
    const {careOccurrences,evaluatedAt,nextEvaluationAt,historyIncomplete,earliestTrackingDate}=await read(res,options);
    res.json({success:true,data:{items:careOccurrences,evaluatedAt,nextEvaluationAt,historyIncomplete,earliestTrackingDate}});
  });
  router.get('/care-inspections',async(req,res)=>{
    const {cultivationId,offset}=inspectionQuery.parse(req.query);
    await requireReady();
    res.json({success:true,data:await readInspections(pool,user(res),cultivationId,offset,clock())});
  });
}
