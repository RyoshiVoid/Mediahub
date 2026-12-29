<?php
// ACCOUNTS - the only way the hub tells people apart. Everybody is one of:
//   * a signed-in account (name + password; invite links from the owner)   roles: owner (one only) > member > guest
//   * an anonymous GUEST: pressed "Continue as guest" on the sign-in page (cookie hub_guest); role guest; needs "guest access" (on by default)
//   * this computer (127.0.0.1, not through a proxy): always the owner, no sign-in needed (also how the first owner account is made, and the way back in when a password is lost)
//   storage/users.db   users, invites, login cookies, failed-login counters, settings   (never downloadable: *.db is blocked by router.php / storage/.htaccess)
//   cookie hub_acct    a random token; only its SHA-256 is stored, so a copy of users.db cannot be used to log in
//   Every one of them owns a "session" (sid): the owner keeps "main" (all files that always lived in storage/), the others get storage/s/<sid>/ (guests: "g<random>").
//   Which request needs which role: acct_need() below.
require_once __DIR__.'/sessions.php';

const ACCT_ROLES = ['guest' => 1, 'member' => 2, 'owner' => 3];
const ACCT_LIFE = 60 * 86400;

function acct_file() { require_once __DIR__.'/dbdir.php'; return db_path('users.db', sess_root()); }
function acct_db() {
    static $p = null; if ($p) return $p;
    @mkdir(sess_root(), 0777, true);
    $p = new PDO('sqlite:'.acct_file());
    $p->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $p->exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=5000');
    $p->exec('CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, display TEXT, role TEXT, hash TEXT, sid TEXT UNIQUE, created INTEGER, last INTEGER, disabled INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS invites(id INTEGER PRIMARY KEY, th TEXT UNIQUE, role TEXT, note TEXT, adopt TEXT, created INTEGER, expires INTEGER, used_by INTEGER, used_at INTEGER, revoked INTEGER DEFAULT 0);
        CREATE TABLE IF NOT EXISTS logins(id INTEGER PRIMARY KEY, th TEXT UNIQUE, uid INTEGER, created INTEGER, last INTEGER, expires INTEGER, ua TEXT, ip TEXT);
        CREATE TABLE IF NOT EXISTS fails(k TEXT PRIMARY KEY, n INTEGER, t INTEGER);
        CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT)');
    return $p;
}
function acct_set($k, $v) { acct_db()->prepare('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)')->execute([$k, (string)$v]); unset($GLOBALS['acct_on_c']); }
function acct_get($k, $d = '') { $s = acct_db()->prepare('SELECT v FROM settings WHERE k=?'); $s->execute([$k]); $v = $s->fetchColumn(); return $v === false ? $d : (string)$v; }

