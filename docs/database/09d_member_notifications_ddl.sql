-- Apply manually after the canonical Phase 9C migration. MySQL 8.0.30.
USE `dewi_sri`;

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
