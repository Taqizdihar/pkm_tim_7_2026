import type {PoolConnection} from 'mysql2/promise';
import {HttpError} from '../../utils/http.js';
import {conditionSchemaStatus} from './schema.js';
import {sqlUtc} from './policy.js';

export async function invalidateCatalogRevisions(
  db:PoolConnection,associationIds:string[],boundary:Date,onlyFallbackLabel=false,
) {
  if (!associationIds.length) return;
  const status=await conditionSchemaStatus(db);
  if(status==='absent')return;
  if(status==='incompatible')throw new HttpError(503,'Periksa migrasi pelacakan jadwal sebelum mengubah tindakan.','CARE_CONDITION_SCHEMA_INCOMPATIBLE');
  const at=sqlUtc(boundary);
  const fallbackFilter=onlyFallbackLabel ? "AND source_type='custom' AND JSON_EXTRACT(definition_json,'$.usesActionLabel')=true" : '';
  await db.query(`UPDATE care_schedule_revisions
    SET effective_until_utc=GREATEST(effective_from_utc,?)
    WHERE species_care_action_id IN (?) AND effective_until_utc IS NULL ${fallbackFilter}`,[at,associationIds]);
  await db.query(`UPDATE care_schedule_occurrences o JOIN care_schedule_revisions r ON r.id=o.revision_id
    SET o.state='cancelled',o.cancelled_at_utc=r.effective_until_utc,o.cancellation_reason='catalog-changed'
    WHERE r.species_care_action_id IN (?) AND r.effective_until_utc=GREATEST(r.effective_from_utc,?)
      AND o.state='open' AND o.due_at_utc>=r.effective_until_utc`,[associationIds,at]);
}
