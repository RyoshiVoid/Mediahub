<?php
// SESSIONS - where one person keeps their own things.
// Who someone is is decided by the ACCOUNT (Shared/acctlib.php): a signed-in account, an anonymous guest (cookie), or this computer (the owner).
// Each of them has one "session": its own favourites, recently watched, watch positions, bookmarks, stats, collections and synced settings. The library itself
// (videos, manga, tags) is shared. The owner is the session "main" and keeps using the files that always lived in storage/; everybody else keeps theirs in storage/s/<id>/.
// (Addresses no longer decide anything. This file still knows how to read the visitor's address, and whether to believe a proxy: storage/sessions.json = {"trust_proxy":true}.)
if (defined('HUB_SESSIONS')) return;
define('HUB_SESSIONS', 1);

function sess_root() { return dirname(__DIR__).'/storage'; }

/* ---- configuration (only: do we believe a proxy / tunnel that runs on this computer?) ---- */
function sess_cfg($fresh = false) {
    static $c = null; if ($c !== null && !$fresh) return $c;
    $f = sess_root().'/sessions.json'; $d = is_file($f) ? json_decode((string)@file_get_contents($f), true) : null;
    return $c = ['trust_proxy' => is_array($d) && !empty($d['trust_proxy'])];
}
function sess_set_trust($on) {   // atomic
    $f = sess_root().'/sessions.json'; $t = $f.'.'.getmypid().'.tmp'; @mkdir(sess_root(), 0777, true);
    if (@file_put_contents($t, json_encode(['trust_proxy' => (bool)$on]), LOCK_EX) === false) return false;
    if (!@rename($t, $f)) { $ok = @copy($t, $f); @unlink($t); if (!$ok) return false; }
    sess_cfg(true); return true;
}

