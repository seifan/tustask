-- CLEAN INSTALL. Select a NEW empty MariaDB database.
-- Do not import into an existing installation without a backup and schema comparison.
-- New database only, or an exact compatible base schema. No existing records are removed.
SET NAMES utf8mb4;
CREATE TABLE IF NOT EXISTS users(id INT AUTO_INCREMENT PRIMARY KEY, email VARCHAR(190) NOT NULL UNIQUE, pass VARCHAR(255) NOT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS tokens(hash CHAR(64) PRIMARY KEY, user_id INT NOT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP, KEY idx_tokens_user(user_id), FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS userdata(user_id INT PRIMARY KEY, body MEDIUMTEXT NOT NULL, rev INT NOT NULL DEFAULT 0, updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;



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




-- MariaDB-specific idempotent indexes. Apply only after the core schema is verified.
CREATE INDEX IF NOT EXISTS idx_tokens_user ON tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_project_member_user ON project_members(user_id,project_id,role);
CREATE INDEX IF NOT EXISTS idx_project_task_status ON project_tasks(project_id,status,due_at);
CREATE INDEX IF NOT EXISTS idx_project_task_due ON project_tasks(project_id,due_at);
CREATE INDEX IF NOT EXISTS idx_invitation_recipient ON invitations(recipient_id,status,expires_at);
CREATE INDEX IF NOT EXISTS idx_invitation_project ON invitations(project_id,status,expires_at);
CREATE INDEX IF NOT EXISTS idx_notification_user_id ON notifications(user_id,id);
CREATE INDEX IF NOT EXISTS idx_team_member_user ON team_members(user_id,active,team_id);
CREATE INDEX IF NOT EXISTS idx_team_recipients_user ON team_project_recipients(user_id,project_id,team_id);



-- Account-owned avatar, independent of the personal-task document.
CREATE TABLE IF NOT EXISTS user_avatars (
 user_id INT PRIMARY KEY,
 image MEDIUMBLOB NOT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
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
