-- Read-only. Checks the selected schema after installation and seeding.
-- The first four result sets list schema issues. An empty result means no issues in that check.

-- Required InnoDB tables and their text encoding.
SELECT required.table_name,
  CASE WHEN actual.TABLE_NAME IS NULL THEN 'MISSING_TABLE' ELSE 'CHECK_ENGINE_OR_COLLATION' END AS issue
FROM JSON_TABLE(JSON_ARRAY(
    'users', 'roles', 'user_roles', 'user_preferences',
    'cultivation_categories', 'species', 'media_assets', 'species_media',
    'care_actions', 'species_care_actions', 'cultivation_guides', 'user_cultivations',
    'care_schedules', 'care_logs', 'point_transactions', 'chat_conversations',
    'chat_messages', 'app_settings', 'admin_audit_logs', 'admin_sessions',
    'member_sessions', 'species_care_profiles', 'species_default_schedules', 'cultivation_care_plans',
    'cultivation_care_action_preferences', 'care_schedule_rules', 'cultivation_condition_tracking', 'care_schedule_revisions',
    'care_schedule_occurrences', 'member_notifications', 'member_push_subscriptions', 'member_push_deliveries'
  ), '$[*]' COLUMNS (table_name VARCHAR(64) PATH '$')) required
LEFT JOIN information_schema.TABLES actual ON actual.TABLE_SCHEMA = DATABASE() AND actual.TABLE_NAME = required.table_name
WHERE actual.TABLE_NAME IS NULL OR actual.TABLE_TYPE <> 'BASE TABLE'
  OR actual.ENGINE <> 'InnoDB' OR actual.TABLE_COLLATION <> 'utf8mb4_unicode_ci'
ORDER BY required.table_name;

-- Mandatory column types for authentication, care, push, progress, and chat.
SELECT required.table_name, required.column_name, required.data_type AS expected_type, actual.DATA_TYPE AS actual_type,
  CASE WHEN actual.COLUMN_NAME IS NULL THEN 'MISSING_COLUMN' ELSE 'WRONG_DATA_TYPE' END AS issue
