import type { PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { rows, owned, iso, type DB } from './data.js';
import {GROW_GUIDES,yellowLeafAdvice} from './guides.js';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Pool } from 'mysql2/promise';
import type { Member, MemberAuth } from '../member-auth/service.js';
import type { AIService } from '../../integrations/ai/router.js';
import { localProvider } from '../../integrations/ai/local.js';
import { namedSpecies } from '../../integrations/ai/knowledge/language.js';
import { redact } from '../../integrations/ai/prompts.js';
import { failureCodes, ProviderError } from '../../integrations/ai/errors.js';
import { memberReply, photoQuestion } from '../../integrations/ai/style.js';
import type { DiagnosticDisplay } from '../../integrations/ai/types.js';
import { timezonePreference } from '../care-planning/custom-data.js';
import { HttpError } from '../../utils/http.js';
import { json } from './data.js';
import { consultationImage } from './media.js';
import type { PhotoCdn } from '../../integrations/cdn/client.js';
import type { WeatherService } from '../weather/service.js';
import { activeTree } from '../catalog/repository.js';
import { additionalPetExpression } from '../catalog/species-origin.js';
import { speciesDisplayName } from '../catalog/species-name.js';

export async function conversation(db:DB,user:string,key:string,offset=0,display?:DiagnosticDisplay) {
  const c=await owned(db,'chat_conversations',key,user);
  const messages=await rows(db,`SELECT m.*,a.storage_path FROM chat_messages m LEFT JOIN media_assets a ON a.id=m.media_asset_id
    AND a.uploaded_by=? AND a.visibility='private' WHERE m.conversation_id=? ORDER BY m.id DESC LIMIT 100 OFFSET ?`,[user,key,offset]);
  const history=messages.reverse().map(m=>({id:String(m.id),sender:m.role,text:m.role==='assistant'?memberReply(m.content):m.content,
      timestamp:new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'}).format(new Date(iso(m.created_at))),
      ...(m.role==='assistant'?{providerMetadata:memberMetadata(m.rag_metadata_json,display)}:{}),
      ...(m.role==='user'&&m.client_request_id?{request:{...json<Record<string,unknown>>(m.rag_metadata_json,{}),client_request_id:m.client_request_id,state:m.request_state,media_id:m.media_asset_id?String(m.media_asset_id):undefined}}:{}),
      ...(m.storage_path?{photoUrl:m.storage_path,photoName:'Foto konsultasi'}:{})}));
  return {id:String(c.id),title:c.title,snippet:history.at(-1)?.text||'',updatedAt:iso(c.updated_at),timestamp:'',dateCategory:'hari_ini',dateLabel:'',messages:history};
}
const hiddenDiagnostics: DiagnosticDisplay = { status: false, latency: false, sources: false };

