import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import express from 'express';
import type { Pool } from 'mysql2/promise';
import request from 'supertest';
import sharp from 'sharp';
import { createApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';
import { AionesClient } from '../src/integrations/ai/aiones/client.js';
import { GeminiProvider } from '../src/integrations/ai/gemini.js';
import { createAI } from '../src/integrations/ai/router.js';
import { createPlayground } from '../src/modules/admin/ai-playground.js';

const env = (extra:Record<string,string>={}) => loadEnv({
  DB_HOST:'fixture',DB_PORT:'3306',DB_USER:'fixture',DB_PASSWORD:'',DB_NAME:'fixture',
  FRONTEND_ORIGIN:'http://localhost:3000', RAG_ENABLED:'true',AI_PRIMARY_PROVIDER:'rag', AI_FALLBACK_PROVIDER:'gemini',
  RAG_API_KEY:'fixture-only-rag', GEMINI_API_KEY:'fixture-only-gemini', ...extra,
});

function setup(extra?:Record<string,string>, relevant=true, wait?:Promise<void>) {
  const settings=env(extra);
  const calls:string[]=[];
  const promptInputs:unknown[]=[];
  const transport=new AionesClient(settings,async (url)=>{
    const path=new URL(String(url)).pathname;
    calls.push(path);
    if(path.endsWith('/query'))return Response.json({}, {status:502});
    return Response.json({success:true,data:{relevant,retrieval_ms:12.5,results:[{
      document_id:'test-doc',chunk_id:'test-chunk',document_name:'Panduan Kangkung.txt',content:'Kangkung menggunakan media gembur.',score:.56,page:1,
    }]}});
  });
  const gemini=new GeminiProvider(settings,()=>({models:{generateContent:async input=>{
    calls.push('gemini'); promptInputs.push(input); await wait;
    return {text:'Halo, Kangkung!\n\nPeriksa kelembapan media. [[R1]]'} as any;
  }}}));
  const ai=createAI(settings,gemini,transport);
  const reads:string[]=[];
  const pool={query:async (sql:string)=>{
    reads.push(sql);
    if(sql.includes('SELECT slug, name'))return [[{slug:'kangkung',name:'Kangkung'}]];
    if(sql.includes('SELECT name FROM'))return [[{name:'Kangkung'}]];
    return [[]];
  }} as unknown as Pool;
  const playground=createPlayground(pool,ai);
  const app=express();
  app.use(express.json());
  app.use((req,res,next)=>{res.locals.admin={id:req.get('x-fixture-admin')??'1'};res.locals.token=req.get('x-fixture-admin')??'fixture-token';next();});
  app.use(playground.router);
  app.use((error:any,_req:any,res:any,_next:any)=>res.status(error.status??422).json({success:false}));
  const conversationId=randomUUID();
  const body=(overrides={})=>({conversationId,requestId:randomUUID(),text:'Bagaimana merawat kangkung?',
    species:'kangkung',timezone:'Asia/Jayapura',externalConsent:true,...overrides});
  return {app,ai,body,calls,reads,promptInputs,playground,conversationId};
}

test('playground requires an admin session, including when a member cookie is present',async()=>{
  const app=createApp({pool:{execute:async()=>[[]]} as unknown as Pool,frontendOrigin:'http://localhost:3000'});
  const path='/api/v1/admin/ai/playground';
  assert.equal((await request(app).get(path+'/config')).status,401);
  assert.equal((await request(app).post(path+'/messages').set('Cookie', 'dewi_member=member-fixture').send({})).status,401);
  await request(app).get(path+'/knowledge').expect(401);
  await request(app).post(path+'/knowledge/search').set('Cookie','dewi_member=member-fixture').send({text:'kangkung'}).expect(401);
});

test('admin local inspection lists validated documents and returns sourced excerpts without model calls',async()=>{
  const {app,ai,body,calls}=setup({},false);
  await ai.knowledge.warm();
  const diagnostics=await request(app).get('/knowledge').expect(200).expect('Cache-Control','private, no-store');
  assert.equal(diagnostics.body.data.bundledCount,30);
  assert.equal(diagnostics.body.data.tutorialCount,11);
  assert.equal(diagnostics.body.data.chunkCount,279);
  const search=await request(app).post('/knowledge/search').send({text:'Siapkan media tanam kangkung untuk polybag'}).expect(200);
  assert.equal(search.body.data.state,'relevant');
  assert.equal(search.body.data.references[0].documentId,'KB-T02A');
  assert.match(search.body.data.references[0].excerpt,/polybag/i);
  assert(search.body.data.references[0].references.length);
  assert.deepEqual(calls,[]);
  await request(app).post('/knowledge/search').send({text:'kangkung',path:'outside.txt'}).expect(422);
  const grounded=(await request(app).post('/messages').send(body({strategy:'local_rag',text:'Media tanam kangkung dalam polybag?'}))).body.data;
  assert.equal(grounded.generationMode,'local_rag');
  assert.equal(grounded.generationProvider,'gemini');
  assert.equal(grounded.localRetrieval.corpusVersion,diagnostics.body.data.corpusVersion);
  assert.match(grounded.localReferences[0].excerpt,/polybag/i);
  assert.deepEqual(calls,['gemini']);
});

test('default playground runs Full RAG First on shared providers and retains isolated context, diagnostics and style',async()=>{
  const {app,body,calls,promptInputs,reads,conversationId}=setup();
  const config=await request(app).get('/config');
  assert.equal(config.body.data.mode,'full_first');
  assert.deepEqual(calls,[]);
  const initial=body();
  const first=(await request(app).post('/messages').send(initial)).body.data;
  assert.equal(first.generationMode,'hybrid_rag');
  assert.equal(first.fullRag.reason,'upstream_error');
  assert.equal(first.retrieval.chunksUsed,1);
  assert.equal(first.references[0].documentName,'Panduan Kangkung.txt');
  assert.equal(first.references[0].attribution,'cited');
  assert.match(first.text,/^Selamat (?:pagi|siang|sore|malam)!\n\nPeriksa/);
  const replay=(await request(app).post('/messages').send(initial)).body.data;
  assert.deepEqual(replay,first);
  const follow=(await request(app).post('/messages').send(body({text:'Kalau daunnya kuning?'}))).body.data;
  assert.equal(follow.text,'Periksa kelembapan media.');
  assert.match(JSON.stringify(promptInputs[1]),/Bagaimana merawat kangkung/);
  const isolated=(await request(app).post('/messages').set('x-fixture-admin','other').send(body())).body.data;
  assert.match(isolated.text,/^Selamat/);
  await request(app).delete('/'+conversationId).expect(200);
  const fresh=(await request(app).post('/messages').send(body())).body.data;
  assert.match(fresh.text,/^Selamat/);
  assert.deepEqual(calls.slice(0,3),['/api/v1/query','/api/v1/search','gemini']);
  assert.ok(reads.every(sql=>sql.startsWith('SELECT')&&!/chat_messages|chat_conversations|user_cultivations|point_transactions/.test(sql)));
  assert.doesNotMatch(JSON.stringify(first),/fixture-only|media gembur|test-chunk/);
});

test('isolated provider modes never masquerade as a different route',async()=>{
  const {app,body,calls}=setup({},false);
  const full=(await request(app).post('/messages').send(body({strategy:'full'}))).body.data;
  assert.equal(full.state,'upstream_error');
  assert.deepEqual(calls,['/api/v1/query']);
  const hybrid=(await request(app).post('/messages').send(body({strategy:'hybrid'}))).body.data;
  assert.equal(hybrid.state,'no_relevant_results');
  assert.equal(hybrid.generationMode,undefined);
  assert.equal(calls.at(-1),'/api/v1/search');
  const gemini=(await request(app).post('/messages').send(body({strategy:'gemini'}))).body.data;
  assert.equal(gemini.generationMode,'gemini_only');
  assert.equal(gemini.fullRag.status,'disabled');
  const local=(await request(app).post('/messages').send(body({strategy:'local',externalConsent:false}))).body.data;
  assert.equal(local.generationMode,'local');
  assert.deepEqual(calls,['/api/v1/query','/api/v1/search','gemini']);
  await request(app).post('/messages').send({...body(),knowledgeBaseId:'other'}).expect(422);
  await request(app).post('/messages').set('x-fixture-admin','consent-check').send(body({externalConsent:false})).expect(422);
  const disabled=setup({RAG_ENABLED:'false'});
  assert.equal((await request(disabled.app).post('/messages').send(disabled.body({strategy:'full'}))).body.data.state,'disabled');
  assert.deepEqual(disabled.calls,[]);
});

test('multimodal playground preprocesses photos in memory and skips retrieval without meaningful context',async()=>{
  const {app,body,calls,promptInputs}=setup();
  const image=await sharp({create:{width:32,height:32,channels:3,background:'#5d761f'}}).png().toBuffer();
  const reply=await request(app).post('/messages').field('message',JSON.stringify(body({text:'',species:undefined}))).attach('photo',image,'fixture.png');
  assert.equal(reply.body.data.imageAnalyzed,true);
  assert.equal(reply.body.data.generationMode,'gemini_only');
  assert.deepEqual(calls,['gemini']);
  assert.match(JSON.stringify(promptInputs[0]),/image\/webp/);
  const known=await request(app).post('/messages').field('message',JSON.stringify(body({text:''}))).attach('photo',image,'fixture.png');
  assert.equal(known.body.data.generationMode,'hybrid_rag');
  assert.deepEqual(calls,['gemini','/api/v1/search','gemini']);
});

test('playground limits requests and leaves provider concurrency available to members',async()=>{
  let release!:()=>void;
  const waiting=new Promise<void>(resolve=>{release=resolve;});
  const {app,ai,body,calls}=setup({AI_MAX_REQUESTS_PER_MINUTE:'2'},true,waiting);
  const first=request(app).post('/messages').send(body({strategy:'gemini'})).then(result=>result);
  while (!calls.length) await new Promise(resolve=>setTimeout(resolve,5));
  try {
    const second=await request(app).post('/messages').set('x-fixture-admin','other').send(body({strategy:'gemini'}));
    assert.equal(second.body.data.state,'busy');
    const member=ai.generate({question:'Bagaimana merawat kangkung?',context:[],intent:'care'},{
      id:'local',configured:true,capabilities:{text:true,imageUnderstanding:false},
      generate:async()=>({text:'Panduan lokal.',provider:'local',imageAnalyzed:false,sources:[],latencyMs:0}),
    });
    release();
    assert.equal((await first).body.data.state,'success');
    assert.equal((await member).generationMode,'hybrid_rag');
    await request(app).post('/messages').send(body({strategy:'local'})).expect(200);
    await request(app).post('/messages').send(body({strategy:'local'})).expect(429);
  } finally {release();}
});
