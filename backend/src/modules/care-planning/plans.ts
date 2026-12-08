import {z} from 'zod';
import type {PoolConnection} from 'mysql2/promise';
import {id} from '../member-auth/validation.js';
import {assertCareEligible,json,orderedIds,owned,rows,type DB} from '../member/shared.js';
import {HttpError} from '../../utils/http.js';
import {loadTemplates,lockSpecies,memberProfile,profileActions} from './profiles.js';
import {actionMode,resolveEffectiveSchedules,type CareMode,type EffectiveDefinition} from './effective.js';
import {customExtensionFields,readRule,readyRule,ruleJoin,setMode,timezonePreference} from './custom-data.js';
import {fallbackTimezone,utcToLocal} from './recurrence.js';
import {timezoneInput} from './validation.js';

const contextFields = {
  growingMedium: z.enum(['soil','substrate','water','other']).optional(),
  growthStage: z.enum(['seedling','vegetative','fruiting','juvenile','growout','adult','laying','other']).optional(),
  cultivationMethod: z.enum(['soil','wet','hydroponic','biofloc','conventional','other']).optional(),
  pondType: z.enum(['earthen','concrete','lined','tank','other']).optional(),
  housingSystem: z.enum(['coop','free_range','other']).optional(),
  feedingSystem: z.enum(['manual','feeder','other']).optional(),
};
const contextInput = z.object(contextFields).strict();
type Context = z.infer<typeof contextInput>;
const optionalContext = {context:contextInput.optional(),timezone:timezoneInput.optional()};
export const acceptInput = z.object({profileId:id,confirmed:z.literal(true),...optionalContext}).strict();
export const contextPatch = z.object(optionalContext).strict().refine(b=>b.context!==undefined || b.timezone!==undefined,'Isi perubahan rencana.');
export const modeInput = z.object({mode:z.enum(['inherit','custom','paused'])}).strict();

async function validateContext(db: DB, speciesId: string, context?: Context) {
  if (!context || !Object.keys(context).length) return;
  const [row] = await rows(db,`WITH RECURSIVE ancestors AS (
    SELECT c.id,c.parent_id,c.habitat_key FROM species s JOIN cultivation_categories c ON c.id=s.category_id WHERE s.id=?
    UNION ALL SELECT c.id,c.parent_id,c.habitat_key FROM cultivation_categories c JOIN ancestors a ON c.id=a.parent_id
  ) SELECT habitat_key FROM ancestors WHERE habitat_key IS NOT NULL LIMIT 1`,[speciesId]);
  const fields: Record<string,string[]> = {kebun:['growingMedium','growthStage','cultivationMethod'],
    kolam:['growthStage','pondType','cultivationMethod'],kandang:['growthStage','housingSystem','feedingSystem'],
    ternak:['growthStage','housingSystem','feedingSystem']};
  const stages: Record<string,string[]> = {kebun:['seedling','vegetative','fruiting','adult','other'],
    kolam:['juvenile','growout','adult','other'],kandang:['juvenile','adult','laying','other'],ternak:['juvenile','adult','other']};
  const methods: Record<string,string[]> = {kebun:['soil','wet','hydroponic','other'],kolam:['biofloc','conventional','other']};
  const habitat=String(row?.habitat_key);
  if (Object.keys(context).some(key=>!fields[habitat]?.includes(key))
      || (context.growthStage && !stages[habitat]?.includes(context.growthStage))
      || (context.cultivationMethod && !methods[habitat]?.includes(context.cultivationMethod))) {
    throw new HttpError(422,'Konteks budidaya tidak sesuai dengan jenis Pet.');
  }
}

const acceptedQuery = `SELECT p.*, cp.timezone, DATE_FORMAT(cp.effective_from,'%Y-%m-%d') AS effective_from,
  cp.confirmed_at, DATE_FORMAT(cp.confirmed_at,'%Y-%m-%d %H:%i:%s.%f') AS confirmed_at_utc,
  cp.context_json, cp.user_cultivation_id
  FROM cultivation_care_plans cp JOIN species_care_profiles p ON p.id=cp.care_profile_id`;

