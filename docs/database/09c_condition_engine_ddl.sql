-- Phase 9C additive DDL for MySQL 8.0.30 or newer.
-- Apply after Phase 9B. Review and run manually from phpMyAdmin.
-- CREATE TABLE IF NOT EXISTS keeps compatible tables intact.
USE `dewi_sri`;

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