export function memberMetadata(value: unknown, display: DiagnosticDisplay = hiddenDiagnostics) {
  const metadata = publicMetadata(value);
  if (!metadata) return undefined;
  return {
    guidance: metadata.provider === 'local' ? 'local' : undefined,
    imageAnalyzed: metadata.imageAnalyzed,
    weatherContextUsed: metadata.weatherContextUsed,
    ...(display.status && {
      provider: metadata.provider, generationMode: metadata.generationMode, fallbackUsed: metadata.fallbackUsed, refused: metadata.refused,
      fullRag: metadata.fullRag && { status: metadata.fullRag.status },
      retrieval: metadata.retrieval && { status: metadata.retrieval.status },
      localRetrieval: metadata.localRetrieval && {status:metadata.localRetrieval.status},
    }),
    ...(display.latency && metadata.performance && { performance: { totalMs: metadata.performance.totalMs } }),
    ...(display.sources && { sources: metadata.sources, sourceAttribution: metadata.sourceAttribution }),
  };
}
export function publicMetadata(value: unknown) {
  try { return messageMetadata.safeParse(json<unknown>(value, {})).data; }
  catch { return undefined; }
}
const duration = z.number().finite().nonnegative().max(180000).optional().catch(undefined);
const count = z.number().int().min(0).max(100);
const status = z.enum(['not_attempted','not_used','disabled','success','no_relevant_results','timeout','failed','circuit_open','safety_refusal']);
const reason = z.enum([...failureCodes, 'primary_unavailable']).optional().catch(undefined);
const messageMetadata = z.object({
  provider: z.enum(['gemini','rag','local']),
  model: z.string().regex(/^[a-zA-Z0-9._-]{1,100}$/).optional().catch(undefined),
  imageAnalyzed: z.boolean().catch(false).default(false),
  fallbackUsed: z.boolean().catch(false).default(false),
  fallbackReason: reason,
  refused: z.boolean().catch(false).default(false),
  latencyMs: duration,
  weatherContextUsed: z.boolean().optional().catch(undefined),
  generationMode: z.enum(['aiones_full','hybrid_rag','local_rag','gemini_only','local']).optional().catch(undefined),
  correlationId: z.uuid().optional().catch(undefined),
  ragStatus: z.enum(['active','disabled','not_selected']).optional().catch(undefined),
  fullRag: z.object({ status, reason }).optional().catch(undefined),
  retrieval: z.object({
    provider: z.literal('aiones'), status, reason, chunksRetrieved: count, chunksSelected: count,
    chunksUsed: count, cacheHit: z.boolean(), latencyMs: duration, serverRetrievalMs: duration,
    knowledgeBaseId: z.literal('kb_dewi_sri').optional().catch(undefined),
  }).optional().catch(undefined),
  localRetrieval: z.object({
    provider:z.literal('local_kb'), status, reason, explanation:z.string().max(100).optional(),
    corpusVersion:z.string().max(80).optional(),
    documentCount:z.number().int().nonnegative().max(500),
    chunkCount:z.number().int().nonnegative().max(100000),
    chunksRetrieved:count,chunksSelected:count,chunksUsed:count,
    references:z.array(z.object({
      id:z.string().max(12),documentName:z.string().max(200),documentId:z.string().max(80),
      documentVersion:z.string().max(80),sourceType:z.enum(['audited','tutorial','cms']),chunkId:z.string().max(160),
      section:z.string().max(300),
    })).max(10).optional(),
  }).optional().catch(undefined),
  sourceAttribution: z.enum(['provider_reported','supplied_context','model_referenced_context']).optional().catch(undefined),
  sources: z.array(z.unknown()).optional().transform(values => values?.slice(0, 10).flatMap(value =>
    typeof value === 'string' && value.trim().length > 0 && value.length <= 200 &&
      !/[\p{C}<>]/u.test(value) && !/^(?:https?:\/\/|doc[-_]|chunk[-_]|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-)/i.test(value)
      ? [redact(value.trim())] : [])).catch(undefined),
  performance: z.object({
    fullRagAttemptMs: duration, retrievalMs: duration, contextSelectionMs: duration,
    geminiGenerationMs: duration, localFallbackMs: duration, localRetrievalMs:duration, localContextMs:duration,
    totalMs: z.number().finite().nonnegative().max(180000), hasImage: z.boolean(),
  }).optional().catch(undefined),
});
export async function localReply(db:DB,question:string,speciesSlug?:string) {
  const text=question.toLowerCase().replace(/\bcabe\b/g,'cabai');
  const preferred=namedSpecies(text)[0]??speciesSlug;
  const species=await rows(db,"SELECT s.slug,s.name FROM species s WHERE s.status='published' AND (s.slug=? OR LOCATE(LOWER(s.name),?)>0) ORDER BY (s.slug=?) DESC,s.sort_order LIMIT 1",[preferred||'',text,preferred||'']);
  const plant=species[0];
  let reply:string;
  if(/ikan|kolam|lele|nila/.test(text)) reply='Berikan pakan sedikit demi sedikit. Periksa warna, bau, dan kebersihan air kolam. Lakukan pergantian air secara bertahap. Pisahkan ikan yang lemah dan hubungi petugas perikanan jika kondisinya memburuk.';
  else if(/ayam|kandang|telur/.test(text)) reply='Sediakan air minum bersih dan pakan sesuai umur ayam. Jaga kandang dan sarang tetap bersih, kering, dan berventilasi. Periksa sarang dan catat perubahan kondisi ayam.';
  else if(/kuning/.test(text)) reply=plant?yellowLeafAdvice(plant.name.toLowerCase()):'Periksa kelembapan tanah, bagian bawah daun, serta apakah perubahan muncul pada daun tua atau muda. Jangan langsung menambah pupuk sebelum penyebabnya diperiksa.';
  else if(/hama|ulat|kutu|bercak/.test(text)) reply='Periksa bagian bawah daun dan luas perubahan yang terlihat. Singkirkan hama yang terlihat dan jaga kebersihan area tanam. Ikuti petunjuk label jika memakai produk pengendali hama.';
  else if(/pupuk|nutrisi/.test(text)) reply='Gunakan kompos matang atau pupuk sesuai kebutuhan tanaman dan petunjuk kemasan. Mulai dari dosis rendah. Periksa penyebab daun berubah warna sebelum menambah pupuk.';
  else if(/siram|air|layu/.test(text)) reply='Periksa kelembapan media terlebih dahulu. Siram saat lapisan atas mulai kering dan pastikan air dapat keluar melalui drainase. Sesuaikan dengan jenis tanaman dan kondisi cuaca.';
  else if(plant&&GROW_GUIDES[plant.slug])reply=`Langkah awal budidaya ${plant.name.toLowerCase()}:\n\n${GROW_GUIDES[plant.slug]!.map((s,i)=>`${i+1}. ${s}`).join('\n\n')}`;
  else reply='Ceritakan jenis tanaman atau hewan, perubahan yang terlihat, sejak kapan terjadi, dan perawatan terakhirnya.';
  return /gejala|layu|kuning|lesu|mati|penyakit|hama|bercak/.test(text)
    ? `${reply}\n\nJika gejala memburuk atau meluas, hubungi penyuluh atau petugas setempat.`
    : reply;
}
export async function newConversation(db:PoolConnection,user:string,title:string,clientId?:string) {
  if(clientId) {
    const existing=await rows(db,'SELECT id FROM chat_conversations WHERE user_id=? AND client_request_id=?',[user,clientId]);
    if(existing.length)return String(existing[0].id);
  }
  const [result]=await db.execute<ResultSetHeader>('INSERT INTO chat_conversations (user_id,title,client_request_id,created_at,updated_at) VALUES (?,?,?,UTC_TIMESTAMP(3),UTC_TIMESTAMP(3))',[user,title,clientId||null]);
  return String(result.insertId);
}