type Template = Awaited<ReturnType<typeof loadTemplates>>[number];

function profileDefinitions(
  cultivationId: string, profile: Record<string,any>, templates: Template[], actionIds: Set<string>,
  source: 'recommended'|'default', timezone: string,
): EffectiveDefinition[] {
  return templates.filter(t=>t.profileId===String(profile.id)&&t.enabled&&actionIds.has(t.speciesCareActionId)).map(t=>({
    key:`${source}:${cultivationId}:${t.id}`,cultivationId,speciesCareActionId:t.speciesCareActionId,
    source,profileVersion:Number(profile.version),templateId:t.id,label:t.label,taskKind:t.taskKind,
    recurrence:t.recurrence,time:t.time,timezone,effectiveFrom:profile.effective_from??null,weekdaysMask:t.weekdaysMask,
    intervalDays:t.intervalDays,graceMinutes:t.graceMinutes,priority:t.priority,reasonCode:t.reasonCode,
    instructions:t.instructions,isConfirmed:source==='default',
  }));
}

export async function getCarePlan(db: DB,user: string,petId: string) {
  const pet = await owned(db,'user_cultivations',petId,user);
  const active = pet.status==='active' && Boolean(pet.ownership_confirmed_at);
  const speciesId = String(pet.species_id);
  const [[accepted],[published],actions,custom,prefs,accountTimezone] = await Promise.all([
    rows(db,`${acceptedQuery} WHERE cp.user_cultivation_id=? AND p.species_id=? AND p.status IN ('published','retired')`,[petId,speciesId]),
    active ? rows(db,'SELECT * FROM species_care_profiles WHERE published_species_id=?',[speciesId]) : [],
    profileActions(db,speciesId),
    active ? rows(db,`SELECT cs.*, ${customExtensionFields} FROM care_schedules cs ${ruleJoin} WHERE cs.user_cultivation_id=? ORDER BY cs.id`,[petId]) : [],
    active ? rows(db,'SELECT species_care_action_id,mode FROM cultivation_care_action_preferences WHERE user_cultivation_id=?',[petId]) : [],
    timezonePreference(db,user),
  ]);
  const actionIds = new Set(actions.map(a=>String(a.id)));
  const preferred = new Map<string,CareMode>(prefs.map(p=>[String(p.species_care_action_id),p.mode]));
  const modes = actions.map(a=>({id:String(a.id),slot:a.slot as string,label:a.label as string,mode:
    actionMode(preferred.get(String(a.id)),custom.filter(s=>String(s.species_care_action_id)===String(a.id)).map(s=>({enabled:Boolean(Number(s.is_enabled))})))}));
  const timezone = accepted ? fallbackTimezone(accepted.timezone) : accountTimezone;
  const hasUpdate = published && (!accepted || String(accepted.id)!==String(published.id));
  const templates = await loadTemplates(db,[...new Set([accepted?.id,hasUpdate?published.id:null].filter(v=>v!=null).map(String))]);
  const defaults = accepted && active ? profileDefinitions(petId,accepted,templates,actionIds,'default',timezone) : [];
  const suggestions = hasUpdate ? profileDefinitions(petId,published,templates,actionIds,'recommended',timezone) : [];
  const memberSchedules: EffectiveDefinition[] = custom.filter(s=>Number(s.is_enabled)&&readyRule(s)).map(s=>({
    ...readRule({...s,action_label:actions.find(a=>String(a.id)===String(s.species_care_action_id))?.label}),
    key:`custom:${s.id}`,cultivationId:petId,speciesCareActionId:String(s.species_care_action_id),
    source:'custom',scheduleId:String(s.id),timezone:fallbackTimezone(s.timezone),isConfirmed:true,
  }));
  return {timezone,actions:active?modes:[],defaults,
    accepted: accepted ? {...memberProfile(accepted),timezone,effectiveFrom:String(accepted.effective_from),confirmedAt:accepted.confirmed_at,
      context:json<Context>(accepted.context_json,{})} : null,
    recommendation: hasUpdate && suggestions.length ? {...memberProfile(published),definitions:suggestions} : null,
    effective:active?resolveEffectiveSchedules(modes,defaults,memberSchedules):[],
  };
}

