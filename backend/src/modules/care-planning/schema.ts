import {HttpError} from '../../utils/http.js';
import {rows,type DB} from '../member/shared.js';

export async function planningReady(db: DB) {
  const [result] = await rows(db, `SELECT COUNT(*) AS planning_tables FROM information_schema.TABLES
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN
      ('species_care_profiles','species_default_schedules','cultivation_care_plans',
       'cultivation_care_action_preferences','care_schedule_rules')`);
  return Number(result?.planning_tables) === 5;
}

export async function requirePlanning(db: DB) {
  if (!await planningReady(db)) throw new HttpError(503, 'Standar perawatan menunggu pembaruan database.', 'CARE_PLANNING_SCHEMA_NOT_READY');
}