export const messageInput=z.object({
  content:z.string().trim().max(4000).default(''),media_id:z.string().regex(/^[1-9][0-9]{0,19}$/).optional(),
  species:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120).optional(),
  intent:z.enum(['identify','condition','cause','grow','care']).default('condition'),
  client_request_id:z.string().uuid(),
  // Preserve old request hashes on retry; this retired field no longer controls routing.
  external_consent:z.boolean().default(false),
  include_weather:z.boolean().optional(),
}).strict().refine(value=>value.content.length>0||Boolean(value.media_id),'Tulis pertanyaan atau lampirkan foto.');
export type MessageInput=z.infer<typeof messageInput>;
export async function consultationSpecies(db: DB, slug?: string): Promise<string | undefined> {
  if (!slug) return undefined;
  return (await rows(db, "SELECT name FROM species WHERE slug=? AND status='published'", [slug]))[0]?.name;
}

async function consultationSelection(db: DB, slug?: string) {
  if (!slug) return undefined;
  const [row] = await rows(db, `${activeTree}
    SELECT s.name,c.name AS category_name,${additionalPetExpression} AS additional,
      EXISTS(SELECT 1 FROM cultivation_guides g WHERE g.species_id=s.id AND g.status='published') AS has_guide
    FROM species s JOIN cultivation_categories c ON c.id=s.category_id
    WHERE s.slug=? AND s.status='published' AND c.id IN (SELECT id FROM active_categories)`, [slug]);
  return row ? {
    species: speciesDisplayName(slug,row.name),
    speciesSlug: slug,
    speciesCategory: String(row.category_name),
    unreviewedSpecies: Boolean(Number(row.additional)) && !Number(row.has_guide),
  } : undefined;
}

