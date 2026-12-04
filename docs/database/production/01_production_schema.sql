-- Dewi Sri MVP. Run the entire file only in a new, empty MySQL database.
-- The database must be selected in phpMyAdmin. See 00_preflight.sql first.
-- Stop on the first SQL error. MySQL DDL commits as each table is created.

SET @dewi_sri_install_statement = IF(
  DATABASE() IS NOT NULL
  AND @@character_set_database = 'utf8mb4'
  AND VERSION() NOT LIKE '%MariaDB%'
  AND (VERSION() REGEXP '^8[.][1-9][0-9]*[.]' OR
    SUBSTRING_INDEX(VERSION(), '-', 1) REGEXP '^8[.]0[.](1[6-9]|[2-9][0-9]|[0-9]{3,})$')
  AND EXISTS (SELECT 1 FROM information_schema.ENGINES WHERE ENGINE = 'InnoDB' AND SUPPORT IN ('YES', 'DEFAULT'))
  AND @@session.foreign_key_checks = 1
  AND NOT EXISTS (SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE())
  AND NOT EXISTS (SELECT 1 FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE())
  AND NOT EXISTS (SELECT 1 FROM information_schema.EVENTS WHERE EVENT_SCHEMA = DATABASE()),
  'SELECT ''Empty MySQL target confirmed'' AS preflight',
  'SELECT * FROM information_schema.DEWI_SRI_INSTALL_REQUIRES_AN_EMPTY_UTF8MB4_MYSQL_DATABASE'
);
PREPARE dewi_sri_install_check FROM @dewi_sri_install_statement;
EXECUTE dewi_sri_install_check;
DEALLOCATE PREPARE dewi_sri_install_check;
SET @dewi_sri_install_statement = NULL;

SET NAMES utf8mb4;
SET SESSION time_zone = '+00:00';

