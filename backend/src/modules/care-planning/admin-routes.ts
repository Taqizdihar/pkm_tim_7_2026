import {Router} from 'express';
import type {Pool} from 'mysql2/promise';
import {z} from 'zod';
import {id} from '../member-auth/validation.js';
import {requirePlanning} from './schema.js';
import {changeProfile,createDraft,createProfileInput,profileActions,profileDetail,profileInput,profilesOverview} from './profiles.js';

export function careProfileRouter(pool: Pool) {
  const router = Router();
  router.use(async (_req,_res,next)=>{await requirePlanning(pool);next();});
  router.get('/',async (_req,res)=>res.json({success:true,data:await profilesOverview(pool)}));
  router.get('/species/:id/actions',async(req,res)=>res.json({success:true,data:await profileActions(pool,id.parse(req.params.id))}));
  router.get('/:id',async (req,res)=>res.json({success:true,data:await profileDetail(pool,id.parse(req.params.id))}));
  router.post('/',async (req,res)=>{
    const {speciesId,...input}=createProfileInput.parse(req.body);
    res.status(201).json({success:true,data:await createDraft(pool,res.locals.admin.id,speciesId,input)});
  });
  router.patch('/:id',async(req,res)=>res.json({success:true,data:
    await changeProfile(pool,res.locals.admin.id,id.parse(req.params.id),'edit',profileInput.parse(req.body))}));
  for (const operation of ['clone','publish','retire'] as const) {
    router.post(`/:id/${operation}`,async(req,res)=>{
      if (operation==='clone') z.object({}).strict().parse(req.body);
      else z.object({confirmed:z.literal(true)}).strict().parse(req.body);
      res.json({success:true,data:await changeProfile(pool,res.locals.admin.id,id.parse(req.params.id),operation)});
    });
  }
  return router;
}
