import { createHash } from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import type { Pool } from 'mysql2/promise';
import { z } from 'zod';
import { normalizeError } from '../../integrations/ai/errors.js';
import { localProvider } from '../../integrations/ai/local.js';
import { referenceFrom } from '../../integrations/ai/knowledge/service.js';
import { redact } from '../../integrations/ai/prompts.js';
import { playgroundStrategies, type AIService } from '../../integrations/ai/router.js';
import { formatReply, photoQuestion } from '../../integrations/ai/style.js';
import type { ConsultationRequest, ConsultationResponse, ConsultationTrace } from '../../integrations/ai/types.js';
import { HttpError } from '../../utils/http.js';
import { timezoneInput } from '../care-planning/validation.js';
import { consultationSpecies, localReply, publicMetadata } from '../member/chat.js';
import { rows } from '../member/shared.js';
import { processImage } from './media.js';

const input = z.object({
  conversationId: z.string().uuid(), requestId: z.string().uuid(),
  strategy: z.enum(playgroundStrategies).default('app'),
  text: z.string().trim().max(4000).default(''),
  species: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120).optional(),
  timezone: timezoneInput.default('Asia/Jakarta'),
  intent: z.enum(['identify','condition','cause','grow','care']).default('condition'),
  externalConsent: z.boolean().default(false),
}).strict();

function parseMessage(value: unknown) {
  if (typeof value !== 'string') throw new HttpError(422, 'Isi pertanyaan belum valid.');
  try { return JSON.parse(value); } catch { throw new HttpError(422, 'Isi pertanyaan belum valid.'); }
}

function resultData(trace: ConsultationTrace | undefined, response: ConsultationResponse | undefined, ai: AIService, duration: number) {
  const approved = response && publicMetadata(response);
  const display = ai.adminDisplay;
  const used = trace?.retrieval.status === 'success';
  return {
    text: response?.text, imageAnalyzed: Boolean(response?.imageAnalyzed), refused: Boolean(response?.refused),
    guidance: response?.provider === 'local' ? 'local' : undefined,
    ...(display.status && {
      generationMode: approved?.generationMode, model: approved?.model, fallbackReason: approved?.fallbackReason,
      generationProvider:approved?.provider, correlationId:approved?.correlationId,
      fullRag: trace?.fullRag, gemini: trace?.gemini, local: trace?.local,
    }),
    ...((display.status || display.latency) && trace?.localRetrieval && {
      localRetrieval: {
        ...(display.status && {
          provider:trace.localRetrieval.provider,status:trace.localRetrieval.status,reason:trace.localRetrieval.reason,
          explanation:trace.localRetrieval.explanation,corpusVersion:trace.localRetrieval.corpusVersion,
          documentCount:trace.localRetrieval.documentCount,chunkCount:trace.localRetrieval.chunkCount,
          chunksRetrieved:trace.localRetrieval.chunksRetrieved,chunksSelected:trace.localRetrieval.chunksSelected,
          chunksUsed:trace.localRetrieval.chunksUsed,
        }),
        ...(display.latency && { latencyMs:trace.performance.localRetrievalMs }),
      },
    }),
    ...((display.status || display.latency) && trace?.retrieval && {
      retrieval: {
        ...(display.status && { status:trace.retrieval.status, reason:trace.retrieval.reason,
          chunksRetrieved:trace.retrieval.chunksRetrieved, chunksSelected:trace.retrieval.chunksSelected, chunksUsed:trace.retrieval.chunksUsed }),
        ...(display.latency && { cacheHit:trace.retrieval.cacheHit, latencyMs:trace.retrieval.latencyMs,
          serverRetrievalMs:trace.retrieval.serverRetrievalMs }),
      },
    }),
    ...(display.latency && { performance: trace?.performance, requestMs: duration }),
    ...(display.sources && {
      localReferences:trace?.localReferences?.map(item => ({
        ...item,excerpt:redact(item.excerpt),documentName:redact(item.documentName),section:item.section&&redact(item.section),
        attribution:trace.localRetrieval?.references?.some(reference=>reference.chunkId===item.chunkId) ?
          response?.citedReferenceIds?.includes(item.id) ? 'cited' : 'supplied' : 'selected',
      })),
      references: trace?.references.length ? trace.references.map(item => ({
        documentName: redact(item.documentName), section: item.section && redact(item.section),
        page: item.page, score: item.score, attribution: used
          ? response?.citedReferenceIds?.includes(item.id) ? 'cited' : 'supplied'
          : 'selected',
      })) : approved?.sources?.map(documentName => ({ documentName, attribution: 'provider_reported' })),
    }),
  };
}

