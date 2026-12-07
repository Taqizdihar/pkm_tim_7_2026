import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import mysql,{type ResultSetHeader} from 'mysql2/promise';
import request from 'supertest';
import {createApp} from '../src/app.js';
import {hashPassword} from '../src/modules/auth/service.js';
import {createCatalogRepository} from '../src/modules/catalog/repository.js';
import type {MemberConditionData} from '../src/modules/care-condition/reader.js';
import {notificationCandidates} from '../src/modules/notifications/candidate-resolver.js';
import {notificationSchemaStatus} from '../src/modules/notifications/schema.js';
import {rows} from '../src/modules/member/shared.js';

test('candidate identity and trigger come from actionable condition reasons and eligible persisted outcomes',()=>{
  const due='2026-09-02T00:00:00.000Z',deadline='2026-09-02T01:00:00.000Z';
  const common={nickname:'Pekok',label:'Periksa air',priority:'important',state:'open',isActionable:true,
    dueAt:due,graceDeadlineAt:deadline};
  const data={
    careOccurrences:[
      {...common,id:'1',status:'due'},{...common,id:'2',status:'overdue'},
      {...common,id:'3',state:'completed',status:'completed-on-time',outcome:'checked-concern',
        canResolveConcern:true,recordedAt:due,note:'private note'},
      {...common,id:'4',isActionable:false,status:'overdue'},
      {...common,id:'5',state:'cancelled',status:'cancelled'},
    ],
    careConditions:{one:{reasons:[{kind:'due',occurrenceId:'1'},{kind:'overdue',occurrenceId:'2'},
      {kind:'concern',occurrenceId:'3'},{kind:'overdue',occurrenceId:'4'},{kind:'overdue',occurrenceId:'5'}]}},
  } as unknown as MemberConditionData;
  const result=notificationCandidates(data);
  assert.deepEqual(result.map(item=>[item.occurrenceId,item.kind,item.triggeredAt]),[
    ['1','care_due',due],['2','care_overdue','2026-09-02T01:00:00.001Z'],['3','care_concern',due],
  ]);
  assert.ok(result.some(item=>item.title.includes('Pekok')));
  assert.ok(!JSON.stringify(result).includes('private note'));
});

