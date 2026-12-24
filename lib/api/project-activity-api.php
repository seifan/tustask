<?php
// Project activity timeline. A write snapshots the project after taking its row lock, and the
// differences are stored in activity_logs just before the commit, so every write path is covered.
// Detailed events have a dot in their name. Rows without one are older and hold only an action name.
const ACTIVITY_TYPES = [
    'status' => ['task.status', 'task.progress', 'project_task_progress'],
    'assignment' => ['task.assign', 'phase.assign'],
    'comment' => [],
    'attachment' => ['attachment.add', 'attachment.remove', 'project_task_attachment'],
    'task' => ['task.create', 'task.update', 'task.delete', 'task.convert', 'phase.create', 'phase.update', 'phase.delete',
        'checklist.add', 'checklist.update', 'checklist.done', 'checklist.undone', 'checklist.remove', 'checklist.promote',
        'dependency.add', 'dependency.remove', 'project_structure_save', 'project_structure_delete', 'project_structure_move',
        'project_task_move', 'project_task_convert_phase', 'project_checklist_save', 'project_checklist_promote',
        'project_schedule_update', 'project_dependency_save'],
    'project' => ['project.create', 'project.update', 'project.archive', 'project.restore', 'workflow.update', 'create', 'project_workflow_save'],
    'member' => ['member.add', 'member.role', 'member.remove'],
];

// Priorities and roles are stored as codes, so a search for the label shown on screen looks for the code.
const ACTIVITY_LABELS = ['پایین' => 'normal', 'متوسط' => 'important', 'بالا' => 'urgent', 'مدیر' => 'admin', 'عضو' => 'member', 'فقط مشاهده' => 'viewer'];

function activityName($row) {
    return $row['username'] ?? 'کاربر ' . $row['user_id'];
}
function activityShort($text, $max = 300) {
    $text = (string)$text;
    return preg_match('/^(.{' . $max . '})./us', $text, $m) ? $m[1] . '…' : $text;
}

