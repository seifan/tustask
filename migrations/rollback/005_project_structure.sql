-- Run only with the previous application version and a verified backup.
-- Refuse rollback if any new hierarchy or scheduling data would be lost.
DROP PROCEDURE IF EXISTS rollback_project_structure_005;
DELIMITER //
CREATE PROCEDURE rollback_project_structure_005()
BEGIN
 IF EXISTS (SELECT 1 FROM project_phases)
  OR EXISTS (SELECT 1 FROM task_checklist_items)
  OR EXISTS (SELECT 1 FROM task_attachments)
  OR EXISTS (SELECT 1 FROM project_phase_conversions)
  OR EXISTS (SELECT 1 FROM projects WHERE start_on IS NOT NULL)
  OR EXISTS (SELECT 1 FROM project_tasks WHERE phase_id IS NOT NULL OR parent_id IS NOT NULL
     OR start_on IS NOT NULL OR progress IS NOT NULL OR is_milestone<>0 OR sort_order<>0)
  OR EXISTS (SELECT 1 FROM task_dependencies WHERE dependency_type<>'FS')
 THEN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='New project structure data exists; preserve it before rollback';
 END IF;
END//
DELIMITER ;
CALL rollback_project_structure_005();
DROP PROCEDURE rollback_project_structure_005;

DROP TABLE task_attachments;
DROP TABLE task_checklist_items;
DROP TABLE project_phase_conversions;
DROP TABLE phase_assignees;
ALTER TABLE project_tasks
 DROP FOREIGN KEY task_phase_project,
 DROP FOREIGN KEY task_parent_project,
 DROP INDEX task_phase_order,
 DROP INDEX task_parent_order,
 DROP COLUMN phase_id,
 DROP COLUMN parent_id,
 DROP COLUMN start_on,
 DROP COLUMN sort_order,
 DROP COLUMN progress,
 DROP COLUMN is_milestone;
DROP TABLE project_phases;
ALTER TABLE task_dependencies DROP COLUMN dependency_type;
ALTER TABLE projects DROP COLUMN start_on, DROP COLUMN schedule_revision;
