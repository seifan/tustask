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

