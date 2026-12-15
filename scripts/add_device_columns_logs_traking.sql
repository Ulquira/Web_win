-- Online migration for mobile device metadata columns on LOGS_TRAKING (MySQL 8.4 / BD_Phoenix)
ALTER TABLE `LOGS_TRAKING`
  ADD COLUMN `id_dispositivo` VARCHAR(120) DEFAULT NULL AFTER `sistema_operativo`,
  ADD COLUMN `modelo` VARCHAR(120) DEFAULT NULL AFTER `id_dispositivo`,
  ALGORITHM=INSTANT;

ALTER TABLE `LOGS_TRAKING`
  ADD INDEX `idx_logs_id_dispositivo` (`id_dispositivo`),
  ALGORITHM=INPLACE,
  LOCK=NONE;
