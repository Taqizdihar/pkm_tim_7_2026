import { setTimeout } from 'node:timers/promises';
import { readdir, stat } from 'node:fs/promises';
import { loadEnv } from '../src/config/env.js';
import { AionesClient } from '../src/integrations/ai/aiones/client.js';
import { GeminiProvider } from '../src/integrations/ai/gemini.js';
import { createAI } from '../src/integrations/ai/router.js';
import { localProvider } from '../src/integrations/ai/local.js';

const config=loadEnv({
  DB_HOST:'fixture',DB_PORT:'3306',DB_USER:'fixture',DB_PASSWORD:'',DB_NAME:'fixture',FRONTEND_ORIGIN:'http://localhost:3000',
  AI_PRIMARY_PROVIDER:'rag',RAG_ENABLED:'true',RAG_API_KEY:'measurement-fixture',GEMINI_API_KEY:'measurement-fixture',
  RAG_CIRCUIT_BREAKER_ENABLED:'false',LOCAL_KB_INCLUDE_CMS_GUIDES:'false',
});
const aiones=new AionesClient(config,async url=>{
  await setTimeout(25);
  return Response.json({}, {status:String(url).endsWith('/query')?502:524});
});
const gemini=new GeminiProvider(config,()=>({models:{generateContent:async()=>{
  await setTimeout(25);
  return {text:'Periksa kelembapan tanah. [[R1]]'} as never;
}}}));
const ai=createAI(config,gemini,aiones);
await ai.knowledge.warm();
const questions=[
  'Bagaimana menanam sorgum dari benih?', 'Bagaimana menyiapkan media kangkung dalam polybag?', 'Kapan menyiram sawi?',
  'Mengapa tepi daun selada rusak?', 'Bagaimana merawat melon yang mulai berbuah?', 'Apa tanda panen semangka?',
  'Mengapa daun cabai keriting?', 'Periksa kualitas air lele', 'Bagaimana merawat ikan nila?', 'Ikan mas menunjukkan tanda sakit',
  'Ayam petelur perlu air minum sepanjang hari?', 'Apakah Pet berstatus Terawat berarti tanaman sehat?',
];
const asRequest=(question:string)=>({question,context:[],intent:'care' as const});
for(const question of questions)await ai.knowledge.retrieve(asRequest(question));
const retrieval:number[]=[],context:number[]=[];
for(let round=0;round<50;round++)for(const question of questions){
  const result=await ai.knowledge.retrieve(asRequest(question));
  if(result.state!=='relevant')throw new Error('Smoke query did not retrieve a context: '+question);
  retrieval.push(result.durationMs);
  context.push(result.contextMs);
}
const orchestration:number[]=[];
for(let run=0;run<10;run++){
  const start=performance.now();
  const answer=await ai.generate(asRequest(questions[run]),localProvider(async()=> 'Panduan umum'));
  if(answer.generationMode!=='local_rag')throw new Error('Expected Local RAG route');
  orchestration.push(performance.now()-start);
}
const diagnostics=await ai.knowledge.diagnostics();
const directory=new URL('../knowledge/documents/v1/',import.meta.url);
const bytes=(await Promise.all((await readdir(directory)).map(file=>stat(new URL(file,directory)))))
  .reduce((sum,file)=>sum+file.size,0)+(await stat(new URL('../knowledge/manifest.json',import.meta.url))).size;
const percentiles=(values:number[])=>{
  values.sort((a,b)=>a-b);
  return {p50:Number(values[Math.ceil(values.length*.5)-1].toFixed(3)),p95:Number(values[Math.ceil(values.length*.95)-1].toFixed(3))};
};
console.log(JSON.stringify({
  docs:diagnostics.documentCount,chunks:diagnostics.chunkCount,version:diagnostics.corpusVersion,bytes,
  loadMs:diagnostics.loadMs,indexMs:diagnostics.indexMs,estimatedIndexBytes:diagnostics.memoryBytes,
  retrievalMs:percentiles(retrieval),contextMs:percentiles(context),
  simulatedFallbackMs:percentiles(orchestration),sampleCount:retrieval.length,
},null,2));
