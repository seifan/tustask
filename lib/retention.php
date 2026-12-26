<?php
// Removes rows the app no longer reads, so tables do not grow forever.
// Activity logs (team_activity, workspace_activity, project_events) are an audit trail and are kept.
require_once __DIR__ . '/database.php';

const VIRA_PRUNE_BATCH = 500;

// name => [table, condition]. Each condition picks rows that no screen or worker uses any more.
function viraRetentionRules(): array {
    return [
        // The notifications panel only loads the newest 100.
        'notifications_read' => ['notifications', 'read_at IS NOT NULL AND created_at < NOW() - INTERVAL 90 DAY'],
        'notifications_unread' => ['notifications', 'read_at IS NULL AND created_at < NOW() - INTERVAL 365 DAY'],
        // due_at is UTC. The worker ignores jobs more than a day old, and reminderSync() never
        // re-creates a past job. Their reminder_deliveries rows go with them (ON DELETE CASCADE).
        'reminder_jobs' => ['reminder_jobs', 'due_at < UTC_TIMESTAMP() - INTERVAL 2 DAY'],
        // Finished invitations. Accepted ones are kept. Ones still tied to a task stay, because
        // v2_tasks shows the project admin which assignments were declined.
        'invitations' => ['invitations', "status <> 'accepted' AND expires_at < NOW() - INTERVAL 30 DAY
            AND NOT EXISTS (SELECT 1 FROM project_invitation_tasks a WHERE a.invitation_id = invitations.id)"],
        // Uploads that never became part of a message. Their chunks go with them (ON DELETE CASCADE).
        'chat_files' => ['chat_files', 'created_at < NOW() - INTERVAL 1 DAY
            AND NOT EXISTS (SELECT 1 FROM chat_message_files l WHERE l.file_id = chat_files.id)'],
        'chat_typing' => ['chat_typing', 'until_at < UNIX_TIMESTAMP() - 3600'],
    ];
}

// Counts the rows each rule would delete, without changing anything.
function viraPruneCounts(PDO $db): array {
    $counts = [];
    foreach (viraRetentionRules() as $name => [$table, $where])
        $counts[$name] = (int)v2query($db, "SELECT COUNT(*) FROM $table WHERE $where")->fetchColumn();
    return $counts;
}

// Deletes in small autocommitted batches so no table stays locked for long. Pass 0 for
// $batches to run until nothing is left. Must not run inside a transaction: out() would
// roll the deletes back. Returns the deleted row count per rule.
function viraPruneStaleData(PDO $db, int $batches = 1): array {
    $deleted = [];
    foreach (viraRetentionRules() as $name => [$table, $where]) {
        $deleted[$name] = 0;
        for ($i = 0; $batches === 0 || $i < $batches; $i++) {
            $rows = v2query($db, "DELETE FROM $table WHERE $where LIMIT " . VIRA_PRUNE_BATCH)->rowCount();
            $deleted[$name] += $rows;
            if ($rows < VIRA_PRUNE_BATCH) break;
        }
    }
    return $deleted;
}

// True for the first caller in each clock hour. The marker reuses support_limits, like the
// login counters, and viraPruneAuthState() removes it once the hour is over.
function viraPruneDue(PDO $db): bool {
    return v2query($db, 'INSERT IGNORE INTO support_limits(sender_hash,bucket,attempts) VALUES(?,?,1)',
        [hash('sha256', 'prune-stale-data'), intdiv(time(), 3600)])->rowCount() === 1;
}
