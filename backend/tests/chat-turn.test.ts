import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash,randomUUID} from 'node:crypto';
import {mkdtemp,writeFile,mkdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import type {Pool} from 'mysql2/promise';
import type {MemberAuth} from '../src/modules/member-auth/service.js';
import {generateTurn,conversation,messageInput,publicMetadata,newConversation} from '../src/modules/member/chat.js';
import {consultationImage} from '../src/modules/member/media.js';
import {createAI} from '../src/integrations/ai/router.js';
import {GeminiProvider} from '../src/integrations/ai/gemini.js';
import {AionesClient} from '../src/integrations/ai/aiones/client.js';
import {loadEnv} from '../src/config/env.js';
import {HttpError} from '../src/utils/http.js';
import type {ConsultationWeatherContext} from '../src/modules/weather/types.js';

const env=(extra:Record<string,string>={})=>loadEnv({DB_HOST:'fixture',DB_PORT:'3306',DB_USER:'fixture',DB_PASSWORD:'',DB_NAME:'fixture',FRONTEND_ORIGIN:'http://localhost:3000',GEMINI_API_KEY:'fixture',...extra});
const member={id:'7',name:'Anggota Rahasia',email:'rahasia@example.test',phone_number:'081234567890',must_change_password:0};

function store(){
  const messages:any[]=[];let exists=true,valid=true,inTransaction=0,tail=Promise.resolve();
  const db={query:async(sql:string,p:any[])=>{
    if(sql.includes('FROM chat_conversations'))return [exists&&p.includes('7')?[{id:'1',title:'Pertanyaan',updated_at:new Date()}]:[]];
    if(sql.includes('FROM media_assets'))return [[]];
    if(sql.includes('FROM species'))return [[]];
    if(sql.includes('FROM cultivation_guides'))return [[]];
    if(sql.includes('FROM user_preferences'))return [[{timezone:'Asia/Makassar'}]];
    if(sql.includes('FROM chat_messages')){
      if(sql.includes('AS has_answer'))return [messages.filter(m=>m.role==='assistant'&&!JSON.parse(m.rag_metadata_json||'{}').refused).slice(0,1)];
      if(sql.includes('lease_live'))return [[...messages.filter(m=>m.role==='user'&&m.client_request_id===p[1])].map(m=>({...m,lease_live:m.expired?'0':'1'}))];
      if(sql.includes("IN ('pending','failed')"))return [messages.filter(m=>m.role==='user'&&['pending','failed'].includes(m.request_state)&&m.client_request_id!==p[1])];
      if(sql.includes('SELECT id,lease_token'))return [messages.filter(m=>m.role==='user'&&m.client_request_id===p[1])];
      if(sql.includes('SELECT role,content'))return [messages.filter(m=>m.client_request_id!==p[1]&&(m.role==='assistant'||m.request_state==='completed')).slice().reverse().slice(0,p[2])];
      if(sql.includes('SELECT m.*'))return [messages.slice().reverse()];
    }
    throw Error(`Unhandled fixture query ${sql}`);
  },execute:async(sql:string,p:any[])=>{
    assert.ok(inTransaction>0,'writes must use a short authenticated transaction');
    if(sql.includes('INSERT INTO chat_conversations'))return [{insertId:1}];
    if(sql.includes('INSERT INTO chat_messages')){
      const user=sql.includes("'user'");
      messages.push(user?{id:String(messages.length+1),role:'user',content:p[1],media_asset_id:p[2],client_request_id:p[3],request_hash:p[4],lease_token:p[5],request_state:'pending',rag_metadata_json:p[7],created_at:new Date()}:
        {id:String(messages.length+1),role:'assistant',content:p[1],client_request_id:p[2],rag_metadata_json:p[3],created_at:new Date()});
    }else if(sql.includes("request_state='completed'"))Object.assign(messages.find(m=>m.id===p[0]),{request_state:'completed',lease_token:null});
    else if(sql.includes("request_state='pending'"))Object.assign(messages.find(m=>m.id===p[2]),{request_state:'pending',lease_token:p[0],expired:false});
    else if(sql.includes("request_state='failed'")){const m=messages.find(m=>m.client_request_id===p[1]&&m.lease_token===p[2]);if(m)m.request_state='failed';}
    return [{}];
  }};
  const auth={mutate:async(_user:string,_token:string,action:any)=>{
    const previous=tail;let release!:()=>void;tail=new Promise<void>(r=>release=r);await previous;
    try{if(!valid)throw new HttpError(401,'Sesi dicabut.');inTransaction++;return await action(db);}finally{inTransaction=Math.max(0,inTransaction-1);release();}
  }} as MemberAuth;
  return {pool:db as unknown as Pool,auth,messages,deleted:()=>exists=false,revoke:()=>valid=false,assertOutside:()=>assert.equal(inTransaction,0,'external network must not hold a transaction')};
}

test('turn persistence is ordered, metadata is actual, duplicate IDs deduplicate and changed payloads conflict',async()=>{
  const db=store();let calls=0;const seen:any[]=[];
  const ai=createAI(env(),new GeminiProvider(env(),()=>({models:{generateContent:async request=>{db.assertOutside();calls++;seen.push(request);return {text:'Periksa tanah.',modelVersion:'fixture-model'} as any;}}})));
  const b=messageInput.parse({content:'Mengapa daun kuning?',client_request_id:randomUUID()});
  const turn=(body=b)=>generateTurn(db.pool,db.auth,ai,'unused',member,'token','1',body);
  await turn();await turn();assert.equal(calls,1);assert.equal(db.messages.length,2);
  assert.equal(db.messages[0].request_state,'completed');assert.equal(JSON.parse(db.messages[1].rag_metadata_json).provider,'gemini');
  assert.equal('external_consent' in JSON.parse(db.messages[0].rag_metadata_json),false);
  assert.equal('external_consent' in JSON.parse(db.messages[1].rag_metadata_json),false);
  const saved=await conversation(db.pool,'7','1');assert.equal(publicMetadata(db.messages[1].rag_metadata_json)?.model,'fixture-model');
  assert.match(saved.messages[1].text,/^Selamat (?:pagi|siang|sore|malam)!\n\nPeriksa tanah\./);
  const memberView=await conversation(db.pool,'7','1',0,ai.memberDisplay);
  assert.deepEqual(JSON.parse(JSON.stringify(memberView.messages[1].providerMetadata)),{imageAnalyzed:false});
  await assert.rejects(turn({...b,content:'Different'}),{code:'REQUEST_CONFLICT'});
  await turn({...b,content:'Daun bawah, baru dua hari.',client_request_id:randomUUID()});
  assert.equal(db.messages[3].content,'Periksa tanah.');
  assert.equal(seen[1].contents.length,3);assert.equal(seen[1].contents[0].parts[0].text,b.content);
  assert.equal(db.messages.map(m=>m.role).join(','),'user,assistant,user,assistant');
  assert.equal(publicMetadata(null),undefined);assert.equal(publicMetadata({provider:'local',secret:'never'} as any)?.provider,'local');
  assert.doesNotMatch(JSON.stringify(seen),/Anggota Rahasia|rahasia@example|081234567890|"userId"/);
});

test('reopening and following up on a conversation cleans legacy assistant text only',async()=>{
  const db=store();
  const savedQuestion='Apa arti [R1]?';
  const storedAnswer='Periksa media [[R1], [R2]], .\n\n**Daftar sumber:**\n- Cuplikan internal fixture';
  db.messages.push(
    {id:'1',role:'user',content:savedQuestion,request_state:'completed',created_at:new Date()},
    {id:'2',role:'assistant',content:storedAnswer,created_at:new Date()},
  );
  const reopened=await conversation(db.pool,'7','1');
  assert.deepEqual(reopened.messages.map(message=>message.text),[savedQuestion,'Periksa media.']);
  assert.equal(reopened.snippet,'Periksa media.');
  assert.equal(db.messages[1].content,storedAnswer);
  const config=env({LOCAL_KB_ENABLED:'false',AI_LOCAL_FALLBACK_ENABLED:'false'});
  const provider=new GeminiProvider(config,()=>({models:{async generateContent(payload){
    const history=payload.contents as {parts:{text:string}[]}[];
    assert.equal(history[0].parts[0].text,savedQuestion);
    assert.equal(history[1].parts[0].text,'Periksa media.');
    return {text:'Lanjutkan pemeriksaan [R3].'} as any;
  }}}));
  const input=messageInput.parse({content:'Apa langkah berikutnya?',client_request_id:randomUUID()});
  await generateTurn(db.pool,db.auth,createAI(config,provider),'unused',member,'token','1',input);
  assert.equal(db.messages.at(-1).content,'Lanjutkan pemeriksaan.');
});

test('simultaneous sends do not overlap; failed and stale turns recover with the original identity',async()=>{
  const db=store();let release!:()=>void,calls=0,signalStart!:()=>void;
  const started=new Promise<void>(resolve=>signalStart=resolve);
  const waiting=new Promise<void>(resolve=>release=resolve);
  const provider=new GeminiProvider(env(),()=>({models:{generateContent:async()=>{calls++;signalStart();await waiting;return {text:'Jawaban'} as any;}}}));
  const ai=createAI(env(),provider),b=messageInput.parse({content:'Sorgum',client_request_id:randomUUID()});
  const turn=(body=b)=>generateTurn(db.pool,db.auth,ai,'unused',member,'token','1',body);
  const first=turn();await started;
  await assert.rejects(turn(),{code:'CHAT_PENDING'});
  await assert.rejects(turn({...b,client_request_id:randomUUID()}),{code:'PREVIOUS_TURN_PENDING'});
  release();await first;assert.equal(calls,1);
  const recovery=store();
  const failEnv=env({AI_LOCAL_FALLBACK_ENABLED:'false'});
  const broken=createAI(failEnv,new GeminiProvider(failEnv,()=>({models:{generateContent:async()=>{throw {status:503};}}})));
  await assert.rejects(generateTurn(recovery.pool,recovery.auth,broken,'unused',member,'token','1',b),{code:'CONSULTATION_UNAVAILABLE'});
  assert.equal(recovery.messages[0].request_state,'failed');
  Object.assign(recovery.messages[0],{request_state:'pending',expired:true});
  const restarted=createAI();await generateTurn(recovery.pool,recovery.auth,restarted,'unused',member,'token','1',b);
  assert.equal(recovery.messages.length,2);assert.equal(recovery.messages[0].request_state,'completed');assert.equal(JSON.parse(recovery.messages[1].rag_metadata_json).provider,'local');
});

test('Full RAG fallback persists one sanitized Hybrid answer that reopens with its provenance', async () => {
  const db = store();
  const settings = env({ AI_PRIMARY_PROVIDER: 'rag', RAG_ENABLED: 'true', RAG_API_KEY: 'fixture-retrieval-key' });
  const calls: string[] = [];
  const aiones = new AionesClient(settings, async url => {
    db.assertOutside();
    const route = new URL(String(url)).pathname;
    calls.push(route);
    if (route.endsWith('/query')) return Response.json({}, { status: 502 });
    return Response.json({ data: { relevant: true, results: [{
      document_id: 'private-document-id', chunk_id: 'private-chunk-id', document_name: 'Panduan Kangkung.txt',
      content: 'Kangkung perlu diperiksa setiap hari. Konten rujukan internal.',
    }] } });
  });
  const gemini = new GeminiProvider(settings, () => ({ models: { async generateContent() {
    db.assertOutside(); calls.push('gemini');
    return { text: 'Periksa kondisi kangkung setiap hari.' } as any;
  } } }));
  const ai = createAI(settings, gemini, aiones);
  const body = messageInput.parse({ content: 'Bagaimana merawat kangkung?', client_request_id: randomUUID() });
  for (let count = 0; count < 2; count++) await generateTurn(db.pool, db.auth, ai, 'unused', member, 'token', '1', body);
  assert.deepEqual(calls, ['/api/v1/query', '/api/v1/search', 'gemini']);
  assert.equal(db.messages.filter(message => message.role === 'assistant').length, 1);
  const reopened = await conversation(db.pool, '7', '1');
  assert.deepEqual(JSON.parse(JSON.stringify(reopened.messages[1].providerMetadata)), {imageAnalyzed:false});
  const metadata = publicMetadata(db.messages[1].rag_metadata_json);
  assert.equal(metadata?.generationMode, 'hybrid_rag');
  assert.equal(metadata?.fullRag?.reason, 'upstream_error');
  assert.equal(metadata?.retrieval?.chunksUsed, 1);
  assert.deepEqual(metadata?.sources, ['Panduan Kangkung.txt']);
  assert.equal(metadata?.sourceAttribution, 'supplied_context');
  assert.match(metadata?.correlationId??'', /^[0-9a-f-]{36}$/);
  assert.doesNotMatch(JSON.stringify(db.messages[1].rag_metadata_json), /Konten rujukan|private-(?:document|chunk)|fixture-retrieval-key|usage|keySlot/);
  assert.deepEqual(publicMetadata({ provider: 'local', diagnostic: 'secret-key' })?.generationMode, undefined);
  assert.equal(publicMetadata('old legacy note'), undefined);
});

test('an empty context window does not turn a follow-up into the first successful answer',async()=>{
  const db=store();
  const settings=env({AI_MAX_CONTEXT_MESSAGES:'0'});
  const provider=new GeminiProvider(settings,()=>({models:{generateContent:async request=>{
    assert.equal((request.contents as unknown[]).length,1);
    return {text:'Periksa tanah.'} as any;
  }}}));
  const ai=createAI(settings,provider);
  for(const content of ['Bagaimana menyiram kangkung?','Perlu diperiksa setiap hari?']){
    await generateTurn(db.pool,db.auth,ai,'unused',member,'token','1',messageInput.parse({content,client_request_id:randomUUID()}));
  }
  assert.match(db.messages[1].content,/^Selamat/);
  assert.equal(db.messages[3].content,'Periksa tanah.');
});

for(const interruption of ['delete','revoke'])test(`a conversation ${interruption} during generation cannot save or return a private answer`,async()=>{
  const db=store();let release!:()=>void,signalStart!:()=>void;
  const started=new Promise<void>(resolve=>signalStart=resolve);
  const waiting=new Promise<void>(resolve=>release=resolve);
  const ai=createAI(env(),new GeminiProvider(env(),()=>({models:{generateContent:async()=>{signalStart();await waiting;return {text:'Private reply'} as any;}}})));
  const body=messageInput.parse({content:'Sorgum',client_request_id:randomUUID()});
  const result=generateTurn(db.pool,db.auth,ai,'unused',member,'token','1',body);
  await started;interruption==='delete'?db.deleted():db.revoke();release();
  await assert.rejects(result,{status:interruption==='delete'?404:401});assert.equal(db.messages.filter(m=>m.role==='assistant').length,0);
});

test('Local RAG persists provenance without exposing technical metadata to members by default',async()=>{
  const db=store();
  const config=env();
  const provider=new GeminiProvider(config,()=>({models:{generateContent:async()=>({
    text:'Siapkan **media gembur** [R1] ,.\n\nchunkId: fixture-only\n\n**Daftar sumber:**\n- Cuplikan dokumen fixture',
  } as any)}}));
  const ai=createAI(config,provider);
  await ai.knowledge.warm();
  const body=messageInput.parse({content:'Bagaimana menyiapkan media kangkung darat di polybag?',client_request_id:randomUUID()});
  await generateTurn(db.pool,db.auth,ai,'unused',member,'token','1',body);
  const saved=publicMetadata(db.messages.at(-1)?.rag_metadata_json);
  assert.equal(saved?.generationMode,'local_rag');
  assert.equal(saved?.provider,'gemini');
  assert.equal(saved?.sourceAttribution,'model_referenced_context');
  assert.match(db.messages[1].content,/\n\nSiapkan \*\*media gembur\*\*\.$/);
  assert.equal(saved?.localRetrieval?.provider,'local_kb');
  assert.match(saved?.localRetrieval?.references?.[0]?.documentId??'',/^KB-T02A$/);
  assert.equal(saved?.localRetrieval?.chunksUsed,saved?.localRetrieval?.references?.length);
  assert.doesNotMatch(JSON.stringify(db.messages[1]),/Cuplikan dokumen|Ruang lingkup|fixture-only/);
  const memberView=(await conversation(db.pool,'7','1',0,ai.memberDisplay)).messages.at(-1)?.providerMetadata;
  assert.deepEqual(JSON.parse(JSON.stringify(memberView)),{imageAnalyzed:false});
  const defaultView=await conversation(db.pool,'7','1');
  assert.deepEqual(JSON.parse(JSON.stringify(defaultView.messages.at(-1)?.providerMetadata)),{imageAnalyzed:false});
  assert.doesNotMatch(JSON.stringify(defaultView),/fixture-only|Cuplikan dokumen|daftar sumber|chunkId|localRetrieval/i);
});

test('global disable uses local guidance and foreign media remain inaccessible',async()=>{
  const db=store();let calls=0;
  const disabled=env({AI_ENABLED:'false'});
  const ai=createAI(disabled,new GeminiProvider(disabled,()=>({models:{generateContent:async()=>{calls++;return {text:'Answer'} as any;}}})));
  const b=messageInput.parse({content:'Cara menanam sorgum',client_request_id:randomUUID()});
  await generateTurn(db.pool,db.auth,ai,'unused',member,'token','1',b);assert.equal(calls,0);
  const saved=await conversation(db.pool,'7','1');assert.equal(saved.messages[1].providerMetadata?.guidance,'local');
  await assert.rejects(generateTurn(db.pool,db.auth,ai,'unused',member,'token','2',{...b,client_request_id:randomUUID(),media_id:'999'}),{status:404});
});

test('weather is opt-in, scoped to the requesting member and turn, and omitted during outages',async()=>{
  const db=store();
  const seen:string[]=[];
  let lookups=0;
  const ai=createAI(env(),new GeminiProvider(env(),()=>({models:{generateContent:async request=>{
    db.assertOutside();
    seen.push(JSON.stringify(request.contents));
    return {text:seen.length===2?'Perkiraan hujan 70%.':'Periksa media tanam.'} as any;
  }}})));
  const facts:ConsultationWeatherContext={
    source:'open-meteo',dataKind:'model-estimate-and-forecast',validAt:'2026-12-02T05:00:00.000Z',
    temperatureC:28,humidityPercent:76,rainProbabilityNextHours:70,condition:'partly-cloudy',
  };
  const weather={consultation:async(pool:Pool,userId:string)=>{
    db.assertOutside();
    assert.equal(pool,db.pool);
    assert.equal(userId,member.id);
    if(++lookups===2)throw Error('Synthetic weather service outage');
    return {...facts,latitude:-6.9,longitude:107.6,label:'Private location'};
  }};
  const send=async(include_weather?:boolean)=>{
    const b=messageInput.parse({content:'Apa yang perlu diperiksa?',client_request_id:randomUUID(),include_weather});
    await generateTurn(db.pool,db.auth,ai,'unused',member,'token','1',b,weather);
  };
  await send();
  await send(true);
  await send(false);
  await send(true);
  assert.equal(lookups,2);
  assert.match(seen[1],/rainProbabilityNextHours/);
  assert.doesNotMatch(seen[1],/-6\.9|107\.6|latitude|longitude|Private location|userId/);
  for(const index of [0,2,3])assert.doesNotMatch(seen[index],/open-meteo|Perkiraan hujan 70%/);
  const saved=await conversation(db.pool,member.id,'1');
  assert.equal(saved.messages[2].request?.include_weather,true);
  assert.equal(saved.messages[3].providerMetadata?.weatherContextUsed,true);
  assert.equal(saved.messages[7].providerMetadata?.weatherContextUsed,false);
  assert.equal(messageInput.safeParse({content:'Sorgum',client_request_id:randomUUID(),weatherContext:facts}).success,false);
});

test('legacy pending turns retain their request hashes and retry through AI regardless of the retired consent value',async()=>{
  for(const value of [false,true]) {
    const db=store();let calls=0;
    const ai=createAI(env(),new GeminiProvider(env(),()=>({models:{generateContent:async()=>{calls++;return {text:'Periksa drainase.'} as any;}}})));
    const body=messageInput.parse({content:'Cara merawat sorgum?',client_request_id:randomUUID(),external_consent:value});
    const hash=createHash('sha256').update(JSON.stringify({...body,content:body.content})).digest('hex');
    db.messages.push({id:'1',role:'user',content:body.content,client_request_id:body.client_request_id,request_hash:hash,request_state:'failed',lease_token:null,created_at:new Date(),rag_metadata_json:JSON.stringify({intent:body.intent,external_consent:value})});
    const saved=await conversation(db.pool,'7','1');
    assert.equal(saved.messages[0].request?.external_consent,value);
    const {state:_state,...request}=saved.messages[0].request!;
    await generateTurn(db.pool,db.auth,ai,'unused',member,'token','1',messageInput.parse({...request,content:body.content}));
    assert.equal(calls,1);assert.equal(db.messages.length,2);assert.equal(JSON.parse(db.messages[1].rag_metadata_json).provider,'gemini');
  }
});

test('authorized media loads processed bytes, rejects foreign/avatar/traversal assets and invalid contents',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'dewi-ai-'));
  try{
    await mkdir(path.join(root,'private'));const file=`${randomUUID()}.webp`,data=await sharp({create:{width:32,height:24,channels:3,background:'#228844'}}).webp().toBuffer();
    await writeFile(path.join(root,'private',file),data);
    let asset:any={storage_path:`/api/v1/member/media/${file}`,mime_type:'image/webp'};
    const db={query:async(sql:string,p:any[])=>{assert.ok(sql.includes("a.visibility='private'"));assert.ok(sql.includes('NOT EXISTS'));assert.equal(p[1],'7');return [asset?[asset]:[]];}} as any;
    const result=await consultationImage(db,root,'7','1','1',true);assert.deepEqual(result?.data,data);
    asset=null;await assert.rejects(consultationImage(db,root,'7','999','1',true),{status:404});
    asset={storage_path:'/api/v1/member/media/../../.env',mime_type:'image/webp'};await assert.rejects(consultationImage(db,root,'7','1','1',true),{status:404});
    asset={storage_path:`/api/v1/member/media/${file}`,mime_type:'image/webp'};await writeFile(path.join(root,'private',file),'invalid');await assert.rejects(consultationImage(db,root,'7','1','1',true),{status:422});
  }finally{await rm(root,{recursive:true,force:true});}
});