FROM JSON_TABLE(JSON_ARRAY(
    JSON_ARRAY('users', 'username', 'varchar'),
    JSON_ARRAY('users', 'phone_number', 'varchar'),
    JSON_ARRAY('users', 'password_hash', 'varchar'),
    JSON_ARRAY('users', 'must_change_password', 'tinyint'),
    JSON_ARRAY('users', 'temporary_password_expires_at', 'datetime'),
    JSON_ARRAY('users', 'password_changed_at', 'datetime'),
    JSON_ARRAY('users', 'created_by', 'bigint'),
    JSON_ARRAY('user_preferences', 'timezone', 'varchar'),
    JSON_ARRAY('user_preferences', 'preferences_json', 'json'),
    JSON_ARRAY('cultivation_guides', 'species_id', 'bigint'),
    JSON_ARRAY('cultivation_guides', 'body_text', 'longtext'),
    JSON_ARRAY('cultivation_guides', 'status', 'varchar'),
    JSON_ARRAY('user_cultivations', 'pet_mode', 'varchar'),
    JSON_ARRAY('user_cultivations', 'quantity', 'int'),
    JSON_ARRAY('user_cultivations', 'ownership_confirmed_at', 'datetime'),
    JSON_ARRAY('user_cultivations', 'archived_at', 'datetime'),
    JSON_ARRAY('user_cultivations', 'create_request_id', 'char'),
    JSON_ARRAY('user_cultivations', 'create_request_hash', 'char'),
    JSON_ARRAY('care_logs', 'batch_id', 'char'),
    JSON_ARRAY('care_logs', 'pet_name_at_care', 'varchar'),
    JSON_ARRAY('care_logs', 'quantity_at_care', 'int'),
    JSON_ARRAY('chat_conversations', 'client_request_id', 'char'),
    JSON_ARRAY('chat_messages', 'client_request_id', 'char'),
    JSON_ARRAY('chat_messages', 'request_hash', 'char'),
    JSON_ARRAY('chat_messages', 'request_state', 'varchar'),
    JSON_ARRAY('chat_messages', 'lease_token', 'char'),
    JSON_ARRAY('chat_messages', 'lease_expires_at', 'datetime'),
    JSON_ARRAY('chat_messages', 'rag_metadata_json', 'json'),
    JSON_ARRAY('admin_sessions', 'token_hash', 'char'),
    JSON_ARRAY('admin_sessions', 'revoked_at', 'datetime'),
    JSON_ARRAY('admin_sessions', 'expires_at', 'datetime'),
    JSON_ARRAY('member_sessions', 'token_hash', 'char'),
    JSON_ARRAY('member_sessions', 'revoked_at', 'datetime'),
    JSON_ARRAY('member_sessions', 'expires_at', 'datetime'),
    JSON_ARRAY('species_care_profiles', 'source_json', 'json'),
    JSON_ARRAY('species_care_profiles', 'published_species_id', 'bigint'),
    JSON_ARRAY('species_default_schedules', 'care_profile_id', 'bigint'),
    JSON_ARRAY('cultivation_care_plans', 'context_json', 'json'),
    JSON_ARRAY('care_schedule_rules', 'schedule_id', 'bigint'),
    JSON_ARRAY('cultivation_condition_tracking', 'tracking_started_at_utc', 'datetime'),
    JSON_ARRAY('cultivation_condition_tracking', 'generated_through_utc', 'datetime'),
    JSON_ARRAY('care_schedule_revisions', 'definition_fingerprint', 'char'),
    JSON_ARRAY('care_schedule_revisions', 'open_source_key', 'varchar'),
    JSON_ARRAY('care_schedule_occurrences', 'due_at_utc', 'datetime'),
    JSON_ARRAY('care_schedule_occurrences', 'grace_deadline_utc', 'datetime'),
    JSON_ARRAY('care_schedule_occurrences', 'completion_request_id', 'char'),
    JSON_ARRAY('care_schedule_occurrences', 'concern_resolution_request_id', 'char'),
    JSON_ARRAY('member_notifications', 'occurrence_id', 'bigint'),
    JSON_ARRAY('member_notifications', 'created_at_utc', 'datetime'),
    JSON_ARRAY('member_notifications', 'resolution_reason', 'enum'),
    JSON_ARRAY('member_push_subscriptions', 'active_endpoint_hash', 'binary'),
    JSON_ARRAY('member_push_subscriptions', 'active_installation_id', 'char'),
    JSON_ARRAY('member_push_subscriptions', 'session_hash', 'char'),
    JSON_ARRAY('member_push_subscriptions', 'revoked_at', 'datetime'),
    JSON_ARRAY('member_push_deliveries', 'notification_id', 'bigint'),
    JSON_ARRAY('member_push_deliveries', 'subscription_id', 'bigint'),
    JSON_ARRAY('member_push_deliveries', 'lease_owner', 'char'),
    JSON_ARRAY('member_push_deliveries', 'lease_expires_at', 'datetime'),
    JSON_ARRAY('member_push_deliveries', 'expires_at', 'datetime')
  ), '$[*]' COLUMNS (
    table_name VARCHAR(64) PATH '$[0]', column_name VARCHAR(64) PATH '$[1]', data_type VARCHAR(20) PATH '$[2]'
  )) required
LEFT JOIN information_schema.COLUMNS actual ON actual.TABLE_SCHEMA = DATABASE()
  AND actual.TABLE_NAME = required.table_name AND actual.COLUMN_NAME = required.column_name
WHERE actual.COLUMN_NAME IS NULL OR actual.DATA_TYPE <> required.data_type
ORDER BY required.table_name, required.column_name;

-- Idempotency, publication, and schedule integrity constraints.
SELECT required.table_name, required.constraint_name, required.constraint_type AS expected_type,
  'MISSING_OR_UNENFORCED_CONSTRAINT' AS issue