// Everything the timeline reports on. Teams and processes have no activity tab, so they return null.
function activitySnapshot($db, $project) {
    if (v2query($db, 'SELECT 1 FROM workspace_kinds WHERE project_id=?', [$project])->fetchColumn()) return null;
    $all = fn($sql, $args) => v2query($db, $sql, $args)->fetchAll(PDO::FETCH_ASSOC);
    $byId = fn($rows) => array_column($rows, null, 'id');
    $active = 'NOT EXISTS (SELECT 1 FROM project_phase_conversions x WHERE x.source_task_id=t.id)';
    $state = [
        'project' => $all('SELECT p.title,p.description,p.start_on,p.due_at,o.category,o.priority FROM projects p
            LEFT JOIN project_options o ON o.project_id=p.id WHERE p.id=?', [$project])[0] ?? [],
        'workflow' => tusProjectWorkflow($db, $project),
        'phases' => $byId($all('SELECT id,title,description,priority FROM project_phases WHERE project_id=?', [$project])),
        'tasks' => $byId($all("SELECT t.id,t.title,t.description,t.priority,t.status,t.progress,t.start_on,t.due_at,t.phase_id,t.parent_id,t.is_milestone
            FROM project_tasks t WHERE t.project_id=? AND $active", [$project])),
        'checklist' => $byId($all('SELECT id,task_id,title,is_done FROM task_checklist_items WHERE project_id=? AND promoted_task_id IS NULL', [$project])),
        'files' => $byId($all('SELECT id,task_id,filename FROM task_attachments WHERE project_id=?', [$project])),
        'project_file' => v2query($db, 'SELECT filename FROM project_attachments WHERE project_id=?', [$project])->fetchColumn(),
        'dependencies' => [], 'task_people' => [], 'phase_people' => [], 'members' => [],
    ];
    foreach ($state['checklist'] as $item) if (isset($state['tasks'][$item['task_id']])) $state['tasks'][$item['task_id']]['derived'] = true;
    foreach ($state['tasks'] as $task) if ($task['parent_id'] !== null && isset($state['tasks'][$task['parent_id']])) $state['tasks'][$task['parent_id']]['derived'] = true;
    foreach (tusLabelTasks($db, $project, array_map(fn($t) => $t + ['has_children' => !empty($t['derived'])], $state['tasks']), $state['workflow']) as $id => $task)
        $state['tasks'][$id]['status_name'] = $task['custom_status_name'];
    foreach ($all('SELECT task_id,prerequisite_id FROM task_dependencies WHERE project_id=?', [$project]) as $edge)
        $state['dependencies'][$edge['task_id'] . ':' . $edge['prerequisite_id']] = $edge;
    foreach ($all("SELECT a.task_id,a.user_id,f.username FROM task_assignees a JOIN project_tasks t ON t.id=a.task_id
        LEFT JOIN user_profiles f ON f.user_id=a.user_id WHERE t.project_id=? ORDER BY a.user_id", [$project]) as $row)
        $state['task_people'][$row['task_id']][$row['user_id']] = activityName($row);
    foreach ($all('SELECT a.phase_id,a.user_id,f.username FROM phase_assignees a JOIN project_phases p ON p.id=a.phase_id
        LEFT JOIN user_profiles f ON f.user_id=a.user_id WHERE p.project_id=? ORDER BY a.user_id', [$project]) as $row)
        $state['phase_people'][$row['phase_id']][$row['user_id']] = activityName($row);
    // A direct role wins over access that came through a team.
    foreach ($all("SELECT r.user_id,'member' AS role,f.username FROM team_project_recipients r LEFT JOIN user_profiles f ON f.user_id=r.user_id WHERE r.project_id=?
        UNION ALL SELECT m.user_id,m.role,f.username FROM project_members m LEFT JOIN user_profiles f ON f.user_id=m.user_id WHERE m.project_id=?",
        [$project, $project]) as $row) $state['members'][$row['user_id']] = ['role' => $row['role'], 'name' => activityName($row)];
    return $state;
}

// Compares two snapshots and returns [event, payload] pairs. It has no side effects.
function activityDiff($old, $new) {
    $events = [];
    $fields = function ($a, $b, $names) {
        $changes = [];
        foreach ($names as $name) {
            $from = $a[$name] ?? null; $to = $b[$name] ?? null;
            if ($name === 'due_at') { $from = $from ? substr($from, 0, 10) : null; $to = $to ? substr($to, 0, 10) : null; }
            if ($name === 'priority') { $from = $from ?? 'normal'; $to = $to ?? 'normal'; }
            if ((string)$from !== (string)$to) $changes[] = ['field' => $name, 'from' => activityShort($from), 'to' => activityShort($to)];
        }
        return $changes;
    };
    $people = fn($a, $b) => array_keys($a) === array_keys($b) ? null
        : [['field' => 'assignees', 'from' => implode('، ', $a), 'to' => implode('، ', $b)]];

    if ($changes = $fields($old['project'], $new['project'], ['title', 'description', 'start_on', 'due_at', 'category', 'priority']))
        $events[] = ['project.update', ['title' => $new['project']['title'], 'changes' => $changes]];
    if ($old['workflow'] != $new['workflow']) $events[] = ['workflow.update', ['changes' => [['field' => 'workflow',
        'from' => implode('، ', array_column($old['workflow'], 'name')), 'to' => implode('، ', array_column($new['workflow'], 'name'))]]]];

    foreach ($new['members'] as $id => $member) {
        $before = $old['members'][$id] ?? null;
        if (!$before) $events[] = ['member.add', ['user_id' => $id, 'title' => $member['name'], 'role' => $member['role']]];
        elseif ($before['role'] !== $member['role']) $events[] = ['member.role', ['user_id' => $id, 'title' => $member['name'],
            'changes' => [['field' => 'role', 'from' => $before['role'], 'to' => $member['role']]]]];
    }
    foreach (array_diff_key($old['members'], $new['members']) as $id => $member)
        $events[] = ['member.remove', ['user_id' => $id, 'title' => $member['name']]];

    foreach ($new['phases'] as $id => $phase) {
        if (!isset($old['phases'][$id])) $events[] = ['phase.create', ['id' => $id, 'title' => $phase['title']]];
        elseif ($changes = $fields($old['phases'][$id], $phase, ['title', 'description', 'priority']))
            $events[] = ['phase.update', ['id' => $id, 'title' => $phase['title'], 'changes' => $changes]];
        if ($changes = $people($old['phase_people'][$id] ?? [], $new['phase_people'][$id] ?? []))
            $events[] = ['phase.assign', ['id' => $id, 'title' => $phase['title'], 'changes' => $changes]];
    }
    $deletedTasks = array_diff_key($old['tasks'], $new['tasks']);
    foreach (array_diff_key($old['phases'], $new['phases']) as $id => $phase)
        $events[] = ['phase.delete', ['title' => $phase['title'],
            'count' => count(array_filter($deletedTasks, fn($t) => (string)$t['phase_id'] === (string)$id))]];
    foreach ($deletedTasks as $task) {
        // Rows removed together with their group or parent are counted there, not listed one by one.
        if (($task['phase_id'] !== null && !isset($new['phases'][$task['phase_id']])) || isset($deletedTasks[$task['parent_id'] ?? ''])) continue;
        $events[] = ['task.delete', ['title' => $task['title'], 'subtask' => $task['parent_id'] !== null,
            'count' => count(array_filter($deletedTasks, fn($t) => (string)$t['parent_id'] === (string)$task['id']))]];
    }

    foreach ($new['tasks'] as $id => $task) {
        $before = $old['tasks'][$id] ?? null;
        $base = ['id' => $id, 'title' => $task['title'], 'subtask' => $task['parent_id'] !== null];
        if (!$before) $events[] = ['task.create', $base];
        else {
            $changes = $fields($before, $task, ['title', 'description', 'priority', 'start_on', 'due_at']);
            foreach (['phase_id' => ['phase', 'phases'], 'parent_id' => ['parent', 'tasks']] as $key => [$field, $source])
                if ((string)$before[$key] !== (string)$task[$key]) $changes[] = ['field' => $field,
                    'from' => $old[$source][$before[$key] ?? '']['title'] ?? '', 'to' => $new[$source][$task[$key] ?? '']['title'] ?? ''];
            if ((int)$before['is_milestone'] !== (int)$task['is_milestone'])
                $changes[] = ['field' => 'milestone', 'from' => (string)(int)$before['is_milestone'], 'to' => (string)(int)$task['is_milestone']];
            // A subtask follows its parent between groups; only the parent's move is news.
            if ($before['parent_id'] !== null && $before['parent_id'] === $task['parent_id'])
                $changes = array_values(array_filter($changes, fn($c) => $c['field'] !== 'phase'));
            if ($changes) $events[] = ['task.update', $base + ['changes' => $changes]];
        }
        if ($changes = $people($old['task_people'][$id] ?? [], $new['task_people'][$id] ?? []))
            $events[] = ['task.assign', $base + ['changes' => $changes]];
        if (!$before) continue;
        $auto = !empty($task['derived']);
        if ($before['status'] !== $task['status'] || (!$auto && empty($before['derived']) && $before['status_name'] !== $task['status_name']
            && $old['workflow'] == $new['workflow']))
            $events[] = ['task.status', $base + ['status' => $task['status'], 'auto' => $auto,
                'changes' => [['field' => 'status', 'from' => $before['status_name'], 'to' => $task['status_name']]]]];
        elseif (!$auto && (int)$before['progress'] !== (int)$task['progress'])
            $events[] = ['task.progress', $base + ['changes' => [['field' => 'progress', 'from' => (string)(int)$before['progress'], 'to' => (string)(int)$task['progress']]]]];
    }

    foreach ($new['checklist'] as $id => $item) {
        $before = $old['checklist'][$id] ?? null; $parent = $new['tasks'][$item['task_id']]['title'] ?? '';
        $base = ['id' => $item['task_id'], 'title' => $item['title'], 'parent' => $parent];
        if (!$before) $events[] = ['checklist.add', $base];
        elseif ($before['title'] !== $item['title']) $events[] = ['checklist.update', $base + ['changes' => $fields($before, $item, ['title'])]];
        if ($before && (int)$before['is_done'] !== (int)$item['is_done']) $events[] = [(int)$item['is_done'] ? 'checklist.done' : 'checklist.undone', $base];
    }
    foreach (array_diff_key($old['checklist'], $new['checklist']) as $item) if (isset($new['tasks'][$item['task_id']]))
        $events[] = ['checklist.remove', ['id' => $item['task_id'], 'title' => $item['title'], 'parent' => $new['tasks'][$item['task_id']]['title']]];

    foreach (['add' => [$new, $old], 'remove' => [$old, $new]] as $verb => [$have, $lack]) {
        foreach (array_diff_key($have['dependencies'], $lack['dependencies']) as $edge)
            if (isset($new['tasks'][$edge['task_id']], $new['tasks'][$edge['prerequisite_id']])) $events[] = ['dependency.' . $verb,
                ['id' => $edge['task_id'], 'title' => $new['tasks'][$edge['task_id']]['title'], 'parent' => $new['tasks'][$edge['prerequisite_id']]['title']]];
        foreach (array_diff_key($have['files'], $lack['files']) as $file) if (isset($new['tasks'][$file['task_id']]))
            $events[] = ['attachment.' . $verb, ['id' => $file['task_id'], 'title' => $file['filename'], 'parent' => $new['tasks'][$file['task_id']]['title']]];
        if ($have['project_file'] !== false && $lack['project_file'] === false)
            $events[] = ['attachment.' . $verb, ['title' => $have['project_file']]];
    }
    return $events;
}

function activityLog($db, $project, $user, $event, $payload = []) {
    v2query($db, 'INSERT INTO activity_logs(project_id,actor_id,event,payload) VALUES(?,?,?,?)',
        [$project, $user, $event, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
}
// The snapshot of the project this request has locked.
function activityBefore($project = null, $state = null) {
    static $held = [];
    if ($state !== null) $held = [(int)$project => $state];
    return $held;
}
function activityBegin($db, $project) {
    $state = activitySnapshot($db, $project);
    if ($state !== null) activityBefore($project, $state);
}
// Call inside the write transaction, right before the commit.
function activityRecord($db, $project, $user, $action = '') {
    $old = activityBefore()[(int)$project] ?? null;
    if ($old === null) return;
    $new = activitySnapshot($db, $project);
    // These two actions rebuild rows, so a plain comparison would read as unrelated edits.
    if ($action === 'project_task_convert_phase') {
        $gone = array_values(array_diff_key($old['tasks'], $new['tasks']))[0] ?? null;
        activityLog($db, $project, $user, 'task.convert', ['title' => $gone['title'] ?? '']);
        return;
    }
    if ($action === 'project_checklist_promote') {
        $item = array_values(array_diff_key($old['checklist'], $new['checklist']))[0] ?? null;
        $task = array_values(array_diff_key($new['tasks'], $old['tasks']))[0] ?? null;
        activityLog($db, $project, $user, 'checklist.promote', ['id' => $task['id'] ?? null, 'title' => $item['title'] ?? '']);
        return;
    }
    foreach (activityDiff($old, $new) as [$event, $payload]) activityLog($db, $project, $user, $event, $payload);
}
function activityCommit($db, $project, $user) {
    activityRecord($db, $project, $user);
    $db->commit();
}

function activityCursor($value) {
    if ($value === null) return ['log' => null, 'comment' => null, 'done' => null];
    $valid = is_array($value);
    foreach (['log', 'comment'] as $key) $valid = $valid && (!isset($value[$key]) || (is_int($value[$key]) && $value[$key] >= 0));
    $done = $valid ? ($value['done'] ?? null) : null;
    if (!$valid || ($done !== null && (!is_array($done) || !is_int($done[0] ?? null) || !is_int($done[1] ?? null)))) out(['error' => 'invalid_cursor'], 400);
    return ['log' => $value['log'] ?? null, 'comment' => $value['comment'] ?? null, 'done' => $done];
}

// Three sources are read newest first, each with its own position, and merged by time:
// the log, stage comments, and completions from before detailed logging started (their actor is unknown).
function activityPage($db, $project, $input) {
    $limit = $input['limit'] ?? 30;
    if (!is_int($limit) || $limit < 1 || $limit > 100) out(['error' => 'invalid_limit'], 400);
    $type = $input['type'] ?? null; $person = isset($input['user_id']) ? pgId($input['user_id']) : null;
    if ($type !== null && (!is_string($type) || !isset(ACTIVITY_TYPES[$type]))) out(['error' => 'invalid_type'], 400);
    $search = ($input['search'] ?? '') === '' ? null : '%' . addcslashes(v2text($input, 'search', 100), '\\%_') . '%';
    $cursor = activityCursor($input['cursor'] ?? null);
    $rows = [];

    if ($type !== 'comment') {
        $where = 'l.project_id=?'; $args = [$project];
        if ($cursor['log'] !== null) { $where .= ' AND l.id<?'; $args[] = $cursor['log']; }
        if ($person) { $where .= ' AND l.actor_id=?'; $args[] = $person; }
        if ($type) { $where .= ' AND l.event IN (' . implode(',', array_fill(0, count(ACTIVITY_TYPES[$type]), '?')) . ')'; array_push($args, ...ACTIVITY_TYPES[$type]); }
        if ($search) {
            // Search the recorded names and values, never the payload's own keys.
            $json = "IF(JSON_VALID(l.payload),l.payload,'{}')";
            $parts = ['f.username LIKE ?']; $args[] = $search;
            foreach (['$.title', '$.parent', '$.changes[*].from', '$.changes[*].to'] as $path) {
                $value = "JSON_EXTRACT($json,'$path')";
                $parts[] = 'LOWER(CONVERT(' . (str_contains($path, '*') ? $value : "JSON_UNQUOTE($value)") . ' USING utf8mb4)) LIKE LOWER(?)';
                $args[] = $search;
            }
            if ($code = ACTIVITY_LABELS[trim($input['search'])] ?? null) foreach (['from', 'to'] as $side) {
                $parts[] = "CONVERT(JSON_EXTRACT($json,'$.changes[*].$side') USING utf8mb4) LIKE ?"; $args[] = '%"' . $code . '"%';
            }
            $where .= ' AND (' . implode(' OR ', $parts) . ')';
        }
        foreach (v2query($db, "SELECT l.id,l.actor_id,l.event,l.payload,UNIX_TIMESTAMP(l.created_at) AS at FROM activity_logs l
            LEFT JOIN user_profiles f ON f.user_id=l.actor_id WHERE $where ORDER BY l.id DESC LIMIT " . ($limit + 1), $args)->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $data = json_decode((string)$row['payload'], true);
            $rows[] = ['source' => 'log', 'position' => (int)$row['id'], 'key' => 'log-' . $row['id'], 'at' => (int)$row['at'],
                'event' => $row['event'], 'actor_id' => (int)$row['actor_id'], 'data' => is_array($data) ? $data : []];
        }
    }
    if ($type === null || $type === 'comment') {
        $where = 't.project_id=?'; $args = [$project];
        if ($cursor['comment'] !== null) { $where .= ' AND c.id<?'; $args[] = $cursor['comment']; }
        if ($person) { $where .= ' AND c.user_id=?'; $args[] = $person; }
        if ($search) { $where .= ' AND (c.body LIKE ? OR t.title LIKE ? OR f.username LIKE ?)'; array_push($args, $search, $search, $search); }
        foreach (v2query($db, "SELECT c.id,c.user_id,c.body,t.id AS task_id,t.title,UNIX_TIMESTAMP(c.created_at) AS at FROM project_stage_comments c
            JOIN project_tasks t ON t.id=c.task_id LEFT JOIN user_profiles f ON f.user_id=c.user_id
            WHERE $where ORDER BY c.id DESC LIMIT " . ($limit + 1), $args)->fetchAll(PDO::FETCH_ASSOC) as $row)
            $rows[] = ['source' => 'comment', 'position' => (int)$row['id'], 'key' => 'comment-' . $row['id'], 'at' => (int)$row['at'], 'event' => 'comment.add',
                'actor_id' => (int)$row['user_id'], 'data' => ['id' => (int)$row['task_id'], 'title' => $row['title'], 'body' => $row['body']]];
    }
    if (!$person && ($type === null || $type === 'status')) {
        // completed_at is stored in UTC. The margin covers the delay between a completion and its own log row.
        $at = "TIMESTAMPDIFF(SECOND,'1970-01-01 00:00:00',c.completed_at)";
        $since = v2query($db, "SELECT UNIX_TIMESTAMP(created_at) FROM activity_logs WHERE project_id=? AND event LIKE '%.%' ORDER BY id LIMIT 1", [$project])->fetchColumn();
        $where = 't.project_id=? AND NOT EXISTS (SELECT 1 FROM project_phase_conversions x WHERE x.source_task_id=t.id)'; $args = [$project];
        if ($since !== false) { $where .= " AND $at<?"; $args[] = (int)$since - 10; }
        if ($cursor['done']) { $where .= " AND ($at<? OR ($at=? AND t.id<?))"; array_push($args, $cursor['done'][0], $cursor['done'][0], $cursor['done'][1]); }
        if ($search) { $where .= ' AND t.title LIKE ?'; $args[] = $search; }
        foreach (v2query($db, "SELECT t.id,t.title,$at AS at FROM task_completions c JOIN project_tasks t ON t.id=c.task_id
            WHERE $where ORDER BY c.completed_at DESC,t.id DESC LIMIT " . ($limit + 1), $args)->fetchAll(PDO::FETCH_ASSOC) as $row)
            $rows[] = ['source' => 'done', 'position' => [(int)$row['at'], (int)$row['id']], 'key' => 'done-' . $row['id'], 'at' => (int)$row['at'], 'event' => 'task.completed',
                'actor_id' => null, 'data' => ['id' => (int)$row['id'], 'title' => $row['title'], 'status' => 'done']];
    }
    // PHP sorting is stable, so each source keeps its own order when times are equal.
    usort($rows, fn($a, $b) => $b['at'] <=> $a['at']);
    $more = count($rows) > $limit; $rows = array_slice($rows, 0, $limit); $files = [];
    foreach ($rows as &$row) {
        $cursor[$row['source']] = $row['position'];
        if ($row['event'] === 'project_task_attachment' && isset($row['data']['attachment_id'])) $files[] = (int)$row['data']['attachment_id'];
        unset($row['source'], $row['position']);
    }
    unset($row);
    if ($files) {
        // Older upload rows recorded only the file's id.
        $names = v2query($db, 'SELECT a.id,a.filename,t.title FROM task_attachments a JOIN project_tasks t ON t.id=a.task_id
            WHERE a.project_id=? AND a.id IN (' . implode(',', array_fill(0, count($files), '?')) . ')', [$project, ...$files])->fetchAll(PDO::FETCH_ASSOC);
        $names = array_column($names, null, 'id');
        foreach ($rows as &$row) if ($row['event'] === 'project_task_attachment' && ($file = $names[$row['data']['attachment_id'] ?? 0] ?? null)) {
            $row['event'] = 'attachment.add'; $row['data'] = ['title' => $file['filename'], 'parent' => $file['title']];
        }
        unset($row);
    }
    return ['items' => $rows, 'cursor' => $more ? $cursor : null];
}

// Everyone who appears in the project's timeline, including people who have since left.
function activityPeople($db, $project) {
    $rows = v2query($db, 'SELECT a.user_id,f.username,UNIX_TIMESTAMP(v.updated_at) AS avatar FROM (
          SELECT actor_id AS user_id FROM activity_logs WHERE project_id=?
          UNION SELECT c.user_id FROM project_stage_comments c JOIN project_tasks t ON t.id=c.task_id WHERE t.project_id=?) a
        LEFT JOIN user_profiles f ON f.user_id=a.user_id LEFT JOIN user_avatars v ON v.user_id=a.user_id ORDER BY f.username,a.user_id', [$project, $project])->fetchAll(PDO::FETCH_ASSOC);
    return array_map(fn($row) => ['id' => (int)$row['user_id'], 'username' => $row['username'], 'name' => activityName($row),
        'avatar' => $row['avatar'] === null ? null : (int)$row['avatar']], $rows);
}

function activityDispatch($db, $input, $action) {
    if (!in_array($action, ['project_activity_get', 'project_activity_avatars'], true)) return;
    $user = auth($db, $input); $project = pgId($input['project_id'] ?? null);
    v2requirePermission($db, $project, $user, 'view'); pgProjectOnly($db, $project);
    if ($action === 'project_activity_get') {
        $page = activityPage($db, $project, $input);
        // Later pages reuse the list from the first one.
        if (!isset($input['cursor'])) $page['people'] = activityPeople($db, $project);
        out($page);
    }
    // Pictures are readable only for this project's members and people who appear in its timeline.
    $wanted = $input['user_ids'] ?? null;
    if (!is_array($wanted) || count($wanted) > 50) out(['error' => 'invalid_user_ids'], 400);
    $allowed = array_column(activityPeople($db, $project), 'avatar', 'id'); $avatars = [];
    foreach ($wanted as $id) {
        if (!is_int($id) || isset($avatars[$id])) continue;
        if (!array_key_exists($id, $allowed) && v2role($db, $project, $id))
            $allowed[$id] = (int)v2query($db, 'SELECT UNIX_TIMESTAMP(updated_at) FROM user_avatars WHERE user_id=?', [$id])->fetchColumn() ?: null;
        if (!isset($allowed[$id])) continue;
        $image = v2query($db, 'SELECT image FROM user_avatars WHERE user_id=?', [$id])->fetchColumn();
        if ($image !== false) $avatars[$id] = ['version' => $allowed[$id], 'image' => base64_encode($image)];
    }
    out(['avatars' => (object)$avatars]);
}
