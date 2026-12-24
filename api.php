<?php
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
if (PHP_VERSION_ID < 80000) {
  http_response_code(503);
  echo '{"error":"php_version"}';
  exit;
}
require_once __DIR__ . '/lib/database.php';
require_once __DIR__ . '/lib/personal-repository.php';
require_once __DIR__ . '/lib/session.php';
require_once __DIR__ . '/lib/retention.php';
$requestId = bin2hex(random_bytes(8));

function out($a, $c = 200) {
  global $db;
  if (isset($db) && $db->inTransaction()) $db->rollBack();
  http_response_code($c);
  echo json_encode($a, JSON_UNESCAPED_UNICODE);
  exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST' || stripos($_SERVER['CONTENT_TYPE'] ?? '', 'application/json') !== 0) out(['error' => 'bad_request'], 400);
$in = json_decode(file_get_contents('php://input'), true);
if (!is_array($in)) out(['error' => 'bad_request'], 400);
$act = $in['action'] ?? '';
if (!is_string($act)) out(['error' => 'bad_request'], 400);

try {
  if (!defined('DB_HOST')) {
    if (!is_file(__DIR__ . '/config.php')) out(['error' => 'config_required'], 503);
    require __DIR__ . '/config.php';
  }
  $db = viraConnect();
} catch (Throwable $e) {
  viraLogFailure($e, $act, $requestId);
  out(['error' => 'db', 'request_id' => $requestId], 503);
}

function setup($db) {
  $db->exec("CREATE TABLE IF NOT EXISTS users(id INT AUTO_INCREMENT PRIMARY KEY, email VARCHAR(190) NOT NULL UNIQUE, pass VARCHAR(255) NOT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
  $db->exec("CREATE TABLE IF NOT EXISTS tokens(hash CHAR(64) PRIMARY KEY, user_id INT NOT NULL, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
  $db->exec("CREATE TABLE IF NOT EXISTS userdata(user_id INT PRIMARY KEY, body MEDIUMTEXT NOT NULL, rev INT NOT NULL DEFAULT 0, updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}
function newToken($db, $uid) {
  $t = bin2hex(random_bytes(32));
  $db->prepare('INSERT INTO tokens(hash, user_id) VALUES(?, ?)')->execute([hash('sha256', $t), $uid]);
  return $t;
}
function auth($db, $in) {
  $t = $in['token'] ?? '';
  if (!is_string($t) || strlen($t) !== 64) out(['error' => 'auth'], 401);
  $u = viraSessionUser($db, $t);
  if ($u === null) out(['error' => 'auth'], 401);
  return $u;
}

try {
  require_once __DIR__ . '/lib/api/projects-api.php';
  require_once __DIR__ . '/lib/api/chat-api.php';
  require_once __DIR__ . '/lib/api/project-structure-api.php';
  require_once __DIR__ . '/lib/api/support-api.php';
  require_once __DIR__ . '/lib/api/reminders.php';
  require_once __DIR__ . '/lib/api/focus-api.php';
  require_once __DIR__ . '/lib/api/profile-avatar-api.php';
  require_once __DIR__ . '/lib/api/preferences-api.php';
  require_once __DIR__ . '/lib/api/email-auth.php';
  require_once __DIR__ . '/lib/api/google-auth.php';
  viraGoogleDispatch($db, $in, $act);
  viraEmailDispatch($db, $in, $act);
  supportDispatch($db, $in, $act);
  reminderDispatch($db, $in, $act);
  tusPreferencesDispatch($db, $in, $act);
  tusChatDispatch($db, $in, $act);
  v2dispatch($db, $in, $act);
  pgDispatch($db, $in, $act);
  focusDispatch($db, $in, $act);
  tusAvatarDispatch($db, $in, $act);
  if ($act === 'login') {
    $email = $in['email'] ?? '';
    if (!is_string($email)) out(['error' => 'email'], 400);
    $email = strtolower(trim($email));
    viraEmailSetup($db);
    if (viraEmailLimit($db, 'login', substr($email, 0, 190), 60, 15)) out(['error'=>'rate_limit'], 429);
    $bucket = intdiv(time(), 3600);
    $limits = viraLoginKeys($email);
    if (viraLoginReserve($db, $limits, $bucket)) { usleep(700000); out(['error' => 'rate_limit'], 429); }
    $db->beginTransaction();
    $s = $db->prepare('SELECT id, pass FROM users WHERE email = ? FOR UPDATE'); $s->execute([$email]);
    $u = $s->fetch(PDO::FETCH_ASSOC);
    if (!$u || !is_string($in['password'] ?? null) || !password_verify($in['password'], $u['pass'])) { $db->rollBack(); usleep(700000); out(['error' => 'bad_login'], 401); }
    $session = newToken($db, (int)$u['id']);
    $db->commit();
    viraLoginRefund($db, $limits, $bucket);
    viraPruneAuthState($db);
    // Hourly cleanup also runs here, for installs without the reminder cron. A small batch
    // keeps login fast, and a failure must not block the login.
    try { if (viraPruneDue($db)) viraPruneStaleData($db, 1); }
    catch (Throwable $e) { viraLogFailure($e, 'prune', $requestId); }
    out(['token' => $session]);
  }
  if ($act === 'load') {
    $uid = auth($db, $in);
    $r = viraPersonalSnapshot($db, $uid);
    out(['data' => $r['data'], 'rev' => $r['rev']]);
  }
  if ($act === 'save') {
    $uid = auth($db, $in);
    if (!isset($in['data']) || !is_array($in['data']) || array_values($in['data']) !== $in['data']) out(['error' => 'bad_request'], 400);
    if (!isset($in['rev']) || !is_int($in['rev']) || $in['rev'] < 0) out(['error' => 'revision_required'], 400);
    $body = json_encode($in['data'], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    if (strlen($body) > 2000000) out(['error' => 'too_big'], 413);
    $db->beginTransaction();
    // Lock the user row so the first save is serialized too, even without userdata.
    $s = $db->prepare('SELECT id FROM users WHERE id = ? FOR UPDATE'); $s->execute([$uid]);
    if (!$s->fetchColumn()) out(['error' => 'auth'], 401);
    $current = viraPersonalSnapshot($db, $uid, true);
    $rev = $current['rev'];
    if ($in['rev'] !== $rev) out(['error' => 'conflict', 'rev' => $rev, 'data' => $current['data']], 409);
    viraPersonalWrite($db, $uid, $body, $rev + 1, $current['exists']);
    if (reminderPushKey()) reminderSync($db, $uid, $in['data']);
    $db->commit();
    out(['ok' => true, 'rev' => $rev + 1]);
  }
  if ($act === 'logout') {
    auth($db, $in);
    $db->prepare('DELETE FROM tokens WHERE hash = ?')->execute([hash('sha256', $in['token'])]);
    out(['ok' => true]);
  }
  out(['error' => 'bad_request'], 400);
} catch (Throwable $e) {
  if ($e instanceof PDOException && (in_array((int)($e->errorInfo[1] ?? 0), [1205,1213], true) || $e->getCode()==='40001'))
    out(['error'=>'conflict'],409);
  viraLogFailure($e, $act, $requestId);
  if (viraSchemaError($e)) out(['error' => 'schema_required', 'request_id' => $requestId], 503);
  out(['error' => 'server', 'request_id' => $requestId], 500);
}
