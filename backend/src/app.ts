import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { z, ZodError } from 'zod';
import cookieParser from 'cookie-parser';
import multer from 'multer';
import path from 'node:path';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { authRouter } from './modules/auth/routes.js';
import { createAuthService } from './modules/auth/service.js';
import { adminRouter } from './modules/admin/routes.js';
import { createPlayground } from './modules/admin/ai-playground.js';
import { HttpError } from './utils/http.js';
import type { CatalogRepository } from './modules/catalog/repository.js';
import { createMemberAuth } from './modules/member-auth/service.js';
import { memberAuthRouter } from './modules/member-auth/routes.js';
import { membersRouter } from './modules/admin/members.js';
import { memberRouter } from './modules/member/routes.js';
import { createAI, type AIService } from './integrations/ai/router.js';
import {multiPetReady} from './modules/member/shared.js';
import {conditionSchemaStatus} from './modules/care-condition/schema.js';
import {notificationSchemaStatus} from './modules/notifications/schema.js';
import { createWeatherService, type WeatherService } from './modules/weather/service.js';
import { weatherRouter } from './modules/weather/routes.js';
import {loadPushConfig,type PushConfig} from './modules/push/config.js';
import {inspectPushSchema} from './modules/push/schema.js';
import {pushReadiness,pushRouter} from './modules/push/routes.js';
import {revokePushConsent} from './modules/push/subscriptions.js';
import type {PushTransport} from './modules/push/transport.js';
import type {PhotoCdn} from './integrations/cdn/client.js';

export interface AppDependencies {
  frontendOrigin: string;
  trustedProxies?: false | string[];
  pool?: Pool; uploadRoot?: string; secureCookies?: boolean; sessionHours?: number; memberSessionHours?: number;
  checkDatabase: () => Promise<void>;
  catalog: CatalogRepository;
  ai?: AIService;
  bulkCareMaxPets?: number;
  clock?:()=>Date;
  weather?: WeatherService;
  push?:PushConfig;
  pushTransport?:PushTransport;
  photoCdn?:PhotoCdn;
}

const slugSchema = z.object({ slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120) });

