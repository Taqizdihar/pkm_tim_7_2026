-- Optional Phase 11G.1 repair for an already seeded dewi_sri database only.
-- The Phase 11G.1 app can classify the livestock branch with either habitat key.
-- Verify the database and the rows returned here before running the UPDATE.
SELECT DATABASE() AS selected_database;

SELECT s.slug, c.slug AS category_slug, p.slug AS parent_slug, c.habitat_key, s.status,
  JSON_EXTRACT(s.config_json,'$.additionalPet') AS additional_pet,
  (SELECT COUNT(*) FROM species_media sm JOIN media_assets m ON m.id=sm.media_asset_id
    WHERE sm.species_id=s.id AND sm.state_key='normal' AND m.visibility='public'
      AND m.storage_path=CONCAT('/assets/generated/',s.slug,'.webp')) AS normal_images,
  (SELECT COUNT(*) FROM species_care_actions a JOIN care_actions ca ON ca.id=a.care_action_id
    WHERE a.species_id=s.id AND a.is_active=1 AND ca.is_active=1) AS active_actions,
  (SELECT cp.status FROM species_care_profiles cp WHERE cp.species_id=s.id AND cp.version=1) AS first_profile_status
FROM species s JOIN cultivation_categories c ON c.id=s.category_id
JOIN cultivation_categories p ON p.id=c.parent_id
WHERE s.slug IN ('bebek','puyuh','kambing','domba','sapi','kelinci','tomat','terong','mentimun','bayam',
  'kacang-panjang','bawang-merah','pakcoy','jagung')
ORDER BY s.sort_order,s.slug;

-- Adds just the missing flag. Existing keys, explicit flags, images and history are preserved.
UPDATE species s
JOIN cultivation_categories c ON c.id=s.category_id AND c.is_active=1
JOIN cultivation_categories p ON p.id=c.parent_id AND p.is_active=1 AND p.parent_id IS NULL
SET s.config_json=JSON_INSERT(COALESCE(s.config_json,JSON_OBJECT()),'$.additionalPet',CAST('true' AS JSON))
WHERE DATABASE()='dewi_sri' AND s.status='published'
  AND JSON_TYPE(COALESCE(s.config_json,JSON_OBJECT()))='OBJECT'
  AND JSON_CONTAINS_PATH(COALESCE(s.config_json,JSON_OBJECT()),'one','$.additionalPet')=0
  AND (
    (p.slug='hewan-ternak' AND ((c.slug='unggas' AND s.slug IN ('bebek','puyuh'))
      OR (c.slug='ruminansia' AND s.slug IN ('kambing','domba','sapi'))
      OR (c.slug='hewan-kecil' AND s.slug='kelinci')))
    OR (p.slug='tanaman' AND ((c.slug='sayuran' AND s.slug IN ('tomat','terong','mentimun','bayam','kacang-panjang','bawang-merah','pakcoy'))
      OR (c.slug='bijian' AND s.slug='jagung')))
  );

SELECT ROW_COUNT() AS flags_added;
