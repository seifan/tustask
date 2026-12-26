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
