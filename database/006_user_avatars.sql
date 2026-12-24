-- Account-owned avatar, independent of the personal-task document.
CREATE TABLE IF NOT EXISTS user_avatars (
 user_id INT PRIMARY KEY,
 image MEDIUMBLOB NOT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
