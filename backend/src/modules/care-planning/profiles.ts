import {z} from 'zod';
import type {Pool,PoolConnection} from 'mysql2/promise';
import {audit} from '../admin/catalog.js';
import {transaction} from '../admin/provision.js';
import {preserveLegacySpeciesOrigin} from '../catalog/species-origin.js';
import {id} from '../member-auth/validation.js';
import {json,rows,type DB} from '../member/shared.js';
import {HttpError} from '../../utils/http.js';
import {ruleFields,recurrenceOptions} from './validation.js';

const note = z.string().trim().max(3000).default('');
const sourcesInput = z.object({
  cultivationMethod: note, growthStage: note,
  references: z.array(z.object({
    title: z.string().trim().min(1).max(250), organization: z.string().trim().max(200).default(''),
    url: z.url({protocol: /^https?$/}).max(500), applicability: note, reviewNote: note,
    reviewStatus: z.string().trim().max(30).optional(),
  }).strict()).max(30).default([]),
}).strict();
const templateInput = z.object({
  ...ruleFields, label: z.string().trim().min(1).max(160), speciesCareActionId: id,
  ruleKey: z.string().regex(/^[a-z][a-z0-9_-]{0,79}$/), enabled: z.boolean().default(true),
}).strict().refine(recurrenceOptions, 'Lengkapi pilihan pengulangan sesuai jenisnya.');
export const profileInput = z.object({
  title: z.string().trim().min(1).max(160), applicability: note, sources: sourcesInput,
  reviewNote: note, templates: z.array(templateInput).max(60),
}).strict();
export const createProfileInput = profileInput.extend({speciesId: id});
type ProfileInput = z.infer<typeof profileInput>;
type Template = z.infer<typeof templateInput>;

export const profileActions = (db: DB, speciesId: string, lock = false) => rows(db, `
  SELECT CAST(sca.id AS CHAR) AS id, sca.slot_key AS slot, ca.name AS label, ca.code
  FROM species_care_actions sca JOIN care_actions ca ON ca.id=sca.care_action_id
  WHERE sca.species_id=? AND sca.is_active=1 AND ca.is_active=1
  ORDER BY sca.sort_order, sca.id ${lock ? 'FOR SHARE' : ''}`, [speciesId]);

export async function lockSpecies(db: PoolConnection, speciesId: string, shared=false) {
  const [species] = await rows(db, `SELECT id FROM species WHERE id=? FOR ${shared?'SHARE':'UPDATE'}`, [speciesId]);
  if (!species) throw new HttpError(404, 'Jenis budidaya tidak ditemukan.');
}

export async function loadTemplates(db: DB, ids: string[]) {
  if (!ids.length) return [];
  const result = await rows(db, `SELECT * FROM species_default_schedules WHERE care_profile_id IN
    (${ids.map(() => '?').join(',')}) ORDER BY sort_order,id`, ids);
  return result.map(r => ({
    id: String(r.id), profileId: String(r.care_profile_id), speciesCareActionId: String(r.species_care_action_id),
    ruleKey: String(r.rule_key), label: String(r.label), taskKind: r.task_kind as Template['taskKind'],
    recurrence: r.recurrence as Template['recurrence'], time: String(r.care_time).slice(0,5),
    weekdaysMask: r.weekdays_mask == null ? null : Number(r.weekdays_mask),
    intervalDays: r.interval_days == null ? null : Number(r.interval_days), graceMinutes: Number(r.grace_minutes),
    priority: r.priority as Template['priority'], reasonCode: r.condition_reason_code as string | null,
    instructions: String(r.instructions ?? ''), enabled: Boolean(Number(r.is_enabled)),
  }));
}

function profileSummary(r: Record<string, any>) {
  return {id: String(r.id), speciesId: String(r.species_id), version: Number(r.version),
    status: r.status as 'draft' | 'published' | 'retired', title: String(r.title),
    applicability: String(r.applicability_note ?? ''), publishedAt: r.published_at ?? null,
    retiredAt: r.retired_at ?? null};
}

export function memberProfile(r: Record<string, any>) {
  const {id, version, status, title, applicability} = profileSummary(r);
  const sources = parseSources(r.source_json);
  return {id, version, status, title, applicability, cultivationMethod: sources.cultivationMethod,
    growthStage: sources.growthStage};
}

function parseSources(value: unknown): z.infer<typeof sourcesInput> {
  const decoded = json<unknown>(value, {});
  // Accept references stored as an array by earlier manual draft seeds.
  const parsed = sourcesInput.safeParse(Array.isArray(decoded) ? {references: decoded} : decoded);
  return parsed.success ? parsed.data : sourcesInput.parse({});
}

