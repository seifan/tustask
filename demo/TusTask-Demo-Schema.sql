
SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
--

-- --------------------------------------------------------

--
-- Table structure for table `activity_logs`
--

CREATE TABLE `activity_logs` (
  `id` bigint NOT NULL,
  `project_id` int NOT NULL,
  `actor_id` int NOT NULL,
  `event` varchar(64) NOT NULL,
  `payload` text,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `email_identity`
--

CREATE TABLE `email_identity` (
  `user_id` int NOT NULL,
  `email` varchar(190) NOT NULL,
  `verified_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `email_limits`
--

CREATE TABLE `email_limits` (
  `bucket_key` char(64) NOT NULL,
  `hits` int NOT NULL,
  `expires_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `email_requests`
--

CREATE TABLE `email_requests` (
  `hash` char(64) NOT NULL,
  `kind` varchar(12) NOT NULL,
  `email` varchar(190) NOT NULL,
  `user_id` int DEFAULT NULL,
  `expires_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `focus_sessions`
--

CREATE TABLE `focus_sessions` (
  `user_id` int NOT NULL,
  `session_id` varchar(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `phase` enum('focus','short','long') NOT NULL,
  `started_at` bigint UNSIGNED NOT NULL,
  `ended_at` bigint UNSIGNED NOT NULL,
  `duration_seconds` int UNSIGNED NOT NULL,
  `context_kind` enum('free','personal','project') NOT NULL DEFAULT 'free',
  `personal_task_id` varchar(190) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `project_id` int DEFAULT NULL,
  `task_id` int DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `invitations`
--

CREATE TABLE `invitations` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `inviter_id` int NOT NULL,
  `recipient_id` int DEFAULT NULL,
  `token_hash` char(64) DEFAULT NULL,
  `role` enum('admin','member','viewer') DEFAULT 'member',
  `status` enum('pending','accepted','rejected','revoked') DEFAULT 'pending',
  `expires_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `notifications`
--

CREATE TABLE `notifications` (
  `id` int NOT NULL,
  `user_id` int NOT NULL,
  `kind` varchar(40) NOT NULL,
  `payload` text NOT NULL,
  `read_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `phase_assignees`
--

CREATE TABLE `phase_assignees` (
  `phase_id` int NOT NULL,
  `user_id` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `projects`
--

CREATE TABLE `projects` (
  `id` int NOT NULL,
  `owner_id` int NOT NULL,
  `title` varchar(190) NOT NULL,
  `description` text,
  `due_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `start_on` date DEFAULT NULL,
  `schedule_revision` bigint UNSIGNED NOT NULL DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_archives`
--

CREATE TABLE `project_archives` (
  `project_id` int NOT NULL,
  `actor_id` int NOT NULL,
  `archived_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_assignment_times`
--

CREATE TABLE `project_assignment_times` (
  `task_id` int NOT NULL,
  `user_id` int NOT NULL,
  `accepted_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_attachments`
--

CREATE TABLE `project_attachments` (
  `project_id` int NOT NULL,
  `filename` varchar(190) NOT NULL,
  `content` mediumblob NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_form_teams`
--

CREATE TABLE `project_form_teams` (
  `project_id` int NOT NULL,
  `team_id` int DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_invitation_phases`
--

CREATE TABLE `project_invitation_phases` (
  `invitation_id` int NOT NULL,
  `phase_id` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_invitation_tasks`
--

CREATE TABLE `project_invitation_tasks` (
  `invitation_id` int NOT NULL,
  `task_id` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_members`
--

CREATE TABLE `project_members` (
  `project_id` int NOT NULL,
  `user_id` int NOT NULL,
  `role` enum('admin','member','viewer') NOT NULL DEFAULT 'member'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_options`
--

CREATE TABLE `project_options` (
  `project_id` int NOT NULL,
  `category` varchar(100) NOT NULL DEFAULT '',
  `priority` enum('normal','important','urgent') NOT NULL DEFAULT 'normal'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_phases`
--

CREATE TABLE `project_phases` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `creator_id` int NOT NULL,
  `title` varchar(190) NOT NULL,
  `description` text,
  `priority` enum('normal','important','urgent') NOT NULL DEFAULT 'normal',
  `color` char(7) DEFAULT NULL,
  `sort_order` int NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_phase_conversions`
--

CREATE TABLE `project_phase_conversions` (
  `project_id` int NOT NULL,
  `source_task_id` int NOT NULL,
  `phase_id` int NOT NULL,
  `converted_by` int NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_stage_comments`
--

CREATE TABLE `project_stage_comments` (
  `id` int NOT NULL,
  `task_id` int NOT NULL,
  `user_id` int NOT NULL,
  `body` varchar(2000) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `project_tasks`
--

CREATE TABLE `project_tasks` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `creator_id` int NOT NULL,
  `title` varchar(190) NOT NULL,
  `description` text,
  `status` enum('todo','doing','done') DEFAULT 'todo',
  `priority` enum('normal','important','urgent') DEFAULT 'normal',
  `due_at` datetime DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `phase_id` int DEFAULT NULL,
  `parent_id` int DEFAULT NULL,
  `start_on` date DEFAULT NULL,
  `sort_order` int NOT NULL DEFAULT '0',
  `progress` tinyint UNSIGNED DEFAULT NULL,
  `is_milestone` tinyint(1) NOT NULL DEFAULT '0',
  `auto_assign` tinyint(1) NOT NULL DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `project_task_categories`
--

CREATE TABLE `project_task_categories` (
  `task_id` int NOT NULL,
  `category` varchar(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `reminder_deliveries`
--

CREATE TABLE `reminder_deliveries` (
  `user_id` int NOT NULL,
  `task_key` char(64) NOT NULL,
  `due_at` datetime NOT NULL,
  `endpoint_hash` char(64) NOT NULL,
  `retry_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `reminder_jobs`
--

CREATE TABLE `reminder_jobs` (
  `user_id` int NOT NULL,
  `task_key` char(64) NOT NULL,
  `due_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `reminder_subscriptions`
--

CREATE TABLE `reminder_subscriptions` (
  `endpoint_hash` char(64) NOT NULL,
  `user_id` int NOT NULL,
  `session_hash` char(64) NOT NULL,
  `endpoint` varchar(2048) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `support_limits`
--

CREATE TABLE `support_limits` (
  `sender_hash` char(64) NOT NULL,
  `bucket` int NOT NULL,
  `attempts` tinyint NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `support_messages`
--

CREATE TABLE `support_messages` (
  `id` int NOT NULL,
  `contact` varchar(190) NOT NULL,
  `message` text NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `support_reset_log`
--

CREATE TABLE `support_reset_log` (
  `id` int NOT NULL,
  `admin_id` int NOT NULL,
  `user_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `task_assignees`
--

CREATE TABLE `task_assignees` (
  `task_id` int NOT NULL,
  `user_id` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `task_attachments`
--

CREATE TABLE `task_attachments` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `task_id` int NOT NULL,
  `uploaded_by` int NOT NULL,
  `filename` varchar(190) NOT NULL,
  `content` mediumblob NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `task_checklist_items`
--

CREATE TABLE `task_checklist_items` (
  `id` int NOT NULL,
  `project_id` int NOT NULL,
  `task_id` int NOT NULL,
  `title` varchar(190) NOT NULL,
  `sort_order` int NOT NULL DEFAULT '0',
  `is_done` tinyint(1) NOT NULL DEFAULT '0',
  `completed_at` datetime DEFAULT NULL,
  `promoted_task_id` int DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `task_completions`
--

CREATE TABLE `task_completions` (
  `task_id` int NOT NULL,
  `completed_at` datetime NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `task_dependencies`
--

CREATE TABLE `task_dependencies` (
  `project_id` int NOT NULL,
  `task_id` int NOT NULL,
  `prerequisite_id` int NOT NULL,
  `dependency_type` enum('FS','SS','FF','SF') NOT NULL DEFAULT 'FS'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `team_activity`
--

CREATE TABLE `team_activity` (
  `id` bigint NOT NULL,
  `team_id` int NOT NULL,
  `actor_id` int NOT NULL,
  `action` varchar(64) NOT NULL,
  `entity_id` int NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `team_invitation_origins`
--

CREATE TABLE `team_invitation_origins` (
  `invitation_id` int NOT NULL,
  `team_id` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `team_members`
--

CREATE TABLE `team_members` (
  `team_id` int NOT NULL,
  `user_id` int NOT NULL,
  `role_name` varchar(64) NOT NULL,
  `active` tinyint NOT NULL DEFAULT '1'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `team_projects`
--

CREATE TABLE `team_projects` (
  `team_id` int NOT NULL,
  `project_id` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `team_project_recipients`
--

CREATE TABLE `team_project_recipients` (
  `team_id` int NOT NULL,
  `project_id` int NOT NULL,
  `user_id` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `team_roles`
--

CREATE TABLE `team_roles` (
  `team_id` int NOT NULL,
  `role_name` varchar(64) NOT NULL,
  `permissions` int UNSIGNED NOT NULL DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `team_settings`
--

CREATE TABLE `team_settings` (
  `team_id` int NOT NULL,
  `manager_id` int NOT NULL,
  `color` varchar(16) NOT NULL DEFAULT '#5477c4',
  `icon` varchar(32) NOT NULL DEFAULT 'people',
  `archived` tinyint NOT NULL DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `tokens`
--

CREATE TABLE `tokens` (
  `hash` char(64) NOT NULL,
  `user_id` int NOT NULL,
  `created` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `userdata`
--

CREATE TABLE `userdata` (
  `user_id` int NOT NULL,
  `body` mediumtext NOT NULL,
  `rev` int NOT NULL DEFAULT '0',
  `updated` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` int NOT NULL,
  `email` varchar(190) NOT NULL,
  `pass` varchar(255) NOT NULL,
  `created` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `user_profiles`
--

CREATE TABLE `user_profiles` (
  `user_id` int NOT NULL,
  `username` varchar(64) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `workspace_activity`
--

CREATE TABLE `workspace_activity` (
  `id` bigint NOT NULL,
  `actor_id` int NOT NULL,
  `entity_id` int NOT NULL,
  `action` varchar(64) NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `workspace_kinds`
--

CREATE TABLE `workspace_kinds` (
  `project_id` int NOT NULL,
  `kind` enum('team','workflow') NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- --------------------------------------------------------

--
-- Table structure for table `workspace_roles`
--

CREATE TABLE `workspace_roles` (
  `user_id` int NOT NULL,
  `role_name` enum('Owner','Admin','User') NOT NULL DEFAULT 'User'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `activity_logs`
--
ALTER TABLE `activity_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `project_id` (`project_id`),
  ADD KEY `actor_id` (`actor_id`);

--
-- Indexes for table `email_identity`
--
ALTER TABLE `email_identity`
  ADD PRIMARY KEY (`user_id`);

--
-- Indexes for table `email_limits`
--
ALTER TABLE `email_limits`
  ADD PRIMARY KEY (`bucket_key`),
  ADD KEY `expiry` (`expires_at`);

--
-- Indexes for table `email_requests`
--
ALTER TABLE `email_requests`
  ADD PRIMARY KEY (`hash`),
  ADD KEY `email_kind` (`email`,`kind`),
  ADD KEY `user_kind` (`user_id`,`kind`),
  ADD KEY `expiry` (`expires_at`);

--
-- Indexes for table `focus_sessions`
--
ALTER TABLE `focus_sessions`
  ADD PRIMARY KEY (`user_id`,`session_id`),
  ADD KEY `focus_recent` (`user_id`,`ended_at`),
  ADD KEY `project_id` (`project_id`),
  ADD KEY `task_id` (`task_id`);

--
-- Indexes for table `invitations`
--
ALTER TABLE `invitations`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `token_hash` (`token_hash`),
  ADD KEY `inviter_id` (`inviter_id`),
  ADD KEY `idx_invitation_recipient` (`recipient_id`,`status`,`expires_at`),
  ADD KEY `idx_invitation_project` (`project_id`,`status`,`expires_at`);

--
-- Indexes for table `notifications`
--
ALTER TABLE `notifications`
  ADD PRIMARY KEY (`id`),
  ADD KEY `user_id` (`user_id`,`read_at`),
  ADD KEY `idx_notification_user_id` (`user_id`,`id`);

--
-- Indexes for table `phase_assignees`
--
ALTER TABLE `phase_assignees`
  ADD PRIMARY KEY (`phase_id`,`user_id`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `projects`
--
ALTER TABLE `projects`
  ADD PRIMARY KEY (`id`),
  ADD KEY `owner_id` (`owner_id`);

--
-- Indexes for table `project_archives`
--
ALTER TABLE `project_archives`
  ADD PRIMARY KEY (`project_id`),
  ADD KEY `actor_id` (`actor_id`);

--
-- Indexes for table `project_assignment_times`
--
ALTER TABLE `project_assignment_times`
  ADD PRIMARY KEY (`task_id`,`user_id`);

--
-- Indexes for table `project_attachments`
--
ALTER TABLE `project_attachments`
  ADD PRIMARY KEY (`project_id`);

--
-- Indexes for table `project_form_teams`
--
ALTER TABLE `project_form_teams`
  ADD PRIMARY KEY (`project_id`),
  ADD KEY `team_id` (`team_id`);

--
-- Indexes for table `project_invitation_phases`
--
ALTER TABLE `project_invitation_phases`
  ADD PRIMARY KEY (`invitation_id`,`phase_id`),
  ADD KEY `phase_id` (`phase_id`);

--
-- Indexes for table `project_invitation_tasks`
--
ALTER TABLE `project_invitation_tasks`
  ADD PRIMARY KEY (`invitation_id`,`task_id`),
  ADD KEY `task_id` (`task_id`);

--
-- Indexes for table `project_members`
--
ALTER TABLE `project_members`
  ADD PRIMARY KEY (`project_id`,`user_id`),
  ADD KEY `idx_project_member_user` (`user_id`,`project_id`,`role`);

--
-- Indexes for table `project_options`
--
ALTER TABLE `project_options`
  ADD PRIMARY KEY (`project_id`);

--
-- Indexes for table `project_phases`
--
ALTER TABLE `project_phases`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `phase_project_id` (`project_id`,`id`),
  ADD KEY `phase_order` (`project_id`,`sort_order`,`id`),
  ADD KEY `creator_id` (`creator_id`);

--
-- Indexes for table `project_phase_conversions`
--
ALTER TABLE `project_phase_conversions`
  ADD PRIMARY KEY (`source_task_id`),
  ADD UNIQUE KEY `converted_phase` (`phase_id`),
  ADD KEY `project_id` (`project_id`,`source_task_id`),
  ADD KEY `project_id_2` (`project_id`,`phase_id`),
  ADD KEY `converted_by` (`converted_by`);

--
-- Indexes for table `project_stage_comments`
--
ALTER TABLE `project_stage_comments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `task_id` (`task_id`,`id`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `project_tasks`
--
ALTER TABLE `project_tasks`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `project_id` (`project_id`,`id`),
  ADD KEY `creator_id` (`creator_id`),
  ADD KEY `idx_project_task_status` (`project_id`,`status`,`due_at`),
  ADD KEY `idx_project_task_due` (`project_id`,`due_at`),
  ADD KEY `task_phase_order` (`project_id`,`phase_id`,`sort_order`,`id`),
  ADD KEY `task_parent_order` (`project_id`,`parent_id`,`sort_order`,`id`);

--
-- Indexes for table `project_task_categories`
--
ALTER TABLE `project_task_categories`
  ADD PRIMARY KEY (`task_id`);

--
-- Indexes for table `reminder_deliveries`
--
ALTER TABLE `reminder_deliveries`
  ADD PRIMARY KEY (`user_id`,`task_key`,`due_at`,`endpoint_hash`),
  ADD KEY `endpoint_hash` (`endpoint_hash`);

--
-- Indexes for table `reminder_jobs`
--
ALTER TABLE `reminder_jobs`
  ADD PRIMARY KEY (`user_id`,`task_key`,`due_at`),
  ADD KEY `due_at` (`due_at`);

--
-- Indexes for table `reminder_subscriptions`
--
ALTER TABLE `reminder_subscriptions`
  ADD PRIMARY KEY (`endpoint_hash`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `support_limits`
--
ALTER TABLE `support_limits`
  ADD PRIMARY KEY (`sender_hash`,`bucket`),
  ADD KEY `bucket` (`bucket`);

--
-- Indexes for table `support_messages`
--
ALTER TABLE `support_messages`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `support_reset_log`
--
ALTER TABLE `support_reset_log`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `task_assignees`
--
ALTER TABLE `task_assignees`
  ADD PRIMARY KEY (`task_id`,`user_id`),
  ADD KEY `user_id` (`user_id`);

--
-- Indexes for table `task_attachments`
--
ALTER TABLE `task_attachments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `attachment_task` (`project_id`,`task_id`,`id`),
  ADD KEY `uploaded_by` (`uploaded_by`);

--
-- Indexes for table `task_checklist_items`
--
ALTER TABLE `task_checklist_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `checklist_order` (`project_id`,`task_id`,`sort_order`,`id`),
  ADD KEY `project_id` (`project_id`,`promoted_task_id`);

--
-- Indexes for table `task_completions`
--
ALTER TABLE `task_completions`
  ADD PRIMARY KEY (`task_id`);

--
-- Indexes for table `task_dependencies`
--
ALTER TABLE `task_dependencies`
  ADD PRIMARY KEY (`task_id`,`prerequisite_id`),
  ADD KEY `project_id` (`project_id`,`task_id`),
  ADD KEY `project_id_2` (`project_id`,`prerequisite_id`);

--
-- Indexes for table `team_activity`
--
ALTER TABLE `team_activity`
  ADD PRIMARY KEY (`id`),
  ADD KEY `team_id` (`team_id`,`id`),
  ADD KEY `actor_id` (`actor_id`);

--
-- Indexes for table `team_invitation_origins`
--
ALTER TABLE `team_invitation_origins`
  ADD PRIMARY KEY (`invitation_id`),
  ADD KEY `team_id` (`team_id`);

--
-- Indexes for table `team_members`
--
ALTER TABLE `team_members`
  ADD PRIMARY KEY (`team_id`,`user_id`),
  ADD KEY `team_id` (`team_id`,`role_name`),
  ADD KEY `idx_team_member_user` (`user_id`,`active`,`team_id`);

--
-- Indexes for table `team_projects`
--
ALTER TABLE `team_projects`
  ADD PRIMARY KEY (`team_id`,`project_id`),
  ADD KEY `project_id` (`project_id`);

--
-- Indexes for table `team_project_recipients`
--
ALTER TABLE `team_project_recipients`
  ADD PRIMARY KEY (`team_id`,`project_id`,`user_id`),
  ADD KEY `team_id` (`team_id`,`user_id`),
  ADD KEY `project_id` (`project_id`),
  ADD KEY `idx_team_recipients_user` (`user_id`,`project_id`,`team_id`);

--
-- Indexes for table `team_roles`
--
ALTER TABLE `team_roles`
  ADD PRIMARY KEY (`team_id`,`role_name`);

--
-- Indexes for table `team_settings`
--
ALTER TABLE `team_settings`
  ADD PRIMARY KEY (`team_id`),
  ADD KEY `manager_id` (`manager_id`);

--
-- Indexes for table `tokens`
--
ALTER TABLE `tokens`
  ADD PRIMARY KEY (`hash`),
  ADD KEY `idx_tokens_user` (`user_id`);

--
-- Indexes for table `userdata`
--
ALTER TABLE `userdata`
  ADD PRIMARY KEY (`user_id`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `email` (`email`);

--
-- Indexes for table `user_profiles`
--
ALTER TABLE `user_profiles`
  ADD PRIMARY KEY (`user_id`),
  ADD UNIQUE KEY `username` (`username`);

--
-- Indexes for table `workspace_activity`
--
ALTER TABLE `workspace_activity`
  ADD PRIMARY KEY (`id`),
  ADD KEY `actor_id` (`actor_id`),
  ADD KEY `entity_id` (`entity_id`);

--
-- Indexes for table `workspace_kinds`
--
ALTER TABLE `workspace_kinds`
  ADD PRIMARY KEY (`project_id`);

--
-- Indexes for table `workspace_roles`
--
ALTER TABLE `workspace_roles`
  ADD PRIMARY KEY (`user_id`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `activity_logs`
--
ALTER TABLE `activity_logs`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `invitations`
--
ALTER TABLE `invitations`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `notifications`
--
ALTER TABLE `notifications`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `projects`
--
ALTER TABLE `projects`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `project_phases`
--
ALTER TABLE `project_phases`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `project_stage_comments`
--
ALTER TABLE `project_stage_comments`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `project_tasks`
--
ALTER TABLE `project_tasks`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `support_messages`
--
ALTER TABLE `support_messages`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `support_reset_log`
--
ALTER TABLE `support_reset_log`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `task_attachments`
--
ALTER TABLE `task_attachments`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `task_checklist_items`
--
ALTER TABLE `task_checklist_items`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `team_activity`
--
ALTER TABLE `team_activity`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `workspace_activity`
--
ALTER TABLE `workspace_activity`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `activity_logs`
--
ALTER TABLE `activity_logs`
  ADD CONSTRAINT `activity_logs_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `activity_logs_ibfk_2` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `focus_sessions`
--
ALTER TABLE `focus_sessions`
  ADD CONSTRAINT `focus_sessions_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `focus_sessions_ibfk_2` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE SET NULL,
  ADD CONSTRAINT `focus_sessions_ibfk_3` FOREIGN KEY (`task_id`) REFERENCES `project_tasks` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `invitations`
--
ALTER TABLE `invitations`
  ADD CONSTRAINT `invitations_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `invitations_ibfk_2` FOREIGN KEY (`inviter_id`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `invitations_ibfk_3` FOREIGN KEY (`recipient_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `notifications`
--
ALTER TABLE `notifications`
  ADD CONSTRAINT `notifications_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `phase_assignees`
--
ALTER TABLE `phase_assignees`
  ADD CONSTRAINT `phase_assignees_ibfk_1` FOREIGN KEY (`phase_id`) REFERENCES `project_phases` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `phase_assignees_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `projects`
--
ALTER TABLE `projects`
  ADD CONSTRAINT `projects_ibfk_1` FOREIGN KEY (`owner_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `project_archives`
--
ALTER TABLE `project_archives`
  ADD CONSTRAINT `project_archives_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_archives_ibfk_2` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `project_assignment_times`
--
ALTER TABLE `project_assignment_times`
  ADD CONSTRAINT `project_assignment_times_ibfk_1` FOREIGN KEY (`task_id`,`user_id`) REFERENCES `task_assignees` (`task_id`, `user_id`) ON DELETE CASCADE;

--
-- Constraints for table `project_attachments`
--
ALTER TABLE `project_attachments`
  ADD CONSTRAINT `project_attachments_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `project_form_teams`
--
ALTER TABLE `project_form_teams`
  ADD CONSTRAINT `project_form_teams_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_form_teams_ibfk_2` FOREIGN KEY (`team_id`) REFERENCES `projects` (`id`) ON DELETE SET NULL;

--
-- Constraints for table `project_invitation_phases`
--
ALTER TABLE `project_invitation_phases`
  ADD CONSTRAINT `project_invitation_phases_ibfk_1` FOREIGN KEY (`invitation_id`) REFERENCES `invitations` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_invitation_phases_ibfk_2` FOREIGN KEY (`phase_id`) REFERENCES `project_phases` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `project_invitation_tasks`
--
ALTER TABLE `project_invitation_tasks`
  ADD CONSTRAINT `project_invitation_tasks_ibfk_1` FOREIGN KEY (`invitation_id`) REFERENCES `invitations` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_invitation_tasks_ibfk_2` FOREIGN KEY (`task_id`) REFERENCES `project_tasks` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `project_members`
--
ALTER TABLE `project_members`
  ADD CONSTRAINT `project_members_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_members_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `project_options`
--
ALTER TABLE `project_options`
  ADD CONSTRAINT `project_options_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `project_phases`
--
ALTER TABLE `project_phases`
  ADD CONSTRAINT `project_phases_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_phases_ibfk_2` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `project_phase_conversions`
--
ALTER TABLE `project_phase_conversions`
  ADD CONSTRAINT `project_phase_conversions_ibfk_1` FOREIGN KEY (`project_id`,`source_task_id`) REFERENCES `project_tasks` (`project_id`, `id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_phase_conversions_ibfk_2` FOREIGN KEY (`project_id`,`phase_id`) REFERENCES `project_phases` (`project_id`, `id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_phase_conversions_ibfk_3` FOREIGN KEY (`converted_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `project_stage_comments`
--
ALTER TABLE `project_stage_comments`
  ADD CONSTRAINT `project_stage_comments_ibfk_1` FOREIGN KEY (`task_id`) REFERENCES `project_tasks` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_stage_comments_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `project_tasks`
--
ALTER TABLE `project_tasks`
  ADD CONSTRAINT `project_tasks_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `project_tasks_ibfk_2` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `task_parent_project` FOREIGN KEY (`project_id`,`parent_id`) REFERENCES `project_tasks` (`project_id`, `id`) ON DELETE CASCADE,
  ADD CONSTRAINT `task_phase_project` FOREIGN KEY (`project_id`,`phase_id`) REFERENCES `project_phases` (`project_id`, `id`) ON DELETE CASCADE;

--
-- Constraints for table `project_task_categories`
--
ALTER TABLE `project_task_categories`
  ADD CONSTRAINT `project_task_categories_ibfk_1` FOREIGN KEY (`task_id`) REFERENCES `project_tasks` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `reminder_deliveries`
--
ALTER TABLE `reminder_deliveries`
  ADD CONSTRAINT `reminder_deliveries_ibfk_1` FOREIGN KEY (`user_id`,`task_key`,`due_at`) REFERENCES `reminder_jobs` (`user_id`, `task_key`, `due_at`) ON DELETE CASCADE,
  ADD CONSTRAINT `reminder_deliveries_ibfk_2` FOREIGN KEY (`endpoint_hash`) REFERENCES `reminder_subscriptions` (`endpoint_hash`) ON DELETE CASCADE;

--
-- Constraints for table `task_assignees`
--
ALTER TABLE `task_assignees`
  ADD CONSTRAINT `task_assignees_ibfk_1` FOREIGN KEY (`task_id`) REFERENCES `project_tasks` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `task_assignees_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `task_attachments`
--
ALTER TABLE `task_attachments`
  ADD CONSTRAINT `task_attachments_ibfk_1` FOREIGN KEY (`project_id`,`task_id`) REFERENCES `project_tasks` (`project_id`, `id`) ON DELETE CASCADE,
  ADD CONSTRAINT `task_attachments_ibfk_2` FOREIGN KEY (`uploaded_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `task_checklist_items`
--
ALTER TABLE `task_checklist_items`
  ADD CONSTRAINT `task_checklist_items_ibfk_1` FOREIGN KEY (`project_id`,`task_id`) REFERENCES `project_tasks` (`project_id`, `id`) ON DELETE CASCADE,
  ADD CONSTRAINT `task_checklist_items_ibfk_2` FOREIGN KEY (`project_id`,`promoted_task_id`) REFERENCES `project_tasks` (`project_id`, `id`) ON DELETE CASCADE;

--
-- Constraints for table `task_completions`
--
ALTER TABLE `task_completions`
  ADD CONSTRAINT `task_completions_ibfk_1` FOREIGN KEY (`task_id`) REFERENCES `project_tasks` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `task_dependencies`
--
ALTER TABLE `task_dependencies`
  ADD CONSTRAINT `task_dependencies_ibfk_1` FOREIGN KEY (`project_id`,`task_id`) REFERENCES `project_tasks` (`project_id`, `id`) ON DELETE CASCADE,
  ADD CONSTRAINT `task_dependencies_ibfk_2` FOREIGN KEY (`project_id`,`prerequisite_id`) REFERENCES `project_tasks` (`project_id`, `id`) ON DELETE CASCADE;

--
-- Constraints for table `team_activity`
--
ALTER TABLE `team_activity`
  ADD CONSTRAINT `team_activity_ibfk_1` FOREIGN KEY (`team_id`) REFERENCES `team_settings` (`team_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `team_activity_ibfk_2` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `team_invitation_origins`
--
ALTER TABLE `team_invitation_origins`
  ADD CONSTRAINT `team_invitation_origins_ibfk_1` FOREIGN KEY (`invitation_id`) REFERENCES `invitations` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `team_invitation_origins_ibfk_2` FOREIGN KEY (`team_id`) REFERENCES `team_settings` (`team_id`) ON DELETE CASCADE;

--
-- Constraints for table `team_members`
--
ALTER TABLE `team_members`
  ADD CONSTRAINT `team_members_ibfk_1` FOREIGN KEY (`team_id`,`role_name`) REFERENCES `team_roles` (`team_id`, `role_name`),
  ADD CONSTRAINT `team_members_ibfk_2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `team_projects`
--
ALTER TABLE `team_projects`
  ADD CONSTRAINT `team_projects_ibfk_1` FOREIGN KEY (`team_id`) REFERENCES `team_settings` (`team_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `team_projects_ibfk_2` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `team_project_recipients`
--
ALTER TABLE `team_project_recipients`
  ADD CONSTRAINT `team_project_recipients_ibfk_1` FOREIGN KEY (`team_id`,`user_id`) REFERENCES `team_members` (`team_id`, `user_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `team_project_recipients_ibfk_2` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `team_roles`
--
ALTER TABLE `team_roles`
  ADD CONSTRAINT `team_roles_ibfk_1` FOREIGN KEY (`team_id`) REFERENCES `team_settings` (`team_id`) ON DELETE CASCADE;

--
-- Constraints for table `team_settings`
--
ALTER TABLE `team_settings`
  ADD CONSTRAINT `team_settings_ibfk_1` FOREIGN KEY (`team_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE,
  ADD CONSTRAINT `team_settings_ibfk_2` FOREIGN KEY (`manager_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `user_profiles`
--
ALTER TABLE `user_profiles`
  ADD CONSTRAINT `user_profiles_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `workspace_activity`
--
ALTER TABLE `workspace_activity`
  ADD CONSTRAINT `workspace_activity_ibfk_1` FOREIGN KEY (`actor_id`) REFERENCES `users` (`id`),
  ADD CONSTRAINT `workspace_activity_ibfk_2` FOREIGN KEY (`entity_id`) REFERENCES `users` (`id`);

--
-- Constraints for table `workspace_kinds`
--
ALTER TABLE `workspace_kinds`
  ADD CONSTRAINT `workspace_kinds_ibfk_1` FOREIGN KEY (`project_id`) REFERENCES `projects` (`id`) ON DELETE CASCADE;

--
-- Constraints for table `workspace_roles`
--
ALTER TABLE `workspace_roles`
  ADD CONSTRAINT `workspace_roles_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`);
-- Current main additions; copied verbatim from canonical migrations.

-- Account-owned avatar, independent of the personal-task document.
-- 006_user_avatars.sql
-- Account-owned avatar, independent of the personal-task document.
CREATE TABLE IF NOT EXISTS user_avatars (
 user_id INT PRIMARY KEY,
 image MEDIUMBLOB NOT NULL,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 007_shared_preferences.sql
-- Apply after 006_user_avatars.sql. No canonical status column changes.
CREATE TABLE IF NOT EXISTS user_preferences (
 user_id INT PRIMARY KEY,
 body MEDIUMTEXT NOT NULL,
 revision INT NOT NULL DEFAULT 1,
 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS project_workflows (
 project_id INT PRIMARY KEY,
 body MEDIUMTEXT NOT NULL,
 FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS project_task_workflow_labels (
 project_id INT NOT NULL,
 task_id INT NOT NULL,
 status_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 PRIMARY KEY (project_id,task_id),
 FOREIGN KEY (project_id,task_id) REFERENCES project_tasks(project_id,id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 009_chat.sql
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

-- 010_chat_features.sql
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

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;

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
