<?php
// COMMENTS + PROFILES (needs accounts: a comment belongs to an account). storage/social.db, avatars in storage/avatars/<account id>.webp (older ones may be .jpg)
// Threads:  video:<video id>   mseries:<manga series node id>   mchapter:<manga chapter node id>    (ids, not paths: they survive renames and moves)
require_once __DIR__.'/acctlib.php';
require_once __DIR__.'/imglib.php';

require_once __DIR__.'/dbdir.php';
function soc_db() {
    static $p = null; if ($p) return $p;
    $p = new PDO('sqlite:'.db_path('social.db', sess_root())); $p->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $p->exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=5000');
    $p->exec('CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY, scope TEXT, target INTEGER, uid INTEGER, body TEXT, t REAL, parent INTEGER, created INTEGER, edited INTEGER DEFAULT 0, deleted INTEGER DEFAULT 0);
        CREATE INDEX IF NOT EXISTS c_thread ON comments(scope, target, created); CREATE INDEX IF NOT EXISTS c_user ON comments(uid, created);
        CREATE TABLE IF NOT EXISTS profiles(uid INTEGER PRIMARY KEY, bio TEXT DEFAULT \'\', avatar INTEGER DEFAULT 0)');
    return $p;
}
function soc_scope_ok($scope) { return in_array($scope, ['video', 'mseries', 'mchapter'], true); }
function soc_target_exists($scope, $id) {   // is there such a video / manga node?
    $id = (int)$id; if ($id <= 0) return false;
    try {
        if ($scope === 'video') { $f = sess_root().'/library.db'; if (!is_file($f)) return false; $p = new PDO('sqlite:'.$f); $s = $p->prepare('SELECT 1 FROM videos WHERE id=?'); }
        else { $f = sess_root().'/manga.db'; if (!is_file($f)) return false; $p = new PDO('sqlite:'.$f); $s = $p->prepare('SELECT 1 FROM nodes WHERE id=?'); }
        $s->execute([$id]); return (bool)$s->fetchColumn();
    } catch (Throwable $e) { return false; }
}
function soc_target_name($scope, $id) {
    try {
        if ($scope === 'video') { $p = new PDO('sqlite:'.sess_root().'/library.db'); $s = $p->prepare('SELECT name FROM videos WHERE id=?'); $s->execute([(int)$id]); $n = $s->fetchColumn(); return $n === false ? '' : trim(preg_replace('/[_.]+/', ' ', pathinfo($n, PATHINFO_FILENAME)));
        }
        $p = new PDO('sqlite:'.sess_root().'/manga.db'); $s = $p->prepare('SELECT title FROM nodes WHERE id=?'); $s->execute([(int)$id]); $n = $s->fetchColumn(); return $n === false ? '' : (string)$n;
    } catch (Throwable $e) { return ''; }
}
function soc_user_map($ids) {   // id => [display, role, name, avatar version]
    $ids = array_values(array_unique(array_map('intval', $ids))); $o = []; if (!$ids) return $o;
    $in = implode(',', $ids);
    foreach (acct_db()->query("SELECT id,display,role,name,disabled FROM users WHERE id IN($in)") as $r) $o[(int)$r['id']] = ['display' => $r['display'], 'role' => $r['role'], 'name' => $r['name'], 'av' => 0];
    foreach (soc_db()->query("SELECT uid,avatar FROM profiles WHERE uid IN($in)") as $r) if (isset($o[(int)$r['uid']])) $o[(int)$r['uid']]['av'] = (int)$r['avatar'];
    return $o;
}
function soc_avatar_dir() { return db_path('avatars', sess_root()); }
function soc_avatar_base($uid) { return soc_avatar_dir().'/'.(int)$uid; }
function soc_avatar_file($uid) {   // existing picture: new WebP first, then older JPEG; returns the .jpg path when there is none yet (callers check is_file)
    $b = soc_avatar_base($uid); foreach (['webp', 'jpg'] as $e) { $f = "$b.$e"; if (is_file($f)) return $f; } return "$b.jpg";
}
function soc_avatar_mime($f) { return strtolower(pathinfo($f, PATHINFO_EXTENSION)) === 'webp' ? 'image/webp' : 'image/jpeg'; }
function soc_can_avatar() { return (img_cwebp_bin() !== '' && function_exists('exec')) || (function_exists('imagecreatefromstring') && function_exists('imagejpeg')); }
function soc_save_avatar($tmp, $uid) {   // any picture -> 192x192 square (WebP via cwebp, else JPEG via GD). '' = ok, else the reason
    $info = @getimagesize($tmp); if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_GIF, IMAGETYPE_WEBP], true)) return 'Use a JPG, PNG, GIF or WEBP picture';
    if ($info[0] * $info[1] > 40000000) return 'That picture is too big';
    $cb = img_cwebp_bin(); $canCw = $cb !== '' && function_exists('exec');
    $gd = function_exists('imagecreatefromstring') && function_exists('imagejpeg'); $typeOk = img_cwebp_type($info[2]);
    if (!$gd && !$canCw) return 'This server has no image tools (cwebp or PHP GD), so pictures cannot be used';
    if (!$gd && !$typeOk) return 'Use a JPG, PNG or WEBP picture';
    $w = $info[0]; $h = $info[1]; $s = min($w, $h); $sx = (int)(($w - $s) / 2); $sy = (int)(($h - $s) / 2);
    @mkdir(soc_avatar_dir(), 0777, true); $base = soc_avatar_base($uid);
    if ($typeOk && $canCw) {   // 1. native cwebp, output WebP
        $f = $base.'.webp'; $t = $f.'.'.getmypid().'.tmp';
        if (img_cwebp_run($tmp, $t, 85, [$sx, $sy, $s, $s], [192, 192])) {
            if (@rename($t, $f) || (@copy($t, $f) && @unlink($t))) {
                @unlink($base.'.jpg');
                soc_db()->prepare('INSERT INTO profiles(uid,avatar) VALUES(?,1) ON CONFLICT(uid) DO UPDATE SET avatar=avatar+1')->execute([$uid]); return '';
            }
        }
        @unlink($t);
    }
    if (!$gd) return 'Could not save the picture (is storage/ writable?)';
    $im = @imagecreatefromstring((string)file_get_contents($tmp)); if (!$im) return 'That picture could not be read';
    $out = imagecreatetruecolor(192, 192);
    imagecopyresampled($out, $im, 0, 0, $sx, $sy, 192, 192, $s, $s);
    $f = $base.'.jpg'; $t = $f.'.'.getmypid().'.tmp';
    $ok = imagejpeg($out, $t, 85) && (@rename($t, $f) || (@copy($t, $f) && @unlink($t)));
    if (!$ok) { @unlink($t); return 'Could not save the picture (is storage/ writable?)'; }
    @unlink($base.'.webp');
    soc_db()->prepare('INSERT INTO profiles(uid,avatar) VALUES(?,1) ON CONFLICT(uid) DO UPDATE SET avatar=avatar+1')->execute([$uid]); return '';
}
function soc_stats($u) {   // numbers about one account (its own favourites are read from its own session files)
    $sid = $u['sid']; $dir = sess_root().($sid === 'main' ? '' : '/s/'.$sid); $o = ['fav_videos' => 0, 'fav_manga' => 0];
    try {
        $f = $sid === 'main' ? sess_root().'/library.db' : $dir.'/user.db';
        if (is_file($f)) { $p = new PDO('sqlite:'.$f); $o['fav_videos'] = (int)$p->query('SELECT COUNT(*) FROM favs')->fetchColumn(); }
    } catch (Throwable $e) {}
    $m = $dir.'/mstate.json'; $d = is_file($m) ? json_decode((string)@file_get_contents($m), true) : null;
    if (is_array($d) && is_array($d['favs'] ?? null)) $o['fav_manga'] = count($d['favs']);
    $s = soc_db()->prepare('SELECT COUNT(*) FROM comments WHERE uid=? AND deleted=0'); $s->execute([(int)$u['id']]); $o['comments'] = (int)$s->fetchColumn();
    return $o;
}