export async function memberPlanning(db: DB,user: string) {
  const plans = await rows(db,`${acceptedQuery} JOIN user_cultivations uc ON uc.id=cp.user_cultivation_id
    WHERE uc.user_id=? AND uc.status='active' AND uc.ownership_confirmed_at IS NOT NULL
      AND p.species_id=uc.species_id AND p.status IN ('published','retired')`,[user]);
  if (!plans.length) return {defaultSchedules:[],acceptedCarePlans:[]};
  const [templates, actions, preferences, custom] = await Promise.all([
    loadTemplates(db,[...new Set(plans.map(p=>String(p.id)))]),
    rows(db,`SELECT sca.id,sca.species_id FROM species_care_actions sca JOIN care_actions ca ON ca.id=sca.care_action_id
      WHERE sca.is_active=1 AND ca.is_active=1 AND sca.species_id IN
      (SELECT species_id FROM user_cultivations WHERE user_id=? AND status='active')`,[user]),
    rows(db,`SELECT ap.* FROM cultivation_care_action_preferences ap JOIN user_cultivations uc ON uc.id=ap.user_cultivation_id
      WHERE uc.user_id=? AND uc.status='active'`,[user]),
    rows(db,`SELECT cs.user_cultivation_id,cs.species_care_action_id,MAX(cs.is_enabled) AS is_enabled
      FROM care_schedules cs JOIN user_cultivations uc ON uc.id=cs.user_cultivation_id
      WHERE uc.user_id=? AND uc.status='active' GROUP BY cs.user_cultivation_id,cs.species_care_action_id`,[user]),
  ]);
  const preferencesByAction = new Map(preferences.map(p=>[`${p.user_cultivation_id}:${p.species_care_action_id}`,p.mode as CareMode]));
  const customByAction = new Map(custom.map(s=>[`${s.user_cultivation_id}:${s.species_care_action_id}`,[{enabled:Boolean(Number(s.is_enabled))}]]));
  const defaultSchedules=plans.flatMap(p=>{
    const petId = String(p.user_cultivation_id);
    const modes = actions.filter(a=>String(a.species_id)===String(p.species_id)).map(a=>{
      const actionId = String(a.id),key = `${petId}:${actionId}`;
      return {id:actionId,mode:actionMode(preferencesByAction.get(key),customByAction.get(key)??[])};
    });
    return resolveEffectiveSchedules(modes,profileDefinitions(petId,p,templates,new Set(modes.map(a=>a.id)),
      'default',fallbackTimezone(p.timezone)),[]);
  });
  return {defaultSchedules,acceptedCarePlans:plans.map(p=>({
    cultivationId:String(p.user_cultivation_id),version:Number(p.version),timezone:fallbackTimezone(p.timezone),
  }))};
}

export interface OperationalDefinition extends EffectiveDefinition {
  source: 'custom'|'default';
  actionCode: string;
  slot: string;
  profileId?: string;
  confirmedAtUtc?: string;
  usesActionLabel?: boolean;
  routineKey?: string;
}

