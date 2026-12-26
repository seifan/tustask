-- ViraTask upgrade for an existing V1 database with users, tokens, userdata.

-- Select the existing database in phpMyAdmin. Export full backup before importing.

-- Prerequisite: users.id is signed INT; userdata includes rev. No DELETE/DROP/TRUNCATE.

-- Do not use database/install.sql from the clean-install package on this existing DB.

SET NAMES utf8mb4;


-- 002_features.sql
-- Apply after existing V1 users table exists. Back up database first.
CREATE TABLE IF NOT EXISTS reminder_subscriptions (
 endpoint_hash CHAR(64) PRIMARY KEY, user_id INT NOT NULL, session_hash CHAR(64) NOT NULL,
 endpoint VARCHAR(2048) NOT NULL, KEY(user_id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS reminder_jobs (
 user_id INT NOT NULL, task_key CHAR(64) NOT NULL, due_at DATETIME NOT NULL,
 PRIMARY KEY(user_id,task_key,due_at), KEY(due_at)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS reminder_deliveries (
 user_id INT NOT NULL, task_key CHAR(64) NOT NULL, due_at DATETIME NOT NULL,
 endpoint_hash CHAR(64) NOT NULL, retry_at DATETIME NULL,
 PRIMARY KEY(user_id,task_key,due_at,endpoint_hash),
 FOREIGN KEY(user_id,task_key,due_at) REFERENCES reminder_jobs(user_id,task_key,due_at) ON DELETE CASCADE,
 FOREIGN KEY(endpoint_hash) REFERENCES reminder_subscriptions(endpoint_hash) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS support_messages (
 id INT AUTO_INCREMENT PRIMARY KEY, contact VARCHAR(190) NOT NULL, message TEXT NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS support_limits (
 sender_hash CHAR(64) NOT NULL, bucket INT NOT NULL, attempts TINYINT NOT NULL,
 PRIMARY KEY(sender_hash,bucket), KEY(bucket)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS support_reset_log (
 id INT AUTO_INCREMENT PRIMARY KEY, admin_id INT NOT NULL, user_id INT NOT NULL,
 created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS user_profiles (
 user_id INT PRIMARY KEY, username VARCHAR(64) NOT NULL UNIQUE,
 FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS projects (
 id INT AUTO_INCREMENT PRIMARY KEY, owner_id INT NOT NULL, title VARCHAR(190) NOT NULL, description TEXT, due_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (owner_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS project_members (
 project_id INT NOT NULL, user_id INT NOT NULL, role ENUM('admin','member','viewer') NOT NULL DEFAULT 'member',
 PRIMARY KEY(project_id,user_id), FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS workspace_kinds (
 project_id INT PRIMARY KEY, kind ENUM('team','workflow') NOT NULL,
 FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS project_tasks (
 id INT AUTO_INCREMENT PRIMARY KEY, project_id INT NOT NULL, creator_id INT NOT NULL, title VARCHAR(190) NOT NULL, description TEXT, status ENUM('todo','doing','done') DEFAULT 'todo', priority ENUM('normal','important','urgent') DEFAULT 'normal', due_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY(project_id,id), FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY(creator_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS task_assignees (
 task_id INT NOT NULL, user_id INT NOT NULL, PRIMARY KEY(task_id,user_id), KEY(user_id), FOREIGN KEY(task_id) REFERENCES project_tasks(id) ON DELETE CASCADE, FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS task_completions (
 task_id INT PRIMARY KEY, completed_at DATETIME NOT NULL,
 FOREIGN KEY(task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS task_dependencies (
 project_id INT NOT NULL, task_id INT NOT NULL, prerequisite_id INT NOT NULL, PRIMARY KEY(task_id,prerequisite_id),
 FOREIGN KEY(project_id,task_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE,
 FOREIGN KEY(project_id,prerequisite_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS invitations (
 id INT AUTO_INCREMENT PRIMARY KEY, project_id INT NOT NULL, inviter_id INT NOT NULL, recipient_id INT NULL, token_hash CHAR(64) UNIQUE, role ENUM('admin','member','viewer') DEFAULT 'member', status ENUM('pending','accepted','rejected','revoked') DEFAULT 'pending', expires_at DATETIME NOT NULL,
 FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY(inviter_id) REFERENCES users(id), FOREIGN KEY(recipient_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS notifications (
 id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, kind VARCHAR(40) NOT NULL, payload TEXT NOT NULL, read_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 KEY(user_id,read_at), FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS activity_logs (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, project_id INT NOT NULL, actor_id INT NOT NULL, event VARCHAR(64) NOT NULL, payload TEXT, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE, FOREIGN KEY(actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- API must enforce authorization, prevent dependency cycles, and consume invitations atomically.
CREATE TABLE IF NOT EXISTS project_options (
 project_id INT PRIMARY KEY, category VARCHAR(100) NOT NULL DEFAULT '',
 priority ENUM('normal','important','urgent') NOT NULL DEFAULT 'normal',
 FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS project_task_categories (
 task_id INT PRIMARY KEY, category VARCHAR(100) NOT NULL,
 FOREIGN KEY(task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS project_invitation_tasks (
 invitation_id INT NOT NULL, task_id INT NOT NULL, PRIMARY KEY(invitation_id,task_id),
 FOREIGN KEY(invitation_id) REFERENCES invitations(id) ON DELETE CASCADE,
 FOREIGN KEY(task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS project_attachments (
 project_id INT PRIMARY KEY, filename VARCHAR(190) NOT NULL, content MEDIUMBLOB NOT NULL,
 FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS project_assignment_times (
 task_id INT NOT NULL, user_id INT NOT NULL, accepted_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(task_id,user_id),
 FOREIGN KEY(task_id,user_id) REFERENCES task_assignees(task_id,user_id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS project_stage_comments (
 id INT AUTO_INCREMENT PRIMARY KEY, task_id INT NOT NULL, user_id INT NOT NULL,
 body VARCHAR(2000) NOT NULL, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY(task_id,id), FOREIGN KEY(task_id) REFERENCES project_tasks(id) ON DELETE CASCADE,
 FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;




-- 003_team_management.sql
-- Apply after 002_projects.sql. Existing project and team memberships are retained.
CREATE TABLE IF NOT EXISTS team_settings (
 team_id INT PRIMARY KEY, manager_id INT NOT NULL, color VARCHAR(16) NOT NULL DEFAULT '#5477c4',
 icon VARCHAR(32) NOT NULL DEFAULT 'people', archived TINYINT NOT NULL DEFAULT 0,
 FOREIGN KEY(team_id) REFERENCES projects(id) ON DELETE CASCADE,
 FOREIGN KEY(manager_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS team_roles (
 team_id INT NOT NULL, role_name VARCHAR(64) NOT NULL, permissions INT UNSIGNED NOT NULL DEFAULT 0,
 PRIMARY KEY(team_id,role_name), FOREIGN KEY(team_id) REFERENCES team_settings(team_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS team_members (
 team_id INT NOT NULL, user_id INT NOT NULL, role_name VARCHAR(64) NOT NULL,
 active TINYINT NOT NULL DEFAULT 1, PRIMARY KEY(team_id,user_id),
 FOREIGN KEY(team_id,role_name) REFERENCES team_roles(team_id,role_name),
 FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS team_projects (
 team_id INT NOT NULL, project_id INT NOT NULL, PRIMARY KEY(team_id,project_id),
 FOREIGN KEY(team_id) REFERENCES team_settings(team_id) ON DELETE CASCADE,
 FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS team_invitation_origins (
 invitation_id INT PRIMARY KEY, team_id INT NOT NULL,
 FOREIGN KEY(invitation_id) REFERENCES invitations(id) ON DELETE CASCADE,
 FOREIGN KEY(team_id) REFERENCES team_settings(team_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS team_project_recipients (
 team_id INT NOT NULL, project_id INT NOT NULL, user_id INT NOT NULL,
 PRIMARY KEY(team_id,project_id,user_id),
 FOREIGN KEY(team_id,user_id) REFERENCES team_members(team_id,user_id) ON DELETE CASCADE,
 FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS team_activity (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, team_id INT NOT NULL, actor_id INT NOT NULL,
 action VARCHAR(64) NOT NULL, entity_id INT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 KEY(team_id,id), FOREIGN KEY(team_id) REFERENCES team_settings(team_id) ON DELETE CASCADE,
 FOREIGN KEY(actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS workspace_roles (
 user_id INT PRIMARY KEY, role_name ENUM('Owner','Admin','User') NOT NULL DEFAULT 'User',
 FOREIGN KEY(user_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS workspace_activity (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, actor_id INT NOT NULL, entity_id INT NOT NULL,
 action VARCHAR(64) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(actor_id) REFERENCES users(id), FOREIGN KEY(entity_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS project_archives (
 project_id INT PRIMARY KEY, actor_id INT NOT NULL, archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE CASCADE,
 FOREIGN KEY(actor_id) REFERENCES users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT IGNORE INTO team_settings(team_id,manager_id)
 SELECT p.id,p.owner_id FROM projects p JOIN workspace_kinds k ON k.project_id=p.id AND k.kind='team';
-- Permission bits follow TEAM_PERMISSIONS in team-api.php.
INSERT IGNORE INTO team_roles(team_id,role_name,permissions)
 SELECT team_id,'Team Manager',2047 FROM team_settings;
INSERT IGNORE INTO team_roles(team_id,role_name,permissions)
 SELECT team_id,'Supervisor',2028 FROM team_settings;
INSERT IGNORE INTO team_roles(team_id,role_name,permissions)
 SELECT team_id,'Member',1920 FROM team_settings;
INSERT IGNORE INTO team_roles(team_id,role_name,permissions)
 SELECT team_id,'Viewer',1024 FROM team_settings;
INSERT IGNORE INTO team_members(team_id,user_id,role_name)
 SELECT m.project_id,m.user_id,CASE WHEN m.user_id=s.manager_id THEN 'Team Manager'
 WHEN m.role='admin' THEN 'Supervisor' WHEN m.role='viewer' THEN 'Viewer' ELSE 'Member' END
 FROM project_members m JOIN team_settings s ON s.team_id=m.project_id;
UPDATE project_members m JOIN team_settings s ON s.team_id=m.project_id
 SET m.role=CASE WHEN m.user_id=s.manager_id THEN 'admin' WHEN m.role='viewer' THEN 'viewer' ELSE 'member' END;




-- 004_focus_sessions.sql
CREATE TABLE IF NOT EXISTS focus_sessions (
 user_id INT NOT NULL,
 session_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 phase ENUM('focus','short','long') NOT NULL,
 started_at BIGINT UNSIGNED NOT NULL,
 ended_at BIGINT UNSIGNED NOT NULL,
 duration_seconds INT UNSIGNED NOT NULL,
 context_kind ENUM('free','personal','project') NOT NULL DEFAULT 'free',
 personal_task_id VARCHAR(190) CHARACTER SET ascii COLLATE ascii_bin NULL,
 project_id INT NULL,
 task_id INT NULL,
 PRIMARY KEY(user_id,session_id),
 KEY focus_recent(user_id,ended_at),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(project_id) REFERENCES projects(id) ON DELETE SET NULL,
 FOREIGN KEY(task_id) REFERENCES project_tasks(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;




-- Additional indexes for existing and new tables, safe on repeat execution.
-- Check each named index in INFORMATION_SCHEMA before issuing prepared DDL.

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='tokens' AND INDEX_NAME='idx_tokens_user'), 'SELECT 1', 'CREATE INDEX idx_tokens_user ON tokens(user_id)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_members' AND INDEX_NAME='idx_project_member_user'), 'SELECT 1', 'CREATE INDEX idx_project_member_user ON project_members(user_id,project_id,role)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND INDEX_NAME='idx_project_task_status'), 'SELECT 1', 'CREATE INDEX idx_project_task_status ON project_tasks(project_id,status,due_at)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='project_tasks' AND INDEX_NAME='idx_project_task_due'), 'SELECT 1', 'CREATE INDEX idx_project_task_due ON project_tasks(project_id,due_at)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='invitations' AND INDEX_NAME='idx_invitation_recipient'), 'SELECT 1', 'CREATE INDEX idx_invitation_recipient ON invitations(recipient_id,status,expires_at)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='invitations' AND INDEX_NAME='idx_invitation_project'), 'SELECT 1', 'CREATE INDEX idx_invitation_project ON invitations(project_id,status,expires_at)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='notifications' AND INDEX_NAME='idx_notification_user_id'), 'SELECT 1', 'CREATE INDEX idx_notification_user_id ON notifications(user_id,id)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='team_members' AND INDEX_NAME='idx_team_member_user'), 'SELECT 1', 'CREATE INDEX idx_team_member_user ON team_members(user_id,active,team_id)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='team_project_recipients' AND INDEX_NAME='idx_team_recipients_user'), 'SELECT 1', 'CREATE INDEX idx_team_recipients_user ON team_project_recipients(user_id,project_id,team_id)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

-- 006_user_avatars.sql
-- Account-owned avatar, independent of the personal-task document.
CREATE TABLE IF NOT EXISTS user_avatars (
 user_id INT PRIMARY KEY,
 image MEDIUMBLOB NOT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 007_shared_preferences.sql
-- Apply after 006_user_avatars.sql. No canonical status column changes.
CREATE TABLE IF NOT EXISTS user_preferences (
 user_id INT PRIMARY KEY,
 body MEDIUMTEXT NOT NULL,
 revision INT NOT NULL DEFAULT 1,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS project_workflows (
 project_id INT PRIMARY KEY,
 body MEDIUMTEXT NOT NULL,
 FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS project_task_workflow_labels (
 project_id INT NOT NULL,
 task_id INT NOT NULL,
 status_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 PRIMARY KEY (project_id,task_id),
 FOREIGN KEY (project_id,task_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 008_project_structure.sql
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

-- 009_chat.sql
-- Chat rooms are derived from current memberships; no separate membership grants.
CREATE TABLE IF NOT EXISTS chat_messages (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 room_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 sender_id INT NOT NULL,
 body TEXT NOT NULL,
 client_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY chat_dedupe(sender_id,client_id),
 KEY chat_room(room_key,id),
 FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS chat_reads (
 user_id INT NOT NULL,
 room_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 last_id BIGINT NOT NULL DEFAULT 0,
 PRIMARY KEY(user_id,room_key),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 010_chat_features.sql
-- Messenger features: replies, edits, reactions, mentions, pins, receipts and files.
-- Safe to run twice. Apply before deploying the matching code.
SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chat_messages' AND COLUMN_NAME='rev'), 'DO 0', 'ALTER TABLE chat_messages ADD COLUMN reply_to BIGINT NULL, ADD COLUMN forwarded TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN has_link TINYINT(1) NOT NULL DEFAULT 0, ADD COLUMN edited_at DATETIME NULL, ADD COLUMN deleted_at DATETIME NULL, ADD COLUMN pinned_at DATETIME NULL, ADD COLUMN pinned_by INT NULL, ADD COLUMN rev BIGINT NOT NULL DEFAULT 0, ADD KEY chat_changes(room_key,rev), ADD KEY chat_pins(room_key,pinned_at)');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

SET @vira_ddl = IF(EXISTS(SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chat_reads' AND COLUMN_NAME='muted'), 'DO 0', 'ALTER TABLE chat_reads ADD COLUMN delivered_id BIGINT NOT NULL DEFAULT 0, ADD COLUMN muted TINYINT(1) NOT NULL DEFAULT 0');
PREPARE vira_stmt FROM @vira_ddl;
EXECUTE vira_stmt;
DEALLOCATE PREPARE vira_stmt;

UPDATE chat_messages SET has_link=1 WHERE has_link=0 AND (body LIKE '%http://%' OR body LIKE '%https://%');

-- One change counter per room. Every write locks the row, so revisions commit in order.
CREATE TABLE IF NOT EXISTS chat_rooms (
 room_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 rev BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB;
-- File bytes are stored once and shared by every message that links to them.
CREATE TABLE IF NOT EXISTS chat_files (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 owner_id INT NULL,
 upload_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 filename VARCHAR(190) NOT NULL,
 mime VARCHAR(100) NOT NULL DEFAULT 'application/octet-stream',
 kind ENUM('image','file') NOT NULL DEFAULT 'file',
 size INT UNSIGNED NOT NULL,
 width INT UNSIGNED NULL,
 height INT UNSIGNED NULL,
 thumb MEDIUMBLOB NULL,
 ready TINYINT(1) NOT NULL DEFAULT 0,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY chat_upload(owner_id,upload_key),
 KEY chat_file_age(created_at),
 FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS chat_file_chunks (
 file_id BIGINT NOT NULL,
 seq SMALLINT UNSIGNED NOT NULL,
 data MEDIUMBLOB NOT NULL,
 PRIMARY KEY(file_id,seq),
 FOREIGN KEY(file_id) REFERENCES chat_files(id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS chat_message_files (
 message_id BIGINT NOT NULL,
 file_id BIGINT NOT NULL,
 position TINYINT UNSIGNED NOT NULL DEFAULT 0,
 PRIMARY KEY(message_id,file_id),
 KEY chat_file_links(file_id),
 FOREIGN KEY(message_id) REFERENCES chat_messages(id) ON DELETE CASCADE,
 FOREIGN KEY(file_id) REFERENCES chat_files(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS chat_reactions (
 message_id BIGINT NOT NULL,
 user_id INT NOT NULL,
 emoji VARCHAR(16) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
 PRIMARY KEY(message_id,user_id,emoji),
 FOREIGN KEY(message_id) REFERENCES chat_messages(id) ON DELETE CASCADE,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS chat_mentions (
 message_id BIGINT NOT NULL,
 user_id INT NOT NULL,
 PRIMARY KEY(message_id,user_id),
 KEY chat_mentioned(user_id,message_id),
 FOREIGN KEY(message_id) REFERENCES chat_messages(id) ON DELETE CASCADE,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
-- until_at is a Unix time, so expiry does not depend on the server time zone.
CREATE TABLE IF NOT EXISTS chat_typing (
 room_key VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 user_id INT NOT NULL,
 until_at INT UNSIGNED NOT NULL,
 PRIMARY KEY(room_key,user_id),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Read-only verification after import.
SELECT COUNT(*) AS viratask_table_count FROM information_schema.TABLES
WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE';
-- To verify an owner account, check the users table using your actual username in a private admin session.

CREATE TABLE IF NOT EXISTS project_approval_workflows (
    project_id INT PRIMARY KEY,
    configuration JSON NOT NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS project_task_reviews (
    id INT AUTO_INCREMENT PRIMARY KEY,
    task_id INT NOT NULL,
    requester_id INT NOT NULL,
    reviewer_id INT NOT NULL,
    routes JSON NOT NULL,
    submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    decision ENUM('approved','rejected') DEFAULT NULL,
    reason VARCHAR(2000) DEFAULT NULL,
    decided_at DATETIME DEFAULT NULL,
    consumed_at DATETIME DEFAULT NULL,
    KEY task_history (task_id,id),
    KEY reviewer_queue (reviewer_id,decision),
    FOREIGN KEY (task_id) REFERENCES project_tasks(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
