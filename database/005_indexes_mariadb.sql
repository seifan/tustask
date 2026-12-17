
-- MariaDB-specific idempotent indexes. Apply only after the core schema is verified.
CREATE INDEX IF NOT EXISTS idx_tokens_user ON tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_project_member_user ON project_members(user_id,project_id,role);
CREATE INDEX IF NOT EXISTS idx_project_task_status ON project_tasks(project_id,status,due_at);
CREATE INDEX IF NOT EXISTS idx_project_task_due ON project_tasks(project_id,due_at);
CREATE INDEX IF NOT EXISTS idx_invitation_recipient ON invitations(recipient_id,status,expires_at);
CREATE INDEX IF NOT EXISTS idx_invitation_project ON invitations(project_id,status,expires_at);
CREATE INDEX IF NOT EXISTS idx_notification_user_id ON notifications(user_id,id);
CREATE INDEX IF NOT EXISTS idx_team_member_user ON team_members(user_id,active,team_id);
CREATE INDEX IF NOT EXISTS idx_team_recipients_user ON team_project_recipients(user_id,project_id,team_id);

