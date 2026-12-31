<?php
// Who uploaded what. storage/uploaders.json (videos) and storage/muploaders.json (manga): {"path": "name"}.
// Anything not listed was already in the library, so it belongs to the owner.
function up_file($kind) { return dirname(__DIR__).'/storage/'.($kind === 'manga' ? 'muploaders.json' : 'uploaders.json'); }
function up_owner() {
    static $n = null; if ($n !== null) return $n;
    require_once __DIR__.'/acctlib.php';
    try { $n = (string)acct_db()->query("SELECT display FROM users WHERE role='owner'")->fetchColumn(); } catch (Throwable $e) { $n = ''; }
    return $n = $n !== '' ? $n : 'Owner';
}
function up_map($kind = 'videos', $set = null) { static $c = []; if ($set !== null) return $c[$kind] = $set; if (isset($c[$kind])) return $c[$kind]; $f = up_file($kind); $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; return $c[$kind] = is_array($d) ? $d : []; }
function up_set($kind, $path, $name) { $m = up_map($kind); $m[$path] = $name; up_map($kind, $m); file_put_contents(up_file($kind), json_encode($m, JSON_UNESCAPED_UNICODE), LOCK_EX); }
function up_users() {   // display name => account id, for the profile links
    require_once __DIR__.'/acctlib.php'; $o = [];
    try { foreach (acct_db()->query('SELECT id,display FROM users WHERE disabled=0 ORDER BY role=\'owner\'') as $r) $o[$r['display']] = (int)$r['id']; } catch (Throwable $e) {}
    return (object)$o;
}
function up_name($stored) { static $u = null; if ($u === null) $u = (array)up_users(); return $stored !== null && isset($u[$stored]) ? $stored : up_owner(); }   // a renamed account falls back to the owner (the only uploader for now)