/* ---- addresses ---- */
function sess_bin($ip) {   // 4 bytes for IPv4 (also ::ffff:1.2.3.4), 16 bytes for IPv6, null when it is no address
    $ip = trim((string)$ip, " \t[]"); if ($ip === '') return null;
    $b = @inet_pton($ip); if ($b === false) return null;
    if (strlen($b) === 16 && substr($b, 0, 12) === "\0\0\0\0\0\0\0\0\0\0\xff\xff") $b = substr($b, 12);
    return $b;
}
function sess_range($t) {   // "10.0.0.5" | "10.0.0.1 - 10.0.0.254" | "10.0.0.0/24"  ->  [first, last] as binary strings, or null
    $t = trim(str_replace(["\u{2013}", "\u{2014}"], '-', (string)$t));
    if ($t === '') return null;
    if (strpos($t, '/') !== false) {
        $p = explode('/', $t, 2); $b = sess_bin($p[0]); $n = trim($p[1]);
        if ($b === null || $n === '' || !preg_match('/^[0-9]+$/', $n)) return null;
        $n = (int)$n; if ($n > strlen($b) * 8) return null;
        $lo = ''; $hi = '';
        for ($i = 0; $i < strlen($b); $i++) {
            $k = max(0, min(8, $n - $i * 8)); $m = $k <= 0 ? 0 : (($k >= 8) ? 255 : ((0xFF << (8 - $k)) & 0xFF));
            $lo .= chr(ord($b[$i]) & $m); $hi .= chr(ord($b[$i]) | (~$m & 0xFF));
        }
        return [$lo, $hi];
    }
    if (strpos($t, '-') !== false) {
        $p = explode('-', $t, 2); $a = sess_bin($p[0]); $b = sess_bin($p[1]);
        if ($a === null || $b === null || strlen($a) !== strlen($b)) return null;
        return strcmp($a, $b) <= 0 ? [$a, $b] : [$b, $a];
    }
    $b = sess_bin($t); return $b === null ? null : [$b, $b];
}
function sess_in($bin, $r) { $x = sess_range($r); return $x && strlen($x[0]) === strlen($bin) && strcmp($bin, $x[0]) >= 0 && strcmp($bin, $x[1]) <= 0; }
function sess_local($bin) {   // this computer, or an address of a private network (only those may name the real visitor through a proxy)
    foreach (['127.0.0.0/8', '10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '::1', 'fc00::/7'] as $r) if (sess_in($bin, $r)) return true;
    return false;
}
function sess_proxied() {   // any header a proxy / tunnel adds. Even when trust_proxy is off, these must stop a loopback request being taken for the owner
    foreach (['HTTP_X_FORWARDED_FOR', 'HTTP_X_FORWARDED_HOST', 'HTTP_X_FORWARDED_PROTO', 'HTTP_X_FORWARDED_PORT', 'HTTP_X_FORWARDED_SERVER',
        'HTTP_X_REAL_IP', 'HTTP_X_CLIENT_IP', 'HTTP_TRUE_CLIENT_IP', 'HTTP_CF_CONNECTING_IP', 'HTTP_CF_RAY', 'HTTP_CF_VISITOR', 'HTTP_CF_IPCOUNTRY',
        'HTTP_FORWARDED', 'HTTP_VIA', 'HTTP_X_ORIGINAL_FORWARDED_FOR', 'HTTP_X_FORWARDED'] as $h) if (isset($_SERVER[$h])) return true;
    return false;
}
function sess_host() {   // the name the browser asked for (Host header, lowercase, port removed); '' when absent or malformed
    $h = trim((string)($_SERVER['HTTP_HOST'] ?? ''));
    if ($h === '') return '';
    if ($h[0] === '[') {
        $p = strpos($h, ']'); if ($p === false) return '';
        $host = substr($h, 1, $p - 1); $rest = substr($h, $p + 1);
        if ($rest !== '' && !preg_match('/^:\d+$/', $rest)) return '';
    } elseif (preg_match('/^([^:]+):\d+$/', $h, $m)) $host = $m[1];
    elseif (strpos($h, ':') === false) $host = $h;
    else return '';
    return strtolower(rtrim($host, '.'));
}
function sess_host_loopback() {   // addressed to this computer (localhost / 127.x / ::1), not to a public tunnel host name
    $h = sess_host(); if ($h === '') return false;
    if ($h === 'localhost' || substr($h, -10) === '.localhost') return true;
    $b = sess_bin($h); return $b !== null && (sess_in($b, '127.0.0.0/8') || sess_in($b, '::1'));
}
function sess_addr($v) {   // one address from a forwarding header (plain, ip:port, [v6]:port, quoted) -> canonical text or null
    $v = trim((string)$v, " \t\r\n\"");
    if ($v === '') return null;
    if ($v[0] === '[') {
        $p = strpos($v, ']'); if ($p === false) return null;
        $host = substr($v, 1, $p - 1); $rest = substr($v, $p + 1);
        if ($rest !== '' && !preg_match('/^:\d+$/', $rest)) return null;
        $b = sess_bin($host);
    } elseif (preg_match('/^([^:]+):\d+$/', $v, $m)) $b = sess_bin($m[1]);
    else $b = sess_bin($v);
    return $b === null ? null : inet_ntop($b);
}
function sess_forwarded_ip() {   // the visitor address named by a trusted proxy on THIS computer (trust_proxy + loopback REMOTE_ADDR), or null
    if (!sess_cfg()['trust_proxy']) return null;
    $rb = sess_bin($_SERVER['REMOTE_ADDR'] ?? '');
    if ($rb === null || !(sess_in($rb, '127.0.0.0/8') || sess_in($rb, '::1'))) return null;
    if (isset($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $l = array_map('trim', explode(',', (string)$_SERVER['HTTP_X_FORWARDED_FOR']));   // the LAST entry is the one our own proxy added
        return sess_addr(end($l));
    }
    if (isset($_SERVER['HTTP_CF_CONNECTING_IP'])) return sess_addr($_SERVER['HTTP_CF_CONNECTING_IP']);
    if (isset($_SERVER['HTTP_TRUE_CLIENT_IP'])) return sess_addr($_SERVER['HTTP_TRUE_CLIENT_IP']);
    if (isset($_SERVER['HTTP_X_REAL_IP'])) return sess_addr($_SERVER['HTTP_X_REAL_IP']);
    if (isset($_SERVER['HTTP_X_CLIENT_IP'])) return sess_addr($_SERVER['HTTP_X_CLIENT_IP']);
    if (isset($_SERVER['HTTP_FORWARDED'])) {   // RFC 7239: last element, its for= parameter
        $parts = preg_split('/,(?=(?:[^"]*"[^"]*")*[^"]*$)/', (string)$_SERVER['HTTP_FORWARDED']);
        $last = end($parts);
        foreach (explode(';', (string)$last) as $kv) if (preg_match('/^\s*for\s*=\s*(.*?)\s*$/i', $kv, $m)) return sess_addr($m[1]);
    }
    return null;
}
function sess_ip() {   // the visitor's address. Behind your own proxy / tunnel turn on "trust_proxy" so the address the proxy saw is used.
    static $ip = null; if ($ip !== null) return $ip;
    $ip = (string)($_SERVER['REMOTE_ADDR'] ?? '');
    $f = sess_forwarded_ip(); if ($f !== null) $ip = $f;
    return $ip;
}
function sess_id() {
    static $id = null; if ($id !== null) return $id;
    if (PHP_SAPI === 'cli') return $id = 'main';   // a command-line tool (convert.php ...): the owner's files
    require_once __DIR__.'/acctlib.php';
    $u = acct_current(); return $id = $u ? $u['sid'] : 'anon';   // 'anon' = nobody signed in (the gate stops the request): nothing is read or written for it
}
function sess_is_owner() { return sess_id() === 'main'; }
function sess_name() { require_once __DIR__.'/acctlib.php'; $u = acct_current(); return $u ? $u['display'] : 'Guest'; }

/* ---- where a session keeps its things ---- */
function sess_dir() {
    $id = sess_id(); $d = sess_root().($id === 'main' ? '' : '/s/'.$id);
    if ($id !== 'main' && $id !== 'anon' && !is_dir($d)) @mkdir($d, 0775, true);   // 'anon' = not signed in: nothing is ever written for it
    return $d;
}
function sess_file($name) { return sess_dir().'/'.$name; }                       // absolute path of one of this session's files
function sess_rel($name) { $id = sess_id(); return $id === 'main' ? $name : 's/'.$id.'/'.$name; }   // the same, relative to storage/ (for cache fingerprints)
function sess_tag() { $id = sess_id(); return $id === 'main' ? '' : '-'.$id; }   // suffix for cache names

/* Video: a session other than the owner has its OWN favs + recent tables. Its connection is that small database as "main" with the shared library attached
   as "lib", so every query of the hub finds videos / tags / meta in the library and favs / recent in the session's own database. */
function sess_user_pdo($libFile) {
    $p = new PDO('sqlite:'.sess_file('user.db'));
    $p->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $p->exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA temp_store=MEMORY; PRAGMA cache_size=-32768');
    if ((int)$p->query('PRAGMA user_version')->fetchColumn() < 1000) {
        $p->exec('CREATE TABLE IF NOT EXISTS favs(video_id INTEGER PRIMARY KEY, status TEXT, ts INTEGER); CREATE TABLE IF NOT EXISTS recent(video_id INTEGER PRIMARY KEY, ts INTEGER); PRAGMA user_version=1000');
    }
    $p->exec("ATTACH DATABASE '".str_replace("'", "''", $libFile)."' AS lib");
    return $p;
}
function sess_user_db_file() { return is_file(sess_file('user.db')) ? sess_file('user.db') : null; }
function sess_fav_count($db) {   // number of favourite videos of THIS session, asked on a plain connection to library.db (dashboard, home chips)
    try {
        if (sess_is_owner()) return (int)$db->query('SELECT COUNT(*) FROM favs')->fetchColumn();
        $f = sess_user_db_file(); if (!$f) return 0;
        $db->exec("ATTACH DATABASE '".str_replace("'", "''", $f)."' AS u");
        return (int)$db->query('SELECT COUNT(*) FROM u.favs')->fetchColumn();
    } catch (Throwable $e) { return 0; }
}