CREATE TABLE users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  name VARCHAR(100) NOT NULL,
  email VARCHAR(191) NULL,
  password_hash VARCHAR(255) NULL,
  auth_provider VARCHAR(30) NOT NULL DEFAULT 'local',
  email_verified_at DATETIME(3) NULL,
  avatar_url VARCHAR(500) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  last_login_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_status (status),
  username VARCHAR(50) CHARACTER SET ascii COLLATE ascii_general_ci NULL,
  phone_number VARCHAR(16) CHARACTER SET ascii COLLATE ascii_bin NULL,
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  temporary_password_expires_at DATETIME(3) NULL,
  password_changed_at DATETIME(3) NULL,
  created_by BIGINT UNSIGNED NULL,
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_phone_number (phone_number),
  KEY idx_users_created_by (created_by),
  CONSTRAINT fk_users_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE roles (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  code VARCHAR(40) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_roles_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_roles (
  user_id BIGINT UNSIGNED NOT NULL,
  role_id BIGINT UNSIGNED NOT NULL,
  assigned_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id, role_id),
  KEY idx_user_roles_role (role_id),
  CONSTRAINT fk_user_roles_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_user_roles_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_preferences (
  user_id BIGINT UNSIGNED NOT NULL,
  region VARCHAR(160) NULL,
  care_focus_json JSON NULL,
  text_size VARCHAR(16) NOT NULL DEFAULT 'medium',
  sound_enabled TINYINT(1) NOT NULL DEFAULT 1,
  reminder_enabled TINYINT(1) NOT NULL DEFAULT 0,
  language_code VARCHAR(12) NOT NULL DEFAULT 'id',
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta',
  preferences_json JSON NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  CONSTRAINT fk_preferences_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cultivation_categories (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  parent_id BIGINT UNSIGNED NULL,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(100) NOT NULL,
  habitat_key VARCHAR(50) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_categories_slug (slug),
  KEY idx_categories_parent (parent_id, sort_order),
  CONSTRAINT fk_categories_parent FOREIGN KEY (parent_id) REFERENCES cultivation_categories(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE species (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  category_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) NOT NULL,
  scientific_name VARCHAR(150) NULL,
  description TEXT NULL,
  short_note VARCHAR(255) NULL,
  config_json JSON NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'published',
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_species_slug (slug),
  KEY idx_species_category_status (category_id, status, sort_order),
  CONSTRAINT fk_species_category FOREIGN KEY (category_id) REFERENCES cultivation_categories(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE media_assets (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  storage_path VARCHAR(255) NOT NULL,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  width_px INT UNSIGNED NULL,
  height_px INT UNSIGNED NULL,
  alt_text VARCHAR(255) NULL,
  visibility VARCHAR(20) NOT NULL DEFAULT 'public',
  uploaded_by BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_media_storage_path (storage_path),
  KEY idx_media_uploaded_by (uploaded_by),
  CONSTRAINT fk_media_uploaded_by FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE species_media (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  species_id BIGINT UNSIGNED NOT NULL,
  media_asset_id BIGINT UNSIGNED NOT NULL,
  state_key VARCHAR(50) NOT NULL DEFAULT 'normal',
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_species_media_pair (species_id, state_key, media_asset_id),
  KEY idx_species_media_state (species_id, state_key, sort_order),
  KEY idx_species_media_asset (media_asset_id),
  CONSTRAINT fk_species_media_species FOREIGN KEY (species_id) REFERENCES species(id) ON DELETE CASCADE,
  CONSTRAINT fk_species_media_asset FOREIGN KEY (media_asset_id) REFERENCES media_assets(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE care_actions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  code VARCHAR(60) NOT NULL,
  name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  icon_key VARCHAR(50) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_actions_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE species_care_actions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  species_id BIGINT UNSIGNED NOT NULL,
  care_action_id BIGINT UNSIGNED NOT NULL,
  slot_key VARCHAR(20) NULL,
  description VARCHAR(255) NULL,
  effect_config_json JSON NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_species_care_action (species_id, care_action_id),
  UNIQUE KEY uq_species_slot (species_id, slot_key),
  KEY idx_sca_action_id (care_action_id),
  CONSTRAINT fk_sca_species FOREIGN KEY (species_id) REFERENCES species(id) ON DELETE RESTRICT,
  CONSTRAINT fk_sca_action FOREIGN KEY (care_action_id) REFERENCES care_actions(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE cultivation_guides (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  species_id BIGINT UNSIGNED NOT NULL,
  guide_type VARCHAR(40) NOT NULL DEFAULT 'budidaya',
  title VARCHAR(200) NOT NULL,
  body_text LONGTEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'draft',
  sort_order INT NOT NULL DEFAULT 0,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_guides_species_status (species_id, status, sort_order),
  KEY idx_guides_updated_by (updated_by),
  CONSTRAINT fk_guides_species FOREIGN KEY (species_id) REFERENCES species(id) ON DELETE RESTRICT,
  CONSTRAINT fk_guides_editor FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_cultivations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  user_id BIGINT UNSIGNED NOT NULL,
  species_id BIGINT UNSIGNED NOT NULL,
  nickname VARCHAR(120) NULL,
  metrics_json JSON NULL,
  visual_state VARCHAR(50) NOT NULL DEFAULT 'normal',
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  started_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_uc_user_status (user_id, status),
  KEY idx_uc_species (species_id),
  CONSTRAINT fk_uc_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_uc_species FOREIGN KEY (species_id) REFERENCES species(id) ON DELETE RESTRICT,
  pet_mode VARCHAR(20) NOT NULL DEFAULT 'individual',
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  location_label VARCHAR(160) NULL,
  ownership_confirmed_at DATETIME(3) NULL,
  archived_at DATETIME(3) NULL,
  archive_reason VARCHAR(50) NULL,
  create_request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  create_request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  UNIQUE KEY uq_uc_create_request (user_id,create_request_id),
  CONSTRAINT chk_uc_mode_quantity CHECK (
    (pet_mode='individual' AND quantity=1) OR (pet_mode='group' AND quantity>=1)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE care_schedules (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  user_cultivation_id BIGINT UNSIGNED NOT NULL,
  species_care_action_id BIGINT UNSIGNED NOT NULL,
  care_time TIME NOT NULL,
  recurrence VARCHAR(30) NOT NULL DEFAULT 'daily',
  timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta',
  is_enabled TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_schedules_cultivation (user_cultivation_id, is_enabled, care_time),
  KEY idx_schedules_sca (species_care_action_id),
  CONSTRAINT fk_schedules_cultivation FOREIGN KEY (user_cultivation_id) REFERENCES user_cultivations(id) ON DELETE CASCADE,
  CONSTRAINT fk_schedules_sca FOREIGN KEY (species_care_action_id) REFERENCES species_care_actions(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE care_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  user_cultivation_id BIGINT UNSIGNED NOT NULL,
  species_care_action_id BIGINT UNSIGNED NOT NULL,
  schedule_id BIGINT UNSIGNED NULL,
  client_event_id VARCHAR(100) NULL,
  performed_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  local_date DATE NOT NULL,
  notes TEXT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_care_logs_client_event (user_cultivation_id, client_event_id),
  KEY idx_care_logs_history (user_cultivation_id, performed_at),
  KEY idx_care_logs_schedule_day (schedule_id, local_date),
  KEY idx_care_logs_action (species_care_action_id),
  CONSTRAINT fk_care_logs_cultivation FOREIGN KEY (user_cultivation_id) REFERENCES user_cultivations(id) ON DELETE CASCADE,
  CONSTRAINT fk_care_logs_action FOREIGN KEY (species_care_action_id) REFERENCES species_care_actions(id) ON DELETE RESTRICT,
  CONSTRAINT fk_care_logs_schedule FOREIGN KEY (schedule_id) REFERENCES care_schedules(id) ON DELETE SET NULL,
  batch_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  pet_name_at_care VARCHAR(120) NULL,
  quantity_at_care INT UNSIGNED NULL,
  KEY idx_care_logs_batch (batch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE point_transactions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  user_id BIGINT UNSIGNED NOT NULL,
  source_type VARCHAR(40) NOT NULL,
  source_reference VARCHAR(120) NOT NULL,
  points INT NOT NULL,
  note VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_points_source (user_id, source_type, source_reference),
  KEY idx_points_user_time (user_id, created_at),
  CONSTRAINT fk_points_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE chat_conversations (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(200) NOT NULL DEFAULT 'Percakapan baru',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_conversations_user_updated (user_id, updated_at),
  CONSTRAINT fk_conversations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  client_request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  UNIQUE KEY uq_conversation_client (user_id, client_request_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE chat_messages (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  conversation_id BIGINT UNSIGNED NOT NULL,
  role VARCHAR(20) NOT NULL,
  content LONGTEXT NOT NULL,
  media_asset_id BIGINT UNSIGNED NULL,
  rag_metadata_json JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_messages_conversation_time (conversation_id, created_at),
  KEY idx_messages_media (media_asset_id),
  CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_media FOREIGN KEY (media_asset_id) REFERENCES media_assets(id) ON DELETE SET NULL,
  client_request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  request_state VARCHAR(16) NULL,
  lease_token CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  lease_expires_at DATETIME(3) NULL,
  UNIQUE KEY uq_message_client_role (conversation_id, role, client_request_id),
  KEY idx_message_pending (conversation_id, request_state, lease_expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE app_settings (
  setting_key VARCHAR(100) NOT NULL,
  value_json JSON NOT NULL,
  description VARCHAR(255) NULL,
  is_public TINYINT(1) NOT NULL DEFAULT 0,
  updated_by BIGINT UNSIGNED NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (setting_key),
  KEY idx_settings_updated_by (updated_by),
  CONSTRAINT fk_settings_editor FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE admin_audit_logs (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT, PRIMARY KEY (id),
  admin_user_id BIGINT UNSIGNED NULL,
  action VARCHAR(60) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(100) NULL,
  before_json JSON NULL,
  after_json JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_audit_admin_time (admin_user_id, created_at),
  KEY idx_audit_entity (entity_type, entity_id),
  CONSTRAINT fk_audit_admin FOREIGN KEY (admin_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE admin_sessions (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  KEY idx_admin_sessions_user (user_id, revoked_at),
  KEY idx_admin_sessions_expiry (expires_at),
  CONSTRAINT fk_admin_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE member_sessions (
  token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  KEY idx_member_sessions_user (user_id, revoked_at),
  KEY idx_member_sessions_expiry (expires_at),
  CONSTRAINT fk_member_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `species_care_profiles` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `species_id` bigint unsigned NOT NULL,
  `version` int unsigned NOT NULL DEFAULT '1',
  `title` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('draft','published','retired') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'draft',
  `applicability_note` text COLLATE utf8mb4_unicode_ci,
  `source_json` json NOT NULL,
  `review_note` text COLLATE utf8mb4_unicode_ci,
  `published_by` bigint unsigned DEFAULT NULL,
  `published_at` datetime(3) DEFAULT NULL,
  `retired_at` datetime(3) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  `published_species_id` bigint unsigned GENERATED ALWAYS AS ((case when (`status` = _utf8mb4'published') then `species_id` else NULL end)) STORED,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_scp_species_version` (`species_id`,`version`),
  UNIQUE KEY `uq_scp_current_published` (`published_species_id`),
  KEY `idx_scp_species_status` (`species_id`,`status`),
  KEY `idx_scp_published_by` (`published_by`),
  CONSTRAINT `fk_scp_publisher` FOREIGN KEY (`published_by`) REFERENCES `users` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_scp_species` FOREIGN KEY (`species_id`) REFERENCES `species` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_scp_version` CHECK ((`version` >= 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `species_default_schedules` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `care_profile_id` bigint unsigned NOT NULL,
  `species_care_action_id` bigint unsigned NOT NULL,
  `rule_key` varchar(80) COLLATE utf8mb4_unicode_ci NOT NULL,
  `label` varchar(160) COLLATE utf8mb4_unicode_ci NOT NULL,
  `task_kind` enum('direct','check') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'check',
  `recurrence` enum('daily','weekly','interval') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'daily',
  `care_time` time NOT NULL,
  `weekdays_mask` tinyint unsigned DEFAULT NULL,
  `interval_days` smallint unsigned DEFAULT NULL,
  `grace_minutes` smallint unsigned NOT NULL DEFAULT '120',
  `priority` enum('routine','important','essential') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'routine',
  `condition_reason_code` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `instructions` text COLLATE utf8mb4_unicode_ci,
  `sort_order` int NOT NULL DEFAULT '0',
  `is_enabled` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_sds_profile_rule` (`care_profile_id`,`rule_key`),
  KEY `idx_sds_profile_enabled` (`care_profile_id`,`is_enabled`,`sort_order`),
  KEY `idx_sds_action` (`species_care_action_id`),
  CONSTRAINT `fk_sds_action` FOREIGN KEY (`species_care_action_id`) REFERENCES `species_care_actions` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_sds_profile` FOREIGN KEY (`care_profile_id`) REFERENCES `species_care_profiles` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `chk_sds_care_time` CHECK (((`care_time` >= _utf8mb4'00:00:00') and (`care_time` <= _utf8mb4'23:59:59'))),
  CONSTRAINT `chk_sds_enabled` CHECK ((`is_enabled` in (0,1))),
  CONSTRAINT `chk_sds_grace` CHECK ((`grace_minutes` <= 1440)),
  CONSTRAINT `chk_sds_recurrence` CHECK ((((`recurrence` = _utf8mb4'daily') and (`weekdays_mask` is null) and (`interval_days` is null)) or ((`recurrence` = _utf8mb4'weekly') and (`weekdays_mask` is not null) and (`weekdays_mask` between 1 and 127) and (`interval_days` is null)) or ((`recurrence` = _utf8mb4'interval') and (`weekdays_mask` is null) and (`interval_days` is not null) and (`interval_days` between 1 and 365))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `cultivation_care_plans` (
  `user_cultivation_id` bigint unsigned NOT NULL,
  `care_profile_id` bigint unsigned NOT NULL,
  `timezone` varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'Asia/Jakarta',
  `effective_from` date NOT NULL,
  `confirmed_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `context_json` json DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`user_cultivation_id`),
  KEY `idx_ccp_profile` (`care_profile_id`),
  CONSTRAINT `fk_ccp_cultivation` FOREIGN KEY (`user_cultivation_id`) REFERENCES `user_cultivations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ccp_profile` FOREIGN KEY (`care_profile_id`) REFERENCES `species_care_profiles` (`id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `cultivation_care_action_preferences` (
  `user_cultivation_id` bigint unsigned NOT NULL,
  `species_care_action_id` bigint unsigned NOT NULL,
  `mode` enum('inherit','custom','paused') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'inherit',
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`user_cultivation_id`,`species_care_action_id`),
  KEY `idx_ccap_action` (`species_care_action_id`),
  CONSTRAINT `fk_ccap_action` FOREIGN KEY (`species_care_action_id`) REFERENCES `species_care_actions` (`id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_ccap_cultivation` FOREIGN KEY (`user_cultivation_id`) REFERENCES `user_cultivations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `care_schedule_rules` (
  `schedule_id` bigint unsigned NOT NULL,
  `label` varchar(160) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `task_kind` enum('direct','check') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'direct',
  `effective_from` date NOT NULL,
  `weekdays_mask` tinyint unsigned DEFAULT NULL,
  `interval_days` smallint unsigned DEFAULT NULL,
  `grace_minutes` smallint unsigned NOT NULL DEFAULT '120',
  `priority` enum('routine','important','essential') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'routine',
  `condition_reason_code` varchar(60) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `instructions` text COLLATE utf8mb4_unicode_ci,
  `created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  `updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (`schedule_id`),
  CONSTRAINT `fk_csr_schedule` FOREIGN KEY (`schedule_id`) REFERENCES `care_schedules` (`id`) ON DELETE CASCADE,
  CONSTRAINT `chk_csr_grace` CHECK ((`grace_minutes` <= 1440)),
  CONSTRAINT `chk_csr_interval` CHECK (((`interval_days` is null) or (`interval_days` between 1 and 365))),
  CONSTRAINT `chk_csr_recurrence_options` CHECK (((`weekdays_mask` is null) or (`interval_days` is null))),
  CONSTRAINT `chk_csr_weekdays` CHECK (((`weekdays_mask` is null) or (`weekdays_mask` between 1 and 127)))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `cultivation_condition_tracking` (
  user_cultivation_id BIGINT UNSIGNED NOT NULL,
  tracking_started_at_utc DATETIME(3) NOT NULL,
  generated_through_utc DATETIME(3) NOT NULL,
  policy_version VARCHAR(20) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  updated_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),
  PRIMARY KEY (user_cultivation_id),
  CONSTRAINT fk_c9c_tracking_cultivation FOREIGN KEY (user_cultivation_id)
    REFERENCES `user_cultivations` (id) ON DELETE CASCADE,
  CONSTRAINT chk_c9c_tracking_window CHECK (generated_through_utc >= tracking_started_at_utc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `care_schedule_revisions` (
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
    REFERENCES `user_cultivations` (id) ON DELETE CASCADE,
  CONSTRAINT fk_c9c_revision_action FOREIGN KEY (species_care_action_id)
    REFERENCES `species_care_actions` (id),
  CONSTRAINT fk_c9c_revision_custom FOREIGN KEY (care_schedule_id)
    REFERENCES `care_schedules` (id),
  CONSTRAINT fk_c9c_revision_default FOREIGN KEY (default_schedule_id)
    REFERENCES `species_default_schedules` (id),
  CONSTRAINT fk_c9c_revision_profile FOREIGN KEY (care_profile_id)
    REFERENCES `species_care_profiles` (id),
  CONSTRAINT chk_c9c_revision_window CHECK (effective_until_utc IS NULL OR effective_until_utc >= effective_from_utc),
  CONSTRAINT chk_c9c_revision_source CHECK (
    (source_type='custom' AND care_schedule_id IS NOT NULL AND default_schedule_id IS NULL
      AND care_profile_id IS NULL AND profile_version IS NULL)
    OR (source_type='default' AND care_schedule_id IS NULL AND default_schedule_id IS NOT NULL
      AND care_profile_id IS NOT NULL AND profile_version IS NOT NULL)
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `care_schedule_occurrences` (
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
    REFERENCES `care_schedule_revisions` (id) ON DELETE CASCADE,
  CONSTRAINT fk_c9c_occurrence_cultivation FOREIGN KEY (user_cultivation_id)
    REFERENCES `user_cultivations` (id) ON DELETE CASCADE,
  CONSTRAINT fk_c9c_occurrence_action FOREIGN KEY (species_care_action_id)
    REFERENCES `species_care_actions` (id),
  CONSTRAINT fk_c9c_occurrence_log FOREIGN KEY (care_log_id)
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

CREATE TABLE `member_notifications` (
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
    REFERENCES `care_schedule_occurrences` (id) ON DELETE CASCADE,
  CONSTRAINT fk_c9d_notice_user FOREIGN KEY (user_id)
    REFERENCES `users` (id) ON DELETE CASCADE,
  CONSTRAINT chk_c9d_notice_dismissal_time CHECK (dismissed_at_utc IS NULL OR dismissed_at_utc>=created_at_utc),
  CONSTRAINT chk_c9d_notice_read_time CHECK (read_at_utc IS NULL OR read_at_utc>=created_at_utc),
  CONSTRAINT chk_c9d_notice_resolution_metadata CHECK ((resolved_at_utc IS NULL) = (resolution_reason IS NULL)),
  CONSTRAINT chk_c9d_notice_resolution_time CHECK (resolved_at_utc IS NULL OR resolved_at_utc>=created_at_utc),
  CONSTRAINT chk_c9d_notice_trigger_time CHECK (triggered_at_utc<=created_at_utc)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `member_push_subscriptions` (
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
  CONSTRAINT fk_mps_member FOREIGN KEY (user_id) REFERENCES `users` (id) ON DELETE CASCADE,
  CONSTRAINT chk_mps_credentials CHECK ((revoked_at IS NULL) = (credentials IS NOT NULL)),
  CONSTRAINT chk_mps_session CHECK ((revoked_at IS NULL) = (session_hash IS NOT NULL)),
  CONSTRAINT chk_mps_revocation CHECK ((revoked_at IS NULL) = (revocation_reason IS NULL)),
  CONSTRAINT chk_mps_confirmation CHECK (last_confirmed_at >= activated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `member_push_deliveries` (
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
  CONSTRAINT fk_mpd_notification_10e FOREIGN KEY (notification_id) REFERENCES `member_notifications` (id) ON DELETE CASCADE,
  CONSTRAINT fk_mpd_subscription_10e FOREIGN KEY (subscription_id) REFERENCES `member_push_subscriptions` (id) ON DELETE CASCADE,
  CONSTRAINT chk_mpd_lease_state CHECK ((state='processing') = (lease_owner IS NOT NULL)),
  CONSTRAINT chk_mpd_lease_metadata CHECK ((lease_owner IS NULL) = (lease_expires_at IS NULL)),
  CONSTRAINT chk_mpd_acceptance CHECK ((state='accepted') = (accepted_at IS NOT NULL)),
  CONSTRAINT chk_mpd_expiry CHECK (expires_at > queued_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
