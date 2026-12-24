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
