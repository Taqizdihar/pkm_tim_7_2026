import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import cookieParser from 'cookie-parser';
import express, {type ErrorRequestHandler} from 'express';
import mysql, {type Pool} from 'mysql2/promise';
import request from 'supertest';
import {ZodError} from 'zod';
import {transaction} from '../src/modules/admin/provision.js';
import {hashPassword} from '../src/modules/auth/service.js';
import {careAdherence} from '../src/modules/care-condition/adherence.js';
import {evaluateCondition, occurrenceStatus, presentOccurrences} from '../src/modules/care-condition/condition-engine.js';
import type {StoredOccurrence} from '../src/modules/care-condition/condition-types.js';
import {POLICY_VERSION,parseUtc,sqlUtc} from '../src/modules/care-condition/policy.js';
import {mountConditionReads} from '../src/modules/care-condition/read-routes.js';
import {retryCareDeadlock} from '../src/modules/care-condition/mutation.js';
import {memberAuthRouter} from '../src/modules/member-auth/routes.js';
import {createMemberAuth} from '../src/modules/member-auth/service.js';
import {rows} from '../src/modules/member/shared.js';
import {HttpError} from '../src/utils/http.js';

const start='2026-12-01T00:00:00.000Z';
const stable=(instant:string)=>new Date(instant).toISOString();
function sample(id:string, options:Partial<StoredOccurrence>={}):StoredOccurrence {
  return {
    id,revisionId:id,cultivationId:'1',speciesCareActionId:'10',sourceKey:`custom:${id}`,source:'custom',
    scheduleId:id,slot:'action1',actionCode:'beri_makan',nickname:'Pekok',localDate:'2026-12-03',
    time:'07:00',timezone:'Asia/Jakarta',dueAt:'2026-12-03T00:00:00.000Z',graceDeadlineAt:'2026-12-03T01:00:00.000Z',
    label:'Pakan pagi',taskKind:'direct',priority:'important',state:'open',revisionOpen:true,petEligible:true,actionEligible:true,
    ...options,
  };
}
const at=(occurrences:StoredOccurrence[], instant:string, category='kuning',trackingStartedAt=start)=>
  evaluateCondition({trackingStartedAt,policyVersion:POLICY_VERSION,category,occurrences,now:new Date(instant)});

test('care operations retry one deadlock after rollback and release',async()=>{
  const deadlock=Object.assign(new Error('deadlock'),{code:'ER_LOCK_DEADLOCK'});
  const lockTimeout=Object.assign(new Error('timeout'),{code:'ER_LOCK_WAIT_TIMEOUT'});
  for (const errors of [[deadlock,undefined],[deadlock,deadlock],[lockTimeout]]) {
    const calls:string[]=[];
    let attempts=0;
    const pool={async getConnection(){
      const id=++attempts;
      const record=(action:string)=>calls.push(`${id}:${action}`);
      return {async beginTransaction(){record('begin');},async commit(){record('commit');},
        async rollback(){record('rollback');},release(){record('release');}};
    }} as unknown as Pool;
    const result=retryCareDeadlock(()=>transaction(pool,async()=>{
      calls.push(`${attempts}:write`);
      const error=errors[attempts-1];
      if(error)throw error;
      return 'committed';
    }));
    if(errors.at(-1))await assert.rejects(result,error=>error===errors.at(-1));
    else assert.equal(await result,'committed');
    assert.deepEqual(calls,errors.flatMap((error,index)=>
      ['begin','write',error?'rollback':'commit','release'].map(action=>`${index+1}:${action}`)));
  }
});

test('server clock and grace deadline use exact inclusive millisecond boundaries',()=>{
  const schedule=sample('1');
  for(const [time,occurrence,condition,visual] of [
    ['2026-12-02T23:59:59Z','upcoming','unknown','normal'],
    ['2026-12-03T00:00:00Z','due','due','normal'],
    ['2026-12-03T01:00:00Z','due','due','normal'],
    ['2026-12-03T01:00:00.001Z','overdue','needs-care','sick'],
  ]) {
    const result=at([schedule],time);
    assert.equal(occurrenceStatus(schedule,new Date(time),result.actionableIds.has(schedule.id)),occurrence);
    assert.equal(result.condition.status,condition);
    assert.equal(result.condition.visualState,visual);
  }
  assert.equal(at([schedule],'2026-12-03T01:00:00Z').condition.nextEvaluationAt,'2026-12-03T01:00:00.001Z');
});

test('unknown conditions leave paused or pre-tracking expectations out of the current state',()=>{
  const now='2026-12-03T01:01:00Z';
  for(const occurrences of [[],[sample('1',{revisionOpen:false})],[sample('1',{actionEligible:false})],
    [sample('1',{petEligible:false})],[sample('1',{dueAt:'2026-11-30T00:00:00.000Z'})]]){
    const result=at(occurrences,now).condition;
    assert.equal(result.status,'unknown');
    assert.equal(result.visualState,'normal');
    assert.deepEqual(result.reasons,[]);
  }
});

