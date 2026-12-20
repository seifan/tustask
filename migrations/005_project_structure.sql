-- Apply after database/v2.sql and migrations 003 and 004.
-- Tested with MariaDB 11.4.5. Back up first. DDL commits implicitly.
ALTER TABLE projects
 ADD COLUMN IF NOT EXISTS start_on DATE NULL,
 ADD COLUMN IF NOT EXISTS schedule_revision BIGINT UNSIGNED NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS project_phases (
 id INT AUTO_INCREMENT PRIMARY KEY,
 project_id INT NOT NULL,
 creator_id INT NOT NULL,
 title VARCHAR(190) NOT NULL,
 description TEXT NULL,
 priority ENUM('normal','important','urgent') NOT NULL DEFAULT 'normal',
 color CHAR(7) NULL,
 sort_order INT NOT NULL DEFAULT 0,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY phase_project_id (project_id,id),
 KEY phase_order (project_id,sort_order,id),
 FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
 FOREIGN KEY (creator_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE project_tasks
 ADD COLUMN IF NOT EXISTS phase_id INT NULL,
 ADD COLUMN IF NOT EXISTS parent_id INT NULL,
 ADD COLUMN IF NOT EXISTS start_on DATE NULL,
 ADD COLUMN IF NOT EXISTS sort_order INT NOT NULL DEFAULT 0,
 ADD COLUMN IF NOT EXISTS progress TINYINT UNSIGNED NULL CHECK (progress <= 100),
 ADD COLUMN IF NOT EXISTS is_milestone TINYINT(1) NOT NULL DEFAULT 0,
 ADD INDEX IF NOT EXISTS task_phase_order (project_id,phase_id,sort_order,id),
 ADD INDEX IF NOT EXISTS task_parent_order (project_id,parent_id,sort_order,id);

-- MariaDB does not accept ADD CONSTRAINT IF NOT EXISTS for foreign keys.
SET @pg_ddl = (SELECT IF(COUNT(*)=0,
 'ALTER TABLE project_tasks ADD CONSTRAINT task_phase_project FOREIGN KEY (project_id,phase_id) REFERENCES project_phases(project_id,id) ON DELETE CASCADE',
 'DO 0') FROM information_schema.REFERENTIAL_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND CONSTRAINT_NAME='task_phase_project');
PREPARE pg_stmt FROM @pg_ddl;
EXECUTE pg_stmt;
DEALLOCATE PREPARE pg_stmt;
SET @pg_ddl = (SELECT IF(COUNT(*)=0,
 'ALTER TABLE project_tasks ADD CONSTRAINT task_parent_project FOREIGN KEY (project_id,parent_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE',
 'DO 0') FROM information_schema.REFERENTIAL_CONSTRAINTS
 WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND CONSTRAINT_NAME='task_parent_project');
PREPARE pg_stmt FROM @pg_ddl;
EXECUTE pg_stmt;
DEALLOCATE PREPARE pg_stmt;

ALTER TABLE task_dependencies
 ADD COLUMN IF NOT EXISTS dependency_type ENUM('FS','SS','FF','SF') NOT NULL DEFAULT 'FS';

CREATE TABLE IF NOT EXISTS phase_assignees (
 phase_id INT NOT NULL,
 user_id INT NOT NULL,
 PRIMARY KEY (phase_id,user_id),
 FOREIGN KEY (phase_id) REFERENCES project_phases(id) ON DELETE CASCADE,
 FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS task_checklist_items (
 id INT AUTO_INCREMENT PRIMARY KEY,
 project_id INT NOT NULL,
 task_id INT NOT NULL,
 title VARCHAR(190) NOT NULL,
 sort_order INT NOT NULL DEFAULT 0,
 is_done TINYINT(1) NOT NULL DEFAULT 0,
 completed_at DATETIME NULL,
 promoted_task_id INT NULL,
 KEY checklist_order (project_id,task_id,sort_order,id),
 FOREIGN KEY (project_id,task_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE,
 FOREIGN KEY (project_id,promoted_task_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS project_phase_conversions (
 project_id INT NOT NULL,
 source_task_id INT NOT NULL,
 phase_id INT NOT NULL,
 converted_by INT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (source_task_id),
 UNIQUE KEY converted_phase (phase_id),
 FOREIGN KEY (project_id,source_task_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE,
 FOREIGN KEY (project_id,phase_id) REFERENCES project_phases(project_id,id) ON DELETE CASCADE,
 FOREIGN KEY (converted_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS task_attachments (
 id INT AUTO_INCREMENT PRIMARY KEY,
 project_id INT NOT NULL,
 task_id INT NOT NULL,
 uploaded_by INT NOT NULL,
 filename VARCHAR(190) NOT NULL,
 content MEDIUMBLOB NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 KEY attachment_task (project_id,task_id,id),
 FOREIGN KEY (project_id,task_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE,
 FOREIGN KEY (uploaded_by) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