export async function operationalDefinitions(db: PoolConnection, pets: {id:string;speciesId:string}[]) {
  if (!pets.length) return [];
  const petIds=pets.map(p=>p.id), speciesIds=[...new Set(pets.map(p=>p.speciesId))];
  // Read inactive associations too, so catalog changes and generation share the same lock boundary.
  const catalog=await rows(db,`SELECT id,species_id,care_action_id,slot_key,is_active
    FROM species_care_actions WHERE species_id IN (?) ORDER BY id FOR SHARE`,[speciesIds]);
  const masterIds=orderedIds([...new Set(catalog.map(a=>String(a.care_action_id)))]);
  const master=masterIds.length?await rows(db,'SELECT id,code,name,is_active FROM care_actions WHERE id IN (?) ORDER BY id FOR SHARE',[masterIds]):[];
  const masterById=new Map(master.map(a=>[String(a.id),a]));
  const plans=await rows(db,`${acceptedQuery} JOIN user_cultivations uc ON uc.id=cp.user_cultivation_id
    WHERE cp.user_cultivation_id IN (?) AND p.species_id=uc.species_id AND p.status IN ('published','retired')`,[petIds]);
  const [templates, preferences, custom] = await Promise.all([
    loadTemplates(db,[...new Set(plans.map(p=>String(p.id)))]),
    rows(db,'SELECT * FROM cultivation_care_action_preferences WHERE user_cultivation_id IN (?)',[petIds]),
    rows(db,`SELECT cs.*, ${customExtensionFields} FROM care_schedules cs ${ruleJoin}
      WHERE cs.user_cultivation_id IN (?) ORDER BY cs.id`,[petIds]),
  ]);
  const assignments=new Map<string, Map<string,{code:string;name:string;slot:string}>>();
  for (const a of catalog) {
    const action=masterById.get(String(a.care_action_id));
    if (!Number(a.is_active)||!Number(action?.is_active)||!a.slot_key) continue;
    const key=String(a.species_id), list=assignments.get(key)??new Map();
    list.set(String(a.id),{code:action!.code,name:action!.name,slot:a.slot_key});assignments.set(key,list);
  }
  const plansByPet=new Map(plans.map(p=>[String(p.user_cultivation_id),p]));
  const templatesById=new Map(templates.map(t=>[t.id,t]));
  const preferencesByAction=new Map(preferences.map(p=>[`${p.user_cultivation_id}:${p.species_care_action_id}`,p.mode as CareMode]));
  const customByPet=new Map<string,typeof custom>();
  for(const s of custom) {
    const key=String(s.user_cultivation_id), schedules=customByPet.get(key)??[];
    schedules.push(s);customByPet.set(key,schedules);
  }
  return pets.flatMap(p=>{
    const actions=assignments.get(p.speciesId)??new Map<string,{code:string;name:string;slot:string}>();
    const customSchedules=customByPet.get(p.id)??[], plan=plansByPet.get(p.id);
    const modes=[...actions.keys()].map(id=>({id,mode:actionMode(preferencesByAction.get(`${p.id}:${id}`),
      customSchedules.filter(s=>String(s.species_care_action_id)===id).map(s=>({enabled:Boolean(Number(s.is_enabled))}))) }));
    const defaults: OperationalDefinition[]=plan ? profileDefinitions(p.id,plan,templates,new Set(actions.keys()),'default',fallbackTimezone(plan.timezone))
      .map(d=>{
        const action=actions.get(d.speciesCareActionId)!;
        const ruleKey=templatesById.get(d.templateId!)!.ruleKey;
        return {...d,source:'default',profileId:String(plan.id),confirmedAtUtc:plan.confirmed_at_utc,
          actionCode:action.code,slot:action.slot,routineKey:`default:${d.speciesCareActionId}:${ruleKey}`};
      }) : [];
    const own: OperationalDefinition[]=customSchedules.filter(s=>Number(s.is_enabled)&&actions.has(String(s.species_care_action_id))&&readyRule(s))
      .map(s=>{
        const action=actions.get(String(s.species_care_action_id))!;
        return {...readRule({...s,action_label:action.name}),key:`custom:${s.id}`,cultivationId:p.id,speciesCareActionId:String(s.species_care_action_id),
          source:'custom',scheduleId:String(s.id),timezone:fallbackTimezone(s.timezone),isConfirmed:true,
          actionCode:action.code,slot:action.slot,usesActionLabel:!s.label};
      });
    return resolveEffectiveSchedules(modes,defaults,own);
  });
}

