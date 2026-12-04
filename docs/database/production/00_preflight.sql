-- Read-only. Select the intended database before running the checks.
WITH target AS (
  SELECT DATABASE() AS schema_name,
    (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()) AS tables_and_views,
    (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA = DATABASE()) AS routines,
    (SELECT COUNT(*) FROM information_schema.EVENTS WHERE EVENT_SCHEMA = DATABASE()) AS events,
    (SELECT COUNT(*) FROM information_schema.ENGINES WHERE ENGINE = 'InnoDB' AND SUPPORT IN ('YES', 'DEFAULT')) AS innodb_available,
    SUBSTRING_INDEX(VERSION(), '-', 1) AS release_number
)
SELECT schema_name, VERSION() AS mysql_version,
  @@character_set_database AS database_charset, @@collation_database AS database_collation,
  @@session.time_zone AS session_time_zone, TIMESTAMPDIFF(MINUTE, UTC_TIMESTAMP(), CURRENT_TIMESTAMP()) AS timezone_offset_minutes,
  @@session.foreign_key_checks AS foreign_key_checks,
  tables_and_views, routines, events, innodb_available,
  CASE
    WHEN schema_name IS NULL THEN 'SELECT_DATABASE'
    WHEN tables_and_views + routines + events > 0 THEN 'TARGET_NOT_EMPTY'
    WHEN @@character_set_database <> 'utf8mb4' THEN 'NEEDS_UTF8MB4'
    WHEN VERSION() LIKE '%MariaDB%' OR NOT (
      release_number REGEXP '^8[.][1-9][0-9]*[.]' OR release_number REGEXP '^8[.]0[.](1[6-9]|[2-9][0-9]|[0-9]{3,})$'
    ) THEN 'CHECK_MYSQL_VERSION'
    WHEN innodb_available = 0 OR @@session.foreign_key_checks <> 1 THEN 'CHECK_INNODB_AND_FOREIGN_KEYS'
    ELSE 'READY_FOR_FRESH_INSTALL'
  END AS result
FROM target;

SELECT TABLE_NAME, TABLE_TYPE, ENGINE, TABLE_COLLATION
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
ORDER BY TABLE_NAME;