FROM JSON_TABLE(JSON_ARRAY(
    JSON_ARRAY('users', 'uq_users_email', 'UNIQUE'),
    JSON_ARRAY('users', 'uq_users_username', 'UNIQUE'),
    JSON_ARRAY('users', 'uq_users_phone_number', 'UNIQUE'),
    JSON_ARRAY('roles', 'uq_roles_code', 'UNIQUE'),
    JSON_ARRAY('cultivation_categories', 'uq_categories_slug', 'UNIQUE'),
    JSON_ARRAY('species', 'uq_species_slug', 'UNIQUE'),
    JSON_ARRAY('media_assets', 'uq_media_storage_path', 'UNIQUE'),
    JSON_ARRAY('species_media', 'uq_species_media_pair', 'UNIQUE'),
    JSON_ARRAY('care_actions', 'uq_actions_code', 'UNIQUE'),
    JSON_ARRAY('species_care_actions', 'uq_species_care_action', 'UNIQUE'),
    JSON_ARRAY('species_care_actions', 'uq_species_slot', 'UNIQUE'),
    JSON_ARRAY('user_cultivations', 'chk_uc_mode_quantity', 'CHECK'),
    JSON_ARRAY('user_cultivations', 'uq_uc_create_request', 'UNIQUE'),
    JSON_ARRAY('care_logs', 'uq_care_logs_client_event', 'UNIQUE'),
    JSON_ARRAY('point_transactions', 'uq_points_source', 'UNIQUE'),
    JSON_ARRAY('chat_conversations', 'uq_conversation_client', 'UNIQUE'),
    JSON_ARRAY('chat_messages', 'uq_message_client_role', 'UNIQUE'),
    JSON_ARRAY('species_care_profiles', 'chk_scp_version', 'CHECK'),
    JSON_ARRAY('species_care_profiles', 'uq_scp_species_version', 'UNIQUE'),
    JSON_ARRAY('species_care_profiles', 'uq_scp_current_published', 'UNIQUE'),
    JSON_ARRAY('species_default_schedules', 'chk_sds_care_time', 'CHECK'),
    JSON_ARRAY('species_default_schedules', 'chk_sds_enabled', 'CHECK'),
    JSON_ARRAY('species_default_schedules', 'chk_sds_grace', 'CHECK'),
    JSON_ARRAY('species_default_schedules', 'chk_sds_recurrence', 'CHECK'),
    JSON_ARRAY('species_default_schedules', 'uq_sds_profile_rule', 'UNIQUE'),
    JSON_ARRAY('care_schedule_rules', 'chk_csr_grace', 'CHECK'),
    JSON_ARRAY('care_schedule_rules', 'chk_csr_interval', 'CHECK'),
    JSON_ARRAY('care_schedule_rules', 'chk_csr_recurrence_options', 'CHECK'),
    JSON_ARRAY('care_schedule_rules', 'chk_csr_weekdays', 'CHECK'),
    JSON_ARRAY('cultivation_condition_tracking', 'chk_c9c_tracking_window', 'CHECK'),
    JSON_ARRAY('care_schedule_revisions', 'chk_c9c_revision_window', 'CHECK'),
    JSON_ARRAY('care_schedule_revisions', 'chk_c9c_revision_source', 'CHECK'),
    JSON_ARRAY('care_schedule_revisions', 'uq_c9c_revision_number', 'UNIQUE'),
    JSON_ARRAY('care_schedule_revisions', 'uq_c9c_open_revision', 'UNIQUE'),
    JSON_ARRAY('care_schedule_occurrences', 'chk_c9c_occurrence_grace', 'CHECK'),
    JSON_ARRAY('care_schedule_occurrences', 'chk_c9c_occurrence_completion', 'CHECK'),
    JSON_ARRAY('care_schedule_occurrences', 'chk_c9c_occurrence_cancel', 'CHECK'),
    JSON_ARRAY('care_schedule_occurrences', 'chk_c9c_occurrence_concern', 'CHECK'),
    JSON_ARRAY('care_schedule_occurrences', 'uq_c9c_revision_local_date', 'UNIQUE'),
    JSON_ARRAY('care_schedule_occurrences', 'uq_c9c_completion_request', 'UNIQUE'),
    JSON_ARRAY('care_schedule_occurrences', 'uq_c9c_concern_request', 'UNIQUE'),
    JSON_ARRAY('care_schedule_occurrences', 'uq_c9c_care_log', 'UNIQUE'),
    JSON_ARRAY('member_notifications', 'chk_c9d_notice_dismissal_time', 'CHECK'),
    JSON_ARRAY('member_notifications', 'chk_c9d_notice_read_time', 'CHECK'),
    JSON_ARRAY('member_notifications', 'chk_c9d_notice_resolution_metadata', 'CHECK'),
    JSON_ARRAY('member_notifications', 'chk_c9d_notice_resolution_time', 'CHECK'),
    JSON_ARRAY('member_notifications', 'chk_c9d_notice_trigger_time', 'CHECK'),
    JSON_ARRAY('member_notifications', 'uq_mn_occurrence_kind', 'UNIQUE'),
    JSON_ARRAY('member_push_subscriptions', 'chk_mps_credentials', 'CHECK'),
    JSON_ARRAY('member_push_subscriptions', 'chk_mps_session', 'CHECK'),
    JSON_ARRAY('member_push_subscriptions', 'chk_mps_revocation', 'CHECK'),
    JSON_ARRAY('member_push_subscriptions', 'chk_mps_confirmation', 'CHECK'),
    JSON_ARRAY('member_push_subscriptions', 'uq_mps_active_endpoint', 'UNIQUE'),
    JSON_ARRAY('member_push_subscriptions', 'uq_mps_active_installation', 'UNIQUE'),
    JSON_ARRAY('member_push_deliveries', 'chk_mpd_lease_state', 'CHECK'),
    JSON_ARRAY('member_push_deliveries', 'chk_mpd_lease_metadata', 'CHECK'),
    JSON_ARRAY('member_push_deliveries', 'chk_mpd_acceptance', 'CHECK'),
    JSON_ARRAY('member_push_deliveries', 'chk_mpd_expiry', 'CHECK'),
    JSON_ARRAY('member_push_deliveries', 'uq_mpd_delivery', 'UNIQUE')
  ), '$[*]' COLUMNS (
    table_name VARCHAR(64) PATH '$[0]', constraint_name VARCHAR(64) PATH '$[1]', constraint_type VARCHAR(20) PATH '$[2]'
  )) required
