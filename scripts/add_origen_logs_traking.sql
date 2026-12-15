-- Online migration for channel attribution on LOGS_TRAKING (MySQL 8.4 / BD_Phoenix)
ALTER TABLE `LOGS_TRAKING`
  ADD COLUMN `origen` VARCHAR(20) DEFAULT NULL AFTER `producto`,
  ALGORITHM=INSTANT;

ALTER TABLE `LOGS_TRAKING`
  ADD INDEX `idx_logs_origen_evento` (`origen`, `evento`),
  ALGORITHM=INPLACE,
  LOCK=NONE;
