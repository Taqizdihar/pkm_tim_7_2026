import {setTimeout as sleep} from 'node:timers/promises';
import {createDatabase} from './config/database.js';
import {loadEnv} from './config/env.js';
import {loadPushConfig} from './modules/push/config.js';
import {createPushWorker} from './modules/push/worker.js';

const config=loadPushConfig(process.env);
if(!config.workerEnabled||!config.enabled) {
  console.info('Worker notifikasi perangkat dinonaktifkan.');
} else if(config.status!=='configured') {
  console.error('Worker notifikasi perangkat memerlukan konfigurasi yang valid.');
  process.exitCode=1;
} else {
  const pool=createDatabase(loadEnv());
  const worker=createPushWorker(pool,config);
  const shutdown=new AbortController();
  process.once('SIGINT',()=>shutdown.abort());
  process.once('SIGTERM',()=>shutdown.abort());
  console.info('Worker notifikasi perangkat mulai berjalan.');
  try {
    while(!shutdown.signal.aborted){
      try {
        const summary=await worker.cycle(shutdown.signal);
        if(summary.status==='schema-not-ready')console.warn('Skema notifikasi perangkat belum siap.');
        if(summary.status==='ready'&&(summary.evaluationErrors||summary.deliveryErrors||summary.failed||summary.retry))
          console.warn('Siklus notifikasi perangkat mengalami gangguan.',{
            evaluationErrors:summary.evaluationErrors,deliveryErrors:summary.deliveryErrors,failed:summary.failed,retry:summary.retry,
          });
      } catch { console.error('Siklus notifikasi perangkat tidak dapat diselesaikan.'); }
      await sleep(config.intervalMs,undefined,{signal:shutdown.signal}).catch(()=>{});
    }
  } finally { await pool.end(); }
}
