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