export async function generateTurn(pool:Pool,auth:MemberAuth,ai:AIService,root:string,member:Member,token:string,key:string,input:MessageInput,weather?:Pick<WeatherService,'consultation'>,cdn?:PhotoCdn) {
  const user=member.id,lease=randomUUID();
  const content=input.content||photoQuestion;
  const hash=createHash('sha256').update(JSON.stringify({...input,content})).digest('hex');
  const leaseSeconds=Math.ceil(ai.totalTimeout/1000)+30;
  const reserved=await auth.mutate(user,token,async db=>{
    const c=await rows(db,'SELECT id FROM chat_conversations WHERE id=? AND user_id=? FOR UPDATE',[key,user]);
    if(!c.length)throw new HttpError(404,'Percakapan tidak ditemukan.');
    const existing=(await rows(db,`SELECT *,lease_expires_at>UTC_TIMESTAMP(3) AS lease_live FROM chat_messages
      WHERE conversation_id=? AND role='user' AND client_request_id=?`,[key,input.client_request_id]))[0];
    if(existing?.request_hash!==undefined&&existing.request_hash!==hash)throw new HttpError(409,'ID permintaan sudah dipakai untuk isi berbeda.','REQUEST_CONFLICT');
    if(existing?.request_state==='completed')return {completed:true};
    if(existing?.request_state==='pending'&&Number(existing.lease_live)===1)throw new HttpError(409,'Jawaban sedang disiapkan. Coba lagi sebentar.','CHAT_PENDING');
    const pending=await rows(db,`SELECT id FROM chat_messages WHERE conversation_id=? AND role='user' AND request_state IN ('pending','failed') AND client_request_id<>? LIMIT 1`,[key,input.client_request_id]);
    if(pending.length)throw new HttpError(409,'Selesaikan atau coba lagi pertanyaan sebelumnya terlebih dahulu.','PREVIOUS_TURN_PENDING');
    if(input.media_id)await consultationImage(db,root,user,input.media_id,key,false);
    if(existing)await db.execute(`UPDATE chat_messages SET request_state='pending',lease_token=?,lease_expires_at=DATE_ADD(UTC_TIMESTAMP(3),INTERVAL ? SECOND) WHERE id=?`,[lease,leaseSeconds,existing.id]);
    else await db.execute(`INSERT INTO chat_messages (conversation_id,role,content,media_asset_id,client_request_id,request_hash,request_state,lease_token,lease_expires_at,rag_metadata_json,created_at)
      VALUES (?,'user',?,?,?,?,'pending',?,DATE_ADD(UTC_TIMESTAMP(3),INTERVAL ? SECOND),?,UTC_TIMESTAMP(3))`,
      [key,content,input.media_id||null,input.client_request_id,hash,lease,leaseSeconds,JSON.stringify({
        intent:input.intent,species:input.species,include_weather:input.include_weather,
        ...(input.external_consent ? {external_consent:true} : {}),
      })]);
    await db.execute('UPDATE chat_conversations SET updated_at=UTC_TIMESTAMP(3) WHERE id=? AND user_id=?',[key,user]);
    const prior = await rows(db,`SELECT 1 AS has_answer FROM chat_messages WHERE conversation_id=? AND role='assistant'
      AND COALESCE(JSON_UNQUOTE(JSON_EXTRACT(rag_metadata_json, '$.refused')), 'false') <> 'true' LIMIT 1`,[key]);
    return {completed:false,firstAssistantTurn:prior.length===0};
  });
  if(reserved.completed)return;
  try {
    // All provider I/O is outside auth.mutate and outside a checked-out transaction.
    const history=ai.maxContext ? await rows(pool,`SELECT role,content,rag_metadata_json FROM chat_messages WHERE conversation_id=? AND (client_request_id IS NULL OR client_request_id<>?)
      AND (role='assistant' OR request_state IS NULL OR request_state='completed') ORDER BY id DESC LIMIT ?`,[key,input.client_request_id,ai.maxContext]) : [];
    const personal=[member.name,String(member.email||''),String(member.phone_number||''),String(member.username||'')];
    // A reply using shared weather may repeat the facts. Its consent applies to the originating turn.
    const context=history.reverse().filter(m=>{
      const metadata=json<Record<string,unknown>>(m.rag_metadata_json,{});
      return ['user','assistant'].includes(m.role)&&metadata.refused!==true&&metadata.weatherContextUsed!==true;
    })
      .map(m=>({role:m.role as 'user'|'assistant',text:redact(
        (m.role==='assistant'?memberReply(m.content):String(m.content)).slice(0,4000),personal)}));
    const [selection, timezone] = await Promise.all([consultationSelection(pool,input.species),
      reserved.firstAssistantTurn ? timezonePreference(pool,user) : undefined]);
    const image=input.media_id ? await consultationImage(pool,root,user,input.media_id,key,true,cdn) : undefined;
    const weatherContext=input.include_weather&&ai.capabilities().externalEnabled
      ? await weather?.consultation(pool,user).catch(()=>null) : undefined;
    const response=await ai.generate({question:redact(content,personal),context,...selection,intent:input.intent,image,
      imageOnly:Boolean(image&&content===photoQuestion),retrievalScope:user,
      style:{isFirstAssistantTurn:reserved.firstAssistantTurn===true,timezone},
      ...(weatherContext ? {weatherContext} : {})},localProvider(()=>selection?.unreviewedSpecies
      ? Promise.resolve('Catat perubahan yang terlihat, kapan mulai terjadi, dan perawatan terakhir. Bawa catatan itu saat berdiskusi dengan penyuluh atau petugas setempat.')
      : localReply(pool,content,input.species)));
    await auth.mutate(user,token,async db=>{
      const c=await rows(db,'SELECT id FROM chat_conversations WHERE id=? AND user_id=? FOR UPDATE',[key,user]);
      if(!c.length)throw new HttpError(404,'Percakapan telah dihapus.');
      const current=(await rows(db,"SELECT id,lease_token,request_state FROM chat_messages WHERE conversation_id=? AND role='user' AND client_request_id=?",[key,input.client_request_id]))[0];
      if(!current||current.lease_token!==lease||current.request_state!=='pending')throw new HttpError(409,'Permintaan sedang dipulihkan. Muat ulang percakapan.','LEASE_CHANGED');
      const metadata=messageMetadata.parse({...response,weatherContextUsed:input.include_weather
        ? Boolean(weatherContext)&&response.provider==='gemini'&&!response.refused : undefined});
      await db.execute(`INSERT INTO chat_messages (conversation_id,role,content,client_request_id,rag_metadata_json,created_at) VALUES (?,'assistant',?,?,?,UTC_TIMESTAMP(3))`,[key,memberReply(response.text),input.client_request_id,JSON.stringify(metadata)]);
      await db.execute("UPDATE chat_messages SET request_state='completed',lease_token=NULL,lease_expires_at=NULL WHERE id=?",[current.id]);
      await db.execute('UPDATE chat_conversations SET updated_at=UTC_TIMESTAMP(3) WHERE id=? AND user_id=?',[key,user]);
    });
  } catch(error) {
    // A revoked session cannot write a response. Its lease expires for a later authorized retry.
    await auth.mutate(user,token,async db=>{
      await db.execute("UPDATE chat_messages SET request_state='failed',lease_token=NULL,lease_expires_at=NULL WHERE conversation_id=? AND role='user' AND client_request_id=? AND lease_token=?",[key,input.client_request_id,lease]);
    }).catch(()=>{});
    if(error instanceof HttpError)throw error;
    if(error instanceof ProviderError&&error.code==='safety_refusal') {
      throw new HttpError(422,'Permintaan ini belum dapat dijawab. Ajukan pertanyaan budidaya yang aman.','CONSULTATION_REFUSED');
    }
    throw new HttpError(503,'Jawaban belum berhasil disiapkan. Pertanyaan tersimpan; coba lagi.','CONSULTATION_UNAVAILABLE');
  }
}