export async function acceptPlan(db: PoolConnection,user: string,petId: string,input: z.infer<typeof acceptInput>,now=new Date()) {
  const pet = await owned(db,'user_cultivations',petId,user);
  assertCareEligible(pet);
  const speciesId = String(pet.species_id);
  await lockSpecies(db,speciesId,true);
  const [published] = await rows(db,'SELECT id FROM species_care_profiles WHERE published_species_id=? FOR UPDATE',[speciesId]);
  if (!published || String(published.id)!==input.profileId) throw new HttpError(409,'Rekomendasi telah berubah. Buka kembali rencana terbaru.','CARE_PROFILE_CHANGED');
  const [previous] = await rows(db,'SELECT * FROM cultivation_care_plans WHERE user_cultivation_id=? FOR UPDATE',[petId]);
  if (previous && String(previous.care_profile_id)===input.profileId) return;
  const actionIds = new Set((await profileActions(db,speciesId,true)).map(a=>String(a.id)));
  const templates = await loadTemplates(db,[input.profileId]);
  if (!templates.some(t=>t.enabled&&actionIds.has(t.speciesCareActionId))) {
    throw new HttpError(409,'Tindakan rekomendasi sudah tidak tersedia.','CARE_PROFILE_CHANGED');
  }
  await validateContext(db,speciesId,input.context);
  const timezone = input.timezone ?? (previous ? fallbackTimezone(previous.timezone) : await timezonePreference(db,user));
  const context = input.context ?? json<Context>(previous?.context_json,{});
  await db.execute(`INSERT INTO cultivation_care_plans (user_cultivation_id,care_profile_id,timezone,effective_from,confirmed_at,context_json)
    VALUES (?,?,?,?,?,?) AS incoming ON DUPLICATE KEY UPDATE care_profile_id=incoming.care_profile_id,
    timezone=incoming.timezone,effective_from=incoming.effective_from,confirmed_at=incoming.confirmed_at,context_json=incoming.context_json`,
    [petId,input.profileId,timezone,utcToLocal(now,timezone).date,now.toISOString().slice(0,23).replace('T',' '),JSON.stringify(context)]);
}

export async function updatePlan(db: PoolConnection,user: string,petId: string,input: z.infer<typeof contextPatch>) {
  const pet = await owned(db,'user_cultivations',petId,user);
  assertCareEligible(pet);
  const [plan] = await rows(db,'SELECT timezone,context_json FROM cultivation_care_plans WHERE user_cultivation_id=? FOR UPDATE',[petId]);
  if (!plan) throw new HttpError(409,'Gunakan rekomendasi terlebih dahulu untuk mengatur rencana ini.');
  await validateContext(db,String(pet.species_id),input.context);
  await db.execute('UPDATE cultivation_care_plans SET timezone=?,context_json=? WHERE user_cultivation_id=?',
    [input.timezone??plan.timezone,JSON.stringify(input.context??json<Context>(plan.context_json,{})),petId]);
}

export async function changeMode(db: PoolConnection,user: string,petId: string,actionId: string,mode: CareMode) {
  const pet = await owned(db,'user_cultivations',petId,user);
  assertCareEligible(pet);
  const actions = await profileActions(db,String(pet.species_id),true);
  if (!actions.some(a=>String(a.id)===actionId)) throw new HttpError(422,'Tindakan tidak tersedia untuk Pet ini.');
  if (mode==='inherit') await db.execute('UPDATE care_schedules SET is_enabled=0 WHERE user_cultivation_id=? AND species_care_action_id=?',
    [petId,actionId]);
  await setMode(db,petId,actionId,mode);
}
