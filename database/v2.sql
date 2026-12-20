-- Apply after existing V1 users table exists. Back up database first.
-- Then apply migrations/003_team_management.sql, 004_focus_sessions.sql
-- and 005_project_structure.sql in order.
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
