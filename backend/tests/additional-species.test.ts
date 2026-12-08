import assert from 'node:assert/strict';
import {randomInt,randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import mysql, {type RowDataPacket} from 'mysql2/promise';
import sharp from 'sharp';
import request from 'supertest';
import {additionalSpecies,livestockCategory} from '../../tests/fixtures/additionalSpecies.js';
import {createApp} from '../src/app.js';
import {loadEnv} from '../src/config/env.js';
import {GeminiProvider} from '../src/integrations/ai/gemini.js';
import {createAI} from '../src/integrations/ai/router.js';
import {provisioning} from '../src/modules/admin/provision.js';
import {createCatalogRepository} from '../src/modules/catalog/repository.js';

const schema = process.env.PHASE11G_TEST_SCHEMA;
const canonical = ['sorgum','kangkung','sawi','selada','melon','semangka','cabai','lele','nila','mas','petelur'];
const origin = 'http://localhost:3000';
const base = '/api/v1/member';
const docs = (name:string) => readFile(new URL(`../../docs/database/${name}.sql`,import.meta.url),'utf8');
const asset = (slug:string) => new URL(`../../public/assets/generated/${slug}.webp`,import.meta.url);

test('all additional illustrations decode as optimized WebP with real transparency', async () => {
  for (const [slug] of additionalSpecies) {
    const bytes = await readFile(asset(slug));
    const image = sharp(bytes);
    const {format,width,height,hasAlpha} = await image.metadata();
    const {channels} = await image.stats();
    assert.equal(format,'webp',slug);
    assert.ok(hasAlpha && channels[3].min === 0 && channels[3].max === 255,slug);
    assert.ok(Math.max(width,height) >= 512 && Math.max(width,height) <= 650 && bytes.length < 125_000,slug);
  }
});

const populatedSchema=process.env.PHASE11G1_TEST_SCHEMA;
test('existing isolated database preserves Pets across member login and manual scheduling', {skip:!populatedSchema}, async()=>{
  assert.match(populatedSchema!,/^dewi_sri_phase11g_[a-z0-9_]+$/);
  const pool=mysql.createPool({host:'127.0.0.1',database:populatedSchema,port:Number(process.env.PHASE9C_TEST_PORT??3306),
    user:process.env.PHASE9C_TEST_USER??'root',password:process.env.PHASE9C_TEST_PASSWORD??'',supportBigNumbers:true,bigNumberStrings:true});
  try {
    const catalog=createCatalogRepository(pool);
    const published=await catalog.species();
    assert.equal(published.length,25);
    const additionalSlugs=new Set<string>(additionalSpecies.map(([slug])=>slug));
    assert.deepEqual(new Set(published.filter(species=>species.additional).map(species=>species.slug)),additionalSlugs);
    const app=createApp({pool,catalog,frontendOrigin:origin,trustedProxies:['127.0.0.1']});
    const agent=request.agent(app),other=request.agent(app);
    const password='kata sandi pengujian 11g1';
    const register=(member:typeof agent,address:string)=>member.post('/api/v1/auth/register').set('Origin',origin).set('X-Forwarded-For',address)
      .send({name:'Anggota uji 11G.1',phone_number:`08${randomInt(1_000_000_000,9_999_999_999)}`,password,confirm_password:password});
    const {body:{data:account}}=await register(agent,'198.51.100.21').expect(201);
    await register(other,'198.51.100.22').expect(201);
    const write=(operation:request.Test)=>operation.set('Origin',origin).set('X-CSRF-Token',account.csrfToken);
    const expected=[['bebek','ternak'],['kambing','ternak'],['kelinci','ternak'],['tomat','tunas'],['kacang-panjang','tunas'],
      ['jagung','tunas'],['lele','koki'],['petelur','kuning']] as const;
    const ids=new Map<string,string>();
    for (const [i,[slug,type]] of expected.entries()) {
      const isGroup=i%2===1;
      const payload={species_slug:slug,pet_mode:isGroup?'group':'individual',quantity:isGroup?12:1,location_label:'Area uji',
        ownership_confirmed:true,client_request_id:randomUUID()};
      const created=(await write(agent.post(`${base}/cultivations`)).send(payload).expect(200)).body.data;
      const key=created.createdCultivationId;
      const pet=created.cultivations.find((item:{id:string})=>item.id===key);
      assert.equal(typeof key,'string');
      assert.equal(pet.species.slug,slug);
      assert.equal(pet.species.type,type);
      assert.equal(pet.species.additional,additionalSlugs.has(slug));
      assert.equal(pet.nickname,pet.species.name);
      assert.equal(pet.quantity,payload.quantity);
      assert.equal(pet.locationLabel,'Area uji');
      assert.match(pet.species.images.normal,/^\/assets\/generated\//);
      assert.deepEqual(created.careRecords,[]);
      assert.equal(created.totalCareCount,0);
      ids.set(slug,key);
    }
    const duck=ids.get('bebek');
    await other.get(`${base}/cultivations/${duck}`).expect(404);
    await write(agent.post(`${base}/schedules`)).send({cultivation_id:duck,slot:'action2',time:'16:30',enabled:true}).expect(200);
    await write(agent.post('/api/v1/auth/logout')).send({}).expect(200);
    await agent.post('/api/v1/auth/login').set('Origin',origin).set('X-Forwarded-For','198.51.100.21')
      .send({identifier:account.phone_number,password}).expect(200);
    const refreshed=(await agent.get(`${base}/bootstrap`).expect(200)).body.data;
    assert.deepEqual(refreshed.cultivations.map((item:{id:string})=>item.id),[...ids.values()]);
    assert.ok(refreshed.cultivations.every((item:{species:{slug:string;additional:boolean}})=>
      item.species.additional===additionalSlugs.has(item.species.slug)));
    assert.equal(refreshed.schedules[0].cultivationId,duck);
    assert.deepEqual((await other.get(`${base}/schedules`).expect(200)).body.data,[]);
  } finally {await pool.end();}
});

test('additive catalog installs twice on MySQL and all 14 Pets work with isolated member ownership', {skip:!schema}, async () => {
  assert.match(schema!,/^dewi_sri_phase11g_[a-z0-9_]+$/);
  const connection = {host:'127.0.0.1',database:schema,port:Number(process.env.PHASE9C_TEST_PORT ?? 3306),
    user:process.env.PHASE9C_TEST_USER ?? 'root',password:process.env.PHASE9C_TEST_PASSWORD ?? '',
    supportBigNumbers:true,bigNumberStrings:true};
  const installer = await mysql.createConnection({...connection,multipleStatements:true});
  const pool = mysql.createPool(connection);
  try {
    await installer.query(await docs('production/01_production_schema'));
    await installer.query(await docs('production/02_production_seed'));
    const legacyState = () => installer.query<RowDataPacket[][]>(`
      SELECT * FROM cultivation_categories WHERE id<=6 ORDER BY id;
      SELECT * FROM species WHERE id<=11 ORDER BY id;
      SELECT * FROM species_care_actions WHERE species_id<=11 ORDER BY id;
      SELECT * FROM species_media WHERE species_id<=11 ORDER BY id;
      SELECT * FROM cultivation_guides WHERE species_id<=11 ORDER BY id;
      SELECT * FROM species_care_profiles WHERE species_id<=11 ORDER BY id;`);
    const [before] = await legacyState();
    assert.deepEqual(before[1].map(item=>item.slug).sort(),[...canonical].sort());

    const seed = await docs('11g_additional_pet_species');
    const verifySeed = async () => {
      const [result] = await installer.query<RowDataPacket[][]>(seed);
      const report = result.find(Array.isArray)!;
      assert.equal(report.length,14);
      for (const [i,[slug]] of additionalSpecies.entries()) {
        const row=report[i];
        assert.deepEqual([row.slug,row.catalog_status,Number(row.normal_image),Number(row.care_actions),row.profile_version_1],
          [slug,'published',1,3,'draft']);
      }
      return (await installer.query<RowDataPacket[][]>(`
        SELECT * FROM cultivation_categories ORDER BY id;
        SELECT * FROM species ORDER BY id;
        SELECT * FROM media_assets ORDER BY id;
        SELECT * FROM species_media ORDER BY id;
        SELECT * FROM species_care_actions ORDER BY id;
        SELECT * FROM species_care_profiles ORDER BY id;`))[0];
    };
    assert.deepEqual(await verifySeed(),await verifySeed());
    assert.deepEqual((await legacyState())[0],before);
    const [profiles] = await installer.query<RowDataPacket[]>(`SELECT p.status, JSON_LENGTH(p.source_json) AS source_count
      FROM species_care_profiles p JOIN species s ON s.id=p.species_id WHERE s.id>11`);
    assert.equal(profiles.length,14);
    assert.ok(profiles.every(p=>p.status==='draft' && Number(p.source_count)===0));

    const legacyReviewNote = 'Placeholder draft only. Requires verified agricultural or livestock references and expert review before publication. No default schedule is approved.';
    await installer.execute('UPDATE species_care_profiles SET review_note=? WHERE species_id>11 AND version=1',[legacyReviewNote]);
    await installer.query(`UPDATE species SET config_json=IF(slug='bebek',JSON_OBJECT('fixture',true),NULL) WHERE id>11`);

    const env = loadEnv({DB_HOST:'fixture',DB_PORT:'3306',DB_USER:'fixture',DB_PASSWORD:'',DB_NAME:'fixture',
      FRONTEND_ORIGIN:origin,GEMINI_API_KEY:'fixture',AI_PRIMARY_PROVIDER:'rag',RAG_ENABLED:'true',
      RAG_API_KEY:'fixture',RAG_MEMBER_SHOW_SOURCES:'true'});
    let geminiContents:unknown;
    let ragCalls = 0;
    const gemini = new GeminiProvider(env,() => ({models:{generateContent:async input=>{
      geminiContents=input.contents;
      return {text:'Catat kondisi air minum yang terlihat. [R1],.',modelVersion:'fixture'} as never;
    }}}));
    const ai = createAI(env,gemini,{id:'rag',configured:true,capabilities:{text:true,imageUnderstanding:false},
      async generate() {ragCalls++;throw new Error('Unexpected RAG request');}});
    const app = createApp({pool,catalog:createCatalogRepository(pool),frontendOrigin:origin,trustedProxies:['127.0.0.1'],ai});
    async function register(name:string, phone:string, address:string) {
      const agent=request.agent(app), password='kata sandi pengujian';
      const {body}=await agent.post('/api/v1/auth/register').set('Origin',origin).set('X-Forwarded-For',address)
        .send({name,phone_number:phone,password,confirm_password:password}).expect(201);
      return {agent,id:body.data.id,write:(req:request.Test)=>req.set('Origin',origin).set('X-CSRF-Token',body.data.csrfToken)};
    }
    const a=await register('Anggota A','081244500001','198.51.100.11');
    const b=await register('Anggota B','081244500002','198.51.100.12');
    const catalog = (await a.agent.get('/api/v1/catalog').expect(200)).body.data;
    assert.deepEqual(catalog.species.map((s:{slug:string})=>s.slug).sort(),[...canonical,...additionalSpecies.map(([slug])=>slug)].sort());
    assert.deepEqual(catalog.species.filter((s:{additional:boolean})=>!s.additional).map((s:{slug:string})=>s.slug).sort(),[...canonical].sort());
    const categoryById = new Map<string,{slug:string;parentId:string;habitatKey:string}>(catalog.categories.map((c:{id:string})=>[c.id,c]));
    const body = (slug:string) => ({species_slug:slug,pet_mode:'individual',quantity:1,ownership_confirmed:true,client_request_id:randomUUID()});
    const create = (member:typeof a, payload:Record<string,unknown>) => member.write(member.agent.post(`${base}/cultivations`)).send(payload).expect(200);
    await a.write(a.agent.post(`${base}/cultivations`)).send({...body('bebek'),user_id:b.id}).expect(422);
    await a.write(a.agent.post(`${base}/cultivations`)).send(body('jenis-fiktif')).expect(422);

    const old = (await create(a,{...body('kangkung'),nickname:'Kangkung 1'})).body.data.createdCultivationId;
    let duckA='';
    for (const [slug,name,category] of additionalSpecies) {
      const species = catalog.species.find((s:{slug:string})=>s.slug===slug);
      const parent = categoryById.get(categoryById.get(species.categoryId)!.parentId);
      assert.equal(categoryById.get(species.categoryId)?.slug,category);
      assert.equal(parent?.slug,livestockCategory(category)?'hewan-ternak':'tanaman');
      assert.equal(species.additional,true);
      assert.equal(species.media.find((m:{stateKey:string})=>m.stateKey==='normal')?.storagePath,`/assets/generated/${slug}.webp`);
      assert.deepEqual(species.guides,[]);
      const group = slug==='kacang-panjang';
      const nickname = group ? 'Kacang Panjang di pekarangan belakang rumah' : name;
      const payload = {...body(slug),...(group?{pet_mode:'group',quantity:8,nickname}:{})};
      const first = await create(a,payload);
      const id = first.body.data.createdCultivationId;
      const detail = (await a.agent.get(`${base}/cultivations/${id}`).expect(200)).body.data;
      assert.equal(detail.nickname,nickname);
      assert.equal(detail.quantity,group ? 8 : 1);
      assert.equal(detail.species.type,livestockCategory(category)?'ternak':'tunas');
      assert.equal(detail.species.additional,true);
      assert.equal(detail.species.careActions.length,3);
      if (slug==='bebek') {
        duckA=id;
        const retry = await create(a,payload);
        assert.equal(retry.body.data.createdCultivationId,id);
        assert.equal(retry.body.data.cultivations.filter((p:{species:{slug:string}})=>p.species.slug==='bebek').length,1);
      }
      assert.deepEqual(first.body.data.defaultSchedules,[]);
      assert.deepEqual(first.body.data.schedules,[]);
    }
    const plan = (await a.agent.get(`${base}/cultivations/${duckA}/care-plan`).expect(200)).body.data;
    assert.deepEqual([plan.defaults,plan.recommendation,plan.effective],[[],null,[]]);
    assert.equal(plan.actions.length,3);
    const oldDetail = (await a.agent.get(`${base}/cultivations/${old}`).expect(200)).body.data;
    assert.equal(oldDetail.nickname,'Kangkung 1');

    const journal = (member:typeof a) => member.agent.get(`${base}/journal`).expect(200);
    const log = (member:typeof a,key:string) => member.write(member.agent.post(`${base}/cultivations/${key}/care-actions`))
      .send({slot:'action1',client_event_id:randomUUID(),confirmed:true});
    const schedule = (member:typeof a,key:string,time:string) => member.write(member.agent.post(`${base}/schedules`))
      .send({cultivation_id:key,slot:'action2',time,enabled:true});
    assert.deepEqual((await b.agent.get(`${base}/cultivations`).expect(200)).body.data,[]);
    await b.agent.get(`${base}/cultivations/${duckA}`).expect(404);
    await b.agent.get(`${base}/cultivations/${duckA}/care-plan`).expect(404);
    await b.write(b.agent.put(`${base}/cultivations/selection`)).send({type:'ternak',cultivation_id:duckA}).expect(404);
    await b.write(b.agent.post(`${base}/cultivations/${duckA}/archive`)).send({reason:'sold'}).expect(404);
    await log(b,duckA).expect(404);
    await schedule(b,duckA,'14:30').expect(404);

    const duckB = (await create(b,body('bebek'))).body.data.createdCultivationId;
    assert.notEqual(duckA,duckB);
    await a.agent.get(`${base}/cultivations/${duckB}`).expect(404);
    await b.write(b.agent.patch(`${base}/cultivations/${duckB}`)).send({nickname:'Bebek B',pet_mode:'individual',quantity:1}).expect(200);
    await log(a,duckA).expect(200);
    await log(b,duckB).expect(200);
    await schedule(a,duckA,'14:30').expect(200);
    await schedule(b,duckB,'16:30').expect(200);
    for (const [member,key,name] of [[a,duckA,'Bebek'],[b,duckB,'Bebek B']] as const) {
      const own = (await journal(member)).body.data.items;
      assert.deepEqual(own.map((item:{entries:{cultivationId:string;petName:string}[]})=>
        item.entries.map(entry=>[entry.cultivationId,entry.petName])),[[[key,name]]]);
      const schedules=(await member.agent.get(`${base}/schedules`).expect(200)).body.data;
      assert.deepEqual(schedules.map((s:{cultivationId:string})=>s.cultivationId),[key]);
      await member.agent.get(`${base}/notifications`).expect(200);
    }

    const {body:thread} = await a.write(a.agent.post(`${base}/chat/conversations`)).send({title:'Bebek'}).expect(201);
    const {body:reply} = await a.write(a.agent.post(`${base}/chat/conversations/${thread.data.id}/messages`))
      .send({content:'Apa yang perlu saya periksa pada Bebek?',species:'bebek',client_request_id:randomUUID()}).expect(200);
    assert.match(JSON.stringify(geminiContents),/Jenis budidaya: Bebek\. Kategori: Unggas\./);
    assert.equal(ragCalls,0);
    const answer=reply.data.messages.at(-1);
    assert.equal(answer.sender,'assistant');
    assert.match(answer.text,/Panduan budidaya khusus untuk spesies ini sedang disiapkan/);
    assert.doesNotMatch(answer.text,/\[R1\]|,\./);
    assert.equal(answer.providerMetadata.sources?.length ?? 0,0);

    const password=randomUUID(), email='catalog-admin@example.test';
    await provisioning(pool).create('Administrator uji',email,password);
    const admin=request.agent(app);
    const {body:{data:{csrfToken}}}=await admin.post('/api/v1/admin/auth/login').set('Origin',origin).send({email,password}).expect(200);
    await admin.get('/api/v1/admin/dashboard').expect(200);
    const pets = (await admin.get(`/api/v1/admin/members/${a.id}/cultivations`).expect(200)).body.data;
    assert.equal(pets.items.length,15);
    assert.match(JSON.stringify(pets.items),/Bebek/);
    const members = (await admin.get('/api/v1/admin/members').expect(200)).body.data.items;
    assert.ok(members.find((m:{id:string})=>m.id===a.id)?.petSummary);

    const [[duck]] = await installer.query<RowDataPacket[]>(`SELECT s.id,s.config_json,p.id AS profile_id
      FROM species s JOIN species_care_profiles p ON p.species_id=s.id AND p.version=1 WHERE s.slug='bebek'`);
    const duckSpeciesPath = `/api/v1/admin/species/${duck.id}`;
    assert.deepEqual(duck.config_json,{fixture:true});
    const {body:{data:{config_json}}}=await admin.get(duckSpeciesPath).expect(200);
    assert.deepEqual(config_json,{fixture:true,additionalPet:true});
    const writeAsAdmin=(operation:request.Test)=>operation.set('Origin',origin).set('X-CSRF-Token',csrfToken);
    const draft={title:'Standar perawatan Bebek',applicability:'Area uji',sources:{},reviewNote:'Catatan baru',templates:[]};
    await writeAsAdmin(admin.patch(`/api/v1/admin/care-profiles/${duck.profile_id}`)).send(draft).expect(200);
    const [[updated]] = await installer.query<RowDataPacket[]>(`SELECT s.config_json,p.review_note FROM species s
      JOIN species_care_profiles p ON p.species_id=s.id AND p.version=1 WHERE s.id=?`,[duck.id]);
    assert.deepEqual(updated.config_json,{fixture:true,additionalPet:true});
    assert.equal(updated.review_note,draft.reviewNote);
    assert.equal((await a.agent.get(`${base}/cultivations/${duckA}`).expect(200)).body.data.species.additional,true);

    const [[quail]] = await installer.query<RowDataPacket[]>("SELECT id,category_id FROM species WHERE slug='puyuh'");
    await writeAsAdmin(admin.patch(`/api/v1/admin/species/${quail.id}`)).send({config_json:{additionalPet:false}}).expect(200);
    await writeAsAdmin(admin.post('/api/v1/admin/species')).send({name:'Unggas Uji',slug:'unggas-uji',category_id:quail.category_id,status:'published'}).expect(201);
    const after = (await a.agent.get('/api/v1/catalog').expect(200)).body.data.species;
    for (const slug of ['puyuh','unggas-uji']) {
      assert.equal(after.find((s:{slug:string})=>s.slug===slug)?.additional,false);
    }
  } finally {
    await pool.end();
    await installer.end();
  }
});