test('escalation counts independent action domains and prioritizes important concerns',()=>{
  const now='2026-12-03T01:01:00Z';
  const feeding=sample('1');
  const inspection=sample('2',{taskKind:'check',priority:'essential',speciesCareActionId:'20',actionCode:'beri_minum',
    slot:'action2',label:'Periksa air minum',reasonCode:'water-check'});
  const otherDue=sample('3',{speciesCareActionId:'30',graceDeadlineAt:'2026-12-03T02:00:00.000Z'});
  const routine=at([sample('4',{priority:'routine'})],now).condition;
  assert.equal(routine.status,'unknown');
  assert.equal(routine.visualState,'normal');
  assert.equal(routine.reasons[0].kind,'overdue');
  assert.equal(at([feeding,sample('2',{taskKind:'check'})],now).condition.status,'needs-care');
  const distinct=at([feeding,otherDue,inspection],now,'tunas').condition;
  assert.equal(distinct.status,'needs-attention');
  assert.equal(distinct.visualState,'wilted');
  assert.deepEqual(distinct.reasons.map(reason=>[reason.occurrenceId,reason.kind]),[['2','overdue'],['1','overdue'],['3','due']]);
  assert.equal(distinct.reasons[0].code,'water-check');
  assert.equal(distinct.reasons[0].taskKind,'check');
  assert.match(distinct.reasons[0].message,/belum tercatat/);
});

test('one completion clears only its requirement, and current recovery does not depend on the score',()=>{
  const now='2026-12-03T01:30:00Z',performedAt='2026-12-03T01:25:00.000Z';
  const feeding=sample('1',{state:'completed',performedAt,outcome:'care-performed'});
  const water=sample('2',{speciesCareActionId:'20',slot:'action2',actionCode:'beri_minum'});
  const afterOne=at([feeding,water],now).condition;
  assert.equal(afterOne.status,'needs-care');
  assert.deepEqual(afterOne.reasons.map(r=>r.occurrenceId),['2']);
  const afterBoth=at([feeding,{...water,state:'completed',performedAt}],now).condition;
  assert.equal(afterBoth.status,'up-to-date');
  assert.equal(afterBoth.visualState,'normal');
  assert.equal(afterBoth.adherence.overall,50);
});

test('latest same-domain opportunity supersedes old missed care; simultaneous items remain separate',()=>{
  const morning=sample('100');
  const afternoon=sample('101',{time:'17:00',dueAt:'2026-12-03T10:00:00.000Z',
    graceDeadlineAt:'2026-12-03T11:00:00.000Z',state:'completed',performedAt:'2026-12-03T10:15:00.000Z'});
  const now=new Date('2026-12-03T11:15:00.000Z');
  const result=at([morning,afternoon],now.toISOString());
  assert.equal(result.condition.status,'up-to-date');
  assert.equal(result.condition.adherence.overall,50);
  assert.equal(occurrenceStatus(morning,now,result.actionableIds.has(morning.id)),'missed');
  const simultaneous={...afternoon,id:'102',state:'open' as const,performedAt:undefined};
  const partially=at([morning,afternoon,simultaneous],now.toISOString());
  assert.equal(partially.condition.status,'needs-care');
  assert.deepEqual(partially.condition.reasons.map(r=>r.occurrenceId),['102']);
  const earlyTime='2026-12-03T09:45:00.000Z';
  const early=at([morning,{...afternoon,performedAt:earlyTime},simultaneous],earlyTime);
  assert.equal(early.condition.status,'up-to-date');
  assert.deepEqual(early.condition.reasons,[]);
  assert.equal(occurrenceStatus(morning,new Date(earlyTime),early.actionableIds.has(morning.id)),'missed');
});

test('inspection concern stays actionable without physical care and clears through explicit resolution',()=>{
  const checked=sample('1',{taskKind:'check',state:'completed',outcome:'checked-concern',
    note:'Media terlihat kering',performedAt:'2026-12-03T00:01:00.000Z',revisionOpen:false});
  const now=new Date('2026-12-04T02:00:00Z');
  const result=at([checked],now.toISOString());
  assert.equal(result.condition.status,'needs-attention');
  assert.equal(result.condition.reasons[0].code,'care-check-concern');
  assert.equal(result.condition.reasons[0].note,checked.note);
  assert.equal(result.condition.adherence.stat1,100);
  const [record]=presentOccurrences([checked],now,result.actionableIds);
  assert.equal(record.careLogId,undefined);
  assert.equal(record.status,'completed-on-time');
  assert.equal(record.canResolveConcern,true);
  assert.equal(record.canComplete,false);
  const resolved={...checked,concernResolvedAt:now.toISOString()};
  assert.deepEqual(at([resolved],now.toISOString()).condition.reasons,[]);
  assert.equal(presentOccurrences([resolved],now,new Set())[0].canResolveConcern,false);
});

