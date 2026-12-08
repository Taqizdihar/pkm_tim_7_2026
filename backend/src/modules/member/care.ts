import type {PoolConnection} from 'mysql2/promise';
import {HttpError} from '../../utils/http.js';
import {assertCareEligible,rows,json,careNotes,localDate,orderedIds,typeMap,applyEffects,visualState,type DB} from './shared.js';
import {planningReady} from '../care-planning/schema.js';
import {customExtensionFields,readRule,ruleJoin,scheduleClock} from '../care-planning/custom-data.js';
import {eligibleOn,validTime} from '../care-planning/recurrence.js';
import {conditionSchemaStatus} from '../care-condition/schema.js';
import {conditionWriteUnavailable,recordOperationalCare} from '../care-condition/completion.js';
import {hasOperationalFields,legacyCareFingerprint,type CareRequest} from '../care-condition/care-request.js';

export {bulkInput,individualCareInput} from '../care-condition/care-request.js';
export {assertCareEligible} from './shared.js';

export async function recordCare(db:DB,user:string,input:CareRequest,now=new Date()){
  const status=await conditionSchemaStatus(db);
  if(status==='ready')return recordOperationalCare(db as PoolConnection,user,input,now);
  if(status==='incompatible'||hasOperationalFields(input))throw conditionWriteUnavailable(status);
  return recordLegacyCare(db,user,input,now);
}

