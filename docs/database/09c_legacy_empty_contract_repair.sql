-- Manual compatibility procedure for the inspected legacy layout only.
-- If Phase 9G tables exist, see 10e-schedule-repair.md for the six-table procedure.
-- Stop application writes, back up the database and verify the four tables are empty.
-- Run this entire file without a continue-on-error flag. Then run canonical 09C and 09D DDL.
USE `dewi_sri`;
DELIMITER $$
CREATE PROCEDURE dewi_sri_09c_archive_empty_legacy()
BEGIN
  IF (SELECT COUNT(*) FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA=DATABASE() AND (
        (TABLE_NAME='cultivation_condition_tracking' AND COLUMN_NAME='tracking_started_at')
        OR (TABLE_NAME='care_schedule_revisions' AND COLUMN_NAME='active_source_key')
        OR (TABLE_NAME='care_schedule_occurrences' AND COLUMN_NAME='activity_label')
        OR (TABLE_NAME='member_notifications' AND COLUMN_NAME='notification_kind')
      )) <> 4 THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Expected legacy 09C tables and 09D notification table.';
  END IF;
  IF EXISTS (SELECT 1 FROM cultivation_condition_tracking)
     OR EXISTS (SELECT 1 FROM care_schedule_revisions)
     OR EXISTS (SELECT 1 FROM care_schedule_occurrences)
     OR EXISTS (SELECT 1 FROM member_notifications) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='These tables contain records. Design a data migration before proceeding.';
  END IF;
  IF EXISTS (SELECT 1 FROM information_schema.KEY_COLUMN_USAGE
    WHERE REFERENCED_TABLE_SCHEMA=DATABASE()
      AND REFERENCED_TABLE_NAME IN ('cultivation_condition_tracking','care_schedule_revisions','care_schedule_occurrences','member_notifications')
      AND (TABLE_SCHEMA<>DATABASE() OR TABLE_NAME NOT IN (
        'cultivation_condition_tracking','care_schedule_revisions','care_schedule_occurrences','member_notifications'
      ))) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Unexpected dependent foreign keys. Review before proceeding.';
  END IF;
  RENAME TABLE member_notifications TO legacy_09d_member_notifications,
    care_schedule_occurrences TO legacy_09c_care_schedule_occurrences,
    care_schedule_revisions TO legacy_09c_care_schedule_revisions,
    cultivation_condition_tracking TO legacy_09c_cultivation_condition_tracking;
END$$
DELIMITER ;
CALL dewi_sri_09c_archive_empty_legacy();
DROP PROCEDURE dewi_sri_09c_archive_empty_legacy;