export function createApp(deps: AppDependencies) {
  const ai=deps.ai??createAI();
  const weather = deps.weather ?? createWeatherService();
  const push=deps.push??loadPushConfig({});
  const revokeConsent=deps.push?revokePushConsent:undefined;
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', deps.trustedProxies ?? false);
  app.use(helmet());
  app.use(cors({ origin: deps.frontendOrigin, credentials: true }));
  app.use('/api/v1/auth', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use(express.json({ limit: '200kb' }));
  app.use(cookieParser());
  if (deps.pool) {
    const auth = createAuthService(deps.pool, deps.sessionHours ?? 8);
    const playground = createPlayground(deps.pool,ai);
    app.use('/api/v1/admin', authRouter(auth, deps.frontendOrigin, deps.secureCookies ?? false, playground.clear), adminRouter(deps.pool, deps.uploadRoot ?? 'storage/uploads',ai,playground,push));
    app.use('/api/v1/admin/members', membersRouter(deps.pool,revokeConsent));
    const memberAuth = createMemberAuth(deps.pool,deps.memberSessionHours ?? 24,revokeConsent);
    app.use('/api/v1',memberAuthRouter(memberAuth,deps.frontendOrigin,deps.secureCookies ?? false));
    app.use('/api/v1/member/push',pushRouter(deps.pool,memberAuth,push,deps.clock,deps.pushTransport));
    app.use('/api/v1/member/weather', weatherRouter(deps.pool, memberAuth, weather));
    app.use('/api/v1/member',memberRouter(deps.pool,memberAuth,deps.uploadRoot ?? 'storage/uploads',ai,deps.bulkCareMaxPets??50,deps.clock,weather,deps.photoCdn));
    app.get('/api/v1/health/multi-pet-schema',async(_req,res)=>res.json({success:true,data:{ready:await multiPetReady(deps.pool!)}}));
    app.get('/api/v1/health/care-condition-schema',async(_req,res)=>{
      const status=await conditionSchemaStatus(deps.pool!);
      res.json({success:true,data:{ready:status==='ready',status}});
    });
    app.get('/api/v1/health/notification-schema',async(_req,res)=>{
      const [notificationTableStatus,conditionStatus]=await Promise.all([
        notificationSchemaStatus(deps.pool!),conditionSchemaStatus(deps.pool!),
      ]);
      const status=notificationTableStatus==='ready'?conditionStatus:notificationTableStatus;
      res.json({success:true,data:{ready:status==='ready',status,notificationTableStatus,conditionStatus}});
    });
    app.get('/api/v1/health/member-schema', async (_req,res) => {
      await deps.pool!.query('SELECT username,phone_number,must_change_password,temporary_password_expires_at,password_changed_at,created_by FROM users LIMIT 0');
      await deps.pool!.query('SELECT token_hash,user_id,created_at,expires_at,revoked_at FROM member_sessions LIMIT 0');
      res.json({success:true,data:{ready:true}});
    });
    app.get('/api/v1/media/:filename', async (req,res) => {
      if (!/^[a-f0-9-]{36}\.webp$/.test(req.params.filename)) throw new HttpError(404,'Gambar tidak ditemukan.');
      const [rows] = await deps.pool!.execute<RowDataPacket[]>("SELECT id FROM media_assets WHERE storage_path=? AND visibility='public'", [`/api/v1/media/${req.params.filename}`]);
      if (!rows.length) throw new HttpError(404,'Gambar tidak ditemukan.');
      res.sendFile(req.params.filename,{root:path.resolve(deps.uploadRoot ?? 'storage/uploads')});
    });
  }
  app.get('/api/v1/catalog', async (_req,res) => {
    const [categories,species] = await Promise.all([deps.catalog.categories(),deps.catalog.species()]);
    const detailed = await Promise.all(species.map(async item => ({ ...item,
      media: await deps.catalog.media(item.id), careActions: await deps.catalog.careActions(item.id), guides: await deps.catalog.guides(item.id),
    })));
    res.json({ success: true, data: { categories, species: detailed } });
  });

  app.get('/api/v1/health', (_req, res) => {
    res.json({ success: true, message: 'Dewi Sri API is running' });
  });
  app.get('/api/v1/health/weather', (_req, res) => {
    res.json({ success: true, data: weather.health() });
  });
  app.get('/api/v1/health/push-schema',async(_req,res)=>{
    const data=deps.pool?await inspectPushSchema(deps.pool):{ready:false,status:'absent',issues:['Database not connected']};
    res.set('Cache-Control','no-store').json({success:true,data});
  });
  app.get('/api/v1/health/web-push',async(_req,res)=>{
    const readiness=deps.pool?await pushReadiness(deps.pool,push,deps.clock??(()=>new Date()),false)
      :{ready:false,status:push.status==='configured'?'schema-not-ready':push.status,worker:{workerStatus:'unknown' as const,degraded:false}};
    const {ready,status,worker}=readiness;
    const operationalStatus=!ready?status:worker.workerStatus==='stopped'?'worker-stopped'
      :worker.degraded?'delivery-degraded':worker.workerStatus==='unknown'?'worker-unknown':status;
    res.set('Cache-Control','no-store').json({success:true,data:{
      enabled:push.enabled,ready,status:operationalStatus,workerConfigured:push.workerEnabled,...worker,
      ...(push.invalidFields?.length?{invalidFields:push.invalidFields}:{}),
    }});
  });
  app.get('/api/v1/health/database', async (_req, res) => {
    try {
      await deps.checkDatabase();
      res.json({ success: true, message: 'Database is connected' });
    } catch {
      res.status(503).json({ success: false, error: { code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable' } });
    }
  });
  app.get('/api/v1/categories', async (_req, res) => {
    res.json({ success: true, data: await deps.catalog.categories() });
  });
  app.get('/api/v1/species', async (_req, res) => {
    res.json({ success: true, data: await deps.catalog.species() });
  });
  app.get('/api/v1/species/:slug', async (req, res) => {
    const parsed = slugSchema.safeParse(req.params);
    if (!parsed.success) {
      res.status(400).json({ success: false, error: { code: 'INVALID_SLUG', message: 'Invalid species slug' } });
      return;
    }
    const species = await deps.catalog.speciesBySlug(parsed.data.slug);
    if (!species) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Species not found' } });
      return;
    }
    const [media, careActions, guides] = await Promise.all([
      deps.catalog.media(species.id), deps.catalog.careActions(species.id), deps.catalog.guides(species.id),
    ]);
    res.json({ success: true, data: { ...species, media, careActions, guides } });
  });
  app.use((_req, res) => {
    res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const err = (error ?? {}) as { code?: string; type?: string; status?: number };
    let status = error instanceof HttpError ? error.status : error instanceof ZodError ? 422 : 500;
    let message = error instanceof HttpError ? error.message : error instanceof ZodError ? 'Masukan tidak valid. Periksa isian formulir.' : 'Layanan tidak dapat memproses permintaan.';
    let code = error instanceof HttpError ? error.code : error instanceof ZodError ? 'VALIDATION_ERROR' : `HTTP_${status}`;
    if (error instanceof ZodError && error.issues[0]?.code==='custom') message=error.issues[0].message;
    if (err.code === 'ER_DUP_ENTRY') { status=409; code='IDENTIFIER_CONFLICT'; message='Nomor HP, username, email, slug, atau kode sudah digunakan.'; }
    if (err.code === 'ER_NO_REFERENCED_ROW_2' || err.code === 'ER_ROW_IS_REFERENCED_2') { status=409; message='Data masih memiliki hubungan atau referensi tidak ditemukan.'; }
    if (err.code === 'ER_NO_SUCH_TABLE' || err.code === 'ER_BAD_FIELD_ERROR') { status=503; code='SCHEMA_NOT_READY'; message='Fitur belum siap. Hubungi pengelola untuk melengkapi skema database.'; }
    if (['ECONNREFUSED','ETIMEDOUT','PROTOCOL_CONNECTION_LOST','ER_ACCESS_DENIED_ERROR','ER_BAD_DB_ERROR'].includes(err.code || '')) { status=503; code='DATABASE_UNAVAILABLE'; message='Database belum tersedia. Hubungi pengelola atau coba lagi nanti.'; }
    if (err.code === 'ENOENT' && err.status === 404) { status=404; code='NOT_FOUND'; message='Berkas tidak ditemukan.'; }
    if (err.type === 'entity.too.large') { status=413; code='PAYLOAD_TOO_LARGE'; message='Ukuran permintaan terlalu besar.'; }
    if (err.type === 'entity.parse.failed') { status=400; code='INVALID_JSON'; message='JSON tidak valid.'; }
    if (error instanceof multer.MulterError) {
      status=error.code==='LIMIT_FILE_SIZE'?413:400;
      code=status===413?'PAYLOAD_TOO_LARGE':'INVALID_UPLOAD';
      message=status===413?'Ukuran gambar maksimal 5 MB.':'Berkas atau isian unggahan tidak sesuai.';
    }
    res.status(status).json({ success: false, error: { code, message } });
  });
  return app;
}
