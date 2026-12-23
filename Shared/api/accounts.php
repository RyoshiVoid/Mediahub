<?php
// Accounts API.  GET ?a=status.   POST a = login | guest | logout | join | enable (= make the owner account) | me_password | me_display
//   owner only: invite_create | invite_revoke | user_role | user_disable | user_enable | user_delete | user_password | public_url | guest_access | trust_proxy
error_reporting(0); ini_set('display_errors', '0');
require_once __DIR__.'/../authlib.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$a = (string)($_POST['a'] ?? $_GET['a'] ?? 'status'); $POST = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST';
$out = function ($d, $c = 200) { au_json($c, $d); };
$err = function ($m, $c = 400) use ($out) { $out(['error' => $m], $c); };
if ($POST) au_csrf();
$me = acct_current();
function ac_me($u) { return $u ? ['id' => $u['id'], 'name' => $u['name'], 'display' => $u['display'], 'role' => $u['role'], 'via' => $u['via'], 'real' => (int)$u['id'] > 0] : null; }
function ac_lan_ip() { $h = @gethostbyname((string)@gethostname()); return ($h && $h !== gethostname() && strpos($h, '127.') !== 0) ? $h : ''; }
function ac_lists() {
    $db = acct_db(); $o = ['users' => [], 'invites' => []];
    foreach ($db->query('SELECT id,name,display,role,sid,created,last,disabled FROM users ORDER BY role<>\'owner\', id') as $r) $o['users'][] = ['id' => (int)$r['id'], 'name' => $r['name'], 'display' => $r['display'], 'role' => $r['role'], 'sid' => $r['sid'], 'created' => (int)$r['created'], 'last' => (int)$r['last'], 'disabled' => (int)$r['disabled']];
    $now = time();
    foreach ($db->query('SELECT id,role,note,created,expires FROM invites WHERE revoked=0 AND used_by IS NULL AND expires>'.$now.' ORDER BY id DESC') as $r) $o['invites'][] = ['id' => (int)$r['id'], 'role' => $r['role'], 'note' => $r['note'], 'expires' => (int)$r['expires']];
    $o['public_url'] = acct_get('public_url', ''); $o['guess'] = ac_lan_ip(); $o['guest_access'] = acct_guest_ok(); $o['trust_proxy'] = sess_cfg()['trust_proxy'];
    return $o;
}
$owner = $me && $me['role'] === 'owner';
$needOwner = function () use ($owner, $err) { if (!$owner) $err('Only the owner can do this', 403); };

if ($a === 'status') {
    $o = ['ok' => 1, 'on' => true, 'me' => ac_me($me), 'has_owner' => acct_has_owner(), 'guest_access' => acct_guest_ok(), 'https' => acct_https(), 'lan' => au_is_lan(sess_ip()), 'loopback' => acct_loopback_owner(),
        'can_enable' => !acct_has_owner() && $owner];
    $o['warn_http'] = $me && !acct_https() && !au_is_lan(sess_ip());   // signing in over plain http from outside the home network
    if ($owner) $o += ac_lists();
    $out($o);
}
if (!$POST) $err('POST only', 405);

if ($a === 'login') {
    [$u, $e] = acct_check(trim((string)($_POST['name'] ?? '')), (string)($_POST['pw'] ?? ''));
    if (!$u) $err($e, 403);
    if (!headers_sent()) setcookie('hub_guest', '', ['expires' => 1, 'path' => '/']);   // an account replaces the guest session
    acct_start((int)$u['id']); $out(['ok' => 1]);
}
if ($a === 'guest') { if (!acct_guest_start()) $err('Guests are not allowed here', 403); $out(['ok' => 1]); }
if ($a === 'logout') { acct_logout(); $out(['ok' => 1]); }
if ($a === 'join') {
    [$id, $e] = acct_join((string)($_POST['t'] ?? ''), trim((string)($_POST['name'] ?? '')), (string)($_POST['display'] ?? ''), (string)($_POST['pw'] ?? ''));
    if (!$id) $err($e);
    if (!headers_sent()) setcookie('hub_guest', '', ['expires' => 1, 'path' => '/']);
    acct_start($id); $out(['ok' => 1]);
}
if ($a === 'enable') {   // make the owner account: from this computer (or while signed in as the owner)
    if (acct_has_owner()) $err('There is an owner account already');
    if (!$owner) $err('Only the owner can make the owner account (open the hub on the computer it runs on)', 403);
    [$id, $e] = acct_enable(trim((string)($_POST['name'] ?? '')), (string)($_POST['display'] ?? ''), (string)($_POST['pw'] ?? ''));
    if (!$id) $err($e);
    acct_start($id); $out(['ok' => 1]);
}
if (!$me || (int)$me['id'] === 0) $err($me ? 'Sign in with an account first' : 'Sign in first', 401);
if ($a === 'me_password') {
    [$u, $e] = acct_check($me['name'], (string)($_POST['cur'] ?? '')); if (!$u) $err($e === 'Wrong name or password' ? 'The current password is wrong' : $e, 403);
    $new = (string)($_POST['pw'] ?? ''); if ($e = acct_pw_err($new, $me['name'])) $err($e);
    $db = acct_db(); $db->prepare('UPDATE users SET hash=? WHERE id=?')->execute([password_hash($new, PASSWORD_DEFAULT), $me['id']]);
    $keep = preg_match('/^[0-9a-f]{64}$/', (string)($_COOKIE['hub_acct'] ?? '')) ? hash('sha256', $_COOKIE['hub_acct']) : '';
    $db->prepare('DELETE FROM logins WHERE uid=? AND th<>?')->execute([$me['id'], $keep]);   // every other device has to sign in again
    $out(['ok' => 1]);
}
if ($a === 'me_display') { $d = trim(mb_substr((string)($_POST['display'] ?? ''), 0, 40)); if ($d === '') $err('The name is empty'); acct_db()->prepare('UPDATE users SET display=? WHERE id=?')->execute([$d, $me['id']]); $out(['ok' => 1]); }