LEFT JOIN information_schema.TABLE_CONSTRAINTS actual ON actual.CONSTRAINT_SCHEMA = DATABASE()
  AND actual.TABLE_NAME = required.table_name AND actual.CONSTRAINT_NAME = required.constraint_name
  AND actual.CONSTRAINT_TYPE = required.constraint_type AND actual.ENFORCED = 'YES'
WHERE actual.CONSTRAINT_NAME IS NULL
ORDER BY required.table_name, required.constraint_name;

-- Check FK endpoints and deletion behavior without depending on FK names used by legacy archives.
SELECT required.table_name, required.column_name, required.parent_table, required.parent_column,
  required.delete_rule, 'MISSING_OR_MISMATCHED_FOREIGN_KEY' AS issue
FROM JSON_TABLE(JSON_ARRAY(
    JSON_ARRAY('users', 'created_by', 'users', 'id', 'SET NULL'),
    JSON_ARRAY('user_roles', 'user_id', 'users', 'id', 'CASCADE'),
    JSON_ARRAY('user_roles', 'role_id', 'roles', 'id', 'RESTRICT'),
    JSON_ARRAY('user_preferences', 'user_id', 'users', 'id', 'CASCADE'),
    JSON_ARRAY('cultivation_categories', 'parent_id', 'cultivation_categories', 'id', 'RESTRICT'),
    JSON_ARRAY('species', 'category_id', 'cultivation_categories', 'id', 'RESTRICT'),
    JSON_ARRAY('media_assets', 'uploaded_by', 'users', 'id', 'SET NULL'),
    JSON_ARRAY('species_media', 'species_id', 'species', 'id', 'CASCADE'),
    JSON_ARRAY('species_media', 'media_asset_id', 'media_assets', 'id', 'RESTRICT'),
    JSON_ARRAY('species_care_actions', 'species_id', 'species', 'id', 'RESTRICT'),
    JSON_ARRAY('species_care_actions', 'care_action_id', 'care_actions', 'id', 'RESTRICT'),
    JSON_ARRAY('cultivation_guides', 'species_id', 'species', 'id', 'RESTRICT'),
    JSON_ARRAY('cultivation_guides', 'updated_by', 'users', 'id', 'SET NULL'),
    JSON_ARRAY('user_cultivations', 'user_id', 'users', 'id', 'CASCADE'),
    JSON_ARRAY('user_cultivations', 'species_id', 'species', 'id', 'RESTRICT'),
    JSON_ARRAY('care_schedules', 'user_cultivation_id', 'user_cultivations', 'id', 'CASCADE'),
    JSON_ARRAY('care_schedules', 'species_care_action_id', 'species_care_actions', 'id', 'RESTRICT'),
    JSON_ARRAY('care_logs', 'user_cultivation_id', 'user_cultivations', 'id', 'CASCADE'),
    JSON_ARRAY('care_logs', 'species_care_action_id', 'species_care_actions', 'id', 'RESTRICT'),
    JSON_ARRAY('care_logs', 'schedule_id', 'care_schedules', 'id', 'SET NULL'),
    JSON_ARRAY('point_transactions', 'user_id', 'users', 'id', 'CASCADE'),
    JSON_ARRAY('chat_conversations', 'user_id', 'users', 'id', 'CASCADE'),
    JSON_ARRAY('chat_messages', 'conversation_id', 'chat_conversations', 'id', 'CASCADE'),
    JSON_ARRAY('chat_messages', 'media_asset_id', 'media_assets', 'id', 'SET NULL'),
    JSON_ARRAY('app_settings', 'updated_by', 'users', 'id', 'SET NULL'),
    JSON_ARRAY('admin_audit_logs', 'admin_user_id', 'users', 'id', 'SET NULL'),
    JSON_ARRAY('admin_sessions', 'user_id', 'users', 'id', 'CASCADE'),
    JSON_ARRAY('member_sessions', 'user_id', 'users', 'id', 'CASCADE'),
    JSON_ARRAY('species_care_profiles', 'published_by', 'users', 'id', 'SET NULL'),
    JSON_ARRAY('species_care_profiles', 'species_id', 'species', 'id', 'RESTRICT'),
    JSON_ARRAY('species_default_schedules', 'species_care_action_id', 'species_care_actions', 'id', 'RESTRICT'),
    JSON_ARRAY('species_default_schedules', 'care_profile_id', 'species_care_profiles', 'id', 'RESTRICT'),
    JSON_ARRAY('cultivation_care_plans', 'user_cultivation_id', 'user_cultivations', 'id', 'CASCADE'),
    JSON_ARRAY('cultivation_care_plans', 'care_profile_id', 'species_care_profiles', 'id', 'RESTRICT'),
    JSON_ARRAY('cultivation_care_action_preferences', 'species_care_action_id', 'species_care_actions', 'id', 'RESTRICT'),
    JSON_ARRAY('cultivation_care_action_preferences', 'user_cultivation_id', 'user_cultivations', 'id', 'CASCADE'),
    JSON_ARRAY('care_schedule_rules', 'schedule_id', 'care_schedules', 'id', 'CASCADE'),
    JSON_ARRAY('cultivation_condition_tracking', 'user_cultivation_id', 'user_cultivations', 'id', 'CASCADE'),
    JSON_ARRAY('care_schedule_revisions', 'user_cultivation_id', 'user_cultivations', 'id', 'CASCADE'),
    JSON_ARRAY('care_schedule_occurrences', 'revision_id', 'care_schedule_revisions', 'id', 'CASCADE'),
    JSON_ARRAY('care_schedule_occurrences', 'user_cultivation_id', 'user_cultivations', 'id', 'CASCADE'),
    JSON_ARRAY('member_notifications', 'occurrence_id', 'care_schedule_occurrences', 'id', 'CASCADE'),
    JSON_ARRAY('member_notifications', 'user_id', 'users', 'id', 'CASCADE'),
    JSON_ARRAY('member_push_subscriptions', 'user_id', 'users', 'id', 'CASCADE'),
    JSON_ARRAY('member_push_deliveries', 'notification_id', 'member_notifications', 'id', 'CASCADE'),
    JSON_ARRAY('member_push_deliveries', 'subscription_id', 'member_push_subscriptions', 'id', 'CASCADE'),
    JSON_ARRAY('care_schedule_occurrences', 'care_log_id', 'care_logs', 'id', 'NO ACTION'),
    JSON_ARRAY('care_schedule_occurrences', 'species_care_action_id', 'species_care_actions', 'id', 'NO ACTION'),
    JSON_ARRAY('care_schedule_revisions', 'care_profile_id', 'species_care_profiles', 'id', 'NO ACTION'),
    JSON_ARRAY('care_schedule_revisions', 'care_schedule_id', 'care_schedules', 'id', 'NO ACTION'),
    JSON_ARRAY('care_schedule_revisions', 'default_schedule_id', 'species_default_schedules', 'id', 'NO ACTION'),
    JSON_ARRAY('care_schedule_revisions', 'species_care_action_id', 'species_care_actions', 'id', 'NO ACTION')
  ), '$[*]' COLUMNS (
    table_name VARCHAR(64) PATH '$[0]', column_name VARCHAR(64) PATH '$[1]', parent_table VARCHAR(64) PATH '$[2]',
    parent_column VARCHAR(64) PATH '$[3]', delete_rule VARCHAR(12) PATH '$[4]'
  )) required
