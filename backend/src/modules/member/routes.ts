import { Router, type Response } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import type { Pool, PoolConnection } from 'mysql2/promise';
import type { MemberAuth } from '../member-auth/service.js';
import { id } from '../member-auth/validation.js';
import { HttpError } from '../../utils/http.js';
import { rows,bootstrap,profile,progress,journal,owned } from './data.js';
import { avatarProfileUpdate, profileUpdate, updateProfile } from './profile-update.js';
import {petRouter} from './pet-routes.js';
import { discardUnrecordedPhoto, readPrivatePhoto, recordPrivateImage, stagePrivateImage } from './media.js';
import type { PhotoCdn } from '../../integrations/cdn/client.js';
import { conversation,generateTurn,newConversation,messageInput } from './chat.js';
import { createAI, type AIService } from '../../integrations/ai/router.js';
import { memberReply } from '../../integrations/ai/style.js';
import {timezoneInput} from '../care-planning/validation.js';
import {careNotes} from './shared.js';
import {mountNotificationRoutes} from '../notifications/routes.js';
import type { WeatherService } from '../weather/service.js';
import { mountTutorialProgressRoutes } from './tutorial-progress.js';
import { mountCultivationProgressRoutes } from './cultivation-progress.js';
import { petTypes } from '../catalog/pet-types.js';

const page=z.object({offset:z.coerce.number().int().min(0).max(1000000).default(0)}).strict();
const prefs=z.object({region:z.string().trim().max(160).optional(),careFocus:z.array(z.enum(['tanaman','ikan','ayam'])).min(1).max(3).optional(),
  textSize:z.enum(['small','medium','large']).optional(),soundEnabled:z.boolean().optional(),reminderEnabled:z.boolean().optional(),language:z.literal('Indonesia').optional(),
  activePetType:z.enum(petTypes).optional(),cultivationTimezone:timezoneInput.optional(),
  cultivationTimezoneSource:z.enum(['manual','device']).optional()}).strict()
  .refine(value=>!value.cultivationTimezoneSource||!!value.cultivationTimezone,'Isi zona waktu yang dikonfirmasi.');
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1,fields:0}}).single('image');
const avatarUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1,fields:1,fieldSize:4096}}).single('image');

