-- Project phases, subtasks, checklists, scheduling and phase invitations.
-- Apply after 007_shared_preferences.sql. Back up first: DDL commits implicitly.
-- Additive and safe to repeat on MySQL 8 and MariaDB, including databases that
-- already have the project structure migration published on main.

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='projects' AND COLUMN_NAME='start_on'), 'DO 0', 'ALTER TABLE projects ADD COLUMN start_on DATE NULL');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='projects' AND COLUMN_NAME='schedule_revision'), 'DO 0', 'ALTER TABLE projects ADD COLUMN schedule_revision BIGINT UNSIGNED NOT NULL DEFAULT 0');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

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

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND COLUMN_NAME='phase_id'), 'DO 0', 'ALTER TABLE project_tasks ADD COLUMN phase_id INT NULL');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND COLUMN_NAME='parent_id'), 'DO 0', 'ALTER TABLE project_tasks ADD COLUMN parent_id INT NULL');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND COLUMN_NAME='start_on'), 'DO 0', 'ALTER TABLE project_tasks ADD COLUMN start_on DATE NULL');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND COLUMN_NAME='sort_order'), 'DO 0', 'ALTER TABLE project_tasks ADD COLUMN sort_order INT NOT NULL DEFAULT 0');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND COLUMN_NAME='progress'), 'DO 0', 'ALTER TABLE project_tasks ADD COLUMN progress TINYINT UNSIGNED NULL CHECK (progress <= 100)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND COLUMN_NAME='is_milestone'), 'DO 0', 'ALTER TABLE project_tasks ADD COLUMN is_milestone TINYINT(1) NOT NULL DEFAULT 0');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND COLUMN_NAME='auto_assign'), 'DO 0', 'ALTER TABLE project_tasks ADD COLUMN auto_assign TINYINT(1) NOT NULL DEFAULT 0');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND INDEX_NAME='task_phase_order'), 'DO 0', 'CREATE INDEX task_phase_order ON project_tasks(project_id,phase_id,sort_order,id)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND INDEX_NAME='task_parent_order'), 'DO 0', 'CREATE INDEX task_parent_order ON project_tasks(project_id,parent_id,sort_order,id)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND CONSTRAINT_NAME='task_phase_project'), 'DO 0', 'ALTER TABLE project_tasks ADD CONSTRAINT task_phase_project FOREIGN KEY (project_id,phase_id) REFERENCES project_phases(project_id,id) ON DELETE CASCADE');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND CONSTRAINT_NAME='task_parent_project'), 'DO 0', 'ALTER TABLE project_tasks ADD CONSTRAINT task_parent_project FOREIGN KEY (project_id,parent_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='task_dependencies' AND COLUMN_NAME='dependency_type'), 'DO 0', 'ALTER TABLE task_dependencies ADD COLUMN dependency_type ENUM(''FS'',''SS'',''FF'',''SF'') NOT NULL DEFAULT ''FS''');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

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

CREATE TABLE IF NOT EXISTS project_invitation_phases (
 invitation_id INT NOT NULL,
 phase_id INT NOT NULL,
 PRIMARY KEY (invitation_id,phase_id),
 FOREIGN KEY (invitation_id) REFERENCES invitations(id) ON DELETE CASCADE,
 FOREIGN KEY (phase_id) REFERENCES project_phases(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- A row marks a project created through the team form; a null team means owner only.
CREATE TABLE IF NOT EXISTS project_form_teams (
 project_id INT PRIMARY KEY,
 team_id INT NULL,
 FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
 FOREIGN KEY (team_id) REFERENCES projects(id) ON DELETE SET NULL
) ENGINE=InnoDB;
