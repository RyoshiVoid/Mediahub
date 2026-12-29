<?php
// Profiles.  GET ?u=<account id> (default: me) | ?a=people     POST a = bio | avatar (multipart file "avatar") | avatar_remove
error_reporting(0); ini_set('display_errors', '0');
require_once __DIR__.'/../authlib.php'; au_gate_json();
require_once __DIR__.'/../sociallib.php';
if (pdo_sqlite_ready() && is_file(dirname(__DIR__, 2).'/storage/library.db') && empty($_GET['a']) && ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') require_once __DIR__.'/../../Video/lib/db.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
function pf_uploads($display) {   // videos this person uploaded, without the ones the viewer hid
    if (!pdo_sqlite_ready() || !is_file(dirname(__DIR__, 2).'/storage/library.db')) return [];
    require_once __DIR__.'/../../Video/lib/db.php'; require_once __DIR__.'/../../Video/lib/hidden.php'; require_once __DIR__.'/../uploaders.php';
    global $db; $um = up_map(); $o = [];
    foreach ($db->query('SELECT v.id,v.path,v.name FROM videos v WHERE '.hidden_sql($db).' ORDER BY v.mtime DESC') as $r)
        if (up_name($um[$r['path']] ?? null) === $display) { $o[] = ['id' => (int)$r['id'], 'name' => pathinfo($r['name'], PATHINFO_FILENAME)]; if (count($o) >= 200) break; }
    return $o;
}
$out = function ($d, $c = 200) { au_json($c, $d); }; $err = function ($m, $c = 400) use ($out) { $out(['error' => $m], $c); };
$me = acct_current(); if (!$me) $err('Sign in first', 401);
if ((int)$me['id'] === 0 && ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' && ($_GET['a'] ?? '') !== 'people' && empty($_GET['u'])) $out(['ok' => 1, 'anon' => ['role' => $me['role'], 'via' => $me['via'], 'can_create_owner' => $me['via'] === 'loopback' && !acct_has_owner()]]);   // a guest without an account, or this computer before the owner account exists: nothing to show but the way to get one
if ((int)$me['id'] === 0) $err('You need an account for that. Ask the owner for an invite link.', 403);
$POST = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST'; $a = (string)($_POST['a'] ?? $_GET['a'] ?? ''); $sdb = soc_db();
function pf_one($uid, $me) {
    $u = acct_row($uid); if (!$u || ((int)$u['disabled'] && $me['role'] !== 'owner')) return null;
    $p = soc_db()->prepare('SELECT bio,avatar FROM profiles WHERE uid=?'); $p->execute([$uid]); $r = $p->fetch(PDO::FETCH_ASSOC) ?: ['bio' => '', 'avatar' => 0];
    $o = ['id' => (int)$u['id'], 'display' => $u['display'], 'name' => $u['name'], 'role' => $u['role'], 'bio' => (string)$r['bio'], 'av' => (int)$r['avatar'], 'joined' => (int)$u['created'], 'self' => (int)$u['id'] === (int)$me['id'], 'stats' => soc_stats($u)];
    if ($me['role'] === 'owner' || $o['self']) $o['last'] = (int)$u['last'];
    $c = soc_db()->prepare('SELECT scope,target,body,t,created FROM comments WHERE uid=? AND deleted=0 ORDER BY created DESC LIMIT 8'); $c->execute([$uid]); $o['recent'] = [];
    foreach ($c->fetchAll(PDO::FETCH_ASSOC) as $x) $o['recent'][] = ['scope' => $x['scope'], 'target' => (int)$x['target'], 'on' => soc_target_name($x['scope'], $x['target']), 'body' => mb_substr((string)$x['body'], 0, 160), 'created' => (int)$x['created']];
    return $o;
}
if (!$POST) {
    if ($a === 'people') {
        $l = []; foreach (acct_db()->query('SELECT id FROM users WHERE disabled=0 ORDER BY role<>\'owner\', display COLLATE NOCASE') as $r) $l[] = (int)$r['id'];
        $um = soc_user_map($l); $o = []; foreach ($l as $id) if (isset($um[$id])) $o[] = ['id' => $id, 'display' => $um[$id]['display'], 'role' => $um[$id]['role'], 'av' => $um[$id]['av']];
        $out(['ok' => 1, 'people' => $o, 'me' => (int)$me['id']]);
    }
    $uid = (int)(($_GET['u'] ?? '') ?: $me['id']); $o = pf_one($uid, $me); if (!$o) $err('No such person', 404);
    $o['uploads'] = pf_uploads($o['display']);
    $out(['ok' => 1, 'profile' => $o, 'can_avatar' => soc_can_avatar()]);
}
au_csrf();
if ($a === 'bio') {
    $b = trim(mb_substr(str_replace("\r\n", "\n", (string)($_POST['bio'] ?? '')), 0, 300));
    $sdb->prepare('INSERT INTO profiles(uid,bio) VALUES(?,?) ON CONFLICT(uid) DO UPDATE SET bio=excluded.bio')->execute([$me['id'], $b]); $out(['ok' => 1]);
}
if ($a === 'avatar') {
    $f = $_FILES['avatar'] ?? null; if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) $err(($f['error'] ?? 0) === UPLOAD_ERR_INI_SIZE ? 'That picture is too big for this server (see upload_max_filesize)' : 'No picture received');
    if ($f['size'] > 8 * 1024 * 1024) $err('At most 8 MB');
    if ($e = soc_save_avatar($f['tmp_name'], (int)$me['id'])) $err($e); $out(['ok' => 1]);
}
if ($a === 'avatar_remove') { foreach (['webp', 'jpg'] as $e) @unlink(soc_avatar_base($me['id']).'.'.$e); $sdb->prepare('INSERT INTO profiles(uid,avatar) VALUES(?,0) ON CONFLICT(uid) DO UPDATE SET avatar=0')->execute([$me['id']]); $out(['ok' => 1]); }
$err('Unknown action');
