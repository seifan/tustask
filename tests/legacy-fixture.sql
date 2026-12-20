CREATE TABLE users (
 id INT AUTO_INCREMENT PRIMARY KEY, email VARCHAR(190) NOT NULL UNIQUE,
 pass VARCHAR(255) NOT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE tokens (
 hash CHAR(64) PRIMARY KEY, user_id INT NOT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE userdata (
 user_id INT PRIMARY KEY, body MEDIUMTEXT NOT NULL, rev INT NOT NULL DEFAULT 0,
 updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Hash of the public, synthetic fixture password.
SET @fixture_pass = '$2y$12$Nk6sZrY8pTaFoQYLat8.KuxL6PqN.22U3O1TxzVYp5.TnljMPEKQm';
INSERT INTO users (id,email,pass) VALUES
 (1,'owner',@fixture_pass),(2,'member',@fixture_pass),(3,'viewer',@fixture_pass),(4,'outsider',@fixture_pass);
INSERT INTO tokens (hash,user_id) VALUES (SHA2(REPEAT('a',64),256),1);
INSERT INTO userdata (user_id,body,rev) VALUES
 (1,'[{"id":"legacy-1","title":"Owner personal task","status":"todo"},{"_viratasksMeta":true,"categories":["Legacy"]}]',4),
 (2,'[{"id":"legacy-2","title":"Member personal task","status":"todo"}]',2);
