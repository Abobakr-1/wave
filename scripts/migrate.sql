-- ============================================================
-- WAVE platform migration (idempotent, additive only)
-- Existing tables, columns and rows are preserved.
-- ============================================================
USE employee_monitoring;

DROP PROCEDURE IF EXISTS wave_add_column;
DROP PROCEDURE IF EXISTS wave_add_index;
DROP PROCEDURE IF EXISTS wave_add_unique;
DROP PROCEDURE IF EXISTS wave_add_fk;

DELIMITER $$

CREATE PROCEDURE wave_add_column(
  IN p_table VARCHAR(64), IN p_column VARCHAR(64), IN p_definition TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table AND COLUMN_NAME = p_column
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_column, '` ', p_definition);
    PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;
END$$

CREATE PROCEDURE wave_add_index(
  IN p_table VARCHAR(64), IN p_index VARCHAR(64), IN p_columns TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table AND INDEX_NAME = p_index
  ) THEN
    SET @ddl = CONCAT('CREATE INDEX `', p_index, '` ON `', p_table, '` (', p_columns, ')');
    PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;
END$$

CREATE PROCEDURE wave_add_unique(
  IN p_table VARCHAR(64), IN p_index VARCHAR(64), IN p_columns TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table AND INDEX_NAME = p_index
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD UNIQUE KEY `', p_index, '` (', p_columns, ')');
    PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;
END$$

-- Add a foreign key only when no constraint of that name already exists.
CREATE PROCEDURE wave_add_fk(
  IN p_table VARCHAR(64), IN p_name VARCHAR(64), IN p_definition TEXT)
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.TABLE_CONSTRAINTS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = p_table
      AND CONSTRAINT_NAME = p_name AND CONSTRAINT_TYPE = 'FOREIGN KEY'
  ) THEN
    SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD CONSTRAINT `', p_name, '` ', p_definition);
    PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
  END IF;
END$$

DELIMITER ;

-- 1. Secure web authentication columns on the existing user_account table.
CALL wave_add_column('user_account','full_name',      'VARCHAR(150) NULL AFTER username');
CALL wave_add_column('user_account','email',          'VARCHAR(190) NULL AFTER full_name');
CALL wave_add_column('user_account','is_active',      'TINYINT(1) NOT NULL DEFAULT 1');
CALL wave_add_column('user_account','must_change_pw', 'TINYINT(1) NOT NULL DEFAULT 0');
CALL wave_add_column('user_account','failed_logins',  'INT NOT NULL DEFAULT 0');
CALL wave_add_column('user_account','locked_until',   'DATETIME NULL');
CALL wave_add_column('user_account','last_login_at',  'DATETIME NULL');
CALL wave_add_column('user_account','created_at',     'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
CALL wave_add_column('user_account','updated_at',     'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
CALL wave_add_unique('user_account','uq_user_account_email','email');

-- 2. Additive helper columns on existing tables.
CALL wave_add_column('employee','phone',      'VARCHAR(40) NULL');
CALL wave_add_column('employee','status',     "VARCHAR(20) NOT NULL DEFAULT 'active'");
CALL wave_add_column('employee','hired_on',   'DATE NULL');
CALL wave_add_column('employee','created_at', 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');

CALL wave_add_column('camera','device_uid',   'VARCHAR(80) NULL');
CALL wave_add_column('camera','ip_address',   'VARCHAR(64) NULL');
CALL wave_add_column('camera','firmware',     'VARCHAR(40) NULL');
CALL wave_add_column('camera','last_seen_at', 'DATETIME NULL');
CALL wave_add_column('camera','created_at',   'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP');
CALL wave_add_unique('camera','uq_camera_device_uid','device_uid');

-- Query-path indexes for dashboard date/employee filters.
CALL wave_add_index('activity_event','idx_event_start_time','start_time');
CALL wave_add_index('activity_event','idx_event_emp_start','emp_ID, start_time');
CALL wave_add_index('activity_event','idx_event_cam_start','camera_ID, start_time');

-- 3. Audit trail.
CREATE TABLE IF NOT EXISTS audit_log (
  audit_ID   BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_ID    INT NULL,
  username   VARCHAR(100) NULL,
  action     VARCHAR(60) NOT NULL,
  entity     VARCHAR(40) NULL,
  entity_id  VARCHAR(40) NULL,
  detail     VARCHAR(500) NULL,
  ip_address VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_audit_created (created_at),
  KEY idx_audit_user (user_ID),
  CONSTRAINT fk_audit_user FOREIGN KEY (user_ID)
    REFERENCES user_account (user_ID) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 4. Device telemetry snapshots.
CREATE TABLE IF NOT EXISTS device_telemetry (
  telemetry_ID    BIGINT AUTO_INCREMENT PRIMARY KEY,
  camera_ID       INT NOT NULL,
  reported_at     DATETIME NOT NULL,
  present         TINYINT(1) NULL,
  distance_cm     DECIMAL(6,1) NULL,
  pir             TINYINT(1) NULL,
  session_seconds INT NULL,
  payload         JSON NULL,
  created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_telemetry_camera_time (camera_ID, reported_at),
  CONSTRAINT fk_telemetry_camera FOREIGN KEY (camera_ID)
    REFERENCES camera (camera_ID) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Organisation settings.
CREATE TABLE IF NOT EXISTS app_setting (
  setting_key   VARCHAR(80) PRIMARY KEY,
  setting_value VARCHAR(500) NULL,
  updated_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
                ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO app_setting (setting_key, setting_value)
VALUES
  ('org_name', 'WAVE'),
  ('org_timezone', 'Africa/Cairo'),
  ('retention_days', '365'),
  ('privacy_show_identity', 'true'),
  ('privacy_frame_capture', 'false')
ON DUPLICATE KEY UPDATE setting_key = setting_key;

-- 6. Role-based access control: individual employee and manager accounts.
--    Additive and idempotent. No existing row, column or constraint is removed.
--
--    a) Rename the placeholder "viewer" role to "employee". The role key is
--       stored in user_account.role, so the data must move with the code.
UPDATE user_account SET role = 'employee' WHERE role = 'viewer';

--    b) A manager is linked to exactly one department. The column lives on the
--       existing user_account table (no parallel "manager" table), so the same
--       employee record and the same login are reused rather than duplicated.
CALL wave_add_column('user_account','dep_ID','INT NULL AFTER emp_ID');
--       At most one manager per department; NULLs are unconstrained, so other
--       accounts added later never collide on this index.
CALL wave_add_unique('user_account','uq_user_account_dep','dep_ID');
--       Deleting a department unlinks its manager instead of cascading.
CALL wave_add_fk(
  'user_account','fk_user_account_department',
  'FOREIGN KEY (`dep_ID`) REFERENCES `department` (`dep_ID`) ON DELETE SET NULL ON UPDATE CASCADE');

DROP PROCEDURE IF EXISTS wave_add_column;
DROP PROCEDURE IF EXISTS wave_add_index;
DROP PROCEDURE IF EXISTS wave_add_unique;
DROP PROCEDURE IF EXISTS wave_add_fk;