test('adherence uses snapshot weighting, tracked bounds and actual reported time',()=>{
  const now=new Date('2026-12-16T00:00:00.000Z');
  const past=(id:string,options:Partial<StoredOccurrence>)=>sample(id,{
    dueAt:stable('2026-12-02T00:00:00Z'),graceDeadlineAt:stable('2026-12-02T01:00:00Z'),...options,
  });
  const occurrences=[
    past('1',{state:'completed',priority:'essential',performedAt:stable('2026-12-02T01:00:00Z'),
      recordedAt:stable('2026-12-15T23:00:00Z')}),
    past('2',{state:'completed',taskKind:'check',outcome:'checked-concern',slot:'action2',performedAt:stable('2026-12-02T02:00:00Z')}),
    past('3',{priority:'routine',slot:'migration-unknown'}),
    past('4',{state:'cancelled'}),
    past('5',{dueAt:stable('2026-12-01T23:59:59.999Z')}),
    past('6',{dueAt:stable('2026-12-15T23:00:00Z'),graceDeadlineAt:now.toISOString()}),
    past('7',{dueAt:stable('2026-12-16T01:00:00Z'),graceDeadlineAt:stable('2026-12-16T02:00:00Z')}),
  ];
  assert.deepEqual(careAdherence(occurrences,start,now),{stat1:100,stat2:50,stat3:null,overall:67,sampleSize:3,windowDays:14});
  assert.deepEqual(careAdherence([],start,now),{stat1:null,stat2:null,stat3:null,overall:null,sampleSize:0,windowDays:14});
  assert.equal(careAdherence(occurrences,'2026-12-02T00:00:00.001Z',now).sampleSize,0);
});

test('occurrence timezone controls today independently and stored UTC milliseconds roundtrip',()=>{
  const time=new Date('2026-12-02T16:30:00.005Z'), ago='2026-12-02T15:00:00.000Z';
  const occurrences=[sample('1',{timezone:'Asia/Jakarta',localDate:'2026-12-02',dueAt:ago}),
    sample('2',{timezone:'Asia/Makassar',localDate:'2026-12-02',dueAt:ago}),
    sample('3',{timezone:'Asia/Jayapura',localDate:'2026-12-02',dueAt:ago})];
  assert.deepEqual(presentOccurrences(occurrences,time,new Set()).map(r=>r.isToday),[true,false,false]);
  assert.equal(parseUtc(sqlUtc(time)).toISOString(),time.toISOString());
  assert.equal(parseUtc('2026-12-02 16:30:00.005000').toISOString(),time.toISOString());
});