export async function profilesOverview(db: DB) {
  const [species, versions] = await Promise.all([
    rows(db, `SELECT s.id,s.name,c.name AS category,(
      SELECT m.storage_path FROM species_media sm JOIN media_assets m ON m.id=sm.media_asset_id
      WHERE sm.species_id=s.id AND m.visibility='public' ORDER BY (sm.state_key='normal') DESC,sm.sort_order,sm.id LIMIT 1
    ) AS thumbnail FROM species s JOIN cultivation_categories c ON c.id=s.category_id ORDER BY s.sort_order,s.name,s.id`),
    rows(db, `SELECT p.id,p.species_id,p.version,p.status,p.title,p.applicability_note,p.published_at,p.retired_at,
      (SELECT COUNT(*) FROM species_default_schedules d WHERE d.care_profile_id=p.id) AS template_count
      FROM species_care_profiles p ORDER BY p.version DESC`),
  ]);
  const bySpecies = new Map<string, ReturnType<typeof profileSummary>[]>();
  for (const version of versions) {
    const detail = {...profileSummary(version), templateCount: Number(version.template_count)};
    const previous = bySpecies.get(detail.speciesId) ?? [];
    previous.push(detail);
    bySpecies.set(detail.speciesId,previous);
  }
  return {counts: {species: species.length, withProfiles: bySpecies.size, withoutProfiles: species.length - bySpecies.size,
    published: versions.filter(v=>v.status==='published').length, drafts: versions.filter(v=>v.status==='draft').length},
    species: species.map(s=>({id:String(s.id),name:s.name,category:s.category,thumbnail:s.thumbnail,
      versions:bySpecies.get(String(s.id))??[]}))};
}

function validationFindings(input: ProfileInput, actionIds: Set<string>) {
  const findings: string[] = [];
  if (!input.applicability) findings.push('Isi catatan penerapan.');
  if (!input.sources.references.length) findings.push('Tambahkan minimal satu referensi.');
  if (!input.templates.some(t=>t.enabled)) findings.push('Tambahkan minimal satu kegiatan aktif.');
  if (input.templates.some(t=>t.enabled&&!t.instructions)) findings.push('Isi petunjuk untuk semua kegiatan aktif.');
  if (input.templates.some(t=>!actionIds.has(t.speciesCareActionId))) findings.push('Semua tindakan harus aktif dan sesuai jenis budidaya.');
  if (new Set(input.templates.map(t=>t.ruleKey)).size !== input.templates.length) findings.push('Kode kegiatan harus unik.');
  if (input.templates.some((a,i)=>a.enabled && input.templates.slice(0,i).some(b=>
    b.enabled && a.speciesCareActionId===b.speciesCareActionId && a.time===b.time &&
    (a.recurrence!=='weekly' || b.recurrence!=='weekly' || Boolean(a.weekdaysMask! & b.weekdaysMask!))))) {
    findings.push('Kegiatan dengan tindakan, waktu dan hari yang bertumpang tindih harus dipisah.');
  }
  return findings;
}

async function profileRow(db: DB, key: string, lock = false) {
  const [profile] = await rows(db, 'SELECT * FROM species_care_profiles WHERE id=?' + (lock ? ' FOR UPDATE' : ''), [key]);
  if (!profile) throw new HttpError(404,'Standar perawatan tidak ditemukan.');
  return profile;
}

function profileContent(row: Record<string, any>, templates: Awaited<ReturnType<typeof loadTemplates>>): ProfileInput {
  return {title: row.title, applicability: row.applicability_note ?? '', sources: parseSources(row.source_json),
    reviewNote: row.review_note ?? '', templates};
}

export async function profileDetail(db: DB, key: string) {
  const row = await profileRow(db,key);
  const [templates, actions] = await Promise.all([loadTemplates(db,[key]),profileActions(db,String(row.species_id))]);
  const content = profileContent(row,templates);
  return {...profileSummary(row),...content,actions,findings:validationFindings(content,new Set(actions.map(a=>String(a.id))))};
}