function acct_on() { return true; }   // accounts are the only mode now (kept as a function: older code asks)
function acct_has_owner() { try { return (int)acct_db()->query("SELECT COUNT(*) FROM users WHERE role='owner'")->fetchColumn() === 1; } catch (Throwable $e) { return false; } }
function acct_guest_ok() { return acct_get('guest_access', '1') === '1'; }
function acct_https() { return !empty($_SERVER['HTTPS']) || strtolower((string)($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')) === 'https'; }
function acct_loopback_owner() {   // this computer itself: a DIRECT request from loopback, addressed to localhost. Proxied / tunneled requests never get owner access from headers
    $b = sess_bin($_SERVER['REMOTE_ADDR'] ?? '');   // the socket must come from this computer
    if ($b === null || !(sess_in($b, '127.0.0.0/8') || sess_in($b, '::1'))) return false;
    if (sess_proxied()) return false;   // even with trust_proxy on (that only fixes the visitor address for logs / limits), a forwarded request is somebody else
    return sess_host_loopback();   // a tunnel forwarding a public host name (even without proxy headers) is not the owner
}
function acct_row($id) { $s = acct_db()->prepare('SELECT * FROM users WHERE id=?'); $s->execute([(int)$id]); return $s->fetch(PDO::FETCH_ASSOC) ?: null; }
function acct_pub($u, $via = 'cookie') { return ['id' => (int)$u['id'], 'name' => $u['name'], 'display' => $u['display'], 'role' => $u['role'], 'sid' => $u['sid'], 'via' => $via]; }
function acct_current() {   // the signed-in account / guest / this computer, or null
    static $c = false; if ($c !== false) return $c;
    $c = null;
    $tok = (string)($_COOKIE['hub_acct'] ?? '');
    if (preg_match('/^[0-9a-f]{64}$/', $tok)) {
        $db = acct_db(); $th = hash('sha256', $tok); $now = time();
        $s = $db->prepare('SELECT l.id lid, l.last, l.expires, u.* FROM logins l JOIN users u ON u.id=l.uid WHERE l.th=? AND l.expires>? AND u.disabled=0'); $s->execute([$th, $now]);
        if ($r = $s->fetch(PDO::FETCH_ASSOC)) {
            if ($now - (int)$r['last'] > 3600) {   // sliding: renew at most once an hour
                $db->prepare('UPDATE logins SET last=?, expires=? WHERE id=?')->execute([$now, $now + ACCT_LIFE, $r['lid']]);
                $db->prepare('UPDATE users SET last=? WHERE id=?')->execute([$now, $r['id']]); acct_cookie($tok);
            }
            return $c = acct_pub($r);
        }
    }
    if (acct_loopback_owner()) {
        $o = acct_db()->query("SELECT * FROM users WHERE role='owner' AND disabled=0")->fetch(PDO::FETCH_ASSOC);
        return $c = $o ? acct_pub($o, 'loopback') : ['id' => 0, 'name' => 'owner', 'display' => 'Owner', 'role' => 'owner', 'sid' => 'main', 'via' => 'loopback'];   // no account made yet: this computer is the owner anyway
    }
    $g = (string)($_COOKIE['hub_guest'] ?? '');
    if (preg_match('/^[0-9a-f]{24}$/', $g) && acct_guest_ok()) return $c = ['id' => 0, 'name' => 'guest', 'display' => 'Guest', 'role' => 'guest', 'sid' => 'g'.substr($g, 0, 15), 'via' => 'guest'];
    return null;
}
function acct_guest_start() {   // "Continue as guest": a random cookie = a session of one's own (nothing shared with other guests), no name, no password
    if (!acct_guest_ok()) return false;
    $g = bin2hex(random_bytes(12));
    if (!headers_sent()) setcookie('hub_guest', $g, ['expires' => time() + 180 * 86400, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => acct_https()]);
    $_COOKIE['hub_guest'] = $g; acct_prune_guests(); return true;
}
function acct_prune_guests() {   // guest sessions nobody used for 90 days are deleted (at most once a day)
    $mark = sess_root().'/.guest-prune'; if (is_file($mark) && time() - (int)@filemtime($mark) < 86400) return; @touch($mark);
    foreach (glob(sess_root().'/s/g*', GLOB_ONLYDIR) ?: [] as $d) {
        $new = (int)@filemtime($d); foreach (glob($d.'/*') ?: [] as $f) $new = max($new, (int)@filemtime($f));
        if (time() - $new < 90 * 86400) continue;
        foreach (glob($d.'/*') ?: [] as $f) { if (is_file($f)) @unlink($f); } foreach (glob($d.'/.*') ?: [] as $f) if (is_file($f)) @unlink($f); @rmdir($d);
    }
}
function acct_cookie($tok, $clear = false) {
    if (headers_sent()) return;
    setcookie('hub_acct', $clear ? '' : $tok, ['expires' => $clear ? 1 : time() + ACCT_LIFE, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => acct_https()]);
    if ($clear) unset($_COOKIE['hub_acct']); else $_COOKIE['hub_acct'] = $tok;
}
function acct_start($uid) {   // a new login for this browser
    $db = acct_db(); $tok = bin2hex(random_bytes(32)); $now = time();
    $db->prepare('DELETE FROM logins WHERE expires<?')->execute([$now]);
    $db->prepare('INSERT INTO logins(th,uid,created,last,expires,ua,ip) VALUES(?,?,?,?,?,?,?)')->execute([hash('sha256', $tok), $uid, $now, $now, $now + ACCT_LIFE, mb_substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 160), sess_ip()]);
    $db->prepare('UPDATE users SET last=? WHERE id=?')->execute([$now, $uid]);
    acct_cookie($tok); unset($GLOBALS['acct_cur']);
}
function acct_logout() {
    $tok = (string)($_COOKIE['hub_acct'] ?? '');
    if (preg_match('/^[0-9a-f]{64}$/', $tok)) acct_db()->prepare('DELETE FROM logins WHERE th=?')->execute([hash('sha256', $tok)]);
    acct_cookie('', true); if (!headers_sent()) setcookie('hub_guest', '', ['expires' => 1, 'path' => '/']); unset($_COOKIE['hub_guest']);
}
function acct_role() { $u = acct_current(); return $u ? $u['role'] : 'none'; }   // owner | member | guest | none (not signed in)
function acct_rank() { return ACCT_ROLES[acct_role()] ?? 0; }

/* ---- sign-in throttle (per address + name, per address, per name) ---- */
function acct_wait($keys) {
    $db = acct_db(); $now = time(); $w = 0;
    foreach ($keys as [$k, $lim, $base]) {
        $s = $db->prepare('SELECT n,t FROM fails WHERE k=?'); $s->execute([$k]); $r = $s->fetch(PDO::FETCH_ASSOC);
        if ($r && (int)$r['n'] >= $lim) $w = max($w, (int)$r['t'] + min(3600, $base * (1 << min(7, (int)$r['n'] - $lim))) - $now);
    }
    return max(0, $w);
}
function acct_keys($name) { $ip = sess_ip(); $n = strtolower($name); return [['pair:'.$ip.'|'.$n, 5, 30], ['ip:'.$ip, 12, 30], ['u:'.$n, 40, 300]]; }
function acct_note($keys, $ok) {
    $db = acct_db(); $now = time(); $db->prepare('DELETE FROM fails WHERE t<?')->execute([$now - 86400]);
    foreach ($keys as [$k]) {
        if ($ok) { if (strpos($k, 'pair:') === 0 || strpos($k, 'ip:') === 0) $db->prepare('DELETE FROM fails WHERE k=?')->execute([$k]); continue; }
        $db->prepare('INSERT INTO fails(k,n,t) VALUES(?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1, t=?')->execute([$k, $now, $now]);
    }
}
function acct_check($name, $pw) {   // [user row | null, error]
    $keys = acct_keys($name);
    if (($w = acct_wait($keys)) > 0) return [null, "Too many wrong tries. Wait $w s."];
    $s = acct_db()->prepare('SELECT * FROM users WHERE name=?'); $s->execute([$name]); $u = $s->fetch(PDO::FETCH_ASSOC);
    $ok = password_verify($pw, $u ? $u['hash'] : '$2y$10$usesomesillystringforsalt.OkPzE3v1yJ0nJ1p9o1m3S9XJ4x2uQ2W');   // same work whether the name exists or not
    $ok = $ok && $u && !(int)$u['disabled'];
    acct_note($keys, $ok);
    return $ok ? [$u, ''] : [null, 'Wrong name or password'];
}

/* ---- creating things ---- */
function acct_name_ok($n) { return (bool)preg_match('/^[A-Za-z0-9._-]{2,24}$/', $n); }
function acct_pw_err($pw, $name = '') {
    if (strlen($pw) < 8) return 'The password needs at least 8 characters';
    if (strlen($pw) > 200) return 'That password is too long';
    if (preg_match('/^(.)\1+$/u', $pw) || strtolower($pw) === strtolower($name) || in_array(strtolower($pw), ['password', '12345678', 'qwertyui', 'password1', '123456789', '1234567890'], true)) return 'That password is too easy to guess';
    return '';
}
function acct_create($name, $display, $role, $pw, $sid = null) {   // returns [id, error]
    $db = acct_db();
    if (!acct_name_ok($name)) return [0, 'The name needs 2 to 24 letters, digits, dots, dashes or underscores'];
    if ($e = acct_pw_err($pw, $name)) return [0, $e];
    $display = trim(mb_substr($display, 0, 40)); if ($display === '') $display = $name;
    try {
        $db->prepare('INSERT INTO users(name,display,role,hash,sid,created,last) VALUES(?,?,?,?,?,?,?)')->execute([$name, $display, $role, password_hash($pw, PASSWORD_DEFAULT), $sid === null ? 'tmp'.bin2hex(random_bytes(4)) : $sid, time(), 0]);
    } catch (Throwable $e) { return [0, 'That name is taken']; }
    $id = (int)$db->lastInsertId();
    if ($sid === null) $db->prepare('UPDATE users SET sid=? WHERE id=?')->execute(['u'.$id, $id]);
    return [$id, ''];
}
function acct_enable($name, $display, $pw) {   // the first account = the owner, who keeps all the files that already exist (sid "main")
    if (acct_has_owner()) return [0, 'There is an owner already'];
    return acct_create($name, $display, 'owner', $pw, 'main');
}
function acct_token_hash($t) { return hash('sha256', $t); }
function acct_invite($role, $note, $days) {
    if (!in_array($role, ['member', 'guest'], true)) return [null, 'Pick member or guest'];
    $tok = rtrim(strtr(base64_encode(random_bytes(24)), '+/', '-_'), '=');
    acct_db()->prepare('INSERT INTO invites(th,role,note,adopt,created,expires) VALUES(?,?,?,?,?,?)')->execute([acct_token_hash($tok), $role, mb_substr(trim($note), 0, 60), '', time(), time() + max(1, min(30, $days)) * 86400]);
    return [$tok, ''];
}
function acct_invite_get($tok) {   // a usable invite row, or null
    if (!preg_match('/^[A-Za-z0-9_-]{20,64}$/', (string)$tok)) return null;
    $s = acct_db()->prepare('SELECT * FROM invites WHERE th=? AND revoked=0 AND used_by IS NULL AND expires>?'); $s->execute([acct_token_hash($tok), time()]);
    return $s->fetch(PDO::FETCH_ASSOC) ?: null;
}
function acct_join($tok, $name, $display, $pw) {   // [user id, error]
    $keys = [['ip:'.sess_ip(), 12, 30]];
    if (acct_wait($keys) > 0) return [0, 'Too many tries. Wait a little.'];
    $db = acct_db(); $inv = acct_invite_get($tok);
    if (!$inv) { acct_note($keys, false); return [0, 'This invite link is not valid any more (used, expired or taken back). Ask for a new one.']; }
    $db->exec('BEGIN IMMEDIATE');
    try {
        $inv = acct_invite_get($tok); if (!$inv) { $db->exec('ROLLBACK'); return [0, 'This invite link was just used']; }
        $sid = null;
        [$id, $err] = acct_create($name, $display, $inv['role'], $pw, $sid);
        if ($err) { $db->exec('ROLLBACK'); return [0, $err]; }
        $db->prepare('UPDATE invites SET used_by=?, used_at=? WHERE id=?')->execute([$id, time(), $inv['id']]);
        $db->exec('COMMIT');
    } catch (Throwable $e) { try { $db->exec('ROLLBACK'); } catch (Throwable $x) {} return [0, 'Could not create the account']; }
    return [$id, ''];
}

/* ---- who may do what ---- */
function acct_script() {   // path of the running script relative to the hub folder, e.g. "Video/api.php"
    $root = str_replace('\\', '/', (string)realpath(dirname(__DIR__))); $f = str_replace('\\', '/', (string)realpath($_SERVER['SCRIPT_FILENAME'] ?? ''));
    return ($root !== '' && strncasecmp($f, $root.'/', strlen($root) + 1) === 0) ? substr($f, strlen($root) + 1) : '';
}
function acct_need() {   // the lowest role (1 guest, 2 member, 3 owner) that may make THIS request. Reading and a person's own things (favourites, positions, bookmarks, collections) = guest.
    $f = acct_script(); $m = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST';
    $a = (string)($_GET['a'] ?? $_POST['a'] ?? ''); $op = (string)($_POST['op'] ?? $_GET['op'] ?? '');
    switch ($f) {
        case 'Video/api.php':
            if (in_array($a, ['delete', 'rename', 'dupmerge', 'tagrename', 'tagdelete', 'sortplan', 'sortlog', 'sortrun', 'sortundo', 'sortinbox'], true)) return 3;
            if ($a === 'types' && $m) return 3;
            if ($a === 'spritebg' && $op !== '' && $op !== 'status') return 3;
            if ($a === 'bulk' && $m) { $o = (string)($_POST['op'] ?? ''); return $o === 'fav' ? 1 : (in_array($o, ['delete', 'rename'], true) ? 3 : 2); }
            if (in_array($a, ['tag', 'edit', 'thumb', 'tagkind', 'subup', 'subdel', 'lite', 'audiosw', 'scan'], true) && ($m || $a === 'lite' || $a === 'audiosw' || $a === 'scan')) return 2;
            return 1;
        case 'Shared/api/upload.php': return 3;
        case 'Video/segments.php': return $m ? 2 : 1;
        case 'Video/zip.php': case 'Manga/api/zip.php': return 2;
        case 'Video/selftest.php': case 'Manga/selftest.php': case 'Manga/api/delete.php': case 'Manga/api/sort.php': case 'Shared/bin.php': case 'bin.php': case 'folders.php': case 'Shared/api/backup.php': return 3;
        case 'Manga/api/rename.php': case 'Manga/api/tagop.php': case 'Manga/api/coverpick.php': return 2;
        case 'Manga/api/tagtypes.php': return $m ? (in_array($op, ['assign', 'assignmany', 'retag'], true) ? 2 : 3) : 1;   // giving a tag a type is tagging (member); making / changing the types is the owner's
        case 'Manga/api/library.php': return ($m && in_array($a, ['setmode', 'regroup'], true)) ? 3 : 1;
        case 'Shared/api/dict.php': return $m ? (in_array($a, ['propose'], true) ? 2 : 3) : 1;   // everybody reads; members suggest; the owner changes
        case 'Shared/api/auth.php': return in_array($a, ['perf', 'remote_reset', 'remote_clear', 'remote_stat'], true) ? 3 : 1;   // the data saver choices are everybody's own (see remotelib.php); space, statistics and the speed profile are the owner's
    }
    return 1;
}
function acct_deny_text($need) { return $need >= 3 ? 'Only the owner can do this' : 'Guests can only watch and read, not change things'; }
