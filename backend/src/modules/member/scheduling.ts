import {z} from 'zod';
import {id} from '../member-auth/validation.js';
import {HttpError} from '../../utils/http.js';
import {rows,owned,localDate,type DB} from './shared.js';
import {assertCareEligible} from './care.js';
import {planningReady} from '../care-planning/schema.js';
import {customExtensionFields,readRule,ruleJoin,setMode,timezonePreference} from '../care-planning/custom-data.js';
import {eligibleOn,fallbackTimezone,utcToLocal} from '../care-planning/recurrence.js';
import {dateInput,recurrenceOptions,ruleFields,timezoneInput} from '../care-planning/validation.js';

const {time: timeInput,...extensionFields} = ruleFields;
const extensionInput = z.object({...extensionFields,effectiveFrom:dateInput.optional(),timezone:timezoneInput.optional()})
  .strict().refine(recurrenceOptions,'Lengkapi pilihan pengulangan sesuai jenisnya.');
export const scheduleInput = z.object({cultivation_id:id,slot:z.enum(['action1','action2','action3']),
  time:timeInput,enabled:z.boolean().default(true),rule:extensionInput.optional()}).strict();

const joins = `JOIN user_cultivations uc ON uc.id=cs.user_cultivation_id JOIN species s ON s.id=uc.species_id
  JOIN species_care_actions sca ON sca.id=cs.species_care_action_id JOIN care_actions ca ON ca.id=sca.care_action_id`;
const columns = `cs.*,uc.nickname,uc.quantity,uc.status AS pet_status,uc.ownership_confirmed_at,
  s.name AS species_name,sca.slot_key,ca.name AS action_label`;

export async function schedules(db:DB,user:string,now=new Date(),phase9b?:boolean){
  const extended = phase9b ?? await planningReady(db);
  const day = localDate(now);
  const list = extended
    ? await rows(db,`SELECT ${columns}, ${customExtensionFields}, ap.mode, sca.is_active AS active_association, ca.is_active AS active_action,
      (sca.species_id=uc.species_id) AS same_species FROM care_schedules cs ${joins} ${ruleJoin}
      LEFT JOIN cultivation_care_action_preferences ap ON ap.user_cultivation_id=cs.user_cultivation_id
        AND ap.species_care_action_id=cs.species_care_action_id WHERE uc.user_id=? ORDER BY cs.care_time,cs.id`,[user])
    : await rows(db,`SELECT ${columns},
      EXISTS(SELECT 1 FROM care_logs cl WHERE cl.schedule_id=cs.id AND cl.local_date=?) AS done_today
      FROM care_schedules cs ${joins} WHERE uc.user_id=? ORDER BY cs.care_time,cs.id`,[day,user]);
  const completion = new Set<string>();
  if (extended && list.length) {
    const recent = await rows(db,`SELECT cl.schedule_id,DATE_FORMAT(cl.local_date,'%Y-%m-%d') AS day
       FROM care_schedules cs JOIN user_cultivations uc ON uc.id=cs.user_cultivation_id
       JOIN care_logs cl ON cl.schedule_id=cs.id
       WHERE uc.user_id=? AND cl.local_date BETWEEN DATE_SUB(?,INTERVAL 2 DAY) AND DATE_ADD(?,INTERVAL 2 DAY)`,[user,day,day]);
    for (const log of recent) completion.add(`${log.schedule_id}:${log.day}`);
  }
  return list.map(r=>{
    const timezone=fallbackTimezone(r.timezone), localDay=extended?utcToLocal(now,timezone).date:day, rule=readRule(r);
    const enabled=Boolean(Number(r.is_enabled)), ownershipConfirmed=Boolean(r.ownership_confirmed_at);
    const effective=enabled && r.pet_status==='active' && ownershipConfirmed && (!extended ||
      ((!r.mode || r.mode==='custom') && Boolean(Number(r.active_association) && Number(r.active_action) && Number(r.same_species))));
    const eligibleToday=eligibleOn(rule,localDay);
    return {id:String(r.id),cultivationId:String(r.user_cultivation_id),nickname:r.nickname||r.species_name,
      speciesName:r.species_name,quantity:Number(r.quantity),petStatus:r.pet_status,ownershipConfirmed,
      actionLabel:r.action_label,slot:r.slot_key, time:rule.time,enabled,
      doneOn:(extended?completion.has(`${r.id}:${localDay}`):Boolean(Number(r.done_today)))?localDay:undefined,
      speciesCareActionId:String(r.species_care_action_id),timezone,localDay,rule,effective,eligibleToday,
      canComplete:effective&&eligibleToday&&rule.taskKind==='direct',phase9b: extended};
  });
}

