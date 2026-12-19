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

