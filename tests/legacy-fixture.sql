CREATE TABLE users (
 id INT PRIMARY KEY,
 username VARCHAR(32) NOT NULL UNIQUE,
 personal_data JSON NOT NULL
) ENGINE=InnoDB;

INSERT INTO users VALUES
 (1,'owner','[{"id":"legacy-1","title":"Owner personal task","status":"todo"},{"_viratasksMeta":true,"categories":["Legacy"]}]'),
 (2,'member','[{"id":"legacy-2","title":"Member personal task","status":"todo"}]'),
 (3,'viewer','[]'),
 (4,'outsider','[]');
