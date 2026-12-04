import express from 'express';
import {randomUUID} from 'node:crypto';
import mysql, {type ResultSetHeader} from 'mysql2/promise';
import {createApp} from '../src/app.js';
import {createCatalogRepository} from '../src/modules/catalog/repository.js';
import {hashPassword} from '../src/modules/auth/service.js';
import {createDraft,changeProfile,profileInput} from '../src/modules/care-planning/profiles.js';
import {rows} from '../src/modules/member/shared.js';

const phase9d=Boolean(process.env.PHASE9D_BROWSER_SCHEMA);
const schema=process.env.PHASE9D_BROWSER_SCHEMA??process.env.PHASE9C_BROWSER_SCHEMA;
if(!schema||!/^dewi_sri_phase9[cd]_[a-z0-9_]+$/.test(schema))throw Error('A disposable Phase 9C or 9D schema is required.');
const frontend=new URL(process.env.PHASE9C_BROWSER_ORIGIN??'http://localhost:3000');
if(!['localhost','127.0.0.1'].includes(frontend.hostname)||!['http:','https:'].includes(frontend.protocol)){
  throw Error('The browser fixture requires a loopback frontend origin.');
}
const pool=mysql.createPool({host:'127.0.0.1',user:process.env.PHASE9C_TEST_USER??'root',
  password:process.env.PHASE9C_TEST_PASSWORD??'',database:schema,port:Number(process.env.PHASE9C_TEST_PORT??3306),
  supportBigNumbers:true,bigNumberStrings:true});
const suffix=randomUUID().slice(0,8);
const password=await hashPassword('synthetic Phase 9C browser fixture');
const [database]=await rows(pool,'SELECT DATABASE() AS schema_name');
if(database.schema_name!==schema)throw Error('Unexpected schema.');
const [species]=await rows(pool,"SELECT id FROM species WHERE slug='petelur'");
const actions=await rows(pool,'SELECT id,slot_key FROM species_care_actions WHERE species_id=? ORDER BY slot_key',[species.id]);
for(const role of ['admin','member'] as const){
  const email=`phase9c-${role}-${suffix}@example.test`;
  const [person]=await pool.execute<ResultSetHeader>('INSERT INTO users (name,email,password_hash,status) VALUES (?,?,?,?)',
    ['Penguji Phase 9C',email,password,'active']);
  await pool.execute('INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE code=?',[person.insertId,role]);
  await pool.execute('INSERT INTO user_preferences (user_id,reminder_enabled) VALUES (?,?)',[person.insertId,phase9d]);
  if(role==='admin'){
    const profile=profileInput.parse({
      title:'Standar perawatan fixture ayam',applicability:'Data sintetis untuk uji alur.',
      reviewNote:'Validasi alur penjadwalan pada fixture terisolasi.',
      sources:{references:[{title:'Raising chickens for eggs',url:'https://extension.umn.edu/agriculture/animals-and-livestock/poultry/raising-chickens-for-eggs'}]},
      templates:[
        {ruleKey:'feed-morning',speciesCareActionId:String(actions[0].id),label:'Pakan pagi',taskKind:'direct',time:'07:00',priority:'important',graceMinutes:60,reasonCode:'food-needed',instructions:'Konfirmasikan setelah perawatan dilakukan.'},
        {ruleKey:'water-morning',speciesCareActionId:String(actions[1].id),label:'Pemeriksaan air',taskKind:'check',time:'08:00',priority:'essential',graceMinutes:60,reasonCode:'water-check',instructions:'Catat hasil pemeriksaan.'},
        {ruleKey:'water-afternoon',speciesCareActionId:String(actions[1].id),label:'Pemeriksaan air sore',taskKind:'check',time:'16:00',priority:'essential',graceMinutes:30,reasonCode:'water-check',instructions:'Periksa ketersediaan air.'},
        {ruleKey:'feed-afternoon',speciesCareActionId:String(actions[0].id),label:'Pakan sore',taskKind:'direct',time:'17:00',priority:'important',graceMinutes:60,reasonCode:'food-needed',instructions:'Catat setelah memberi pakan.'},
      ],
    });
    const draft=await createDraft(pool,String(person.insertId),String(species.id),profile);
    await changeProfile(pool,String(person.insertId),draft.id,'publish');
  }else {
    await pool.execute(`INSERT INTO user_cultivations (user_id,species_id,nickname,pet_mode,quantity,status,metrics_json,visual_state,started_at,ownership_confirmed_at)
      VALUES (?,?,?,'individual',1,'active',JSON_OBJECT('stat1',40,'stat2',40,'stat3',40),'normal','2026-11-30','2026-11-30'),
             (?,?,?,'group',5,'active',JSON_OBJECT('stat1',40,'stat2',40,'stat3',40),'normal','2026-11-30','2026-11-30')`,
    [person.insertId,species.id,'Pekok',person.insertId,species.id,'Kandang Timur']);
  }
}

let clock=new Date('2026-11-30T23:00:00Z'); // December 1, 06:00 WIB
const harness=express();
harness.post('/fixture-clock',express.json(),(req,res)=>{
  const time=Date.parse(req.body?.at);
  if(req.get('x-fixture-id')!==suffix||!Number.isFinite(time)||time<clock.getTime()||time>Date.now()){
    res.sendStatus(422);return;
  }
  clock=new Date(time);
  res.json({at:clock.toISOString()});
});
harness.use(createApp({frontendOrigin:frontend.origin,catalog:createCatalogRepository(pool),checkDatabase:async()=>{},
  pool,clock:()=>new Date(clock)}));
harness.listen(phase9d?3112:3111,'127.0.0.1',()=>process.stdout.write(`PHASE9${phase9d?'D':'C'}_BROWSER_SUFFIX=${suffix}\n`));