WHERE NOT EXISTS (
  SELECT 1 FROM information_schema.KEY_COLUMN_USAGE actual
  JOIN information_schema.REFERENTIAL_CONSTRAINTS rules
    ON rules.CONSTRAINT_SCHEMA = actual.CONSTRAINT_SCHEMA AND rules.CONSTRAINT_NAME = actual.CONSTRAINT_NAME
  WHERE actual.TABLE_SCHEMA = DATABASE() AND actual.REFERENCED_TABLE_SCHEMA = DATABASE()
    AND actual.TABLE_NAME = required.table_name AND actual.COLUMN_NAME = required.column_name
    AND actual.REFERENCED_TABLE_NAME = required.parent_table AND actual.REFERENCED_COLUMN_NAME = required.parent_column
    AND rules.DELETE_RULE = required.delete_rule
)
ORDER BY required.table_name, required.column_name;

-- Installation baseline counts. A larger count can be legitimate after CMS setup.
SELECT 'roles' AS item, 3 AS minimum_expected, COUNT(*) AS actual FROM roles WHERE code IN ('admin', 'member', 'educator')
UNION ALL SELECT 'active categories', 6, COUNT(*) FROM cultivation_categories WHERE is_active = 1
UNION ALL SELECT 'published species', 11, COUNT(*) FROM species WHERE status = 'published'
UNION ALL SELECT 'active care actions', 8, COUNT(*) FROM care_actions WHERE is_active = 1
UNION ALL SELECT 'active species action links', 33, COUNT(*) FROM species_care_actions WHERE is_active = 1
UNION ALL SELECT 'initial species media links', 12, COUNT(*) FROM species_media
UNION ALL SELECT 'initial settings', 3, COUNT(*) FROM app_settings WHERE setting_key IN ('app_name', 'welcome_message', 'default_timezone');

