INSERT INTO tokens(hash,user_id) VALUES (SHA2(REPEAT('b',64),256),2),(SHA2(REPEAT('c',64),256),3),(SHA2(REPEAT('d',64),256),4);
INSERT INTO projects(id,owner_id,title,due_at) VALUES(9000,1,'Legacy project','2027-01-30 23:59:59');
INSERT INTO project_members VALUES(9000,1,'admin'),(9000,2,'member'),(9000,3,'viewer');
INSERT INTO project_tasks(id,project_id,creator_id,title,status,due_at) VALUES
  (9001,9000,1,'Legacy first','todo','2027-01-20 23:59:59'),(9002,9000,1,'Legacy second','todo',NULL);
INSERT INTO task_assignees(task_id,user_id) VALUES(9001,2);
INSERT INTO task_dependencies(project_id,task_id,prerequisite_id) VALUES(9000,9002,9001);
INSERT INTO project_stage_comments(task_id,user_id,body) VALUES(9001,2,'Legacy comment');
INSERT INTO project_attachments(project_id,filename,content) VALUES(9000,'legacy.txt','legacy');