export function memberRouter(pool:Pool,auth:MemberAuth,root:string,ai:AIService=createAI(),bulkLimit=50,clock=()=>new Date(),weather?:WeatherService,cdn?:PhotoCdn) {
  const router=Router();
  router.use(petRouter(pool,auth,bulkLimit,clock));
  mountNotificationRoutes(router,pool,auth,clock);
  mountTutorialProgressRoutes(router,pool,auth,clock);
  mountCultivationProgressRoutes(router,pool,auth,clock);
  const user=(res:Response):string=>res.locals.member.id;
  const mutate=<T>(res:Response,action:(db:PoolConnection)=>Promise<T>)=>auth.mutate(user(res),res.locals.memberToken,action);
  router.get('/bootstrap',async(_req,res)=>res.json({success:true,data:{...await bootstrap(pool,user(res),clock),bulkCareMaxPets:bulkLimit}}));
  router.get('/profile',async(_req,res)=>res.json({success:true,data:await profile(pool,user(res))}));
  router.patch('/profile',async(req,res)=>{
    const changes=profileUpdate.parse(req.body);
    await mutate(res,db=>updateProfile(db,user(res),changes));
    res.json({success:true,data:await profile(pool,user(res))});
  });
  router.post('/profile/avatar',avatarUpload,async(req,res)=>{
    const image=req.file;
    if(!image) throw new HttpError(422,'Pilih gambar.');
    const changes=avatarProfileUpdate(req.body);
    const staged=await stagePrivateImage(root,image.buffer,cdn);
    await mutate(res,async db=>{
      await updateProfile(db,user(res),changes);
      await recordPrivateImage(db,user(res),staged,'Foto profil');
      await db.execute('UPDATE users SET avatar_url=? WHERE id=?',[staged.storagePath,user(res)]);
    }).catch(async error=>{await discardUnrecordedPhoto(pool,staged.storagePath,staged);throw error;});
    res.json({success:true,data:{storagePath:staged.storagePath}});
  });
  router.get('/media/:filename',async(req,res)=>{
    const filename=z.string().regex(/^[a-f0-9-]{36}\.webp$/).parse(req.params.filename);
    const [asset]=await rows(pool,`SELECT a.original_name FROM media_assets a WHERE a.storage_path=? AND a.uploaded_by=? AND a.visibility='private'
      AND (EXISTS(SELECT 1 FROM users u WHERE u.id=? AND u.avatar_url=a.storage_path)
        OR EXISTS(SELECT 1 FROM chat_messages m JOIN chat_conversations c ON c.id=m.conversation_id WHERE m.media_asset_id=a.id AND c.user_id=?))`,
      [`/api/v1/member/media/${filename}`,user(res),user(res),user(res)]);
    if(!asset) throw new HttpError(404,'Gambar tidak ditemukan.');
    const image=await readPrivatePhoto(root,filename,asset.original_name,cdn);
    res.set('Cache-Control','private, no-store').type('image/webp').send(image);
  });
  router.get('/preferences',async(_req,res)=>res.json({success:true,data:await profile(pool,user(res))}));
  router.patch('/preferences',async(req,res)=>{
    const b=prefs.parse(req.body);
    await mutate(res,async db=>{
      const columns:Record<string,string>={region:'region',careFocus:'care_focus_json',textSize:'text_size',soundEnabled:'sound_enabled',reminderEnabled:'reminder_enabled'};
      for(const [key,value] of Object.entries(b)) if(columns[key]) await db.execute(`UPDATE user_preferences SET ${columns[key]}=? WHERE user_id=?`,[key==='careFocus'?JSON.stringify(value):value,user(res)]);
      if(b.activePetType||b.cultivationTimezone) {
        const p=careNotes((await rows(db,'SELECT preferences_json FROM user_preferences WHERE user_id=?',[user(res)]))[0].preferences_json);
        if(b.activePetType) p.activePetType=b.activePetType;
        if(b.cultivationTimezone){
          p.cultivationTimezoneConfirmed=true;
          p.cultivationTimezoneSource=b.cultivationTimezoneSource??'manual';
          await db.execute('UPDATE user_preferences SET timezone=? WHERE user_id=?',[b.cultivationTimezone,user(res)]);
        }
        await db.execute('UPDATE user_preferences SET preferences_json=? WHERE user_id=?',[JSON.stringify(p),user(res)]);
      }
    });res.json({success:true,data:await profile(pool,user(res))});
  });
  router.get('/journal',async(req,res)=>res.json({success:true,data:await journal(pool,user(res),page.parse(req.query).offset)}));
  router.get('/progress',async(_req,res)=>res.json({success:true,data:await progress(pool,user(res))}));
  router.get('/chat/capabilities',(_req,res)=>res.json({success:true,data:ai.capabilities()}));
  const consultationLimit=rateLimit({windowMs:60000,limit:ai.rateLimit,keyGenerator:(_req,res)=>user(res),standardHeaders:'draft-8',legacyHeaders:false,
    message:{success:false,error:{code:'RATE_LIMIT',message:'Terlalu banyak pertanyaan. Coba lagi satu menit kemudian.'}}});
  router.get('/chat/conversations',async(req,res)=>{
    const offset=page.parse(req.query).offset;
    const list=await rows(pool,`SELECT c.id,c.title,c.updated_at,last_message.content AS snippet,last_message.role AS snippet_role
      FROM chat_conversations c LEFT JOIN chat_messages last_message
        ON last_message.id=(SELECT m.id FROM chat_messages m WHERE m.conversation_id=c.id ORDER BY m.id DESC LIMIT 1)
      WHERE c.user_id=? ORDER BY c.updated_at DESC,c.id DESC LIMIT 20 OFFSET ?`,[user(res),offset]);
    res.json({success:true,data:list.map(({snippet_role,...c})=>({...c,id:String(c.id),
      snippet:snippet_role==='assistant'?memberReply(c.snippet):c.snippet,
      updatedAt:c.updated_at instanceof Date?new Date(c.updated_at.getTime()-c.updated_at.getTimezoneOffset()*60000).toISOString():c.updated_at,messages:[]}))});
  });
  router.post('/chat/conversations',async(req,res)=>{
    const b=z.object({title:z.string().trim().min(1).max(200).default('Percakapan baru'),client_request_id:z.string().uuid().optional()}).strict().parse(req.body);
    const key=await mutate(res,db=>newConversation(db,user(res),b.title,b.client_request_id));res.status(201).json({success:true,data:await conversation(pool,user(res),key,0,ai.memberDisplay)});
  });
  router.get('/chat/conversations/:id',async(req,res)=>res.json({success:true,data:await conversation(pool,user(res),id.parse(req.params.id),page.parse(req.query).offset,ai.memberDisplay)}));
  router.patch('/chat/conversations/:id',async(req,res)=>{
    const key=id.parse(req.params.id),b=z.object({title:z.string().trim().min(1).max(200)}).strict().parse(req.body);
    await mutate(res,async db=>{await owned(db,'chat_conversations',key,user(res));await db.execute('UPDATE chat_conversations SET title=? WHERE id=? AND user_id=?',[b.title,key,user(res)]);});res.json({success:true});
  });
  router.delete('/chat/conversations/:id',async(req,res)=>{
    const key=id.parse(req.params.id);
    await mutate(res,async db=>{await owned(db,'chat_conversations',key,user(res));await db.execute('DELETE FROM chat_conversations WHERE id=? AND user_id=?',[key,user(res)]);});res.json({success:true});
  });
  router.post('/chat/conversations/:id/messages',consultationLimit,async(req,res)=>{
    const started = performance.now();
    const key=id.parse(req.params.id),b=messageInput.parse(req.body);
    await generateTurn(pool,auth,ai,root,res.locals.member,res.locals.memberToken,key,b,weather,cdn);
    const data = await conversation(pool,user(res),key,0,ai.memberDisplay);
    if (ai.memberDisplay.latency) res.set('Server-Timing', `turn;dur=${Math.round(performance.now() - started)}`);
    res.json({success:true,data});
  });
  router.post('/chat/media',consultationLimit,upload,async(req,res)=>{
    if(!req.file) throw new HttpError(422,'Pilih gambar.');
    const staged=await stagePrivateImage(root,req.file.buffer,cdn);
    const id=await mutate(res,db=>recordPrivateImage(db,user(res),staged,'Foto konsultasi'))
      .catch(async error=>{await discardUnrecordedPhoto(pool,staged.storagePath,staged);throw error;});
    res.status(201).json({success:true,data:{id}});
  });
  return router;
}
