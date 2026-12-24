<?php
// Email ownership and password recovery for the existing users and tokens tables.
function viraEmailSetup(PDO $db): void {
  $db->exec("CREATE TABLE IF NOT EXISTS email_identity (
    user_id INT PRIMARY KEY, email VARCHAR(190) NOT NULL,
    verified_at DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
  $db->exec("CREATE TABLE IF NOT EXISTS email_requests (
    hash CHAR(64) PRIMARY KEY, kind VARCHAR(12) NOT NULL,
    email VARCHAR(190) NOT NULL, user_id INT NULL, expires_at DATETIME NOT NULL,
    INDEX email_kind (email, kind), INDEX user_kind (user_id, kind), INDEX expiry (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
  $db->exec("CREATE TABLE IF NOT EXISTS email_limits (
    bucket_key CHAR(64) PRIMARY KEY, hits INT NOT NULL, expires_at DATETIME NOT NULL,
    INDEX expiry (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function viraEmailAddress($value): ?string {
  if (!is_string($value)) return null;
  $email = strtolower(trim($value));
  return strlen($email) <= 190 && filter_var($email, FILTER_VALIDATE_EMAIL) ? $email : null;
}

function viraEmailConfig(): ?array {
  $url = defined('EMAIL_PUBLIC_URL') ? EMAIL_PUBLIC_URL : getenv('EMAIL_PUBLIC_URL');
  $from = defined('EMAIL_FROM') ? EMAIL_FROM : getenv('EMAIL_FROM');
  $key = defined('EMAIL_RESEND_API_KEY') ? EMAIL_RESEND_API_KEY : getenv('EMAIL_RESEND_API_KEY');
  $from = viraEmailAddress($from);
  if (!is_string($url) || !$from) return null;
  if ($key && (!is_string($key) || !function_exists('curl_init') || preg_match('/[\r\n]/', $key))) return null;
  if (!$key && !function_exists('mail')) return null;
  $parts = parse_url($url);
  if (!$parts || empty($parts['host']) || isset($parts['query']) || isset($parts['fragment']) ||
      isset($parts['user']) || isset($parts['pass'])) return null;
  $local = in_array($parts['host'], ['localhost', '127.0.0.1', '[::1]'], true);
  if (($parts['scheme'] ?? '') !== 'https' && !($local && ($parts['scheme'] ?? '') === 'http')) return null;
  if (preg_match('/[\r\n]/', $url)) return null;
  return [rtrim($url, '/'), $from, $key ?: null];
}

// Fixed windows are shared across PHP workers. Never store raw addresses or IPs here.
function viraEmailLimit(PDO $db, string $action, string $email, int $ipMax = 30, int $emailMax = 8): bool {
  $window = intdiv(time(), 900);
  $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
  $keys = [
    [hash('sha256', "email-limit:$action:ip:$ip:$window"), $ipMax],
    [hash('sha256', "email-limit:$action:address:$email:$window"), $emailMax]
  ];
  $inc = $db->prepare('INSERT INTO email_limits(bucket_key,hits,expires_at) VALUES(?,1,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE)) ON DUPLICATE KEY UPDATE hits=hits+1');
  $get = $db->prepare('SELECT hits FROM email_limits WHERE bucket_key=?');
  $limited = false;
  foreach ($keys as [$key, $max]) {
    $inc->execute([$key]);
    $get->execute([$key]);
    if ((int)$get->fetchColumn() > $max) $limited = true;
  }
  if (random_int(1, 100) === 1) {
    $db->exec('DELETE FROM email_limits WHERE expires_at < UTC_TIMESTAMP() LIMIT 200');
    $db->exec('DELETE FROM email_requests WHERE expires_at < UTC_TIMESTAMP() LIMIT 200');
  }
  return $limited;
}

function viraEmailSend(array $config, string $kind, string $email, string $token): bool {
  [$base, $from, $key] = $config;
  $subjects = ['signup'=>'تأیید ایمیل حساب', 'reset'=>'بازیابی رمز عبور', 'change'=>'تأیید ایمیل حساب'];
  $link = $base . '/#email-action=' . rawurlencode($kind) . '&token=' . rawurlencode($token);
  $body = "برای ادامه روی لینک زیر بزنید. این لینک تا ۳۰ دقیقه معتبر است.\n\n$link\n\nاگر شما این درخواست را نداده‌اید، این پیام را نادیده بگیرید.";
  if ($key) {
    $curl = curl_init('https://api.resend.com/emails');
    if ($curl === false) return false;
    curl_setopt_array($curl, [
      CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true,
      CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => 12,
      CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
      CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key, 'Content-Type: application/json'],
      CURLOPT_POSTFIELDS => json_encode(['from'=>$from, 'to'=>[$email], 'subject'=>$subjects[$kind], 'text'=>$body], JSON_UNESCAPED_UNICODE)
    ]);
    $response = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    return $response !== false && $status >= 200 && $status < 300;
  }
  $subject = '=?UTF-8?B?' . base64_encode($subjects[$kind]) . '?=';
  $headers = ['From: ' . $from, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8'];
  if (!preg_match('/\A[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\z/', $from)) return false;
  return @mail($email, $subject, $body, implode("\r\n", $headers), '-f' . $from);
}

function viraEmailIssue(PDO $db, array $config, string $kind, string $email, ?int $uid): void {
  $token = bin2hex(random_bytes(32));
  $hash = hash('sha256', $token);
  $db->prepare('INSERT INTO email_requests(hash,kind,email,user_id,expires_at) VALUES(?,?,?,?,DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 MINUTE))')
    ->execute([$hash, $kind, $email, $uid]);
  if (!viraEmailSend($config, $kind, $email, $token)) {
    $db->prepare('DELETE FROM email_requests WHERE hash=?')->execute([$hash]);
    error_log('TusTask email delivery failed for action: ' . $kind);
  }
}

function viraEmailPassword($pass): bool {
  return is_string($pass) && strlen($pass) >= 8 && strlen($pass) <= 72 && !str_contains($pass, "\0");
}

function viraEmailDispatch(PDO $db, array $in, string $act): void {
  if (!in_array($act, ['register','email_reset_request','email_change_request','email_complete','email_status'], true)) return;
  setup($db);
  viraEmailSetup($db);
  if ($act === 'email_status') {
    $uid = auth($db, $in);
    $s = $db->prepare('SELECT 1 FROM email_identity i JOIN users u ON u.id=i.user_id AND u.email=i.email WHERE i.user_id=?');
    $s->execute([$uid]);
    out(['verified'=>(bool)$s->fetchColumn()]);
  }
  if ($act === 'email_complete') {
    if (viraEmailLimit($db, 'complete', '', 60, 100000)) out(['error'=>'rate_limit'], 429);
    $token = $in['token_email'] ?? '';
    $pass = $in['password'] ?? null;
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/D', $token)) out(['error'=>'email_token'], 400);
    $db->beginTransaction();
    $s = $db->prepare('SELECT kind,email,user_id FROM email_requests WHERE hash=? AND expires_at > UTC_TIMESTAMP() FOR UPDATE');
    $hash = hash('sha256', $token);
    $s->execute([$hash]);
    $request = $s->fetch(PDO::FETCH_ASSOC);
    if (!$request) out(['error'=>'email_token'], 400);
    $email = $request['email'];
    $kind = $request['kind'];
    $uid = $request['user_id'] === null ? null : (int)$request['user_id'];
    if ($kind === 'signup') {
      if (!viraEmailPassword($pass)) out(['error'=>'password_policy'], 400);
      $s = $db->prepare('SELECT id FROM users WHERE email=? FOR UPDATE');
      $s->execute([$email]);
      if ($s->fetchColumn()) out(['error'=>'email_token'], 400);
      $db->prepare('INSERT INTO users(email,pass) VALUES(?,?)')->execute([$email, password_hash($pass, PASSWORD_DEFAULT)]);
      $uid = (int)$db->lastInsertId();
    } elseif ($kind === 'reset' || $kind === 'change') {
      if (!$uid) out(['error'=>'email_token'], 400);
      $s = $db->prepare('SELECT email,pass FROM users WHERE id=? FOR UPDATE');
      $s->execute([$uid]);
      $user = $s->fetch(PDO::FETCH_ASSOC);
      if (!$user) out(['error'=>'email_token'], 400);
      if ($kind === 'reset') {
        $s = $db->prepare('SELECT 1 FROM email_identity WHERE user_id=? AND email=?');
        $s->execute([$uid, $email]);
        if ($user['email'] !== $email || !$s->fetchColumn()) out(['error'=>'email_token'], 400);
        if (!viraEmailPassword($pass)) out(['error'=>'password_policy'], 400);
        $db->prepare('UPDATE users SET pass=? WHERE id=?')->execute([password_hash($pass, PASSWORD_DEFAULT), $uid]);
      } else {
        if (!is_string($pass) || !password_verify($pass, $user['pass'])) out(['error'=>'bad_login'], 400);
        $s = $db->prepare('SELECT id FROM users WHERE email=? AND id<>? FOR UPDATE');
        $s->execute([$email, $uid]);
        if ($s->fetchColumn()) out(['error'=>'email_token'], 400);
        $db->prepare('UPDATE users SET email=? WHERE id=?')->execute([$email, $uid]);
      }
      $db->prepare('DELETE FROM tokens WHERE user_id=?')->execute([$uid]);
      $db->prepare('DELETE FROM email_requests WHERE user_id=?')->execute([$uid]);
    } else {
      out(['error'=>'email_token'], 400);
    }
    $db->prepare('INSERT INTO email_identity(user_id,email,verified_at) VALUES(?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE email=VALUES(email), verified_at=VALUES(verified_at)')
      ->execute([$uid, $email]);
    $db->prepare('DELETE FROM email_requests WHERE email=? AND kind=?')->execute([$email, $kind]);
    $db->commit();
    out(['ok'=>true, 'kind'=>$kind]);
  }
  if ($act === 'register' && (!defined('ALLOW_REGISTER') || !ALLOW_REGISTER)) out(['error'=>'closed'], 403);
  $email = viraEmailAddress($in['email'] ?? null);
  if (!$email) out(['error'=>'email'], 400);
  $uid = null;
  $kind = $act === 'register' ? 'signup' : ($act === 'email_reset_request' ? 'reset' : 'change');
  if ($kind === 'change') {
    $uid = auth($db, $in);
    $s = $db->prepare('SELECT pass FROM users WHERE id=?');
    $s->execute([$uid]);
    $pass = $in['password'] ?? null;
    if (!is_string($pass) || !password_verify($pass, (string)$s->fetchColumn())) out(['error'=>'bad_login'], 400);
  }
  $config = viraEmailConfig();
  if (!$config) out(['error'=>'email_unavailable'], 503);
  if (viraEmailLimit($db, $kind, $email)) out(['error'=>'rate_limit'], 429);
  if ($kind === 'signup') {
    $s = $db->prepare('SELECT id FROM users WHERE email=?');
    $s->execute([$email]);
    if (!$s->fetchColumn()) viraEmailIssue($db, $config, $kind, $email, null);
  } elseif ($kind === 'reset') {
    $s = $db->prepare('SELECT u.id FROM users u JOIN email_identity i ON i.user_id=u.id AND i.email=u.email WHERE u.email=?');
    $s->execute([$email]);
    $id = $s->fetchColumn();
    if ($id) viraEmailIssue($db, $config, $kind, $email, (int)$id);
  } else {
    $s = $db->prepare('SELECT id FROM users WHERE email=? AND id<>?');
    $s->execute([$email, $uid]);
    if (!$s->fetchColumn()) viraEmailIssue($db, $config, $kind, $email, $uid);
  }
  // Keep the response the same for known and unknown addresses and mail failures.
  out(['ok'=>true]);
}