WITH RECURSIVE active_categories AS (
  SELECT id FROM cultivation_categories WHERE is_active = 1 AND parent_id IS NULL
  UNION ALL
  SELECT child.id FROM cultivation_categories child JOIN active_categories parent ON parent.id = child.parent_id
  WHERE child.is_active = 1
)
SELECT initial.slug, CASE
    WHEN s.id IS NULL THEN 'MISSING_SPECIES'
    WHEN s.status <> 'published' THEN 'NOT_PUBLISHED'
    WHEN ac.id IS NULL THEN 'CATEGORY_NOT_ACTIVE'
    WHEN actions.active_count <> 3 THEN 'CHECK_CARE_ACTIONS'
    WHEN normal_media.id IS NULL THEN 'MISSING_PUBLIC_NORMAL_MEDIA'
    ELSE 'PUBLISHED'
  END AS catalog_state,
  IF(profile.id IS NULL, 'REVIEW_AND_PUBLISH_IN_CMS', 'PUBLISHED') AS care_profile_state
FROM JSON_TABLE(JSON_ARRAY('sorgum', 'kangkung', 'sawi', 'selada', 'melon', 'semangka', 'cabai', 'lele', 'nila', 'mas', 'petelur'),
  '$[*]' COLUMNS (entry FOR ORDINALITY, slug VARCHAR(120) PATH '$')) initial
LEFT JOIN species s ON s.slug = CONVERT(initial.slug USING utf8mb4) COLLATE utf8mb4_unicode_ci
LEFT JOIN active_categories ac ON ac.id = s.category_id
LEFT JOIN species_care_profiles profile ON profile.published_species_id = s.id
LEFT JOIN LATERAL (
  SELECT COUNT(*) AS active_count FROM species_care_actions mapping JOIN care_actions action ON action.id = mapping.care_action_id
  WHERE mapping.species_id = s.id AND mapping.is_active = 1 AND action.is_active = 1 AND mapping.slot_key IN ('action1', 'action2', 'action3')
) actions ON TRUE
LEFT JOIN LATERAL (
  SELECT asset.id FROM species_media mapping JOIN media_assets asset ON asset.id = mapping.media_asset_id
  WHERE mapping.species_id = s.id AND mapping.state_key = 'normal' AND asset.visibility = 'public'
  ORDER BY mapping.sort_order, mapping.id LIMIT 1
) normal_media ON TRUE
ORDER BY initial.entry;

-- These counts are zero on a fresh install. Data can appear during authorized use.
SELECT 'member and administrator accounts' AS record_type, COUNT(*) AS total FROM users
UNION ALL SELECT 'member pets', COUNT(*) FROM user_cultivations
UNION ALL SELECT 'care schedules', COUNT(*) FROM care_schedules
UNION ALL SELECT 'care logs', COUNT(*) FROM care_logs
UNION ALL SELECT 'chat messages', COUNT(*) FROM chat_messages
UNION ALL SELECT 'notifications', COUNT(*) FROM member_notifications
UNION ALL SELECT 'push subscriptions', COUNT(*) FROM member_push_subscriptions
UNION ALL SELECT 'legacy 10e tables (zero for fresh install)', COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND LEFT(TABLE_NAME, 11) = 'legacy_10e_';