const schema=process.env.PHASE9D_TEST_SCHEMA;
test('MySQL inbox reconciles with authoritative care, ownership, preferences and keyset history',{skip:!schema},async()=>{
  assert.match(schema!,/^dewi_sri_phase9d_[a-z0-9_]+$/);
  const pool=mysql.createPool({host:'127.0.0.1',user:process.env.PHASE9C_TEST_USER??'root',database:schema,
    password:process.env.PHASE9C_TEST_PASSWORD??'',port:Number(process.env.PHASE9C_TEST_PORT??3306),supportBigNumbers:true,bigNumberStrings:true});
  try{
    assert.equal((await rows(pool,'SELECT DATABASE() AS schema_name'))[0].schema_name,schema);
    assert.equal(await notificationSchemaStatus(pool),'ready');
    const origin='http://localhost:3000',path='/api/v1/member',password=randomUUID(),hash=await hashPassword(password);
    const actor=async()=>{
      const username='uji-inbox-'+randomUUID().slice(0,10);
      const [user]=await pool.execute<ResultSetHeader>('INSERT INTO users (name,username,password_hash,status) VALUES (?,?,?,?)',
        ['Anggota Uji Inbox',username,hash,'active']);
      await pool.execute("INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE code='member'",[user.insertId]);
      await pool.execute('INSERT INTO user_preferences (user_id,reminder_enabled) VALUES (?,1)',[user.insertId]);
      return {id:String(user.insertId),username};
    };
    const owner=await actor(),foreign=await actor();
    const [action]=await rows(pool,`SELECT sca.id AS action_id,s.id AS species_id FROM species_care_actions sca
      JOIN species s ON s.id=sca.species_id WHERE s.slug='petelur' AND sca.slot_key='action2'`);
    const [newPet]=await pool.execute<ResultSetHeader>(`INSERT INTO user_cultivations (user_id,species_id,nickname,status,
      ownership_confirmed_at,started_at) VALUES (?,?,'Pekok Uji','active','2026-08-31','2026-08-31')`,[owner.id,action.species_id]);
    const petId=String(newPet.insertId);
    const [custom]=await pool.execute<ResultSetHeader>(`INSERT INTO care_schedules
      (user_cultivation_id,species_care_action_id,care_time,recurrence,timezone)
      VALUES (?,?,'07:00','daily','Asia/Jakarta')`,[petId,action.action_id]);
    await pool.execute(`INSERT INTO care_schedule_rules (schedule_id,label,task_kind,effective_from,grace_minutes,priority)
      VALUES (?,'Pemeriksaan air','check','2026-09-01',60,'essential')`,[custom.insertId]);

    let now=new Date('2026-08-31T23:00:00.000Z');
    const app=createApp({catalog:createCatalogRepository(pool),frontendOrigin:origin,pool,checkDatabase:async()=>{},clock:()=>now});
    await request(app).get(path+'/notifications').expect(401);
    const health=(await request(app).get('/api/v1/health/notification-schema').expect(200)).body.data;
    assert.deepEqual(health,{ready:true,status:'ready',notificationTableStatus:'ready',conditionStatus:'ready'});
    const signIn=async(username:string)=>{
      const agent=request.agent(app);
      const login=(await agent.post('/api/v1/auth/login').set('Origin',origin).send({identifier:username,password}).expect(200)).body.data;
      const patch=(endpoint:string,body:unknown,expected=200)=>agent.patch(path+endpoint).set('Origin',origin)
        .set('X-CSRF-Token',login.csrfToken).send(body as object).expect(expected);
      const post=(endpoint:string,body:unknown,expected=200)=>agent.post(path+endpoint).set('Origin',origin)
        .set('X-CSRF-Token',login.csrfToken).send(body as object).expect(expected);
      return {agent,patch,post};
    };
    const member=await signIn(owner.username),other=await signIn(foreign.username);
    const inbox=async(query='')=>(await member.agent.get(path+'/notifications'+query).expect(200)).body.data;
    assert.deepEqual((await inbox()).items,[]);
    now=new Date('2026-09-01T00:00:00.000Z');
    const dueState=(await member.agent.get(path+'/bootstrap').expect(200)).body.data;
    assert.equal(dueState.notificationSummary.unreadCount,1);
    const [due]=(await inbox()).items;
    assert.equal(due.kind,'care_due');
    assert.equal(due.target.localDate,'2026-09-01');
    assert.equal(due.triggeredAt,'2026-09-01T00:00:00.000Z');
    const linked=await member.agent.get(path+`/notifications/${due.id}`).expect(200).expect('Cache-Control','private, no-store');
    assert.equal(linked.body.data.readAt,undefined);
    assert.equal(linked.body.data.actionable,true);
    await other.agent.get(path+`/notifications/${due.id}`).expect(404);
    const parallel=await Promise.all([inbox(),inbox(),inbox()]);
    assert.ok(parallel.every(result=>result.items.length===1&&result.items[0].createdAt===due.createdAt));
    await other.patch(`/notifications/${due.id}/read`,{},404);
    await member.agent.patch(path+`/notifications/${due.id}/read`).set('Origin',origin).expect(403);
    const [malformed]=await pool.execute<ResultSetHeader>(`INSERT INTO member_notifications
      (user_id,occurrence_id,notification_kind,title,body,triggered_at_utc)
      VALUES (?,?,'care_due','Wrong owner','Synthetic test',UTC_TIMESTAMP(3))`,[foreign.id,due.occurrenceId]);
    assert.deepEqual((await other.agent.get(path+'/notifications').expect(200)).body.data.items,[]);
    await other.patch(`/notifications/${malformed.insertId}/dismiss`,{},404);

    await member.patch(`/notifications/${due.id}/read`,{});
    const read=(await inbox('?filter=active')).items[0].readAt;
    await member.patch(`/notifications/${due.id}/read`,{});
    assert.equal((await inbox()).unreadCount,0);
    assert.ok(read);
    assert.equal((await inbox('?filter=active')).items[0].readAt,read);
    now=new Date('2026-09-01T01:00:00.000Z');
    assert.equal((await inbox('?filter=active')).items[0].kind,'care_due');
    now=new Date('2026-09-01T01:00:00.001Z');
    await pool.query(`CREATE TRIGGER fixture_pause_inbox BEFORE UPDATE ON member_notifications
      FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Fixture refresh failure'`);
    try {
      assert.deepEqual((await inbox()).items.map((item:{id:string})=>item.id),[due.id]);
      const empty=await other.agent.get(path+'/notifications').expect(200);
      assert.deepEqual(empty.body.data.items,[]);
    } finally {
      await pool.query('DROP TRIGGER fixture_pause_inbox');
    }
    const after=await inbox('?limit=1');
    const [overdue]=after.items;
    assert.equal(overdue.kind,'care_overdue');
    assert.equal(overdue.triggeredAt,now.toISOString());
    const original=(await inbox('?limit=1&cursor='+after.nextCursor)).items[0];
    assert.equal(original.resolutionReason,'superseded');
    assert.equal(original.id,due.id);
    const staleLink=(await member.agent.get(path+`/notifications/${due.id}`).expect(200)).body.data;
    assert.equal(staleLink.resolutionReason,'superseded');
    assert.equal(staleLink.actionable,false);
    await member.agent.get(path+'/notifications?limit=51').expect(422);
    await member.agent.get(path+'/notifications?cursor=bad').expect(422);

    await member.patch(`/notifications/${overdue.id}/dismiss`,{});
    await member.patch(`/notifications/${overdue.id}/dismiss`,{});
    assert.equal((await inbox('?filter=active')).items.length,0);
    await member.patch('/preferences',{reminderEnabled:false});
    now=new Date('2026-09-02T00:00:00.000Z');
    const disabled=await inbox();
    assert.equal(disabled.remindersEnabled,false);
    assert.equal(disabled.unreadCount,0);
    assert.ok(disabled.items.some((item:{id:string})=>item.id===due.id));
    const date2=(await member.agent.get(path+'/care-occurrences?from=2026-09-02&to=2026-09-02').expect(200)).body.data.items[0];
    assert.equal(date2.status,'due');
    await member.patch('/preferences',{reminderEnabled:true});
    assert.equal((await inbox('?filter=active')).items[0].occurrenceId,date2.id);

    const completion={outcome:'checked-concern',confirmed:true,client_event_id:randomUUID(),note:'Private fixture note'};
    const completed=(await member.post(`/care-occurrences/${date2.id}/complete`,completion)).body.data;
    assert.equal(completed.notificationSummary.unreadCount,1);
    await member.post(`/care-occurrences/${date2.id}/complete`,completion);
    const [concern]=(await inbox('?filter=active')).items;
    assert.equal(concern.kind,'care_concern');
    assert.ok(!concern.body.includes(completion.note));
    assert.equal(concern.occurrenceId,date2.id);
    assert.equal(Number((await rows(pool,'SELECT COUNT(*) AS total FROM care_logs WHERE user_cultivation_id=?',[petId]))[0].total),0);
    await member.post(`/care-occurrences/${date2.id}/resolve-concern`,{confirmed:true,client_event_id:randomUUID()});
    assert.equal((await inbox()).items.find((item:{id:string})=>item.id===concern.id).resolutionReason,'concern_resolved');
    now=new Date('2026-09-03T00:00:00.000Z');
    assert.equal((await inbox()).unreadCount,1);
    await member.post('/notifications/read-all',{});
    assert.equal((await inbox('?filter=unread')).items.length,0);
    await member.post(`/cultivations/${petId}/archive`,{reason:'sold'});
    assert.equal((await inbox('?filter=active')).items.length,0);
    assert.equal((await member.agent.get(path+'/notifications/unread-count').expect(200)).body.data.unreadCount,0);
  }finally{await pool.end();}
});
