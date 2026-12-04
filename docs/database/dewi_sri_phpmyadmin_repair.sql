-- Dewi Sri | Perbaikan untuk dump phpMyAdmin yang diperiksa pada 3 Desember 2026.
-- Cadangkan database, hentikan backend dan worker, lalu jalankan seluruh file
-- dari phpMyAdmin > dewi_sri > SQL dengan akun yang memiliki hak DDL dan routine.
-- Skrip berhenti bila keenam tabel lama berisi data atau susunannya berbeda.
USE `dewi_sri`;

DROP PROCEDURE IF EXISTS `dewi_sri_repair_dump_20261203`;
DELIMITER $$
CREATE PROCEDURE `dewi_sri_repair_dump_20261203`()
SQL SECURITY INVOKER
BEGIN
  DECLARE acquired_lock INT DEFAULT 0;
  DECLARE table_count INT DEFAULT 0;
  DECLARE legacy_columns INT DEFAULT 0;
  DECLARE current_columns INT DEFAULT 0;
  DECLARE old_lease_check TEXT;
  DECLARE old_lease_enforced VARCHAR(3);
  DECLARE finished BOOLEAN DEFAULT FALSE;
  DECLARE check_table VARCHAR(64);
  DECLARE check_name VARCHAR(64);
  DECLARE check_expression TEXT;
  DECLARE check_enforced VARCHAR(3);
  DECLARE result_text VARCHAR(100) DEFAULT 'Tabel jadwal dan Web Push sudah memakai struktur baru.';

  DECLARE base_checks CURSOR FOR
    SELECT table_name, constraint_name, expression_sql
    FROM JSON_TABLE(
      JSON_ARRAY(
        JSON_ARRAY('user_cultivations', 'chk_uc_mode_quantity',
          '(pet_mode=''individual'' AND quantity=1) OR (pet_mode=''group'' AND quantity>=1)'),
        JSON_ARRAY('species_care_profiles', 'chk_scp_version', 'version >= 1'),
        JSON_ARRAY('species_default_schedules', 'chk_sds_care_time', 'care_time BETWEEN ''00:00:00'' AND ''23:59:59'''),
        JSON_ARRAY('species_default_schedules', 'chk_sds_enabled', 'is_enabled IN (0,1)'),
        JSON_ARRAY('species_default_schedules', 'chk_sds_grace', 'grace_minutes <= 1440'),
        JSON_ARRAY('species_default_schedules', 'chk_sds_recurrence',
          '(recurrence=''daily'' AND weekdays_mask IS NULL AND interval_days IS NULL) OR
           (recurrence=''weekly'' AND weekdays_mask IS NOT NULL AND weekdays_mask BETWEEN 1 AND 127 AND interval_days IS NULL) OR
           (recurrence=''interval'' AND weekdays_mask IS NULL AND interval_days IS NOT NULL AND interval_days BETWEEN 1 AND 365)'),
        JSON_ARRAY('care_schedule_rules', 'chk_csr_grace', 'grace_minutes <= 1440'),
        JSON_ARRAY('care_schedule_rules', 'chk_csr_interval', 'interval_days IS NULL OR interval_days BETWEEN 1 AND 365'),
        JSON_ARRAY('care_schedule_rules', 'chk_csr_recurrence_options', 'weekdays_mask IS NULL OR interval_days IS NULL'),
        JSON_ARRAY('care_schedule_rules', 'chk_csr_weekdays', 'weekdays_mask IS NULL OR weekdays_mask BETWEEN 1 AND 127')
      ), '$[*]' COLUMNS (
        table_name VARCHAR(64) PATH '$[0]',
        constraint_name VARCHAR(64) PATH '$[1]',
        expression_sql VARCHAR(1024) PATH '$[2]'
      )
    ) AS expected_checks;
  DECLARE CONTINUE HANDLER FOR NOT FOUND SET finished = TRUE;
  DECLARE EXIT HANDLER FOR SQLEXCEPTION
  BEGIN
    IF acquired_lock = 1 THEN
      DO RELEASE_LOCK(CONCAT(DATABASE(), ':repair_20261203'));
    END IF;
    RESIGNAL;
  END;

  IF VERSION() NOT REGEXP '^8[.](0|4)[.]' OR @@SESSION.foreign_key_checks <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Gunakan MySQL 8 dengan FOREIGN_KEY_CHECKS aktif.';
  END IF;

  SELECT GET_LOCK(CONCAT(DATABASE(), ':repair_20261203'), 0) INTO acquired_lock;
  IF COALESCE(acquired_lock, 0) <> 1 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Perbaikan lain sedang berjalan pada skema ini.';
  END IF;

  SELECT COUNT(*) INTO table_count
  FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND ENGINE = 'InnoDB' AND TABLE_NAME IN (
    'cultivation_condition_tracking', 'care_schedule_revisions', 'care_schedule_occurrences',
    'member_notifications', 'member_push_subscriptions', 'member_push_deliveries'
  );

  SELECT COUNT(*) INTO legacy_columns
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND (TABLE_NAME, COLUMN_NAME) IN (
    ('cultivation_condition_tracking', 'tracking_started_at'), ('care_schedule_revisions', 'active_source_key'),
    ('care_schedule_occurrences', 'activity_label'), ('member_push_subscriptions', 'subscription_ciphertext'),
    ('member_push_deliveries', 'delivery_status')
  );

  SELECT COUNT(*) INTO current_columns
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND (TABLE_NAME, COLUMN_NAME) IN (
    ('cultivation_condition_tracking', 'tracking_started_at_utc'), ('care_schedule_revisions', 'open_source_key'),
    ('care_schedule_occurrences', 'completion_request_id'), ('member_push_subscriptions', 'installation_id'),
    ('member_push_deliveries', 'lease_owner')
  );

  IF table_count <> 6 OR NOT (
    (legacy_columns = 5 AND current_columns = 0) OR (legacy_columns = 0 AND current_columns = 5)
  ) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Struktur skema berbeda dari dump yang diperiksa. Perbaikan dihentikan.';
  END IF;

  IF legacy_columns = 5 THEN
    IF EXISTS (SELECT 1 FROM cultivation_condition_tracking)
       OR EXISTS (SELECT 1 FROM care_schedule_revisions)
       OR EXISTS (SELECT 1 FROM care_schedule_occurrences)
       OR EXISTS (SELECT 1 FROM member_notifications)
       OR EXISTS (SELECT 1 FROM member_push_subscriptions)
       OR EXISTS (SELECT 1 FROM member_push_deliveries) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tabel lama berisi data. Diperlukan migrasi data yang terpisah.';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (
      'ds_repair_cultivation_condition_tracking', 'ds_repair_care_schedule_revisions',
      'ds_repair_care_schedule_occurrences', 'ds_repair_member_notifications',
      'ds_repair_member_push_subscriptions', 'ds_repair_member_push_deliveries',
      'legacy_ds_cultivation_condition_tracking', 'legacy_ds_care_schedule_revisions',
      'legacy_ds_care_schedule_occurrences', 'legacy_ds_member_notifications',
      'legacy_ds_member_push_subscriptions', 'legacy_ds_member_push_deliveries'
    )) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ada tabel persiapan atau arsip dari upaya sebelumnya. Periksa sebelum mengulang.';
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA = DATABASE()
      AND REFERENCED_TABLE_NAME IN ('cultivation_condition_tracking', 'care_schedule_revisions',
        'care_schedule_occurrences', 'member_notifications', 'member_push_subscriptions', 'member_push_deliveries')
      AND (TABLE_SCHEMA <> DATABASE() OR TABLE_NAME NOT IN ('cultivation_condition_tracking', 'care_schedule_revisions',
        'care_schedule_occurrences', 'member_notifications', 'member_push_subscriptions', 'member_push_deliveries'))
    ) OR EXISTS (SELECT 1 FROM information_schema.TRIGGERS WHERE EVENT_OBJECT_SCHEMA = DATABASE()
      AND EVENT_OBJECT_TABLE IN ('cultivation_condition_tracking', 'care_schedule_revisions', 'care_schedule_occurrences',
        'member_notifications', 'member_push_subscriptions', 'member_push_deliveries')
    ) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Ada relasi tambahan atau trigger pada tabel lama. Perbaikan dihentikan.';
    END IF;
  END IF;

  OPEN base_checks;
  restore_base_checks: LOOP
    FETCH base_checks INTO check_table, check_name, check_expression;
    IF finished THEN
      LEAVE restore_base_checks;
    END IF;
    SELECT MAX(ENFORCED) INTO check_enforced FROM information_schema.TABLE_CONSTRAINTS
    WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = check_table
      AND CONSTRAINT_NAME = check_name AND CONSTRAINT_TYPE = 'CHECK';

    IF check_enforced IS NULL THEN
      SET @dewi_sri_repair_sql = CONCAT('ALTER TABLE `', check_table, '` ADD CONSTRAINT `',
        check_name, '` CHECK (', check_expression, ')');
    ELSEIF check_enforced = 'NO' THEN
      SET @dewi_sri_repair_sql = CONCAT('ALTER TABLE `', check_table, '` ALTER CHECK `', check_name, '` ENFORCED');
    ELSE
      ITERATE restore_base_checks;
    END IF;
    PREPARE repair_statement FROM @dewi_sri_repair_sql;
    EXECUTE repair_statement;
    DEALLOCATE PREPARE repair_statement;
  END LOOP;
  CLOSE base_checks;

  IF legacy_columns = 5 THEN
    -- Nama CHECK harus unik dalam skema. Simpan aturan lease lama dengan nama arsip.
    SELECT MAX(REPLACE(c.CHECK_CLAUSE, CONCAT(CHAR(92), CHAR(39)), CHAR(39))), MAX(t.ENFORCED)
      INTO old_lease_check, old_lease_enforced
    FROM information_schema.TABLE_CONSTRAINTS t
    JOIN information_schema.CHECK_CONSTRAINTS c
      ON c.CONSTRAINT_SCHEMA = t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME = t.CONSTRAINT_NAME
    WHERE t.CONSTRAINT_SCHEMA = DATABASE() AND t.TABLE_NAME = 'member_push_deliveries'
      AND t.CONSTRAINT_NAME = 'chk_mpd_lease_state' AND t.CONSTRAINT_TYPE = 'CHECK';
    IF old_lease_check IS NOT NULL THEN
      SET @dewi_sri_repair_sql = CONCAT('ALTER TABLE `member_push_deliveries` DROP CHECK `chk_mpd_lease_state`, ',
        'ADD CONSTRAINT `chk_ds_legacy_mpd_lease_state` CHECK (', old_lease_check, ') ',
        IF(old_lease_enforced = 'YES', 'ENFORCED', 'NOT ENFORCED'));
      PREPARE repair_statement FROM @dewi_sri_repair_sql;
      EXECUTE repair_statement;
      DEALLOCATE PREPARE repair_statement;
    END IF;

    -- Bentuk baru disiapkan terlebih dahulu, dengan relasi antar tabel persiapan.
    CREATE TABLE `ds_repair_cultivation_condition_tracking` (
      user_cultivation_id BIGINT UNSIGNED NOT NULL,
      tracking_started_at_utc DATETIME(3) NOT NULL,
      generated_through_utc DATETIME(3) NOT NULL,
      policy_version VARCHAR(20) NOT NULL,
      created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
      updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
      PRIMARY KEY (user_cultivation_id),
      CONSTRAINT fk_c9c_tracking_cultivation_repair FOREIGN KEY (user_cultivation_id)
        REFERENCES `user_cultivations` (id) ON DELETE CASCADE,
      CONSTRAINT chk_c9c_tracking_window CHECK (generated_through_utc >= tracking_started_at_utc)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE `ds_repair_care_schedule_revisions` (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_cultivation_id BIGINT UNSIGNED NOT NULL,
      source_key VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      source_type ENUM('custom','default') NOT NULL,
      care_schedule_id BIGINT UNSIGNED NULL,
      default_schedule_id BIGINT UNSIGNED NULL,
      care_profile_id BIGINT UNSIGNED NULL,
      profile_version INT UNSIGNED NULL,
      species_care_action_id BIGINT UNSIGNED NOT NULL,
      definition_json JSON NOT NULL,
      definition_fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      revision_number INT UNSIGNED NOT NULL,
      effective_from_utc DATETIME(3) NOT NULL,
      effective_until_utc DATETIME(3) NULL,
      open_source_key VARCHAR(96) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (IF(effective_until_utc IS NULL, source_key, NULL)) STORED,
      created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
      PRIMARY KEY (id),
      UNIQUE KEY uq_c9c_revision_number (user_cultivation_id, source_key, revision_number),
      UNIQUE KEY uq_c9c_open_revision (user_cultivation_id, open_source_key),
      KEY idx_c9c_revision_window (user_cultivation_id, effective_from_utc, effective_until_utc),
      KEY idx_c9c_revision_action (species_care_action_id, effective_until_utc),
      CONSTRAINT fk_c9c_revision_cultivation_repair FOREIGN KEY (user_cultivation_id)
        REFERENCES `user_cultivations` (id) ON DELETE CASCADE,
      CONSTRAINT fk_c9c_revision_action_repair FOREIGN KEY (species_care_action_id)
        REFERENCES `species_care_actions` (id),
      CONSTRAINT fk_c9c_revision_custom_repair FOREIGN KEY (care_schedule_id)
        REFERENCES `care_schedules` (id),
      CONSTRAINT fk_c9c_revision_default_repair FOREIGN KEY (default_schedule_id)
        REFERENCES `species_default_schedules` (id),
      CONSTRAINT fk_c9c_revision_profile_repair FOREIGN KEY (care_profile_id)
        REFERENCES `species_care_profiles` (id),
      CONSTRAINT chk_c9c_revision_window CHECK (effective_until_utc IS NULL OR effective_until_utc >= effective_from_utc),
      CONSTRAINT chk_c9c_revision_source CHECK (
        (source_type='custom' AND care_schedule_id IS NOT NULL AND default_schedule_id IS NULL
          AND care_profile_id IS NULL AND profile_version IS NULL)
        OR (source_type='default' AND care_schedule_id IS NULL AND default_schedule_id IS NOT NULL
          AND care_profile_id IS NOT NULL AND profile_version IS NOT NULL)
      )
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE `ds_repair_care_schedule_occurrences` (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      revision_id BIGINT UNSIGNED NOT NULL,
      user_cultivation_id BIGINT UNSIGNED NOT NULL,
      species_care_action_id BIGINT UNSIGNED NOT NULL,
      local_date DATE NOT NULL,
      local_time TIME NOT NULL,
      timezone VARCHAR(64) NOT NULL,
      due_at_utc DATETIME(3) NOT NULL,
      grace_deadline_utc DATETIME(3) NOT NULL,
      label VARCHAR(160) NOT NULL,
      task_kind ENUM('direct','check') NOT NULL,
      priority ENUM('routine','important','essential') NOT NULL,
      reason_code VARCHAR(60) NULL,
      instructions TEXT NULL,
      state ENUM('open','completed','cancelled') NOT NULL DEFAULT 'open',
      outcome ENUM('care-performed','checked-ok','checked-concern') NULL,
      care_log_id BIGINT UNSIGNED NULL,
      performed_at_utc DATETIME(3) NULL,
      recorded_at_utc DATETIME(3) NULL,
      completion_request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
      completion_fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
      completion_note VARCHAR(500) NULL,
      concern_resolved_at_utc DATETIME(3) NULL,
      concern_resolution_request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
      concern_resolution_fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
      cancelled_at_utc DATETIME(3) NULL,
      cancellation_reason VARCHAR(64) NULL,
      created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
      PRIMARY KEY (id),
      UNIQUE KEY uq_c9c_revision_local_date (revision_id, local_date),
      UNIQUE KEY uq_c9c_completion_request (user_cultivation_id, completion_request_id),
      UNIQUE KEY uq_c9c_concern_request (user_cultivation_id, concern_resolution_request_id),
      UNIQUE KEY uq_c9c_care_log (care_log_id),
      KEY idx_c9c_occurrence_agenda (user_cultivation_id, local_date, due_at_utc),
      KEY idx_c9c_occurrence_match (user_cultivation_id, species_care_action_id, state, due_at_utc),
      KEY idx_c9c_occurrence_state (user_cultivation_id, state, due_at_utc),
      KEY idx_c9c_occurrence_due (user_cultivation_id, due_at_utc),
      CONSTRAINT fk_c9c_occurrence_revision_repair FOREIGN KEY (revision_id)
        REFERENCES `ds_repair_care_schedule_revisions` (id) ON DELETE CASCADE,
      CONSTRAINT fk_c9c_occurrence_cultivation_repair FOREIGN KEY (user_cultivation_id)
        REFERENCES `user_cultivations` (id) ON DELETE CASCADE,
      CONSTRAINT fk_c9c_occurrence_action_repair FOREIGN KEY (species_care_action_id)
        REFERENCES `species_care_actions` (id),
      CONSTRAINT fk_c9c_occurrence_log_repair FOREIGN KEY (care_log_id)
        REFERENCES `care_logs` (id),
      CONSTRAINT chk_c9c_occurrence_grace CHECK (grace_deadline_utc >= due_at_utc),
      CONSTRAINT chk_c9c_occurrence_completion CHECK (
        (state='completed' AND outcome IS NOT NULL AND performed_at_utc IS NOT NULL
          AND recorded_at_utc IS NOT NULL AND performed_at_utc <= recorded_at_utc
          AND completion_request_id IS NOT NULL AND completion_fingerprint IS NOT NULL
          AND ((outcome='care-performed' AND care_log_id IS NOT NULL) OR
            (outcome IN ('checked-ok','checked-concern') AND task_kind='check' AND care_log_id IS NULL)))
        OR (state IN ('open','cancelled') AND outcome IS NULL AND performed_at_utc IS NULL
          AND recorded_at_utc IS NULL AND completion_request_id IS NULL
          AND completion_fingerprint IS NULL AND care_log_id IS NULL)
      ),
      CONSTRAINT chk_c9c_occurrence_cancel CHECK (
        (state='cancelled' AND cancelled_at_utc IS NOT NULL AND cancellation_reason IS NOT NULL)
        OR (state<>'cancelled' AND cancelled_at_utc IS NULL AND cancellation_reason IS NULL)
      ),
      CONSTRAINT chk_c9c_occurrence_concern CHECK (
        (concern_resolved_at_utc IS NULL AND concern_resolution_request_id IS NULL
          AND concern_resolution_fingerprint IS NULL)
        OR (state='completed' AND outcome='checked-concern' AND concern_resolved_at_utc IS NOT NULL
          AND concern_resolved_at_utc >= recorded_at_utc AND concern_resolution_request_id IS NOT NULL
          AND concern_resolution_fingerprint IS NOT NULL)
      )
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE `ds_repair_member_notifications` (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id BIGINT UNSIGNED NOT NULL,
      occurrence_id BIGINT UNSIGNED NOT NULL,
      notification_kind ENUM('care_due','care_overdue','care_concern') NOT NULL,
      priority ENUM('routine','important','essential') NOT NULL DEFAULT 'routine',
      title VARCHAR(160) NOT NULL,
      body VARCHAR(500) NOT NULL,
      triggered_at_utc DATETIME(3) NOT NULL,
      created_at_utc DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
      read_at_utc DATETIME(3) NULL,
      dismissed_at_utc DATETIME(3) NULL,
      resolved_at_utc DATETIME(3) NULL,
      resolution_reason ENUM('completed','superseded','cancelled','no_longer_actionable','concern_resolved') NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_mn_occurrence_kind (user_id,occurrence_id,notification_kind),
      KEY idx_mn_user_history (user_id,created_at_utc,id),
      KEY idx_mn_user_active (user_id,dismissed_at_utc,resolved_at_utc,created_at_utc),
      KEY idx_mn_user_unread (user_id,read_at_utc,dismissed_at_utc,resolved_at_utc),
      KEY idx_mn_occurrence (occurrence_id,resolved_at_utc),
      CONSTRAINT fk_c9d_notice_occurrence_repair FOREIGN KEY (occurrence_id)
        REFERENCES `ds_repair_care_schedule_occurrences` (id) ON DELETE CASCADE,
      CONSTRAINT fk_c9d_notice_user_repair FOREIGN KEY (user_id)
        REFERENCES `users` (id) ON DELETE CASCADE,
      CONSTRAINT chk_c9d_notice_dismissal_time CHECK (dismissed_at_utc IS NULL OR dismissed_at_utc>=created_at_utc),
      CONSTRAINT chk_c9d_notice_read_time CHECK (read_at_utc IS NULL OR read_at_utc>=created_at_utc),
      CONSTRAINT chk_c9d_notice_resolution_metadata CHECK ((resolved_at_utc IS NULL) = (resolution_reason IS NULL)),
      CONSTRAINT chk_c9d_notice_resolution_time CHECK (resolved_at_utc IS NULL OR resolved_at_utc>=created_at_utc),
      CONSTRAINT chk_c9d_notice_trigger_time CHECK (triggered_at_utc<=created_at_utc)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE `ds_repair_member_push_subscriptions` (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id BIGINT UNSIGNED NOT NULL,
      endpoint_hash BINARY(32) NOT NULL,
      credentials VARBINARY(8192) NULL,
      credential_version TINYINT UNSIGNED NOT NULL DEFAULT 1,
      vapid_key_id CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      session_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
      installation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
      device_label VARCHAR(80) NOT NULL,
      platform_hint VARCHAR(32) NULL,
      browser_hint VARCHAR(32) NULL,
      expires_at DATETIME(3) NULL,
      activated_at DATETIME(3) NOT NULL,
      last_confirmed_at DATETIME(3) NOT NULL,
      revoked_at DATETIME(3) NULL,
      revocation_reason VARCHAR(48) NULL,
      last_test_at DATETIME(3) NULL,
      active_endpoint_hash BINARY(32)
        GENERATED ALWAYS AS (IF(revoked_at IS NULL, endpoint_hash, NULL)) STORED,
      active_installation_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin
        GENERATED ALWAYS AS (IF(revoked_at IS NULL, installation_id, NULL)) STORED,
      PRIMARY KEY (id),
      UNIQUE KEY uq_mps_active_endpoint (active_endpoint_hash),
      UNIQUE KEY uq_mps_active_installation (user_id,active_installation_id),
      KEY idx_mps_member_active (user_id,revoked_at,id),
      KEY idx_mps_active_scan (revoked_at,user_id,expires_at),
      KEY idx_mps_session (user_id,session_hash,revoked_at),
      CONSTRAINT fk_mps_member_repair FOREIGN KEY (user_id) REFERENCES `users` (id) ON DELETE CASCADE,
      CONSTRAINT chk_mps_credentials CHECK ((revoked_at IS NULL) = (credentials IS NOT NULL)),
      CONSTRAINT chk_mps_session CHECK ((revoked_at IS NULL) = (session_hash IS NOT NULL)),
      CONSTRAINT chk_mps_revocation CHECK ((revoked_at IS NULL) = (revocation_reason IS NULL)),
      CONSTRAINT chk_mps_confirmation CHECK (last_confirmed_at >= activated_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    CREATE TABLE `ds_repair_member_push_deliveries` (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      notification_id BIGINT UNSIGNED NOT NULL,
      subscription_id BIGINT UNSIGNED NOT NULL,
      state ENUM('queued','processing','retry','accepted','skipped','failed') NOT NULL,
      attempt_count TINYINT UNSIGNED NOT NULL DEFAULT 0,
      queued_at DATETIME(3) NOT NULL,
      next_attempt_at DATETIME(3) NOT NULL,
      expires_at DATETIME(3) NOT NULL,
      lease_owner CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
      lease_expires_at DATETIME(3) NULL,
      last_attempt_at DATETIME(3) NULL,
      accepted_at DATETIME(3) NULL,
      last_http_status SMALLINT UNSIGNED NULL,
      last_failure_code VARCHAR(48) NULL,
      PRIMARY KEY (id),
      UNIQUE KEY uq_mpd_delivery (notification_id,subscription_id),
      KEY idx_mpd_claim (state,next_attempt_at,id),
      KEY idx_mpd_lease (state,lease_expires_at,id),
      KEY idx_mpd_expiry (state,expires_at,id),
      KEY idx_mpd_subscription (subscription_id,state,id),
      CONSTRAINT fk_mpd_notification_repair FOREIGN KEY (notification_id) REFERENCES `ds_repair_member_notifications` (id) ON DELETE CASCADE,
      CONSTRAINT fk_mpd_subscription_repair FOREIGN KEY (subscription_id) REFERENCES `ds_repair_member_push_subscriptions` (id) ON DELETE CASCADE,
      CONSTRAINT chk_mpd_lease_state CHECK ((state='processing') = (lease_owner IS NOT NULL)),
      CONSTRAINT chk_mpd_lease_metadata CHECK ((lease_owner IS NULL) = (lease_expires_at IS NULL)),
      CONSTRAINT chk_mpd_acceptance CHECK ((state='accepted') = (accepted_at IS NOT NULL)),
      CONSTRAINT chk_mpd_expiry CHECK (expires_at > queued_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

    IF EXISTS (SELECT 1 FROM cultivation_condition_tracking)
       OR EXISTS (SELECT 1 FROM care_schedule_revisions)
       OR EXISTS (SELECT 1 FROM care_schedule_occurrences)
       OR EXISTS (SELECT 1 FROM member_notifications)
       OR EXISTS (SELECT 1 FROM member_push_subscriptions)
       OR EXISTS (SELECT 1 FROM member_push_deliveries) THEN
      SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Tabel lama menerima data selama perbaikan. Pertukaran dibatalkan.';
    END IF;

    RENAME TABLE
      `member_push_deliveries` TO `legacy_ds_member_push_deliveries`,
      `member_push_subscriptions` TO `legacy_ds_member_push_subscriptions`,
      `member_notifications` TO `legacy_ds_member_notifications`,
      `care_schedule_occurrences` TO `legacy_ds_care_schedule_occurrences`,
      `care_schedule_revisions` TO `legacy_ds_care_schedule_revisions`,
      `cultivation_condition_tracking` TO `legacy_ds_cultivation_condition_tracking`,
      `ds_repair_cultivation_condition_tracking` TO `cultivation_condition_tracking`,
      `ds_repair_care_schedule_revisions` TO `care_schedule_revisions`,
      `ds_repair_care_schedule_occurrences` TO `care_schedule_occurrences`,
      `ds_repair_member_notifications` TO `member_notifications`,
      `ds_repair_member_push_subscriptions` TO `member_push_subscriptions`,
      `ds_repair_member_push_deliveries` TO `member_push_deliveries`;
    SET result_text = 'Perbaikan selesai. Enam tabel lama tersimpan dengan awalan legacy_ds_.';
  END IF;

  SET @dewi_sri_repair_sql = NULL;
  DO RELEASE_LOCK(CONCAT(DATABASE(), ':repair_20261203'));
  SELECT result_text AS hasil, DATABASE() AS skema, VERSION() AS versi_mysql;
END$$
DELIMITER ;

CALL `dewi_sri_repair_dump_20261203`();
DROP PROCEDURE `dewi_sri_repair_dump_20261203`;
