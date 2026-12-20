<?php
// CLI only. Imports one synthetic project. All database IDs are assigned on the target.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$options = getopt('', ['owner:', 'config:', 'apply']);
$ownerName = $options['owner'] ?? '';
$config = $options['config'] ?? __DIR__ . '/../../config.php';
if (!is_string($ownerName) || $ownerName === '' || !is_string($config) || !is_file($config)) {
    fwrite(STDERR, "Usage: php tools/demo/import-website.php --owner=EXISTING_ACCOUNT [--config=FILE] [--apply]\n");
    exit(2);
}
require $config;
require_once __DIR__ . '/../../lib/database.php';

function demoInsert(PDO $db, string $table, array $row): int {
    $columns = array_keys($row);
    foreach ([$table, ...$columns] as $identifier) {
        if (!preg_match('/^[a-z_]+$/D', $identifier)) throw new RuntimeException('Invalid fixture identifier');
    }
    $parameters = implode(',', array_fill(0, count($row), '?'));
    v2query($db, "INSERT INTO `$table` (`" . implode('`,`', $columns) . "`) VALUES ($parameters)", array_values($row));
    return (int)$db->lastInsertId();
}

$db = null;
try {
    $fixture = json_decode(file_get_contents(__DIR__ . '/website-project.json'), true, 512, JSON_THROW_ON_ERROR);
    $project = $fixture['project'][0];
    if ($project['title'] !== 'بازطراحی وب‌سایت سازمانی' || count($fixture['tasks']) !== 78 || count($fixture['phases']) !== 4) {
        throw new RuntimeException('Unexpected fixture');
    }
    $db = viraConnect();
    $apply = array_key_exists('apply', $options);
    if ($apply) $db->beginTransaction();
    $owner = v2query($db, 'SELECT id FROM users WHERE email=?' . ($apply ? ' FOR UPDATE' : ''), [$ownerName])->fetchColumn();
    if (!$owner) {
        if ($apply) $db->rollBack();
        fwrite(STDERR, "Owner account was not found. Use an existing account's sign-in name.\n");
        exit(2);
    }
    if (v2query($db, 'SELECT 1 FROM projects WHERE owner_id=? AND BINARY title=BINARY ?', [$owner, $project['title']])->fetchColumn()) {
        if ($apply) $db->rollBack();
        fwrite(STDERR, "The selected owner already has this project. No changes were made.\n");
        exit(2);
    }
    if (!$apply) {
        // Check for migration 005 without touching any rows.
        v2query($db, 'SELECT id FROM project_phases LIMIT 0');
        echo "Ready to import 4 phases, 78 tasks and subtasks, 28 dependencies, and 1 project attachment.\n";
        exit;
    }
    $users = [(int)$project['owner_id'] => (int)$owner];
    $mapUser = static function (int $id) use ($db, &$users): int {
        if (isset($users[$id])) return $users[$id];
        $alias = 'website-demo-' . $id . '@viratask.invalid';
        $disabled = '!synthetic-website-demo-disabled!';
        $existing = v2query($db, 'SELECT id,pass FROM users WHERE email=? FOR UPDATE', [$alias])->fetch();
        if ($existing) {
            if ($existing['pass'] !== $disabled) throw new RuntimeException('Demo alias already in use');
            return $users[$id] = (int)$existing['id'];
        }
        return $users[$id] = demoInsert($db, 'users', ['email'=>$alias, 'pass'=>$disabled]);
    };
    unset($project['id']);
    $project['owner_id'] = (int)$owner;
    $projectId = demoInsert($db, 'projects', $project);
    $scope = ['project_id'=>$projectId];
    foreach ($fixture['options'] as $row) demoInsert($db, 'project_options', $scope + $row);
    $phases = [];
    foreach ($fixture['phases'] as $row) {
        $id = $row['id'];
        unset($row['id']);
        $row['creator_id'] = $mapUser($row['creator_id']);
        $phases[$id] = demoInsert($db, 'project_phases', $scope + $row);
    }
    $tasks = [];
    $pending = $fixture['tasks'];
    while ($pending) {
        $before = count($pending);
        foreach ($pending as $index => $row) {
            $parent = $row['parent_id'];
            if ($parent !== null && !isset($tasks[$parent])) continue;
            $id = $row['id'];
            unset($row['id']);
            $row['creator_id'] = $mapUser($row['creator_id']);
            $row['phase_id'] = $row['phase_id'] === null ? null : $phases[$row['phase_id']];
            $row['parent_id'] = $parent === null ? null : $tasks[$parent];
            $tasks[$id] = demoInsert($db, 'project_tasks', $scope + $row);
            unset($pending[$index]);
        }
        if (count($pending) === $before) throw new RuntimeException('Invalid task ancestry');
    }
    $relations = [
        'assignments'=>['task_assignees',false], 'phase_assignments'=>['phase_assignees',false],
        'dependencies'=>['task_dependencies',true], 'completions'=>['task_completions',false],
        'comments'=>['project_stage_comments',false], 'categories'=>['project_task_categories',false],
        'checklist'=>['task_checklist_items',true], 'conversions'=>['project_phase_conversions',true],
        'project_files'=>['project_attachments',true], 'task_files'=>['task_attachments',true]
    ];
    foreach ($relations as $key => [$table, $projectScoped]) {
        foreach ($fixture[$key] as $row) {
            foreach (['task_id', 'prerequisite_id', 'promoted_task_id', 'source_task_id'] as $column) {
                if (isset($row[$column])) $row[$column] = $tasks[$row[$column]];
            }
            if (isset($row['phase_id'])) $row['phase_id'] = $phases[$row['phase_id']];
            foreach (['user_id', 'uploaded_by', 'converted_by'] as $column) {
                if (isset($row[$column])) $row[$column] = $mapUser($row[$column]);
            }
            if (isset($row['base64'])) {
                $row['content'] = base64_decode($row['base64'], true);
                if ($row['content'] === false) throw new RuntimeException('Invalid attachment');
                unset($row['base64']);
            }
            demoInsert($db, $table, ($projectScoped ? $scope : []) + $row);
        }
    }
    $roles = [];
    foreach ($fixture['members'] as $member) $roles[$mapUser($member['user_id'])] = $member['role'];
    $roles[(int)$owner] = 'admin';
    foreach ($users as $user) {
        demoInsert($db, 'project_members', $scope + ['user_id'=>$user, 'role'=>$roles[$user] ?? 'member']);
    }
    $db->commit();
    echo "Demo project imported as project ID $projectId.\n";
} catch (Throwable $e) {
    if ($db && $db->inTransaction()) $db->rollBack();
    fwrite(STDERR, "Demo import failed. Check migration 005, the fixture, and the target configuration. No rows were committed.\n");
    exit(1);
}