async function recordLegacyCare(db:DB,user:string,input:CareRequest,now:Date){
  const ids=orderedIds(input.ids),fingerprint=legacyCareFingerprint(input);
  // The authenticated member row is already locked by auth.mutate, across all server processes.
  const previous=await rows(db,`SELECT cl.*,sca.slot_key,ca.code AS action_code FROM care_logs cl JOIN user_cultivations uc ON uc.id=cl.user_cultivation_id JOIN species_care_actions sca ON sca.id=cl.species_care_action_id JOIN care_actions ca ON ca.id=sca.care_action_id
    WHERE uc.user_id=? AND (cl.client_event_id=? OR cl.batch_id=?) ORDER BY cl.user_cultivation_id`,[user,input.event,input.event]);
  const summary=(records:Record<string,any>[],actionCode:string)=>({batchId:records[0]?.batch_id||null,affectedPetCount:records.length,representedQuantity:records.every(r=>r.quantity_at_care!=null)?records.reduce((n,r)=>n+Number(r.quantity_at_care),0):null,updatedCultivationIds:records.map(r=>String(r.user_cultivation_id)),actionCode});
  if(previous.length){
    const same=previous.length===ids.length&&orderedIds(previous.map(r=>String(r.user_cultivation_id))).every((key,i)=>key===ids[i]);
    const hashes=previous.map(r=>careNotes(r.notes).fingerprint);
    const legacy=same&&previous.length===1&&!previous[0].batch_id&&input.operation!=='bulk'&&previous[0].slot_key===input.slot&&(!input.scheduleId||String(previous[0].schedule_id)===input.scheduleId);
    if(!same||!(hashes.every(h=>h===fingerprint)||hashes.every(h=>!h)&&legacy))throw new HttpError(409,'ID perawatan sudah dipakai untuk kegiatan atau Pet berbeda.','REQUEST_CONFLICT');
    return summary(previous,previous[0].action_code);
  }
  const pets=await rows(db,`SELECT uc.*,s.category_id,s.name AS species_name FROM user_cultivations uc JOIN species s ON s.id=uc.species_id WHERE uc.user_id=? AND uc.id IN (${ids.map(()=>'?').join(',')}) ORDER BY uc.id FOR UPDATE`,[user,...ids]);
  if(pets.length!==ids.length)throw new HttpError(404,'Pet tidak ditemukan.');
  for(const pet of pets)assertCareEligible(pet);
  if(new Set(pets.map(p=>String(p.species_id))).size!==1)throw new HttpError(422,'Rawat Bersama hanya untuk satu jenis budidaya.');
  const action=(await rows(db,`SELECT sca.id,sca.slot_key,sca.effect_config_json,ca.id AS care_action_id,ca.code AS action_code,ca.name FROM species_care_actions sca JOIN care_actions ca ON ca.id=sca.care_action_id
    WHERE sca.species_id=? AND ${input.actionId?'ca.id=?':'sca.slot_key=?'} AND sca.is_active=1 AND ca.is_active=1 ORDER BY sca.sort_order,sca.id LIMIT 1`,[pets[0].species_id,input.actionId||input.slot]))[0];
  if(!action)throw new HttpError(422,'Tindakan tidak tersedia untuk jenis ini.');
  const types=await typeMap(db),extended=await planningReady(db),saved:Record<string,any>[]=[];
  for(const pet of pets){
    let scheduleId=input.scheduleId,day=localDate(now);
    if(scheduleId){
      const [s]=extended
        ? await rows(db,`SELECT cs.*, ${customExtensionFields}, ap.mode FROM care_schedules cs ${ruleJoin}
          LEFT JOIN cultivation_care_action_preferences ap ON ap.user_cultivation_id=cs.user_cultivation_id
            AND ap.species_care_action_id=cs.species_care_action_id
          WHERE cs.id=? AND cs.user_cultivation_id=? AND cs.species_care_action_id=? AND cs.is_enabled=1`,[scheduleId,pet.id,action.id])
        : await rows(db,'SELECT id,timezone,recurrence,care_time FROM care_schedules WHERE id=? AND user_cultivation_id=? AND species_care_action_id=? AND is_enabled=1',[scheduleId,pet.id,action.id]);
      if(!s)throw new HttpError(404,'Jadwal tidak ditemukan.');
      const rule=readRule(s);
      if (s.mode && s.mode!=='custom') throw new HttpError(409,'Jadwal sendiri sedang tidak digunakan.');
      if (rule.taskKind==='check') throw new HttpError(422,'Pemeriksaan belum dapat dicatat sebagai kegiatan perawatan.','CHECK_COMPLETION_UNAVAILABLE');
      day=scheduleClock(s,now).date;
      if (!eligibleOn(rule,day) || !validTime(rule.time)) throw new HttpError(409,'Jadwal ini tidak berlaku pada tanggal setempat.','SCHEDULE_DATE_INELIGIBLE');
      const done=await rows(db,'SELECT id FROM care_logs WHERE schedule_id=? AND local_date=? LIMIT 1',[scheduleId,day]);
      if(done.length)return {batchId:null,affectedPetCount:0,representedQuantity:0,updatedCultivationIds:[],alreadyCompleted:true};
    } else {
      // Only the legacy daily matching path applies to unscheduled physical care in this phase.
      const pending=await rows(db,`SELECT cs.id,cs.timezone,cs.care_time FROM care_schedules cs ${extended ? ruleJoin+
        ' LEFT JOIN cultivation_care_action_preferences ap ON ap.user_cultivation_id=cs.user_cultivation_id AND ap.species_care_action_id=cs.species_care_action_id' : ''}
        WHERE cs.user_cultivation_id=? AND cs.species_care_action_id=? AND cs.is_enabled=1 AND cs.recurrence='daily'
        ${extended ? "AND r.schedule_id IS NULL AND (ap.mode IS NULL OR ap.mode='custom')" : ''}
        ORDER BY cs.id`,[pet.id,action.id]);
      for(const candidate of pending){
        const local=scheduleClock(candidate,now),time=String(candidate.care_time).slice(0,5);
        if (!validTime(time)||time>local.time) continue;
        const done=await rows(db,'SELECT id FROM care_logs WHERE schedule_id=? AND local_date=? LIMIT 1',[candidate.id,local.date]);
        if (!done.length){scheduleId=String(candidate.id);day=local.date;break;}
      }
    }
    const metrics=applyEffects(json(pet.metrics_json,{}),json(action.effect_config_json,{}));
    await db.execute('UPDATE user_cultivations SET metrics_json=?,visual_state=?,updated_at=UTC_TIMESTAMP(3) WHERE id=? AND user_id=?',[JSON.stringify(metrics),visualState(types[String(pet.category_id)]??'',metrics),pet.id,user]);
    const batchId=input.operation==='bulk'?input.event:null,name=pet.nickname||pet.species_name;
    await db.execute(`INSERT INTO care_logs (user_cultivation_id,species_care_action_id,schedule_id,client_event_id,batch_id,pet_name_at_care,quantity_at_care,notes,performed_at,local_date,created_at)
      VALUES (?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3),?,UTC_TIMESTAMP(3))`,[pet.id,action.id,scheduleId||null,input.event,batchId,name,pet.quantity,JSON.stringify({fingerprint,operation:input.operation,petMode:pet.pet_mode}),day]);
    saved.push({user_cultivation_id:pet.id,batch_id:batchId,pet_name_at_care:name,quantity_at_care:pet.quantity});
  }
  return summary(saved,action.action_code);
}
export const performCare=(db:DB,user:string,key:string,slot:string,event:string,scheduleId?:string,now?:Date)=>recordCare(db,user,{ids:[key],slot,event,scheduleId,operation:scheduleId?'schedule':'individual'},now);
