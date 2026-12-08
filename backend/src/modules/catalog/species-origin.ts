import type { PoolConnection } from 'mysql2/promise';

// Version 1 of the original production installer left config_json empty and wrote this review note.
const legacyAdditionalPet = `EXISTS (
  SELECT 1 FROM species_care_profiles origin_profile
  WHERE origin_profile.species_id=s.id AND origin_profile.version=1
    AND origin_profile.review_note='Placeholder draft only. Requires verified agricultural or livestock references and expert review before publication. No default schedule is approved.'
)`;

const hasOrigin = "COALESCE(JSON_CONTAINS_PATH(s.config_json,'one','$.additionalPet'),0)";

export const additionalPetExpression = `CASE WHEN ${hasOrigin}
  THEN JSON_UNQUOTE(JSON_EXTRACT(s.config_json,'$.additionalPet'))='true'
  ELSE ${legacyAdditionalPet} END`;

export async function preserveLegacySpeciesOrigin(db: PoolConnection, speciesId: string) {
  await db.execute(`UPDATE species s
    SET s.config_json=JSON_INSERT(COALESCE(s.config_json,JSON_OBJECT()),'$.additionalPet',CAST('true' AS JSON))
    WHERE s.id=? AND NOT ${hasOrigin} AND ${legacyAdditionalPet}`, [speciesId]);
}