export async function saveSchedule(db:DB,user:string,b:z.infer<typeof scheduleInput>,key?:string,now=new Date()){
  const pet=await owned(db,'user_cultivations',b.cultivation_id,user);assertCareEligible(pet);
  const [action]=await rows(db,`SELECT sca.id FROM species_care_actions sca JOIN care_actions ca ON ca.id=sca.care_action_id
    WHERE sca.species_id=? AND sca.slot_key=? AND sca.is_active=1 AND ca.is_active=1`,[pet.species_id,b.slot]);
  if(!action)throw new HttpError(422,'Tindakan tidak tersedia.');
  const extended = await planningReady(db);
  if (b.rule && !extended) throw new HttpError(503,'Pilihan pengulangan menunggu pembaruan database.');
  const actionId=String(action.id);
  let current:Record<string,any>|undefined;
  if(key){
    [current]=await rows(db,`SELECT cs.* FROM care_schedules cs JOIN user_cultivations uc ON uc.id=cs.user_cultivation_id
      WHERE cs.id=? AND uc.user_id=?`,[key,user]);
    if(!current||String(current.user_cultivation_id)!==b.cultivation_id)throw new HttpError(404,'Jadwal tidak ditemukan.');
    if(String(current.species_care_action_id)!==actionId)throw new HttpError(422,'Jenis perawatan jadwal tidak dapat diganti. Buat jadwal lain.');
  }

  const rule=b.rule;
  let timezone=current?.timezone ?? 'Asia/Jakarta';
  if (extended && !current) {
    const [plan]=await rows(db,'SELECT timezone FROM cultivation_care_plans WHERE user_cultivation_id=?',[pet.id]);
    timezone=plan?fallbackTimezone(plan.timezone):await timezonePreference(db,user);
  }
  if (rule?.timezone) timezone=rule.timezone;
  const recurrence=rule?.recurrence??current?.recurrence??'daily';
  let scheduleId=key;
  if (key && rule) await db.execute('UPDATE care_schedules SET care_time=?,is_enabled=?,timezone=?,recurrence=? WHERE id=?',
    [b.time,b.enabled,timezone,recurrence,key]);
  else if (key) await db.execute('UPDATE care_schedules SET care_time=?,is_enabled=? WHERE id=?',[b.time,b.enabled,key]);
  else {
    await db.execute(`INSERT INTO care_schedules (user_cultivation_id,species_care_action_id,care_time,is_enabled,timezone,recurrence)
      VALUES (?,?,?,?,?,?)`,[pet.id,actionId,b.time,b.enabled,timezone,recurrence]);
    if (rule) scheduleId=String((await rows(db,'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id'))[0].id);
  }
  if (rule) {
    const [existingRule]=current ? await rows(db,"SELECT DATE_FORMAT(effective_from,'%Y-%m-%d') AS effective_from FROM care_schedule_rules WHERE schedule_id=?",[scheduleId]) : [];
    await db.execute(`INSERT INTO care_schedule_rules (schedule_id,label,task_kind,effective_from,weekdays_mask,interval_days,
      grace_minutes,priority,condition_reason_code,instructions) VALUES (?,?,?,?,?,?,?,?,?,?) AS incoming
      ON DUPLICATE KEY UPDATE label=incoming.label,task_kind=incoming.task_kind,effective_from=incoming.effective_from,
      weekdays_mask=incoming.weekdays_mask,interval_days=incoming.interval_days,grace_minutes=incoming.grace_minutes,
      priority=incoming.priority,condition_reason_code=incoming.condition_reason_code,instructions=incoming.instructions`,
      [scheduleId,rule.label||null,rule.taskKind,rule.effectiveFrom??existingRule?.effective_from??utcToLocal(now,fallbackTimezone(timezone)).date,
        rule.weekdaysMask??null,rule.intervalDays??null,rule.graceMinutes,rule.priority,rule.reasonCode??null,rule.instructions??null]);
  }
  if (extended && b.enabled && !current?.is_enabled) await setMode(db,String(pet.id),actionId,'custom');
}

export async function disableSchedule(db:DB,user:string,key:string){
  const [schedule]=await rows(db,`SELECT cs.id FROM care_schedules cs JOIN user_cultivations uc ON uc.id=cs.user_cultivation_id
    WHERE cs.id=? AND uc.user_id=?`,[key,user]);
  if(!schedule)throw new HttpError(404,'Jadwal tidak ditemukan.');
  await db.execute('UPDATE care_schedules SET is_enabled=0 WHERE id=?',[key]);
}
