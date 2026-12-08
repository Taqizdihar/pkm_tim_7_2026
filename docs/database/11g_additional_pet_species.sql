-- Import after the production schema and base seed. This adds catalog data only.
SET NAMES utf8mb4;

DROP TEMPORARY TABLE IF EXISTS dewi_sri_additional_species;
CREATE TEMPORARY TABLE dewi_sri_additional_species (
  slug VARCHAR(120) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  category_slug VARCHAR(100) NOT NULL,
  short_note VARCHAR(255) NOT NULL,
  care_group VARCHAR(15) NOT NULL,
  sort_order INT NOT NULL,
  image_bytes INT UNSIGNED NOT NULL
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO dewi_sri_additional_species VALUES
  ('bebek',         'Bebek',         'unggas',      'Unggas dengan paruh pipih dan kaki berselaput.', 'livestock', 20, 64992),
  ('puyuh',         'Puyuh',         'unggas',      'Unggas kecil dengan bulu bercorak.',            'livestock', 21, 100570),
  ('kambing',       'Kambing',       'ruminansia',  'Ternak berkuku belah dengan tubuh ramping.',   'livestock', 22, 87038),
  ('domba',         'Domba',         'ruminansia',  'Ternak berkuku belah dengan bulu keriting.',   'livestock', 23, 98246),
  ('sapi',          'Sapi',          'ruminansia',  'Ternak besar berkuku belah.',                  'livestock', 24, 75622),
  ('kelinci',       'Kelinci',       'hewan-kecil', 'Hewan kecil bertelinga panjang.',              'livestock', 25, 105396),
  ('tomat',         'Tomat',         'sayuran',     'Sayuran buah berbentuk bulat.',               'plant',     26, 117894),
  ('terong',        'Terong',        'sayuran',     'Sayuran buah dengan kulit ungu mengilap.',    'plant',     27, 98780),
  ('mentimun',      'Mentimun',      'sayuran',     'Tanaman merambat dengan buah hijau panjang.', 'plant',     28, 71802),
  ('bayam',         'Bayam',         'sayuran',     'Sayuran berdaun hijau dengan batang lunak.',    'plant',     29, 83838),
  ('kacang-panjang','Kacang Panjang','sayuran',     'Tanaman merambat dengan polong hijau panjang.','plant',     30, 80892),
  ('bawang-merah',  'Bawang Merah',  'sayuran',     'Tanaman berumbi kecil berwarna kemerahan.',    'plant',     31, 65936),
  ('pakcoy',        'Pakcoy',        'sayuran',     'Sayuran daun dengan tangkai tebal dan pucat.', 'plant',     32, 87676),
  ('jagung',        'Jagung',        'bijian',      'Tanaman biji-bijian yang tumbuh bertongkol.',  'plant',     33, 75674);

START TRANSACTION;

INSERT INTO cultivation_categories (name,slug,habitat_key,sort_order,is_active)
VALUES ('Hewan Ternak','hewan-ternak','ternak',4,1)
ON DUPLICATE KEY UPDATE id=cultivation_categories.id;

INSERT INTO cultivation_categories (parent_id,name,slug,sort_order,is_active)
SELECT p.id, children.name, children.slug, children.sort_order, 1
FROM cultivation_categories p
CROSS JOIN (
  SELECT 'Unggas' AS name, 'unggas' AS slug, 1 AS sort_order
  UNION ALL SELECT 'Ruminansia','ruminansia',2
  UNION ALL SELECT 'Hewan Kecil','hewan-kecil',3
) children
WHERE p.slug='hewan-ternak' AND p.habitat_key='ternak' AND p.parent_id IS NULL
ON DUPLICATE KEY UPDATE id=cultivation_categories.id;

INSERT INTO species (category_id,name,slug,short_note,config_json,status,sort_order)
SELECT c.id, t.name, t.slug, t.short_note, JSON_OBJECT('additionalPet',CAST('true' AS JSON)), 'published', t.sort_order
FROM dewi_sri_additional_species t JOIN cultivation_categories c ON c.slug=t.category_slug
JOIN cultivation_categories p ON p.id=c.parent_id AND p.slug=IF(t.care_group='plant','tanaman','hewan-ternak')
ON DUPLICATE KEY UPDATE id=species.id;

INSERT INTO media_assets (storage_path,original_name,mime_type,size_bytes,alt_text,visibility)
SELECT CONCAT('/assets/generated/',t.slug,'.webp'), CONCAT(t.slug,'.webp'), 'image/webp', t.image_bytes, CONCAT('Ilustrasi ',t.name), 'public'
FROM dewi_sri_additional_species t
JOIN species s ON s.slug=t.slug AND JSON_UNQUOTE(JSON_EXTRACT(s.config_json,'$.additionalPet'))='true'
ON DUPLICATE KEY UPDATE id=media_assets.id;

INSERT INTO species_media (species_id,media_asset_id,state_key,sort_order)
SELECT s.id, a.id, 'normal', 0 FROM dewi_sri_additional_species t
JOIN species s ON s.slug=t.slug AND JSON_UNQUOTE(JSON_EXTRACT(s.config_json,'$.additionalPet'))='true'
JOIN media_assets a ON a.storage_path=CONCAT('/assets/generated/',t.slug,'.webp') AND a.visibility='public'
ON DUPLICATE KEY UPDATE id=species_media.id;

INSERT INTO species_care_actions (species_id,care_action_id,slot_key,description,effect_config_json,sort_order)
SELECT s.id, ca.id, mapping.slot_key, mapping.description,
  JSON_OBJECT('stat1',mapping.stat1,'stat2',mapping.stat2,'stat3',mapping.stat3), mapping.sort_order
FROM dewi_sri_additional_species t
JOIN species s ON s.slug=t.slug AND JSON_UNQUOTE(JSON_EXTRACT(s.config_json,'$.additionalPet'))='true'
JOIN (
  SELECT 'plant' AS care_group, 'action1' AS slot_key, 'siram' AS code,
    'Periksa media tanam dan catat penyiraman bila diperlukan.' AS description, 0 AS stat1, 30 AS stat2, 15 AS stat3, 1 AS sort_order
  UNION ALL SELECT 'plant','action2','beri_pupuk','Tinjau kebutuhan nutrisi dan catat perawatan yang dilakukan.',35,0,20,2
  UNION ALL SELECT 'plant','action3','cek_cahaya','Catat pemeriksaan cahaya di tempat tanaman tumbuh.',10,0,30,3
  UNION ALL SELECT 'livestock','action1','beri_makan','Periksa pakan dan catat pemberian pakan bila diperlukan.',35,0,20,1
  UNION ALL SELECT 'livestock','action2','beri_minum','Periksa ketersediaan air minum bersih dan catat pengisiannya.',0,30,15,2
  UNION ALL SELECT 'livestock','action3','bersihkan_kandang','Periksa kebersihan kandang dan catat pembersihan yang dilakukan.',0,35,25,3
) mapping ON mapping.care_group=t.care_group
JOIN care_actions ca ON ca.code=mapping.code AND ca.is_active=1
ON DUPLICATE KEY UPDATE id=species_care_actions.id;

INSERT INTO species_care_profiles (species_id,version,title,status,source_json)
SELECT s.id, 1, CONCAT('Panduan budidaya ',t.name), 'draft', JSON_ARRAY()
FROM dewi_sri_additional_species t
JOIN species s ON s.slug=t.slug AND JSON_UNQUOTE(JSON_EXTRACT(s.config_json,'$.additionalPet'))='true'
ON DUPLICATE KEY UPDATE id=species_care_profiles.id;

COMMIT;

SELECT t.slug, s.status AS catalog_status,
  (SELECT COUNT(*) FROM species_media sm JOIN media_assets a ON a.id=sm.media_asset_id
    WHERE sm.species_id=s.id AND sm.state_key='normal' AND a.storage_path=CONCAT('/assets/generated/',t.slug,'.webp') AND a.visibility='public') AS normal_image,
  (SELECT COUNT(*) FROM species_care_actions sca WHERE sca.species_id=s.id AND sca.is_active=1) AS care_actions,
  (SELECT cp.status FROM species_care_profiles cp WHERE cp.species_id=s.id AND cp.version=1) AS profile_version_1
FROM dewi_sri_additional_species t
LEFT JOIN species s ON s.slug=t.slug AND JSON_UNQUOTE(JSON_EXTRACT(s.config_json,'$.additionalPet'))='true'
ORDER BY t.sort_order;

DROP TEMPORARY TABLE dewi_sri_additional_species;
