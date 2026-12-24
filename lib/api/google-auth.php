<?php

function viraGoogleRequest(string $url, array $headers, ?array $body = null): array {
  $http = ['header' => $headers, 'timeout' => 10, 'follow_location' => 0];
  if ($body !== null) {
    $http['method'] = 'POST';
    $http['content'] = http_build_query($body, '', '&', PHP_QUERY_RFC3986);
  }
  $response = @file_get_contents($url, false, stream_context_create(['http' => $http]));
  $data = $response === false ? null : json_decode($response, true);
  if (!is_array($data)) out(['error' => 'google_failed'], 502);
  return $data;
}

function viraGoogleDispatch(PDO $db, array $in, string $act): void {
  if ($act !== 'google_start' && $act !== 'google_finish') return;
  $client = getenv('GOOGLE_OAUTH_CLIENT_ID');
  $secret = getenv('GOOGLE_OAUTH_CLIENT_SECRET');
  $redirect = getenv('GOOGLE_OAUTH_REDIRECT_URI');
  if (!$client || !$secret || !$redirect) out(['error' => 'google_unavailable'], 503);

  if (!session_start([
    'name' => 'ViraGoogleOAuth',
    'use_strict_mode' => 1,
    'use_only_cookies' => 1,
    'cookie_httponly' => true,
    'cookie_samesite' => 'Lax',
    'cookie_secure' => parse_url($redirect, PHP_URL_SCHEME) === 'https',
  ])) out(['error' => 'google_failed'], 500);

  if ($act === 'google_start') {
    $state = bin2hex(random_bytes(32));
    $verifier = bin2hex(random_bytes(32));
    $_SESSION['google_flow'] = ['state' => $state, 'verifier' => $verifier, 'expires' => time() + 600];
    session_write_close();
    $challenge = rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');
    $query = http_build_query([
      'client_id' => $client, 'redirect_uri' => $redirect, 'response_type' => 'code',
      'scope' => 'openid email', 'prompt' => 'select_account', 'state' => $state,
      'code_challenge' => $challenge, 'code_challenge_method' => 'S256',
    ], '', '&', PHP_QUERY_RFC3986);
    out(['url' => 'https://accounts.google.com/o/oauth2/v2/auth?' . $query]);
  }

  $flow = $_SESSION['google_flow'] ?? null;
  $state = $in['state'] ?? null;
  $code = $in['code'] ?? null;
  if (!$flow || $flow['expires'] < time() || !is_string($state) || !hash_equals($flow['state'], $state)
      || !is_string($code) || $code === '' || strlen($code) > 2048) {
    session_write_close();
    out(['error' => 'google_failed'], 400);
  }
  unset($_SESSION['google_flow']);
  session_write_close();

  $tokens = viraGoogleRequest('https://oauth2.googleapis.com/token', ['Content-Type: application/x-www-form-urlencoded'], [
    'client_id' => $client, 'client_secret' => $secret, 'redirect_uri' => $redirect,
    'code' => $code, 'code_verifier' => $flow['verifier'], 'grant_type' => 'authorization_code',
  ]);
  $access = $tokens['access_token'] ?? null;
  if (!is_string($access) || !preg_match('/^[A-Za-z0-9._~+\/=-]+$/D', $access)) out(['error' => 'google_failed'], 502);
  $identity = viraGoogleRequest('https://openidconnect.googleapis.com/v1/userinfo', ['Authorization: Bearer ' . $access]);
  $email = strtolower($identity['email'] ?? '');
  if (($identity['email_verified'] ?? false) !== true || !str_ends_with($email, '@gmail.com')
      || strlen($email) > 190 || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    out(['error' => 'google_gmail_required'], 403);
  }

  setup($db);
  viraEmailSetup($db);
  $db->beginTransaction();
  $user = $db->prepare('SELECT id FROM users WHERE email=? FOR UPDATE');
  $user->execute([$email]);
  $uid = (int)$user->fetchColumn();
  if ($uid) {
    $verified = $db->prepare('SELECT 1 FROM email_identity WHERE user_id=? AND email=? FOR UPDATE');
    $verified->execute([$uid, $email]);
    if (!$verified->fetchColumn()) out(['error' => 'google_link_required'], 403);
  } else {
    if (!defined('ALLOW_REGISTER') || !ALLOW_REGISTER) out(['error' => 'closed'], 403);
    $password = password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);
    $db->prepare('INSERT INTO users(email,pass) VALUES(?,?)')->execute([$email, $password]);
    $uid = (int)$db->lastInsertId();
    $db->prepare('INSERT INTO email_identity(user_id,email,verified_at) VALUES(?,?,UTC_TIMESTAMP())')->execute([$uid, $email]);
  }
  $token = newToken($db, $uid);
  $db->commit();
  out(['token' => $token, 'email' => $email]);
}
