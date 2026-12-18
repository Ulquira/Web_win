-- Online migration for customer document, service order code, and session ID on LOGS_TRAKING (MySQL 8.4 / BD_Phoenix)
ALTER TABLE `LOGS_TRAKING`
  ADD COLUMN `documento` VARCHAR(30) DEFAULT NULL AFTER `codisegui`,
  ADD COLUMN `codigo_pedido` VARCHAR(100) DEFAULT NULL AFTER `documento`,
  ADD COLUMN `id_sesion` VARCHAR(120) DEFAULT NULL AFTER `modelo`,
  ALGORITHM=INSTANT;

ALTER TABLE `LOGS_TRAKING`
  ADD INDEX `idx_logs_documento` (`documento`),
  ADD INDEX `idx_logs_codigo_pedido` (`codigo_pedido`),
  ADD INDEX `idx_logs_id_sesion` (`id_sesion`),
  ALGORITHM=INPLACE,
  LOCK=NONE;
