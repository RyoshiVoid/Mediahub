<?php
require_once __DIR__.'/sessions.php';
require_once __DIR__.'/acctlib.php';   // accounts: sign-in, guests, roles (the only way the hub tells people apart)
require_once __DIR__.'/bundle.php';   // readable asset parts served as one file + their version time
// Include from any endpoint:  require_once <Shared>/authlib.php; au_gate_json();   pages: au_gate_page();   destructive actions: au_confirm();
// Nobody is signed in  ->  pages show the sign-in page (name + password, or "Continue as guest"), API calls answer 401.   Which role a request needs: acct_need().
function au_dir() { return dirname(__DIR__).'/storage'; }
function au_valid() { return (bool)acct_current(); }   // somebody is there: a signed-in account, a guest, or this computer
function au_signed_out() { return !acct_current(); }
function pdo_sqlite_ready() {   // some static PHP builds (e.g. the bundled bin/php) have the driver but do not report the pdo_sqlite extension
    return in_array('sqlite', PDO::getAvailableDrivers(), true);
}
function au_rel() {   // "" for files in the hub folder, "../" for Video/index.php ... : the way back to the hub folder
    $root = str_replace('\\', '/', (string)realpath(dirname(__DIR__))); $f = str_replace('\\', '/', (string)realpath($_SERVER['SCRIPT_FILENAME'] ?? ''));
    if ($root === '' || strncasecmp($f, $root.'/', strlen($root) + 1) !== 0) return '';
    return str_repeat('../', substr_count(substr($f, strlen($root) + 1), '/'));
}
function au_json($code, $d) { if (!headers_sent()) { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); } echo json_encode($d); exit; }
/* ---- CSRF: a page on ANOTHER site must not be able to make your browser POST to the hub (delete / rename / change a password ...). ---- */
function au_is_lan($ip) {   // loopback, private (192.168.x, 10.x, 172.16-31.x), link-local, IPv6 ULA
    $ip = (string)$ip; if (stripos($ip, '::ffff:') === 0) $ip = substr($ip, 7);
    if ($ip === '' || !filter_var($ip, FILTER_VALIDATE_IP)) return true;
    if ($ip === '::1' || preg_match('/^(fe[89ab][0-9a-f]:|f[cd][0-9a-f]{2}:)/i', $ip)) return true;
    return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) === false;
}
function au_csrf() {
    $m = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
    if ($m === 'GET' || $m === 'HEAD' || $m === 'OPTIONS') return;
    $sfs = strtolower((string)($_SERVER['HTTP_SEC_FETCH_SITE'] ?? ''));   // sent by every current browser, cannot be forged by a web page
    if ($sfs !== '') { if ($sfs === 'same-origin' || $sfs === 'none') return; au_json(403, ['error' => 'Cross-site request blocked']); }
    $o = (string)($_SERVER['HTTP_ORIGIN'] ?? ''); if ($o === '') return;   // no Origin = not a browser form / fetch from another site
    $oh = strtolower((string)parse_url($o, PHP_URL_HOST));
    $h = trim(explode(',', (string)($_SERVER['HTTP_X_FORWARDED_HOST'] ?? $_SERVER['HTTP_HOST'] ?? ''))[0]);
    $h = strtolower(preg_replace('/:\d+$/', '', $h)); $h = trim($h, '[]'); $oh = trim($oh, '[]');
    if ($oh === '' || $oh !== $h) au_json(403, ['error' => 'Cross-site request blocked']);
}
function au_role_check($page = false) {   // the role this request needs (acct_need) against the role of the person
    $need = acct_need(); if (acct_rank() >= $need) return;
    if ($page) { au_forbidden_page(acct_deny_text($need)); }
    au_json(403, ['error' => acct_deny_text($need), 'role' => acct_role()]);
}
function au_forbidden_page($msg) {
    http_response_code(403); header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store'); $rel = au_rel();
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><meta name="theme-color" content="#191919"><title>Not allowed</title>'.au_icon_links($rel).'<script src="'.htmlspecialchars($rel.'Shared/js/nozoom.js?v='.(int)@filemtime(__DIR__.'/js/nozoom.js'), ENT_QUOTES).'"></script><link rel="stylesheet" href="'.htmlspecialchars($rel.'Shared/css/guard.css', ENT_QUOTES).'"><link rel="stylesheet" href="'.htmlspecialchars($rel.'Shared/css/claude.css?v='.(int)@filemtime(__DIR__.'/css/claude.css'), ENT_QUOTES).'"></head><body class="au-lockpage"><div class="au-box"><div class="au-logo"></div><h1>Not allowed</h1><p>'.htmlspecialchars($msg).'</p><p><a href="'.htmlspecialchars($rel.'index.php', ENT_QUOTES).'" style="color:inherit">Back to the hub</a></p></div></body></html>'; exit;
}
function au_gate_json() { au_csrf(); if (!au_valid()) au_json(401, ['error' => 'Sign in first', 'locked' => 1, 'login' => 1]); au_role_check(); }
function au_gate_plain() { au_csrf(); if (!au_valid()) { http_response_code(401); header('Content-Type: text/plain'); echo 'Sign in first'; exit; } if (acct_rank() < acct_need()) { http_response_code(403); header('Content-Type: text/plain'); echo acct_deny_text(acct_need()); exit; } }
function au_gate_page() {
    au_htaccess();   // keeps storage/.htaccess hardened (idempotent, only writes when something changed)
    if (au_valid()) { au_role_check(true); return; }
    au_login_page();
}
function au_login_page() {   // nobody is signed in
    http_response_code(401); header('Content-Type: text/html; charset=utf-8'); header('Cache-Control: no-store');
    $rel = au_rel(); $api = $rel.'Shared/api/accounts.php'; $guest = acct_guest_ok();
    echo '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover"><meta name="theme-color" content="#191919"><title>Sign in</title>'
       . au_icon_links($rel)
       . '<script src="'.htmlspecialchars($rel.'Shared/js/nozoom.js?v='.(int)@filemtime(__DIR__.'/js/nozoom.js'), ENT_QUOTES).'"></script>'
       . '<link rel="stylesheet" href="'.htmlspecialchars($rel.'Shared/css/guard.css', ENT_QUOTES).'"><link rel="stylesheet" href="'.htmlspecialchars($rel.'Shared/css/claude.css?v='.(int)@filemtime(__DIR__.'/css/claude.css'), ENT_QUOTES).'"></head><body class="au-lockpage"><form class="au-box" id="f"><div class="au-logo"></div><h1>Sign in</h1>'
       . '<input id="n" type="text" autocomplete="username" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="Name" aria-label="Name" autofocus>'
       . '<input id="p" type="password" autocomplete="current-password" placeholder="Password" aria-label="Password"><button type="submit">Sign in</button><p id="m" role="alert"></p>'
       . ($guest ? '<div class="au-or"><span>or</span></div><button type="button" id="g" class="au-guest">Continue as guest</button><p class="au-fine">Guests can watch and read. To keep your own favourites under a name, ask the owner for an invite link.</p>' : '<p class="au-fine">No account yet? Ask the owner for an invite link.</p>')
       . '</form><script>var A='.json_encode($api).',post=function(b){return fetch(A,{method:"POST",body:b,credentials:"same-origin"}).then(function(r){return r.json()})};'
       . 'document.getElementById("f").onsubmit=function(e){e.preventDefault();var m=document.getElementById("m"),b=new URLSearchParams();b.set("a","login");b.set("name",document.getElementById("n").value.trim());b.set("pw",document.getElementById("p").value);'
       . 'post(b).then(function(d){if(d.ok)location.reload();else{m.textContent=d.error||"Could not sign in";document.getElementById("p").value="";}}).catch(function(){m.textContent="No connection"})};'
       . 'var g=document.getElementById("g");if(g)g.onclick=function(){var b=new URLSearchParams();b.set("a","guest");post(b).then(function(d){if(d.ok)location.reload();else document.getElementById("m").textContent=d.error||"Guests are not allowed here"}).catch(function(){document.getElementById("m").textContent="No connection"})};</script></body></html>';
    exit;
}
/* destructive actions (into / out of the recycle bin ...): signed in, and the role the endpoint needs (acct_need: owner) */
function au_confirm() {
    au_csrf();
    if (!au_valid()) au_json(401, ['error' => 'Sign in first', 'locked' => 1, 'login' => 1]);
    au_role_check();
}
/* ---- media files: Apache must never serve storage/videos etc. directly (Shared/media.php does, after the sign-in check); router.php does the same for "php -S" ---- */
const AU_BEGIN = '# >>> hub-pin (managed, do not edit)';
const AU_END = '# <<< hub-pin';
const AU_HBEGIN = '# >>> hub-harden (managed, do not edit)';
const AU_HEND = '# <<< hub-harden';
function au_media_dirs() { return ['videos', 'web', 'lite', 'thumbs', 'manga', 'mthumbs', 'audio', 'mvar']; }
function au_block_dirs() { return array_merge(au_media_dirs(), ['recycle bin', 'backups']); }   // (backups = the safety copies made before a restore)
function au_block_replace($txt, $b, $e, $body) {
    $txt = preg_replace('/\R?'.preg_quote($b, '/').'.*?'.preg_quote($e, '/').'\R?/s', "\n", $txt); $txt = rtrim($txt)."\n";
    return $body === '' ? $txt : $txt."\n".$b."\n".$body.$e."\n";
}
function au_avatar_rule() { return "<IfModule mod_alias.c>\nRedirectMatch 403 \"(?i)/storage/avatars(/|$)\"\n</IfModule>\n"; }
function au_harden_rules() {   // data files must NEVER be downloadable: users.db holds the accounts and the hashes of the login cookies, library.db is your whole library
    $m = '<FilesMatch "(?i)(\.(json|db|sqlite3?|log|tmp|lock)|^\.mlock)$">';
    return au_avatar_rule()."<IfModule mod_authz_core.c>\n$m\nRequire all denied\n</FilesMatch>\n</IfModule>\n<IfModule !mod_authz_core.c>\n$m\nOrder allow,deny\nDeny from all\n</FilesMatch>\n</IfModule>\n";
}
function au_htaccess() {
    $d = au_dir(); if (!is_dir($d) && !@mkdir($d, 0777, true)) return;
    $f = $d.'/.htaccess'; $old = is_file($f) ? (string)file_get_contents($f) : ''; $new = $old;
    $new = au_block_replace($new, AU_HBEGIN, AU_HEND, au_harden_rules());
    $new = au_block_replace($new, AU_BEGIN, AU_END, "<IfModule mod_alias.c>\nRedirectMatch 403 \"(?i)/storage/(".implode('|', au_block_dirs()).")(/|$)\"\n</IfModule>\n");   // always: files only through Shared/media.php, which asks who you are
    if ($new !== $old) @file_put_contents($f, $new, LOCK_EX);
    $c = $d.'/.canary.json'; if (!is_file($c)) @file_put_contents($c, '{"canary":1}');   // Settings > System tries to download this file: if it works, the folder is NOT protected
}
function au_media_url($rel, $q = '') {   // $rel = "videos/a/b.mp4" (relative to storage/); the URL is relative to a file in a sub-folder (Video/, Manga/). Always through media.php: it knows who is asking.
    return '../Shared/media.php?f='.rawurlencode($rel).($q !== '' ? '&'.$q : '');
}
/* favicon / home-screen icon and the web-app manifest: one logo mark in SVG + PNG, relative to the page */
function au_icon_links($rel = '') {
    $r = htmlspecialchars($rel, ENT_QUOTES);
    return '<link rel="icon" type="image/svg+xml" href="'.$r.'Shared/img/mediahub-mark.svg">'."\n"
         . '<link rel="icon" type="image/png" sizes="32x32" href="'.$r.'Shared/img/mediahub-32.png">'."\n"
         . '<link rel="apple-touch-icon" href="'.$r.'Shared/img/mediahub-180.png">'."\n"
         . '<link rel="manifest" href="'.$r.'Shared/manifest.php">'."\n";
}
/* <head> helper: guard.css + guard.js (privacy blur, panic key, sign-in redirect) and the role of the visitor. Put it right before hub.js. */
function au_boot() {   // FIRST thing in <head>: puts this session's saved look (accent, background, theme, ...) into the browser BEFORE hub.js runs.
    // Without it a new device / cleared browser draws the defaults first, then fetches the saved settings and reloads the page (the flash you could see).
    $f = sess_file('settings-sync.json'); $d = is_file($f) ? json_decode((string)@file_get_contents($f), true) : null; $s = is_array($d['s'] ?? null) ? $d['s'] : []; $o = [];
    foreach ($s as $k => $e) if (preg_match('/^(hub:v1|vt|manga_theme|hubfx|vrem|vspd|vspdr|vrep|vshuf|vauto|vwide|vcc|vfon|ms_goff|ms_next|ms_nextn|ms_scale|ms_size|ms_spd)$/', (string)$k) && empty($e['x']) && is_string($e['v'] ?? null) && strlen($e['v']) < 40000) $o[$k] = $e['v'];
    if (!$o) return;
    echo '<script>(function(){try{if(localStorage.getItem("sync_off")==="1")return;var d='.json_encode($o, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT).';for(var k in d)if(localStorage.getItem(k)===null)localStorage.setItem(k,d[k]);}catch(e){}})();</script>'."\n";   // only keys this browser does not have yet: what is already here is never overwritten
}
function au_head() {
    au_boot();
    au_htaccess(); require_once __DIR__.'/remotelib.php'; $rel = au_rel(); $v = max((int)@filemtime(__DIR__.'/js/guard.js'), (int)@filemtime(__DIR__.'/css/guard.css'));
    $u = acct_current();
    echo au_icon_links($rel);
    echo '<link rel="stylesheet" href="'.htmlspecialchars($rel.'Shared/css/guard.css?v='.$v, ENT_QUOTES).'">'."\n";
    echo '<link rel="stylesheet" href="'.htmlspecialchars($rel.'Shared/css/roles.css?v='.(int)@filemtime(__DIR__.'/css/roles.css'), ENT_QUOTES).'">'."\n";
    echo '<script>document.documentElement.setAttribute("data-role",'.json_encode($u ? $u['role'] : 'guest').');</script>'."\n";
    echo '<script>window.HubAU='.json_encode(['api' => $rel.'Shared/api/auth.php', 'ds' => rm_active(), 'acct' => ['on' => 1, 'name' => $u ? $u['display'] : '', 'role' => $u ? $u['role'] : 'guest', 'via' => $u ? $u['via'] : '', 'real' => $u && (int)$u['id'] > 0], 'api2' => $rel.'Shared/api/accounts.php', 'badges' => (function () { try { return @is_file(au_dir().'/dict.db') ? (function () { require_once __DIR__.'/dict.php'; return dict_badges()['tags']; })() : (object)[]; } catch (Throwable $e) { return (object)[]; } })()]).';</script>'."\n";
    $lv = max(bundle_mtime(__DIR__.'/js/loadmode', 'js'), (int)@filemtime(__DIR__.'/css/loadmode.css'));   // loading modes for slow connections (Settings > Loading)
    echo '<link rel="stylesheet" href="'.htmlspecialchars($rel.'Shared/css/loadmode.css?v='.$lv, ENT_QUOTES).'">'."\n";
    echo '<script src="'.htmlspecialchars($rel.'Shared/js/loadmode.php?v='.$lv, ENT_QUOTES).'"></script>'."\n";
    echo '<link rel="stylesheet" href="'.htmlspecialchars($rel.'Shared/css/badges.css?v='.(int)@filemtime(__DIR__.'/css/badges.css'), ENT_QUOTES).'">'."\n".'<script src="'.htmlspecialchars($rel.'Shared/js/badges.js?v='.(int)@filemtime(__DIR__.'/js/badges.js'), ENT_QUOTES).'"></script>'."\n";
    echo '<script src="'.htmlspecialchars($rel.'Shared/js/guard.js?v='.$v, ENT_QUOTES).'"></script>'."\n";
}