const sessionScope = (token: string) => createHash('sha256').update(token).digest('hex');
const sessionMillis = 30 * 60000;
const maxSessions = 64;
type TestResult = ReturnType<typeof resultData> & { state: string };
type Session = {
  owner: string; expires: number; busy: boolean; answered: boolean; context: ConsultationRequest['context'];
  last?: { id: string; fingerprint: string; result: TestResult };
};

export function createPlayground(pool: Pool, ai: AIService) {
  const router = Router();
  const sessions = new Map<string, Session>();
  const clear = (token: string) => {
    const owner = sessionScope(token);
    for (const [key, session] of sessions) if (session.owner === owner) sessions.delete(key);
  };
  const keyFor = (token: string, id: string) => `${sessionScope(token)}:${id}`;
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5*1024*1024, files:1, fields:1, fieldSize:16000 } }).single('photo');
  const limit = rateLimit({ windowMs: 60000, limit: Math.min(5, ai.rateLimit), keyGenerator:(_req,res)=>String(res.locals.admin.id),
    standardHeaders:'draft-8', legacyHeaders:false, message:{success:false,error:{code:'RATE_LIMIT',message:'Batas uji tercapai. Coba lagi dalam satu menit.'}} });

  router.get('/knowledge',async (req,res)=>{
    z.strictObject({}).parse(req.query);
    res.set('Cache-Control','private, no-store').json({success:true,data:await ai.knowledge.diagnostics()});
  });
  router.post('/knowledge/search',rateLimit({windowMs:60000,limit:30,keyGenerator:(_req,res)=>String(res.locals.admin.id),
    standardHeaders:'draft-8',legacyHeaders:false}),async(req,res)=>{
    const body=z.strictObject({text:z.string().trim().min(1).max(1000),
      species:z.string().regex(/^[a-z0-9-]+$/).max(120).optional()}).parse(req.body);
    const species=await consultationSpecies(pool,body.species);
    if (body.species&&!species) throw new HttpError(422,'Jenis budidaya ini belum tersedia.');
    const result=await ai.knowledge.retrieve({question:redact(body.text),species,speciesSlug:body.species,intent:'condition',context:[]});
    const {state,explanation,query,corpusVersion,durationMs,contextMs,documentCount,chunkCount} = result;
    res.set('Cache-Control','private, no-store').json({success:true,data:{
      state,explanation,query,corpusVersion,durationMs,contextMs,documentCount,chunkCount,
      references:result.candidates.map((item,index)=>({
        ...referenceFrom(item,index),matched:item.matched,excerpt:redact(item.chunk.content),
        selected:result.selected.includes(item),references:item.chunk.references,
      })),
    }});
  });
  router.get('/config', async (_req,res) => {
    const species = await rows(pool, "SELECT slug, name FROM species WHERE status='published' ORDER BY sort_order, name");
    res.json({success:true,data:{species:species.map(item=>({slug:item.slug,name:item.name})), mode:ai.diagnostics().effectiveMode, display:ai.adminDisplay, external:ai.externalEnabled()}});
  });
  router.delete('/:id', (req,res) => {
    sessions.delete(keyFor(res.locals.token, z.string().uuid().parse(req.params.id)));
    res.json({success:true});
  });
  router.post('/messages', limit, (_req,res,next) => { res.locals.started = performance.now(); next(); }, upload, async (req,res) => {
    const body = input.parse(req.is('multipart/form-data') ? parseMessage(req.body?.message) : req.body);
    if (!body.text && !req.file) throw new HttpError(422, 'Tulis pertanyaan atau lampirkan foto.');
    if (body.strategy !== 'local' && ai.externalEnabled() && !body.externalConsent) throw new HttpError(422, 'Setujui penggunaan layanan AI untuk bahan uji ini.');
    if (body.strategy === 'full' && req.file) throw new HttpError(422, 'Uji Full RAG hanya menerima pertanyaan teks.');
    const owner = sessionScope(res.locals.token);
    const key = keyFor(res.locals.token, body.conversationId);
    const now = Date.now();
    for (const [id, session] of sessions) if (!session.busy && session.expires <= now) sessions.delete(id);
    if ([...sessions.values()].some(session=>session.owner===owner&&session.busy)) {
      throw new HttpError(409, 'Jawaban uji sedang disiapkan.', 'AI_PLAYGROUND_PENDING');
    }
    let session = sessions.get(key);
    if (!session) {
      if (sessions.size >= maxSessions) throw new HttpError(503, 'Ruang uji sedang penuh. Bersihkan percakapan atau coba lagi nanti.', 'AI_PLAYGROUND_BUSY');
      session = {owner, expires:now+sessionMillis, busy:false, answered:false, context:[]};
      sessions.set(key, session);
    }
    const fingerprint = createHash('sha256').update(JSON.stringify(body)).update(req.file?.buffer ?? '').digest('hex');
    if (session.last?.id === body.requestId) {
      if (session.last.fingerprint !== fingerprint) throw new HttpError(409, 'ID uji sudah dipakai untuk pesan lain.');
      res.json({success:true,data:session.last.result});
      return;
    }
    const controller = new AbortController();
    const cancel = () => { if (!res.writableFinished) controller.abort(); };
    res.once('close',cancel);
    session.busy = true;
    try {
      const species = await consultationSpecies(pool,body.species);
      if (body.species && !species) throw new HttpError(422,'Jenis budidaya ini belum tersedia.');
      const image = req.file ? await processImage(req.file.buffer) : undefined;
      const question = redact(body.text || photoQuestion);
      let trace: ConsultationTrace | undefined;
      let answer: ConsultationResponse | undefined;
      let state: string;
      try {
        answer = await ai.generate({ question, context:session.context, species, speciesSlug:body.species, intent:body.intent,
          style:{isFirstAssistantTurn:!session.answered,timezone:body.timezone},
          image:image && { data:image.data, mimeType:'image/webp' }, imageOnly:Boolean(image && !body.text),
          retrievalScope:`playground:${owner}`,
        }, localProvider(() => localReply(pool,question,body.species)), {
          playground:body.strategy, signal:controller.signal, onTrace:value=>{trace=value;},
        });
        state = answer.refused ? 'safety_refusal' : 'success';
      } catch (error) { state = normalizeError(error).code; }
      if (controller.signal.aborted) return;
      if (answer && !answer.refused) {
        session.answered = true;
        session.context = ai.maxContext ? [...session.context,
          {role:'user' as const,text:question}, {role:'assistant' as const,text:redact(formatReply(answer.text,
            {question,context:[],intent:body.intent,style:{isFirstAssistantTurn:false}}).slice(0,4000))}].slice(-ai.maxContext) : [];
      }
      const result = {state,...resultData(trace,answer,ai,Math.round(performance.now()-res.locals.started))};
      if (state === 'success' || state === 'safety_refusal') session.last = {id:body.requestId,fingerprint,result};
      res.json({success:true,data:result});
    } finally {
      session.busy = false;
      session.expires = Date.now()+sessionMillis;
      res.removeListener('close',cancel);
    }
  });
  return { router, clear };
}
