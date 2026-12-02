-- Phase 9B | Draft only. Run after 09b_species_care_profiles_ddl.sql.
USE `dewi_sri`;
SET NAMES utf8mb4;

CREATE TEMPORARY TABLE phase9b_species_input (
  slug VARCHAR(120) PRIMARY KEY, name VARCHAR(120), habitat VARCHAR(16),
  applicability TEXT, method_note TEXT, stage_note TEXT, source_title VARCHAR(250),
  organization VARCHAR(200), url VARCHAR(500), source_note TEXT
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TEMPORARY TABLE phase9b_task_input (
  habitat VARCHAR(16), action_code VARCHAR(60), rule_key VARCHAR(80), label VARCHAR(160),
  care_time TIME, recurrence VARCHAR(12), weekdays_mask TINYINT UNSIGNED,
  grace_minutes SMALLINT UNSIGNED, priority VARCHAR(12), condition_reason_code VARCHAR(60), instructions TEXT, sort_order INT,
  PRIMARY KEY (habitat, rule_key)
) DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT INTO phase9b_species_input VALUES
  ('sorgum', 'Sorgum', 'plant', 'Sesuaikan pemeriksaan kelembapan dengan fase tumbuh. Toleransi kering tetap perlu dipertimbangkan bersama kebutuhan air tanaman.', 'Lahan atau wadah sesuai panduan setempat.', 'Catat fase awal, vegetatif, atau pembentukan biji.', 'Teknis Budidaya Sorgum', 'Kementerian Pertanian RI', 'https://repository.pertanian.go.id/items/1f6158be-f136-41a9-8a29-8209da9e1cac', 'Rujukan budidaya sorgum; jadwal pemeriksaan memerlukan tinjauan setempat.'),
  ('kangkung', 'Kangkung', 'plant', 'Sesuaikan pemeriksaan dengan kangkung tanah, sistem basah, atau hidroponik.', 'Panduan pekarangan berlaku untuk media tanah. Gunakan panduan metode yang sesuai untuk sistem basah dan hidroponik.', 'Perhatikan kondisi bibit dan pertumbuhan daun.', 'Ayo Berkebun di Pekarangan', 'Kementerian Pertanian RI', 'https://pustaka.bppsdmp.pertanian.go.id/info-literasi/ayo-berkebun-di-pekarangan', 'Panduan sayuran tanah di pekarangan.'),
  ('sawi', 'Sawi', 'plant', 'Pertimbangkan media tanam dan perkembangan daun saat memeriksa air dan nutrisi.', 'Tinjau media dan drainase pada pot atau bedengan.', 'Bedakan bibit dan tanaman dalam fase pertumbuhan daun.', 'Ayo Berkebun di Pekarangan', 'Kementerian Pertanian RI', 'https://pustaka.bppsdmp.pertanian.go.id/info-literasi/ayo-berkebun-di-pekarangan', 'Panduan sayuran tanah di pekarangan.'),
  ('selada', 'Selada', 'plant', 'Periksa kestabilan kelembapan dan drainase sesuai kondisi tumbuh.', 'Panduan ini berfokus pada selada di tanah.', 'Sesuaikan pemeriksaan menurut fase bibit dan pertumbuhan daun.', 'Growing lettuce, endive and radicchio in home gardens', 'University of Minnesota Extension', 'https://extension.umn.edu/garden-and-home/yard-and-garden/gardening-in-minnesota/growing-lettuce-endive-and-radicchio', 'Kebun rumah beriklim Minnesota; sesuaikan dengan kondisi lokal.'),
  ('melon', 'Melon', 'plant', 'Tinjau kelembapan, cuaca, dan fase perkembangan buah.', 'Sesuaikan dengan sistem kebun dan kemampuan drainase.', 'Berikan perhatian pada pembentukan buah dan musim kering.', 'Hasilkan Melon Berkualitas dengan Budi Daya Tepat', 'Kementerian Pertanian RI', 'https://pustaka.bppsdmp.pertanian.go.id/info-literasi/info-teknologi-hasilkan-melon-berkualitas-dengan-budi-daya-tepat', 'Panduan budidaya melon; angka pemupukan sumber mengikuti sistemnya.'),
  ('semangka', 'Semangka', 'plant', 'Periksa kelembapan zona akar dengan mempertimbangkan perkembangan buah.', 'Pilih panduan sesuai media, drainase, dan varietas.', 'Perhatikan pembentukan dan pematangan buah.', 'Buku Pedoman Budidaya Semangka', 'Kementerian Pertanian RI', 'https://repository.pertanian.go.id/items/b659e539-24ef-41fe-b3d1-c3b61a5d8e18', 'Metadata pedoman GAP/SOP Indonesia; tinjau isi lengkap sebelum publikasi.'),
  ('cabai', 'Cabai', 'plant', 'Periksa kelembapan sesuai cuaca dan fase tumbuh.', 'Rujukan pekarangan memakai media dalam pot atau polibag.', 'Bedakan kebutuhan bibit, tanaman mapan, dan tanaman berbuah.', 'Budi Daya Cabai di Pekarangan', 'Kementerian Pertanian RI', 'https://pustaka.bppsdmp.pertanian.go.id/info-literasi/info-literasi-budi-daya-cabai-di-pekarangan-solusi-gampang-untung-menjanjikan', 'Panduan pekarangan; menyesuaikan penyiraman saat cuaca panas.'),
  ('lele', 'Lele', 'fish', 'Sesuaikan pemeriksaan pakan, respons makan, dan air dengan ukuran ikan, kepadatan, serta sistem kolam.', 'Rujukan KKP berbasis bak bulat bioflok. Gunakan panduan lain untuk sistem kolam berbeda.', 'Bedakan benih dan pembesaran.', 'Panduan Budi Daya Ikan Nila/Lele di Bak Bulat (Bioflok)', 'KKP RI', 'https://www.kkp.go.id/unit-kerja/djpb/publikasi/materi/panduan-budi-daya-ikan-nilalele-di-bak-bulat-bioflok6982e9ada5a67.html', 'Bioflok bak bulat; amati respons makan dan kualitas air.'),
  ('nila', 'Nila', 'fish', 'Pemeriksaan respons makan dan air mengikuti ukuran ikan, kepadatan, dan sistem kolam.', 'Rujukan KKP berbasis bak bulat bioflok. Gunakan panduan lain untuk sistem kolam berbeda.', 'Bedakan benih dan pembesaran.', 'Panduan Budi Daya Ikan Nila/Lele di Bak Bulat (Bioflok)', 'KKP RI', 'https://www.kkp.go.id/unit-kerja/djpb/publikasi/materi/panduan-budi-daya-ikan-nilalele-di-bak-bulat-bioflok6982e9ada5a67.html', 'Bioflok bak bulat; amati respons makan dan kualitas air.'),
  ('mas', 'Ikan Mas', 'fish', 'Periksa air dan sesuaikan rencana pakan dengan tahap pemeliharaan serta sistem kolam.', 'Sistem kolam berbeda dalam penggunaan pakan alami dan tambahan.', 'Bedakan benih, pendederan, dan pembesaran.', 'Cultured Aquatic Species Fact Sheet: Cyprinus carpio', 'FAO', 'https://www.fao.org/fishery/docs/CDrom/aquaculture/I1129m/file/en/en_commoncarp.htm', 'Panduan berbagai sistem budidaya ikan mas; tidak menetapkan frekuensi pakan universal.'),
  ('petelur', 'Ayam Petelur', 'poultry', 'Ayam perlu terus memiliki akses ke air bersih. Periksa ketersediaan pakan sesuai tahap dan kebersihan kandang.', 'Panduan untuk pemeliharaan ayam skala kecil. Sesuaikan dengan sistem kandang dan pakan.', 'Bedakan fase pertumbuhan dan produksi telur.', 'Raising chickens for eggs', 'University of Minnesota Extension', 'https://extension.umn.edu/agriculture/animals-and-livestock/poultry/raising-chickens-for-eggs', 'Ayam skala kecil; air bersih harus selalu tersedia.');
INSERT INTO phase9b_task_input VALUES
  ('plant', 'siram', 'morning-moisture-check', 'Periksa kelembapan media', '07:00', 'daily', NULL, 120, 'important', 'water-check', 'Periksa media dan drainase. Siram hanya bila diperlukan sesuai metode budidaya.', 1),
  ('plant', 'cek_cahaya', 'daily-light-check', 'Periksa cahaya dan lingkungan', '09:00', 'daily', NULL, 240, 'routine', 'light-check', 'Amati paparan cahaya dan kondisi lingkungan sesuai fase tumbuh.', 2),
  ('plant', 'beri_pupuk', 'weekly-nutrient-review', 'Tinjau rencana nutrisi', '08:00', 'weekly', 1, 720, 'routine', 'nutrient-check', 'Tinjau kebutuhan berdasarkan media, metode, dan fase tumbuh sebelum memutuskan pemupukan.', 3),
  ('fish', 'beri_makan', 'morning-feed-check', 'Periksa rencana pakan dan respons makan', '07:00', 'daily', NULL, 60, 'important', 'food-needed', 'Amati perilaku ikan. Sesuaikan rencana pakan dengan tahap, biomassa, dan sistem kolam.', 4),
  ('fish', 'beri_makan', 'afternoon-feed-check', 'Periksa rencana pakan dan respons makan', '17:00', 'daily', NULL, 60, 'important', 'food-needed', 'Tinjau respons makan dan rencana pakan untuk tahap pemeliharaan saat ini.', 5),
  ('fish', 'ganti_air', 'daily-water-quality-check', 'Periksa kondisi air kolam', '07:30', 'daily', NULL, 120, 'essential', 'water-quality-check', 'Amati kualitas air sesuai metode kolam sebelum menentukan tindakan yang diperlukan.', 6),
  ('fish', 'bersihkan_kolam', 'weekly-pond-cleanliness-review', 'Tinjau kebersihan kolam', '08:30', 'weekly', 1, 480, 'important', 'cleanliness-check', 'Amati sisa pakan dan kotoran. Ikuti panduan pengelolaan kolam yang sesuai.', 7),
  ('poultry', 'beri_makan', 'morning-feed-check', 'Periksa ketersediaan pakan', '07:00', 'daily', NULL, 60, 'essential', 'food-needed', 'Periksa ketersediaan dan kondisi pakan sesuai umur dan sistem pemeliharaan.', 8),
  ('poultry', 'beri_makan', 'afternoon-feed-check', 'Periksa ketersediaan pakan', '17:00', 'daily', NULL, 60, 'essential', 'food-needed', 'Tinjau kondisi tempat pakan dan ketersediaannya.', 9),
  ('poultry', 'beri_minum', 'morning-drinking-water-check', 'Periksa ketersediaan air minum', '06:30', 'daily', NULL, 30, 'essential', 'water-check', 'Pastikan air bersih tersedia sepanjang hari dan wadah dapat dijangkau.', 10),
  ('poultry', 'beri_minum', 'afternoon-drinking-water-check', 'Periksa ketersediaan air minum', '15:00', 'daily', NULL, 30, 'essential', 'water-check', 'Pastikan pasokan air bersih tetap tersedia setelah pemeriksaan.', 11),
  ('poultry', 'bersihkan_kandang', 'daily-coop-cleanliness-check', 'Periksa kebersihan kandang', '08:00', 'daily', NULL, 240, 'important', 'cleanliness-check', 'Amati alas kandang dan bagian yang perlu dibersihkan.', 12);

DELIMITER //
CREATE PROCEDURE phase9b_seed_draft_profiles()
BEGIN
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    ROLLBACK;
    RESIGNAL;
  END;

  START TRANSACTION;
  IF EXISTS (
    SELECT 1 FROM phase9b_species_input i
    JOIN phase9b_task_input t ON t.habitat=i.habitat
    LEFT JOIN species s ON s.slug=i.slug
    LEFT JOIN care_actions a ON a.code=t.action_code AND a.is_active=1
    WHERE s.id IS NULL OR a.id IS NULL OR (
      SELECT COUNT(*) FROM species_care_actions sca
      WHERE sca.species_id=s.id AND sca.care_action_id=a.id AND sca.is_active=1
    ) <> 1
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Phase 9B: missing or ambiguous catalog species/action mapping.';
  END IF;

  CREATE TEMPORARY TABLE phase9b_new_profiles (species_id BIGINT UNSIGNED PRIMARY KEY);
  INSERT INTO phase9b_new_profiles
    SELECT s.id FROM species s JOIN phase9b_species_input i ON i.slug=s.slug
    WHERE NOT EXISTS (SELECT 1 FROM species_care_profiles p WHERE p.species_id=s.id);

  INSERT INTO species_care_profiles (species_id,version,title,status,applicability_note,source_json,review_note)
    SELECT s.id,1,CONCAT('Perawatan ',i.name),'draft',i.applicability,
      JSON_OBJECT('cultivationMethod',i.method_note,'growthStage',i.stage_note,'references',JSON_ARRAY(
        JSON_OBJECT('title',i.source_title,'organization',i.organization,'url',i.url,
          'applicability',i.source_note,'reviewNote','Jam dan toleransi adalah pengaturan pengingat yang perlu ditinjau.'))),
      'Draf awal untuk ditinjau bersama penyuluh dan anggota KWT.'
    FROM phase9b_new_profiles n JOIN species s ON s.id=n.species_id JOIN phase9b_species_input i ON i.slug=s.slug;

  INSERT INTO species_default_schedules
    (care_profile_id,species_care_action_id,rule_key,label,task_kind,recurrence,care_time,weekdays_mask,
     grace_minutes,priority,condition_reason_code,instructions,sort_order)
    SELECT p.id,sca.id,t.rule_key,t.label,'check',t.recurrence,t.care_time,t.weekdays_mask,
      t.grace_minutes,t.priority,t.condition_reason_code,t.instructions,t.sort_order
    FROM phase9b_new_profiles n JOIN species s ON s.id=n.species_id
    JOIN species_care_profiles p ON p.species_id=n.species_id AND p.version=1 AND p.status='draft'
    JOIN phase9b_species_input i ON i.slug=s.slug JOIN phase9b_task_input t ON t.habitat=i.habitat
    JOIN care_actions a ON a.code=t.action_code AND a.is_active=1
    JOIN species_care_actions sca ON sca.species_id=s.id AND sca.care_action_id=a.id AND sca.is_active=1;

  COMMIT;
  DROP TEMPORARY TABLE phase9b_new_profiles;
END//
DELIMITER ;

CALL phase9b_seed_draft_profiles();
DROP PROCEDURE phase9b_seed_draft_profiles;
DROP TEMPORARY TABLE phase9b_task_input;
DROP TEMPORARY TABLE phase9b_species_input;
