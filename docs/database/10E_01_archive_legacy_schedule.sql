-- Phase 10E, MySQL 8.0.30, manual phpMyAdmin execution only.
-- Back up the database and stop all backend and push worker writes first.
USE `dewi_sri`;

DROP PROCEDURE IF EXISTS dewi_sri_10e_archive_empty_schedule;
DELIMITER $$
CREATE PROCEDURE dewi_sri_10e_archive_empty_schedule()
BEGIN
  IF (SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA=DATABASE() AND (
        (TABLE_NAME='cultivation_condition_tracking' AND COLUMN_NAME='tracking_started_at')
        OR (TABLE_NAME='care_schedule_revisions' AND COLUMN_NAME IN ('definition_hash','active_source_key'))
        OR (TABLE_NAME='care_schedule_occurrences' AND COLUMN_NAME IN ('activity_label','grace_deadline_at_utc','status'))
        OR (TABLE_NAME='member_notifications' AND COLUMN_NAME='notification_kind')
        OR (TABLE_NAME='member_push_subscriptions' AND COLUMN_NAME='subscription_ciphertext')
        OR (TABLE_NAME='member_push_deliveries' AND COLUMN_NAME='delivery_status')
      )) <> 9 OR EXISTS (SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND (
        (TABLE_NAME='cultivation_condition_tracking' AND COLUMN_NAME='tracking_started_at_utc')
        OR (TABLE_NAME='care_schedule_revisions' AND COLUMN_NAME='definition_fingerprint')
        OR (TABLE_NAME='care_schedule_occurrences' AND COLUMN_NAME='grace_deadline_utc')
        OR (TABLE_NAME='member_push_subscriptions' AND COLUMN_NAME='credentials')
        OR (TABLE_NAME='member_push_deliveries' AND COLUMN_NAME='state')
      )) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expected legacy 9C/9G and the linked 9D notification table.';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (
      'legacy_10e_cultivation_condition_tracking','legacy_10e_care_schedule_revisions',
      'legacy_10e_care_schedule_occurrences','legacy_10e_member_notifications',
      'legacy_10e_member_push_subscriptions','legacy_10e_member_push_deliveries'
    )) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Archive table already exists. Inspect the previous repair state.';
  END IF;

  IF EXISTS (SELECT 1 FROM cultivation_condition_tracking)
     OR EXISTS (SELECT 1 FROM care_schedule_revisions)
     OR EXISTS (SELECT 1 FROM care_schedule_occurrences)
     OR EXISTS (SELECT 1 FROM member_notifications)
     OR EXISTS (SELECT 1 FROM member_push_subscriptions)
     OR EXISTS (SELECT 1 FROM member_push_deliveries) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Affected tables contain rows. A data-preserving migration is required.';
  END IF;

  IF EXISTS (SELECT 1 FROM information_schema.KEY_COLUMN_USAGE
      WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IN (
        'cultivation_condition_tracking','care_schedule_revisions','care_schedule_occurrences',
        'member_notifications','member_push_subscriptions','member_push_deliveries'
      ) AND (TABLE_SCHEMA<>DATABASE() OR NOT (
        (TABLE_NAME='care_schedule_occurrences' AND REFERENCED_TABLE_NAME='care_schedule_revisions')
        OR (TABLE_NAME='member_notifications' AND REFERENCED_TABLE_NAME='care_schedule_occurrences')
        OR (TABLE_NAME='member_push_deliveries' AND REFERENCED_TABLE_NAME IN ('member_notifications','member_push_subscriptions'))
      ))) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected incoming foreign key. Inspect dependencies before repair.';
  END IF;

  RENAME TABLE member_push_deliveries TO legacy_10e_member_push_deliveries,
    member_push_subscriptions TO legacy_10e_member_push_subscriptions,
    member_notifications TO legacy_10e_member_notifications,
    care_schedule_occurrences TO legacy_10e_care_schedule_occurrences,
    care_schedule_revisions TO legacy_10e_care_schedule_revisions,
    cultivation_condition_tracking TO legacy_10e_cultivation_condition_tracking;
END$$
DELIMITER ;
CALL dewi_sri_10e_archive_empty_schedule();
DROP PROCEDURE dewi_sri_10e_archive_empty_schedule;
