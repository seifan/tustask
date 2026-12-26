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
