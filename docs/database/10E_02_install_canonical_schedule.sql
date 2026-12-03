-- Phase 10E, MySQL 8.0.30, after 10E_01 succeeds. Keep backend writes and worker stopped.
USE `dewi_sri`;

DROP PROCEDURE IF EXISTS dewi_sri_10e_install_schedule;
DELIMITER $$
CREATE PROCEDURE dewi_sri_10e_install_schedule()
BEGIN
  DECLARE legacy_lease_clause TEXT DEFAULT NULL;
  DECLARE legacy_lease_enforced VARCHAR(3) DEFAULT NULL;
  IF (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (
      'legacy_10e_cultivation_condition_tracking','legacy_10e_care_schedule_revisions',
      'legacy_10e_care_schedule_occurrences','legacy_10e_member_notifications',
      'legacy_10e_member_push_subscriptions','legacy_10e_member_push_deliveries'
    )) <> 6 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Run the archive stage before installing canonical tables.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND (
    (TABLE_NAME='cultivation_condition_tracking' AND COLUMN_NAME='tracking_started_at')
    OR (TABLE_NAME='care_schedule_revisions' AND COLUMN_NAME='definition_hash')
    OR (TABLE_NAME='care_schedule_occurrences' AND COLUMN_NAME='grace_deadline_at_utc')
    OR (TABLE_NAME='member_push_subscriptions' AND COLUMN_NAME='subscription_ciphertext')
    OR (TABLE_NAME='member_push_deliveries' AND COLUMN_NAME='delivery_status')
  )) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Legacy active tables still exist. Inspect repair state before installing.';
  END IF;

  -- Preserve the legacy CHECK expression and enforcement while freeing its canonical name.
  SELECT MAX(c.CHECK_CLAUSE), MAX(t.ENFORCED) INTO legacy_lease_clause, legacy_lease_enforced
    FROM information_schema.TABLE_CONSTRAINTS t JOIN information_schema.CHECK_CONSTRAINTS c
      ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
    WHERE t.TABLE_SCHEMA=DATABASE() AND t.TABLE_NAME='legacy_10e_member_push_deliveries'
      AND t.CONSTRAINT_NAME='chk_mpd_lease_state';
  IF legacy_lease_clause IS NOT NULL THEN
    SET @dewi_sri_10e_archive_check = CONCAT(
      'ALTER TABLE legacy_10e_member_push_deliveries DROP CHECK chk_mpd_lease_state, ',
      'ADD CONSTRAINT chk_legacy_10e_mpd_lease_state CHECK (',
      REPLACE(legacy_lease_clause, CONCAT(CHAR(92),CHAR(39)), CHAR(39)), ') ',
      IF(legacy_lease_enforced='YES', 'ENFORCED', 'NOT ENFORCED')
    );
    PREPARE dewi_sri_10e_check FROM @dewi_sri_10e_archive_check;
    EXECUTE dewi_sri_10e_check;
    DEALLOCATE PREPARE dewi_sri_10e_check;
    SET @dewi_sri_10e_archive_check = NULL;
  END IF;

  CREATE TABLE IF NOT EXISTS `dewi_sri`.`cultivation_condition_tracking` (
    user_cultivation_id BIGINT UNSIGNED NOT NULL,
    tracking_started_at_utc DATETIME(3) NOT NULL,
    generated_through_utc DATETIME(3) NOT NULL,
    policy_version VARCHAR(20) NOT NULL,
    created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
    PRIMARY KEY (user_cultivation_id),
    CONSTRAINT fk_c9c_tracking_cultivation FOREIGN KEY (user_cultivation_id)
      REFERENCES `dewi_sri`.`user_cultivations` (id) ON DELETE CASCADE,
    CONSTRAINT chk_c9c_tracking_window CHECK (generated_through_utc >= tracking_started_at_utc)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

  CREATE TABLE IF NOT EXISTS `dewi_sri`.`care_schedule_revisions` (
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
    CONSTRAINT fk_c9c_revision_cultivation FOREIGN KEY (user_cultivation_id)
      REFERENCES `dewi_sri`.`user_cultivations` (id) ON DELETE CASCADE,
    CONSTRAINT fk_c9c_revision_action FOREIGN KEY (species_care_action_id)
      REFERENCES `dewi_sri`.`species_care_actions` (id),
    CONSTRAINT fk_c9c_revision_custom FOREIGN KEY (care_schedule_id)
      REFERENCES `dewi_sri`.`care_schedules` (id),
    CONSTRAINT fk_c9c_revision_default FOREIGN KEY (default_schedule_id)
      REFERENCES `dewi_sri`.`species_default_schedules` (id),
    CONSTRAINT fk_c9c_revision_profile FOREIGN KEY (care_profile_id)
      REFERENCES `dewi_sri`.`species_care_profiles` (id),
    CONSTRAINT chk_c9c_revision_window CHECK (effective_until_utc IS NULL OR effective_until_utc >= effective_from_utc),
    CONSTRAINT chk_c9c_revision_source CHECK (
      (source_type='custom' AND care_schedule_id IS NOT NULL AND default_schedule_id IS NULL
        AND care_profile_id IS NULL AND profile_version IS NULL)
      OR (source_type='default' AND care_schedule_id IS NULL AND default_schedule_id IS NOT NULL
        AND care_profile_id IS NOT NULL AND profile_version IS NOT NULL)
    )
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

  CREATE TABLE IF NOT EXISTS `dewi_sri`.`care_schedule_occurrences` (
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
    CONSTRAINT fk_c9c_occurrence_revision FOREIGN KEY (revision_id)
      REFERENCES `dewi_sri`.`care_schedule_revisions` (id) ON DELETE CASCADE,
    CONSTRAINT fk_c9c_occurrence_cultivation FOREIGN KEY (user_cultivation_id)
      REFERENCES `dewi_sri`.`user_cultivations` (id) ON DELETE CASCADE,
    CONSTRAINT fk_c9c_occurrence_action FOREIGN KEY (species_care_action_id)
      REFERENCES `dewi_sri`.`species_care_actions` (id),
    CONSTRAINT fk_c9c_occurrence_log FOREIGN KEY (care_log_id)
      REFERENCES `dewi_sri`.`care_logs` (id),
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

  CREATE TABLE IF NOT EXISTS `dewi_sri`.`member_notifications` (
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
    CONSTRAINT fk_c9d_notice_occurrence FOREIGN KEY (occurrence_id)
      REFERENCES `dewi_sri`.`care_schedule_occurrences` (id) ON DELETE CASCADE,
    CONSTRAINT fk_c9d_notice_user FOREIGN KEY (user_id)
      REFERENCES `dewi_sri`.`users` (id) ON DELETE CASCADE,
    CONSTRAINT chk_c9d_notice_dismissal_time CHECK (dismissed_at_utc IS NULL OR dismissed_at_utc>=created_at_utc),
    CONSTRAINT chk_c9d_notice_read_time CHECK (read_at_utc IS NULL OR read_at_utc>=created_at_utc),
    CONSTRAINT chk_c9d_notice_resolution_metadata CHECK ((resolved_at_utc IS NULL) = (resolution_reason IS NULL)),
    CONSTRAINT chk_c9d_notice_resolution_time CHECK (resolved_at_utc IS NULL OR resolved_at_utc>=created_at_utc),
    CONSTRAINT chk_c9d_notice_trigger_time CHECK (triggered_at_utc<=created_at_utc)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

  CREATE TABLE IF NOT EXISTS `dewi_sri`.`member_push_subscriptions` (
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
    CONSTRAINT fk_mps_member FOREIGN KEY (user_id) REFERENCES `dewi_sri`.`users` (id) ON DELETE CASCADE,
    CONSTRAINT chk_mps_credentials CHECK ((revoked_at IS NULL) = (credentials IS NOT NULL)),
    CONSTRAINT chk_mps_session CHECK ((revoked_at IS NULL) = (session_hash IS NOT NULL)),
    CONSTRAINT chk_mps_revocation CHECK ((revoked_at IS NULL) = (revocation_reason IS NULL)),
    CONSTRAINT chk_mps_confirmation CHECK (last_confirmed_at >= activated_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

  CREATE TABLE IF NOT EXISTS `dewi_sri`.`member_push_deliveries` (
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
    CONSTRAINT fk_mpd_notification_10e FOREIGN KEY (notification_id) REFERENCES `dewi_sri`.`member_notifications` (id) ON DELETE CASCADE,
    CONSTRAINT fk_mpd_subscription_10e FOREIGN KEY (subscription_id) REFERENCES `dewi_sri`.`member_push_subscriptions` (id) ON DELETE CASCADE,
    CONSTRAINT chk_mpd_lease_state CHECK ((state='processing') = (lease_owner IS NOT NULL)),
    CONSTRAINT chk_mpd_lease_metadata CHECK ((lease_owner IS NULL) = (lease_expires_at IS NULL)),
    CONSTRAINT chk_mpd_acceptance CHECK ((state='accepted') = (accepted_at IS NOT NULL)),
    CONSTRAINT chk_mpd_expiry CHECK (expires_at > queued_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
END$$
DELIMITER ;
CALL dewi_sri_10e_install_schedule();
DROP PROCEDURE dewi_sri_10e_install_schedule;