$needOwner();
$db = acct_db(); $uid = (int)($_POST['id'] ?? 0); $tu = $uid ? acct_row($uid) : null;
if ($a === 'invite_create') {
    [$tok, $e] = acct_invite((string)($_POST['role'] ?? ''), (string)($_POST['note'] ?? ''), (int)($_POST['days'] ?? 7));
    if (!$tok) $err($e); $out(['ok' => 1, 'token' => $tok, 'path' => 'join.php?t='.$tok] + ac_lists());
}
if ($a === 'invite_revoke') { $db->prepare('UPDATE invites SET revoked=1 WHERE id=?')->execute([$uid]); $out(['ok' => 1] + ac_lists()); }
if ($a === 'public_url') { $u = trim((string)($_POST['url'] ?? '')); if ($u !== '' && !preg_match('~^https?://[^\s/]+$~i', rtrim($u, '/'))) $err('Write it like http://192.168.1.20:8099 (no path)'); acct_set('public_url', rtrim($u, '/')); $out(['ok' => 1] + ac_lists()); }
if ($a === 'guest_access') { acct_set('guest_access', ($_POST['on'] ?? '1') === '1' ? '1' : '0'); $out(['ok' => 1] + ac_lists()); }
if ($a === 'trust_proxy') { if (!sess_set_trust(($_POST['on'] ?? '0') === '1')) $err('Could not write storage/sessions.json (is storage/ writable?)', 500); $out(['ok' => 1] + ac_lists()); }
if (!$tu) $err('No such account');
if ($tu['role'] === 'owner' && $a !== 'user_password') $err('The owner account cannot be changed here');
if ($a === 'user_role') { $r = (string)($_POST['role'] ?? ''); if (!in_array($r, ['member', 'guest'], true)) $err('Pick member or guest'); $db->prepare('UPDATE users SET role=? WHERE id=?')->execute([$r, $uid]); $out(['ok' => 1] + ac_lists()); }
if ($a === 'user_disable') { $db->prepare('UPDATE users SET disabled=1 WHERE id=?')->execute([$uid]); $db->prepare('DELETE FROM logins WHERE uid=?')->execute([$uid]); $out(['ok' => 1] + ac_lists()); }
if ($a === 'user_enable') { $db->prepare('UPDATE users SET disabled=0 WHERE id=?')->execute([$uid]); $out(['ok' => 1] + ac_lists()); }
if ($a === 'user_delete') { $db->prepare('DELETE FROM logins WHERE uid=?')->execute([$uid]); $db->prepare('DELETE FROM users WHERE id=?')->execute([$uid]); $out(['ok' => 1] + ac_lists()); }   // their files stay in storage/s/<sid>/
if ($a === 'user_password') {
    $new = (string)($_POST['pw'] ?? ''); if ($e = acct_pw_err($new, $tu['name'])) $err($e);
    $db->prepare('UPDATE users SET hash=? WHERE id=?')->execute([password_hash($new, PASSWORD_DEFAULT), $uid]);
    if ($uid !== $me['id']) $db->prepare('DELETE FROM logins WHERE uid=?')->execute([$uid]);
    $out(['ok' => 1]);
}
$err('Unknown action');