async function writeDraft(db: PoolConnection, key: string, speciesId: string, input: ProfileInput) {
  const available = await rows(db,'SELECT id FROM species_care_actions WHERE species_id=? FOR UPDATE',[speciesId]);
  const actions = new Set(available.map(a=>String(a.id)));
  if (input.templates.some(t=>!actions.has(t.speciesCareActionId))) throw new HttpError(422,'Tindakan harus berasal dari jenis budidaya ini.');
  if (new Set(input.templates.map(t=>t.ruleKey)).size !== input.templates.length) throw new HttpError(422,'Kode kegiatan harus unik.');
  await db.execute('UPDATE species_care_profiles SET title=?,applicability_note=?,source_json=?,review_note=? WHERE id=?',
    [input.title,input.applicability,JSON.stringify(input.sources),input.reviewNote,key]);
  await db.execute('DELETE FROM species_default_schedules WHERE care_profile_id=?',[key]);
  if (input.templates.length) await db.query(`INSERT INTO species_default_schedules
    (care_profile_id,species_care_action_id,rule_key,label,task_kind,recurrence,care_time,weekdays_mask,
    interval_days,grace_minutes,priority,condition_reason_code,instructions,sort_order,is_enabled) VALUES ?`,
    [input.templates.map((t,i)=>[key,t.speciesCareActionId,t.ruleKey,t.label,t.taskKind,t.recurrence,t.time,
      t.weekdaysMask??null,t.intervalDays??null,t.graceMinutes,t.priority,t.reasonCode??null,t.instructions??null,i,t.enabled])]);
}

async function newVersion(db: PoolConnection, speciesId: string, title: string) {
  const [current] = await rows(db,'SELECT version FROM species_care_profiles WHERE species_id=? ORDER BY version DESC LIMIT 1 FOR UPDATE',[speciesId]);
  await db.execute('INSERT INTO species_care_profiles (species_id,version,title,source_json) VALUES (?,?,?,JSON_OBJECT())',
    [speciesId,Number(current?.version??0)+1,title]);
  const [saved] = await rows(db,'SELECT CAST(LAST_INSERT_ID() AS CHAR) AS id');
  return String(saved.id);
}

export async function createDraft(pool: Pool, actor: string, speciesId: string, input: ProfileInput) {
  return transaction(pool,async db=>{
    await lockSpecies(db,speciesId);
    const key = await newVersion(db,speciesId,input.title);
    await writeDraft(db,key,speciesId,input);
    await audit(db,actor,'create-draft','species_care_profiles',key);
    return {id:key};
  });
}

export async function changeProfile(pool: Pool, actor: string, key: string, operation: 'edit'|'clone'|'publish'|'retire', input?: ProfileInput) {
  const speciesId = String((await profileRow(pool,key)).species_id);
  return transaction(pool,async db=>{
    await lockSpecies(db,speciesId);
    const profile = await profileRow(db,key,true);
    let result = key;
    if (operation==='edit' || operation==='publish') {
      if (profile.status!=='draft') throw new HttpError(409,'Hanya draf yang dapat diubah atau diterbitkan.');
    }
    if (operation==='edit') {
      if (Number(profile.version) === 1) await preserveLegacySpeciesOrigin(db,speciesId);
      await writeDraft(db,key,speciesId,input!);
    }
    if (operation==='clone') {
      result = await newVersion(db,speciesId,profile.title);
      await writeDraft(db,result,speciesId,profileContent(profile,await loadTemplates(db,[key])));
    }
    if (operation==='publish') {
      const templates = await loadTemplates(db,[key]);
      const content = profileContent(profile,templates);
      const parsed = profileInput.safeParse({...content,templates:templates.map(({id,profileId,...t})=>t)});
      if (!parsed.success) throw new HttpError(422,'Periksa pengulangan, waktu, dan isian kegiatan sebelum menerbitkan.');
      const actions = new Set((await profileActions(db,speciesId,true)).map(a=>String(a.id)));
      const findings = validationFindings(parsed.data,actions);
      if (findings.length) throw new HttpError(422,findings.join(' '));
      const [previous] = await rows(db,"SELECT id FROM species_care_profiles WHERE published_species_id=? FOR UPDATE",[speciesId]);
      if (previous) {
        await db.execute("UPDATE species_care_profiles SET status='retired',retired_at=UTC_TIMESTAMP(3) WHERE id=?",[previous.id]);
        await audit(db,actor,'retire-replaced','species_care_profiles',String(previous.id));
      }
      await db.execute("UPDATE species_care_profiles SET status='published',published_at=UTC_TIMESTAMP(3),published_by=? WHERE id=?",[actor,key]);
    }
    if (operation==='retire') {
      if (profile.status!=='published') throw new HttpError(409,'Hanya standar terbit yang dapat dipensiunkan.');
      await db.execute("UPDATE species_care_profiles SET status='retired',retired_at=UTC_TIMESTAMP(3) WHERE id=?",[key]);
    }
    await audit(db,actor,operation,'species_care_profiles',result);
    return {id:result};
  });
}