const fixtureSchema=process.env.PHASE9C_TEST_SCHEMA;
test('isolated MySQL reader authenticates Pet condition, agenda, and inspection history',{skip:!fixtureSchema},async()=>{
  assert.match(fixtureSchema!,/^dewi_sri_phase9c_[a-z0-9_]+$/i);
  const pool=mysql.createPool({host:process.env.PHASE9C_TEST_HOST??'127.0.0.1',user:process.env.PHASE9C_TEST_USER??'root',
    password:process.env.PHASE9C_TEST_PASSWORD??'',port:Number(process.env.PHASE9C_TEST_PORT??3306),database:fixtureSchema,
    supportBigNumbers:true,bigNumberStrings:true});
  try{
    const [database]=await rows(pool,'SELECT DATABASE() AS name');
    assert.equal(database.name,fixtureSchema);
    const password=randomUUID(),hash=await hashPassword(password),tag=randomUUID().slice(0,8);
    const users=[`uji-jadwal-${tag}`,`uji-lain-${tag}`];
    for(const name of users){
      await pool.execute('INSERT INTO users (name,username,password_hash) VALUES (?,?,?)',['Anggota uji',name,hash]);
      await pool.execute(`INSERT INTO user_roles (user_id,role_id) SELECT u.id,r.id FROM users u JOIN roles r ON r.code='member'
        WHERE u.username=?`,[name]);
      await pool.execute("INSERT INTO user_preferences (user_id,timezone) SELECT id,'Asia/Makassar' FROM users WHERE username=?",[name]);
    }
    const [user]=await rows(pool,'SELECT id FROM users WHERE username=?',[users[0]]);
    const [action]=await rows(pool,`SELECT sca.id AS action_id,s.id AS species_id FROM species_care_actions sca
      JOIN species s ON s.id=sca.species_id WHERE s.slug='petelur' AND sca.slot_key='action2'`);
    await pool.execute(`INSERT INTO user_cultivations (user_id,species_id,nickname,status,started_at,ownership_confirmed_at)
      VALUES (?,?,?,'active','2026-08-30 00:00:00','2026-08-30 00:00:00')`,[user.id,action.species_id,'Ayam uji']);
    const [pet]=await rows(pool,'SELECT id FROM user_cultivations WHERE user_id=?',[user.id]);
    await pool.execute(`INSERT INTO care_schedules (user_cultivation_id,species_care_action_id,care_time,recurrence,timezone)
      VALUES (?,?,'07:00','daily','Asia/Jakarta')`,[pet.id,action.action_id]);
    const [schedule]=await rows(pool,'SELECT id FROM care_schedules WHERE user_cultivation_id=?',[pet.id]);
    await pool.execute(`INSERT INTO care_schedule_rules (schedule_id,label,task_kind,effective_from,grace_minutes,priority)
      VALUES (?,'Periksa air minum','check','2026-09-01',60,'important')`,[schedule.id]);

    let clock=new Date('2026-09-01T03:00:00.000Z');
    const origin='http://localhost:3000',auth=createMemberAuth(pool),app=express(),member=express.Router();
    app.use(express.json(),cookieParser());
    app.use('/api/v1',memberAuthRouter(auth,origin,false));
    mountConditionReads(member,pool,auth,()=>clock);
    app.use('/api/v1/member',member);
    app.use(((error,_req,res,_next)=>{
      if(error instanceof HttpError)res.status(error.status).json({error:{code:error.code}});
      else if(error instanceof ZodError)res.status(422).json({error:{code:'VALIDATION'}});
      else throw error;
    }) as ErrorRequestHandler);
    const api='/api/v1/member', path=`${api}/cultivations/${pet.id}/condition`;
    const signedIn=async(name:string)=>{
      const agent=request.agent(app);
      await agent.post('/api/v1/auth/login').set('Origin',origin).send({identifier:name,password}).expect(200);
      return agent;
    };
    await request(app).get(path).expect(401);
    const owner=await signedIn(users[0]),other=await signedIn(users[1]);
    await other.get(path).expect(404);
    await other.get(`${api}/care-occurrences?cultivationId=${pet.id}`).expect(404);
    await other.get(`${api}/care-inspections?cultivationId=${pet.id}`).expect(404);
    await owner.get(`${api}/care-occurrences?from=2026-09-01&to=2026-10-02`).expect(422);
    await owner.get(`${api}/care-occurrences?from=2026-09-31&to=2026-10-01`).expect(422);
    const first=(await owner.get(path).expect(200)).body.data;
    assert.equal(first.status,'unknown');
    assert.equal(first.timezone,'Asia/Makassar');
    assert.equal(first.summary.nextActivity.timezone,'Asia/Jakarta');
    assert.equal(first.summary.nextActivity.dueAt,'2026-09-02T00:00:00.000Z');

    clock=new Date('2026-09-02T01:00:00.000Z');
    const agenda=(await owner.get(`${api}/care-occurrences?from=2026-09-01&to=2026-09-03`).expect(200)).body.data;
    assert.deepEqual(agenda.items.map((row:{localDate:string;status:string})=>[row.localDate,row.status]),
      [['2026-09-02','due'],['2026-09-03','upcoming']]);
    const [due]=agenda.items;
    assert.equal(due.taskKind,'check');
    assert.equal(due.actionCode,'beri_minum');
    assert.equal(due.sourceKey,`custom:${schedule.id}`);
    assert.equal(due.canComplete,true);
    assert.equal(due.isToday,true);
    await pool.execute(`UPDATE care_schedule_occurrences SET state='completed',outcome='checked-concern',
      performed_at_utc='2026-09-02 00:35:05.123',recorded_at_utc='2026-09-02 00:36:05.123',
      completion_request_id=?,completion_fingerprint=?,completion_note=? WHERE id=?`,
    [randomUUID(),'a'.repeat(64),'Wadah kosong',due.id]);
    const checked=(await owner.get(path).expect(200)).body.data;
    assert.equal(checked.status,'needs-attention');
    assert.equal(checked.reasons[0].occurrenceId,due.id);
    const inspection=(await owner.get(`${api}/care-inspections?cultivationId=${pet.id}`).expect(200)).body.data;
    assert.equal(inspection.total,1);
    assert.equal(inspection.hasMore,false);
    assert.equal(inspection.items[0].performedAt,'2026-09-02T00:35:05.123Z');
    assert.equal(inspection.items[0].recordedAt,'2026-09-02T00:36:05.123Z');
    assert.equal(inspection.items[0].note,'Wadah kosong');
    assert.equal(inspection.items[0].careLogId,undefined);
    await owner.get(`${api}/care-inspections?cultivationId=${pet.id}&offset=1`).expect(200)
      .expect({success:true,data:{items:[],total:1,hasMore:false}});
  } finally {await pool.end();}
});
