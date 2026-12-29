<?php
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0'); ini_set('log_errors', '1'); ini_set('error_log', dirname(__DIR__).'/storage/error.log');   // errors go to storage/error.log, never into the JSON
require_once __DIR__.'/../Shared/authlib.php'; au_gate_json();
require __DIR__.'/lib/db.php';
require_once __DIR__.'/lib/hidden.php';
require_once __DIR__.'/../Shared/uploaders.php';
require __DIR__.'/../Shared/binlib.php';
require_once __DIR__.'/../Shared/cachelib.php';
require_once __DIR__.'/lib/lite.php';
require_once __DIR__.'/lib/jobs.php';
require_once __DIR__.'/lib/dictsync.php';
require_once __DIR__.'/lib/vsort.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$a = $_GET['a'] ?? 'list';
rules_sync($db); dict_sync_video($db); vres_sync($db);   // the name dictionary + the resolution tag: pick up renamed / new files before anything is read
if (PHP_SAPI === 'cli-server' && ($_SERVER['REQUEST_METHOD'] === 'POST' || $a === 'rev')) { ob_start(); $GLOBALS['hub_ob'] = ob_get_level(); }   // buffered, so hub_finish_response() can send it before the slow clean-up (lib/db.php)
if ($_SERVER['REQUEST_METHOD'] === 'POST') register_shutdown_function(function () use ($db) { hub_finish_response(); try { rules_sync($db); dict_sync_video($db); } catch (Throwable $e) {} });
elseif ($a === 'rev') register_shutdown_function('hub_finish_response');
elseif (PHP_SAPI === 'cli-server' && !defined('HUB_GZ') && function_exists('ob_gzhandler') && stripos((string)($_SERVER['HTTP_ACCEPT_ENCODING'] ?? ''), 'gzip') !== false && !headers_sent()) ob_start('ob_gzhandler');   // lists / tags / facets are big JSON: send them compressed (router.php does it already: HUB_GZ; this line is for a php -S started without the router, Apache does it by itself)

function shape($db, $rows, $slim = false) {   // $slim (the list of cards, &slim=1): only what a card needs. The player asks a=video for the rest (play, orig, lite, enh, vars)
    global $root;
    $tm = []; $fm = []; $sm = []; $dm = [];   // $sm = folder ("system") tags: they come from the folder names;  $dm = tags of the name dictionary (removable) with the reason
    if ($rows) {
        $ids = implode(',', array_map('intval', array_column($rows, 'id')));
        foreach ($db->query("SELECT video_id,tag,lvl FROM tags WHERE video_id IN($ids) ORDER BY lvl=0, lvl, tag") as $r) { $tm[$r['video_id']][] = $r['tag']; if ($r['lvl'] != 0 && $r['lvl'] != -2) $sm[$r['video_id']][] = $r['tag']; }
        foreach ($db->query("SELECT video_id,tag,why FROM dwhy WHERE video_id IN($ids)") as $r) $dm[$r['video_id']][$r['tag']] = $r['why'];
        foreach ($db->query("SELECT video_id,status FROM favs WHERE video_id IN($ids)") as $r) $fm[$r['video_id']] = (string)$r['status'];
    }
    $base = dirname(__DIR__).'/storage/'; $out = []; $gone = []; $vix = $slim ? null : variants_index();
    foreach ($rows as $r) {
        if ($root && !is_file("$root/{$r['path']}")) { $gone[] = $r['id']; continue; }   // deleted or moved: drop it from the library right away
        $h = md5($r['path']); $wf = derived_file('web', $r['path']); $web = (bool)$wf; $lt = $enh = null; $vars = [];
        if (!$slim) {
            $lf = derived_file('lite', $r['path']); $lt = $lf ? ['url' => derived_url('lite', $lf), 'size' => (int)filesize($lf)] : null;
            $ef = derived_file('web', $r['path'], ' [enhanced]'); $enh = $ef ? ['url' => derived_url('web', $ef), 'size' => (int)filesize($ef)] : null;
            foreach ($vix['by_src'][$r['path']] ?? [] as $m) if ($root && is_file("$root/{$m['path']}")) $vars[] = ['h' => (int)$m['h'], 'label' => (string)$m['label'], 'url' => au_media_url('videos/'.$m['path'], 'm='.(int)filemtime("$root/{$m['path']}")), 'size' => (int)filesize("$root/{$m['path']}")];
        }
        $out[] = [
            'id' => (int)$r['id'], 'file' => $r['name'],
            'name' => trim(preg_replace('/[_.]+/', ' ', pathinfo($r['name'], PATHINFO_FILENAME))),
            'ext' => strtolower(pathinfo($r['name'], PATHINFO_EXTENSION)),
            'size' => (int)$r['size'], 'dur' => (float)($r['dur'] ?? 0), 'w' => (int)($r['w'] ?? 0), 'h' => (int)($r['h'] ?? 0), 'vc' => (string)($r['vc'] ?? ''), 'ac' => (string)($r['ac'] ?? ''),
            'thumb' => ($tfm = @filemtime($base."thumbs/$h.jpg")) ? au_media_url("thumbs/$h.jpg", "m=$tfm") : 'thumb.php?id='.$r['id'].'&v='.substr($h, 0, 8),
        ] + ($slim ? ['slim' => 1] : [
            'play' => $web ? derived_url('web', $wf) : au_media_url('videos/'.$r['path']), 'orig' => au_media_url('videos/'.$r['path']),
            'lite' => $lt, 'enh' => $enh, 'vars' => $vars,
        ]) + [
            'web' => $web, 'tags' => $tm[$r['id']] ?? [], 'sys' => $sm[$r['id']] ?? [], 'dict' => (object)($dm[$r['id']] ?? []), 'shared' => (int)($r['sh'] ?? 0),
            'fav' => isset($fm[$r['id']]), 'st' => $fm[$r['id']] ?? '', 'artist' => (string)(vart_all()[$r['path']] ?? ''), 'by' => up_name(up_map()[$r['path']] ?? null),
        ];
    }
    if ($gone && $root && is_dir($root)) purge($db, $gone);
    return $out;
}
function vname($file) { return trim(preg_replace('/[_.]+/', ' ', pathinfo($file, PATHINFO_FILENAME))); }
function eptoks($name) {   // "kaede-to-suzu-2-720p-h1x.mp4" -> text and number pieces: ["kaede to suzu", 2, ""]; noise like 720p / h1x / x265 / 10bit is dropped first
    $s = mb_strtolower(pathinfo($name, PATHINFO_FILENAME));
    $s = preg_replace('/\b(?:\d{3,4}p|\d{3,4}x\d{3,4}|[xh]\.?26[45]|\d{1,2}[ -]?bit|\d+(?:\.\d+)?fps|[hv]\d{1,2}x)\b|\[[0-9a-f]{8}\]/iu', ' ', $s) ?? $s;
    $out = [];
    foreach (preg_split('/(\d+)/', $s, -1, PREG_SPLIT_DELIM_CAPTURE) as $i => $x) $out[] = $i % 2 ? (int)$x : trim(preg_replace('/[\s._-]+/u', ' ', $x));
    return $out;
}
function ep_list($target, $cands) {   // videos of the same folder whose names differ ONLY in one number = episodes of one series
    $T = eptoks($target['name']); $n = count($T); $diffs = []; $tk = [];
    foreach ($cands as $c) {
        if ((int)$c['id'] === (int)$target['id']) continue;
        $C = eptoks($c['name']); if (count($C) !== $n) continue;
        $same = true; $D = [];
        for ($i = 0; $i < $n; $i++) {
            if ($C[$i] === $T[$i]) continue;
            if ($i % 2 === 0) { $same = false; break; }   // different words = a different series
            $D[] = $i;
        }
        if ($same && $D) { $diffs[$c['id']] = $D; $tk[$c['id']] = $C; }
    }
    if (!$diffs) return [];
    $cnt = [];
    foreach ($diffs as $D) foreach ($D as $i) $cnt[$i] = ($cnt[$i] ?? 0) + 1;
    $pos = null;
    foreach ($cnt as $i => $k) if ($pos === null || $k > $cnt[$pos] || ($k === $cnt[$pos] && $i > $pos)) $pos = $i;   // the number that changes most often is the episode number
    $list = [['id' => (int)$target['id'], 'ep' => $T[$pos], 'name' => vname($target['name'])]];
    foreach ($cands as $c) if (isset($diffs[$c['id']]) && $diffs[$c['id']] === [$pos]) $list[] = ['id' => (int)$c['id'], 'ep' => $tk[$c['id']][$pos], 'name' => vname($c['name'])];
    if (count($list) < 2) return [];
    usort($list, fn($p, $q) => $p['ep'] <=> $q['ep'] ?: $p['id'] <=> $q['id']);
    return $list;
}
function bad_name($n) { return $n === '' || $n === '.' || $n === '..' || preg_match('#[\\\\/:*?"<>|]#', $n) || preg_match('/[. ]$/', $n); }
function move_file($from, $to) {   // rename (retried while Windows lets go of the file); onto ANOTHER DRIVE rename cannot work: copy, check the size, then delete the original
    $same = (@stat($from)['dev'] ?? 0) === (@stat(dirname($to))['dev'] ?? 0);
    if ($same) { for ($i = 0; $i < 12; $i++) { if (@rename($from, $to)) return true; clearstatcache(); usleep(300000); } return false; }
    if (@copy($from, $to) && filesize($to) === filesize($from)) { for ($i = 0; $i < 12; $i++) { if (@unlink($from)) return true; clearstatcache(); usleep(300000); } }
    @unlink($to); return false;   // (the half-done copy is removed again: the original stays where it was)
}
function ass_to_vtt($t) {   // .ass / .ssa -> WebVTT: the text and the times; the styling and the drawing commands are dropped
    $fmt = null; $in = false; $cues = [];
    $tm = function ($s) { return preg_match('/^(\d+):(\d{2}):(\d{2})[.:](\d{1,3})$/', trim($s), $m) ? [$m[1] * 3600 + $m[2] * 60 + $m[3] + (int)str_pad($m[4], 2, '0') / 100, sprintf('%02d:%02d:%02d.%03d', $m[1], $m[2], $m[3], (int)str_pad(substr($m[4], 0, 2), 2, '0') * 10)] : null; };
    foreach (explode("\n", str_replace("\r", '', $t)) as $ln) {
        $ln = trim($ln); if ($ln === '') continue;
        if ($ln[0] === '[') { $in = strcasecmp($ln, '[Events]') === 0; continue; }
        if (!$in) continue;
        if (stripos($ln, 'Format:') === 0) { $fmt = array_map(fn($x) => strtolower(trim($x)), explode(',', substr($ln, 7))); continue; }
        if (!$fmt || stripos($ln, 'Dialogue:') !== 0) continue;
        $n = count($fmt); $f = explode(',', ltrim(substr($ln, 9)), $n); if (count($f) < $n) continue;
        $row = []; foreach ($fmt as $k => $nm) $row[$nm] = $f[$k];
        $s = $tm($row['start'] ?? ''); $e = $tm($row['end'] ?? ''); if (!$s || !$e || $e[0] <= $s[0]) continue;
        $x = preg_replace('/\{[^}]*\}/', '', (string)($row['text'] ?? '')); $x = str_replace(['\\N', '\\n', '\\h'], ["\n", "\n", ' '], $x); $x = trim($x); if ($x === '') continue;
        $cues[] = [$s[0], $s[1], $e[1], str_replace('-->', '->', $x)];
    }
    usort($cues, fn($a, $b) => $a[0] <=> $b[0]); $o = "WEBVTT\n\n";
    foreach ($cues as $c) $o .= $c[1] . ' --> ' . $c[2] . "\n" . $c[3] . "\n\n";
    return $o;
}
function sub_embedded($rel, $id) {   // text subtitle tracks inside the video file (mkv, mp4 ...): [['k' => N-th subtitle stream, 'label' => ...]]; the ffprobe answer is kept per video
    global $root, $cfg; $file = "$root/$rel"; if (!is_file($file) || !function_exists('ffprobe_ok') || !ffprobe_ok()) return [];
    if (!in_array(strtolower(pathinfo($file, PATHINFO_EXTENSION)), ['mkv', 'mp4', 'm4v', 'mov', 'webm', 'ts', 'm2ts', 'avi'], true)) return [];
    $dir = __DIR__.'/../storage/subs-x'; @mkdir($dir, 0777, true); $cj = "$dir/".(int)$id.'.json'; $mt = (int)@filemtime($file);
    $c = is_file($cj) ? json_decode((string)@file_get_contents($cj), true) : null;
    if (!is_array($c) || ($c['m'] ?? 0) !== $mt) {
        $o = []; $rc = 1; @exec(sprintf('"%s" -v error -select_streams s -show_entries stream=index,codec_name:stream_tags=language,title -of json %s 2>&1', $cfg['ffprobe'] ?? 'ffprobe', escapeshellarg($file)), $o, $rc);
        $j = $rc === 0 ? json_decode(implode("\n", $o), true) : null; $list = [];
        foreach (($j['streams'] ?? []) as $k => $s) {
            if (!in_array((string)($s['codec_name'] ?? ''), ['subrip', 'srt', 'ass', 'ssa', 'mov_text', 'webvtt', 'text'], true)) continue;   // pictures (PGS, DVD) cannot be shown as text
            $t = $s['tags'] ?? []; $lab = trim(((string)($t['language'] ?? '')) . ' ' . ((string)($t['title'] ?? ''))); $list[] = ['k' => $k, 'label' => $lab !== '' ? $lab : 'Track ' . ($k + 1)];
        }
        $c = ['m' => $mt, 's' => $list]; @file_put_contents($cj, json_encode($c, JSON_UNESCAPED_UNICODE));
    }
    return $c['s'];
}
function subs_added() { $f = __DIR__.'/../storage/subs/_added.json'; return is_file($f) ? (json_decode((string)@file_get_contents($f), true) ?: []) : []; }   // the subtitle files added from the player (only these can be deleted from the player)
function sub_list($dir, $set = null) {   // the subtitle files of one folder, listed ONCE per request (a sort of thousands of videos used to list the folder again for every video)
    static $c = [];
    if ($set !== null) { $c[$dir] = $set; return; }
    if (!isset($c[$dir])) { $o = []; foreach ((@scandir($dir) ?: []) as $f) if (in_array(strtolower(pathinfo($f, PATHINFO_EXTENSION)), ['vtt', 'srt', 'ass', 'ssa'], true)) $o[] = $f; $c[$dir] = $o; }
    return $c[$dir];
}
function sub_files($rel) {   // subtitle files next to a video: "Name.srt", "Name.en.vtt" ...
    global $root; $dir = dirname("$root/$rel"); $stem = mb_strtolower(pathinfo($rel, PATHINFO_FILENAME)); $out = [];
    foreach (sub_list($dir) as $f) { $b = mb_strtolower(pathinfo($f, PATHINFO_FILENAME)); if ($b === $stem || strpos($b, $stem.'.') === 0) $out[] = $f; }
    sort($out); return $out;
}
function sub_entries($rel, $id) {   // every subtitle of a video: the files next to it + the ones added in the player when that folder cannot be written to (storage/subs/<id>/)
    global $root; $dir = dirname("$root/$rel"); $o = [];
    foreach (sub_files($rel) as $f) $o[] = ['path' => "$dir/$f", 'name' => $f, 'side' => 1];
    $ud = __DIR__.'/../storage/subs/'.(int)$id;
    foreach ((@scandir($ud) ?: []) as $f) { $e = strtolower(pathinfo($f, PATHINFO_EXTENSION)); if (in_array($e, ['vtt', 'srt', 'ass', 'ssa'], true)) $o[] = ['path' => "$ud/$f", 'name' => $f, 'side' => 0]; }
    foreach (sub_embedded($rel, $id) as $x) $o[] = ['path' => '', 'name' => $x['label'], 'side' => 2, 'k' => $x['k']];   // built into the video file
    return $o;
}
function vname_same($db, $id, $stem) { $st = $db->prepare('SELECT name FROM videos WHERE id=?'); $st->execute([$id]); $n = $st->fetchColumn(); return $n !== false && trim($stem) === pathinfo($n, PATHINFO_FILENAME); }
function do_rename($db, $root, $id, $stem) {   // returns '' on success, otherwise the reason
    $st = $db->prepare('SELECT path,name FROM videos WHERE id=?'); $st->execute([$id]); $r = $st->fetch(PDO::FETCH_ASSOC);
    if (!$r || !$root) return 'Video not found';
    $stem = trim($stem);
    if ($stem === pathinfo($r['name'], PATHINFO_FILENAME)) return '';
    if ($stem === '' || $stem === '.' || $stem === '..' || preg_match('#[\\\\/:*?"<>|]#', $stem)) return 'That name has characters Windows does not allow';
    $ext = pathinfo($r['name'], PATHINFO_EXTENSION); $new = $stem.($ext ? ".$ext" : '');
    $dir = dirname($r['path']); $newRel = ($dir === '.' ? '' : "$dir/").$new;
    return do_move($db, $root, $id, $newRel);
}
function do_move($db, $root, $id, $newRel, $mk = false) {   // a video gets a new path (new name and / or new folder). Everything that follows the file follows it. '' = done, otherwise the reason
    $st = $db->prepare('SELECT path,name FROM videos WHERE id=?'); $st->execute([$id]); $r = $st->fetch(PDO::FETCH_ASSOC);
    if (!$r || !$root) return 'Video not found';
    if ($newRel === $r['path']) return '';
    if (file_exists("$root/$newRel") && strtolower($newRel) !== strtolower($r['path'])) return 'A file with that name already exists';
    if ($mk && !is_dir(dirname("$root/$newRel")) && !@mkdir(dirname("$root/$newRel"), 0777, true)) return 'The folder could not be created';
    $subs = sub_files($r['path']); $done = false;
    for ($i = 0; $i < 12 && !$done; $i++) { $done = @rename("$root/{$r['path']}", "$root/$newRel"); if (!$done) { clearstatcache(); usleep(300000); } }   // Windows may still be closing the video
    if (!$done) return 'Windows says the file is still in use. Close other tabs or players using it and try again.';
    $new = basename($newRel); $oldStem = pathinfo($r['name'], PATHINFO_FILENAME); $newStem = pathinfo($new, PATHINFO_FILENAME);
    $od = dirname($r['path']); $od = $od === '.' ? '' : "$od/"; $nd = dirname($newRel); $nd = $nd === '.' ? '' : "$nd/";
    foreach ($subs as $sf) { $nsf = $newStem.substr($sf, strlen($oldStem)); if (!file_exists("$root/$nd$nsf") && @rename("$root/$od$sf", "$root/$nd$nsf")) { sub_list(rtrim("$root/$od", '/'), array_values(array_diff(sub_list(rtrim("$root/$od", '/')), [$sf]))); sub_list(rtrim("$root/$nd", '/'), array_merge(sub_list(rtrim("$root/$nd", '/')), [$nsf])); } }   // subtitles keep following their video (and the per-request folder lists follow them)
    $b = dirname(__DIR__).'/storage/'; $o = md5($r['path']); $n = md5($newRel);
    foreach (["thumbs/$o.jpg" => "thumbs/$n.jpg", "web/$o.mp4" => "web/$n.mp4", "lite/$o.mp4" => "lite/$n.mp4"] as $f => $t) if (is_file($b.$f)) rename($b.$f, $b.$t);
    move_derived($r['path'], $newRel);   // converted / enhanced / light copies with real names, and the resized copies
    $db->prepare('UPDATE videos SET path=?,name=?,sk=? WHERE id=?')->execute([$newRel, $new, sortkey($newRel), $id]);
    backup_move($r['path'], $newRel); bump($db); backup_soon($db);
    try { dict_db()->prepare('UPDATE OR IGNORE excl SET target=? WHERE target=?')->execute(['v:'.$newRel, 'v:'.$r['path']]); } catch (Throwable $e) {}   // "never tag this here" follows the file
    return '';
}

if (in_array($a, ['sortplan', 'sortrun', 'sortundo', 'sortlog', 'sortinbox'], true)) {   // sorting into the dictionary's folders (page: dictionary.php). Moving is for the owner.
    if ($a !== 'sortplan' && $a !== 'sortlog' && !sess_is_owner()) { echo json_encode(['error' => 'Only the owner can sort files']); exit; }
    if ($a === 'sortplan') { $p = vsort_plan($db, $root); $p['total'] = count($p['rows']); $p['rows'] = array_slice($p['rows'], 0, 500); $p['skipped'] = array_slice($p['skipped'], 0, 100); echo json_encode($p, JSON_UNESCAPED_UNICODE); exit; }
    if ($a === 'sortlog') { echo json_encode(['inbox' => vsort_inbox(), 'batches' => array_values(array_reverse(array_filter(sort_log(), fn($b) => $b['src'] === 'video')))], JSON_UNESCAPED_UNICODE); exit; }
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') { echo json_encode(['error' => 'POST only']); exit; }
    if ($a === 'sortinbox') { $in = trim(str_replace('\\', '/', (string)($_POST['inbox'] ?? '')), '/'); if (preg_match('#(^|/)\.\.(/|$)#', $in) || ($in !== '' && !is_dir("$root/$in"))) { echo json_encode(['error' => 'That folder does not exist in the video library']); exit; } dict_put('sort_inbox_video', $in); echo json_encode(['inbox' => $in]); exit; }
    if ($a === 'sortrun') { echo json_encode(vsort_run($db, $root, !empty($_POST['all']) ? null : array_values(array_filter(array_map('intval', explode(',', (string)($_POST['ids'] ?? '')))))), JSON_UNESCAPED_UNICODE); exit; }
    echo json_encode(vsort_undo($db, $root, (string)($_POST['batch'] ?? '')), JSON_UNESCAPED_UNICODE); exit;
}
if ($a === 'audios' || $a === 'audiosw') {   // audio tracks of a video / a copy of it that plays another track (ffmpeg -c copy in the background, kept in storage/audio)
    $aid = (int)($_GET['id'] ?? 0); $st = $db->prepare('SELECT path FROM videos WHERE id=?'); $st->execute([$aid]); $arel = $st->fetchColumn(); $afile = $arel && $root ? "$root/$arel" : '';
    if (!$afile || !is_file($afile)) { echo json_encode(['error' => 'Video not found']); exit; }
    if ($a === 'audios') {
        $o = []; $rc = 1; @exec(sprintf('"%s" -v error -select_streams a -show_entries stream=index,codec_name,channels:stream_tags=language,title -of json %s 2>&1', $cfg['ffprobe'] ?? 'ffprobe', escapeshellarg($afile)), $o, $rc);
        $j = $rc === 0 ? json_decode(implode("\n", $o), true) : null; $tr = [];
        foreach (($j['streams'] ?? []) as $n => $s) { $t = $s['tags'] ?? []; $tr[] = ['n' => $n, 'lang' => (string)($t['language'] ?? ''), 'title' => (string)($t['title'] ?? ''), 'codec' => (string)($s['codec_name'] ?? ''), 'ch' => (int)($s['channels'] ?? 0)]; }
        echo json_encode(['tracks' => $tr]); exit;
    }
    $n = max(0, min(31, (int)($_GET['n'] ?? 0))); $dir = __DIR__.'/../storage/audio'; @mkdir($dir, 0777, true);
    $out = "$dir/{$aid}_$n.mp4"; $part = "$dir/{$aid}_$n.part.mp4";
    if (is_file($out) && filemtime($out) >= filemtime($afile)) { echo json_encode(['ready' => 1, 'url' => au_media_url("audio/{$aid}_$n.mp4", 'm='.filemtime($out))]); exit; }
    if (is_file($part) && time() - filemtime($part) < 600) { echo json_encode(['working' => 1]); exit; }   // already being made (a part file that grows is fresh)
    @unlink($part); $ff = sprintf('"%s" -v error -y -i %s -map 0:v:0 -map 0:a:%d -c copy -movflags +faststart -f mp4 %s', $cfg['ffmpeg'], escapeshellarg($afile), $n, escapeshellarg($part));
    if (DIRECTORY_SEPARATOR === '\\') { $cmd = 'cmd /c ""'.$cfg['ffmpeg'].'" -v error -y -i '.escapeshellarg($afile).' -map 0:v:0 -map 0:a:'.$n.' -c copy -movflags +faststart -f mp4 '.escapeshellarg($part).' && move /Y '.escapeshellarg($part).' '.escapeshellarg($out).'"'; pclose(popen('start /B "" '.$cmd, 'r')); }
    else { pclose(popen("($ff && mv ".escapeshellarg($part).' '.escapeshellarg($out).') >/dev/null 2>&1 &', 'r')); }
    echo json_encode(['working' => 1]); exit;
}
if (in_array($a, ['variants', 'convert', 'resize', 'enhance', 'jobstatus', 'jobcancel', 'derived', 'cleanup', 'convcfg', 'lowbitrate'], true)) { require __DIR__.'/lib/convapi.php'; exit; }
if ($a === 'lite') {   // a light copy of one video for slow Wi-Fi (ffmpeg in the background, see Video/lib/lite.php). Answers: ready | working (+ pct) | busy | error
    $lid = (int)($_GET['id'] ?? 0); $st = $db->prepare('SELECT path,COALESCE(dur,0) dur,COALESCE(h,0) h FROM videos WHERE id=?'); $st->execute([$lid]); $lr = $st->fetch(PDO::FETCH_ASSOC);
    $lfile = $lr && $root ? "$root/{$lr['path']}" : ''; if (!$lfile || !is_file($lfile)) { echo json_encode(['error' => 'Video not found']); exit; }
    $lh = md5($lr['path']); $ldir = __DIR__.'/../storage/lite'; @mkdir($ldir, 0777, true); $lout = "$ldir/$lh.mp4"; $lpart = "$ldir/$lh.part.mp4"; $lprog = "$ldir/$lh.prog"; $lerr = "$ldir/$lh.err";
    if (is_file($lout) && filemtime($lout) >= filemtime($lfile)) { echo json_encode(['ready' => 1, 'url' => au_media_url("lite/$lh.mp4", 'm='.filemtime($lout)), 'size' => (int)filesize($lout)]); exit; }
    if (is_file($lpart) && time() - filemtime($lpart) < 180) { echo json_encode(['working' => 1, 'pct' => round(lite_pct($lprog, (float)$lr['dur']), 3)]); exit; }   // already being made
    if (is_file($lerr) && filesize($lerr) > 0 && empty($_GET['retry'])) { echo json_encode(['error' => 'ffmpeg could not make the copy: '.trim(mb_substr((string)file_get_contents($lerr), 0, 240))]); exit; }
    if (lite_busy($ldir, "$lh.part.mp4")) { echo json_encode(['busy' => 1]); exit; }   // one at a time: two encodes would only slow each other (and your PC) down
    @unlink($lpart); @unlink($lprog); @unlink($lerr); $largs = lite_args($lfile, $lpart, $lprog, (int)$lr['h']); $ff = $cfg['ffmpeg'] ?? 'ffmpeg'; $lfb = '';
    if (in_array(conv_cfg()['hw'], ['auto', 'vaapi'], true) && ($lvd = lite_vaapi_dev()) !== '') { $lfb = $largs; $largs = lite_args_vaapi($lfile, $lpart, $lprog, (int)$lr['h'], $lvd); }   // Settings > Conversion > graphics card: encode on the card, the CPU command is the fallback
    pclose(popen(lite_shell($ff, $largs, $lpart, $lout, $lprog, $lerr, DIRECTORY_SEPARATOR === '\\', $lfb), 'r'));
    echo json_encode(['working' => 1, 'pct' => 0]); exit;
}
if ($a === 'subs' || $a === 'sub') {   // list the subtitles of a video / send one of them as WebVTT (SRT is converted on the fly)
    $st = $db->prepare('SELECT path FROM videos WHERE id=?'); $st->execute([(int)($_GET['id'] ?? 0)]); $rel = $st->fetchColumn();
    $fs = $rel && $root ? sub_entries($rel, (int)($_GET['id'] ?? 0)) : [];
    if ($a === 'subs') {
        $o = []; $vs = pathinfo($rel ?: '', PATHINFO_FILENAME);
        $ad = subs_added();
        foreach ($fs as $i => $e) { if ($e['side'] === 2) { $o[] = ['n' => $i, 'label' => $e['name'] . ' (built in)', 'emb' => 1]; continue; } $b = pathinfo($e['name'], PATHINFO_FILENAME); $lab = $e['side'] ? ltrim(mb_substr($b, mb_strlen($vs)), '.') : $b; $o[] = ['n' => $i, 'label' => $lab !== '' ? $lab : 'Subtitles', 'del' => isset($ad[$e['path']]) ? 1 : 0]; }
        echo json_encode(['subs' => $o]); exit;
    }
    $f = $fs[(int)($_GET['n'] ?? 0)] ?? null; $path = $f ? $f['path'] : '';
    if ($f && $f['side'] === 2) {   // a track inside the video: ffmpeg takes it out once, the .vtt is kept in storage/subs-x
        $vf = "$root/$rel"; $xd = __DIR__.'/../storage/subs-x'; @mkdir($xd, 0777, true); $path = "$xd/".(int)$_GET['id'].'_'.$f['k'].'.vtt';
        if (!is_file($path) || filemtime($path) < (int)@filemtime($vf)) {
            set_time_limit(300); $tmp = "$path.part.vtt"; @unlink($tmp); $o = []; $rc = 1;
            @exec(sprintf('"%s" -v error -y -i %s -map 0:s:%d -f webvtt %s 2>&1', $cfg['ffmpeg'] ?? 'ffmpeg', escapeshellarg($vf), (int)$f['k'], escapeshellarg($tmp)), $o, $rc);
            if ($rc === 0 && is_file($tmp)) rename($tmp, $path); else { @unlink($tmp); http_response_code(404); exit; }
        }
    }
    if (!$f || !is_file($path) || filesize($path) > 3000000) { http_response_code(404); exit; }
    $t = file_get_contents($path);
    if (strncmp($t, "\xEF\xBB\xBF", 3) === 0) $t = substr($t, 3);
    if (!mb_check_encoding($t, 'UTF-8')) $t = mb_convert_encoding($t, 'UTF-8', 'Windows-1252');
    if (in_array(strtolower(pathinfo($path, PATHINFO_EXTENSION)), ['ass', 'ssa'], true)) $t = ass_to_vtt($t);
    if (strncmp(ltrim($t), 'WEBVTT', 6) !== 0) $t = "WEBVTT\n\n".preg_replace('/(\d{2}:\d{2}:\d{2}),(\d{3})/', '$1.$2', str_replace("\r", '', $t));
    header('Content-Type: text/vtt; charset=utf-8'); echo $t; exit;
}
if ($a === 'subup' && $_SERVER['REQUEST_METHOD'] === 'POST') {   // add a subtitle file chosen on this device (.srt / .vtt): saved next to the video, or in storage/subs when that folder is read-only
    $id = (int)($_POST['id'] ?? 0); $st = $db->prepare('SELECT path FROM videos WHERE id=?'); $st->execute([$id]); $rel = $st->fetchColumn(); $fl = $_FILES['file'] ?? null;
    $bad = function ($m) { echo json_encode(['error' => $m]); exit; };
    if (!$rel || !$root) $bad('That video is not in the library.');
    if (!$fl || ($fl['error'] ?? 1) !== UPLOAD_ERR_OK) $bad('No file received (is it bigger than the upload limit of PHP?).');
    $ext = strtolower(pathinfo((string)$fl['name'], PATHINFO_EXTENSION)); if (!in_array($ext, ['srt', 'vtt', 'ass', 'ssa'], true)) $bad('Only .srt, .vtt, .ass and .ssa subtitle files.');
    if ($fl['size'] > 3000000) $bad('That file is too big for a subtitle (3 MB max).');
    $t = (string)file_get_contents($fl['tmp_name']); if (strpos($t, '-->') === false && stripos($t, 'Dialogue:') === false) $bad('That does not look like a subtitle file.');
    $stem = pathinfo($rel, PATHINFO_FILENAME); $lab = pathinfo((string)$fl['name'], PATHINFO_FILENAME);
    if ($stem !== '' && mb_stripos($lab, $stem) === 0) $lab = mb_substr($lab, mb_strlen($stem));   // "Movie.en.srt" -> "en"
    $lab = trim(mb_substr(trim(preg_replace('/[^\p{L}\p{N} _\-]+/u', ' ', $lab)), 0, 40)); if ($lab === '') $lab = 'Added';
    $dir = dirname("$root/$rel"); $side = is_dir($dir) && is_writable($dir);
    if (!$side) { $dir = __DIR__.'/../storage/subs/'.$id; @mkdir($dir, 0777, true); }
    $mk = function ($l) use ($side, $dir, $stem, $ext) { return $side ? "$dir/$stem.$l.$ext" : "$dir/$l.$ext"; };
    $dest = $mk($lab); for ($k = 2; file_exists($dest) && $k < 50; $k++) $dest = $mk("$lab $k");
    if (!@move_uploaded_file($fl['tmp_name'], $dest) && !@copy($fl['tmp_name'], $dest)) $bad('Could not save the file (no permission to write there).');
    @chmod($dest, 0664); $ad = subs_added(); $ad[$dest] = 1; @mkdir(__DIR__.'/../storage/subs', 0777, true); @file_put_contents(__DIR__.'/../storage/subs/_added.json', json_encode($ad, JSON_UNESCAPED_UNICODE)); $n = 0; foreach (sub_entries($rel, $id) as $i => $e) if ($e['path'] === $dest) $n = $i;
    echo json_encode(['ok' => 1, 'n' => $n]); exit;
}
if ($a === 'subdel' && $_SERVER['REQUEST_METHOD'] === 'POST') {   // remove a subtitle that was added from the player (nothing else can be deleted here)
    $id = (int)($_POST['id'] ?? 0); $st = $db->prepare('SELECT path FROM videos WHERE id=?'); $st->execute([$id]); $rel = $st->fetchColumn();
    $e = $rel && $root ? (sub_entries($rel, $id)[(int)($_POST['n'] ?? -1)] ?? null) : null; $ad = subs_added();
    if (!$e || $e['side'] === 2 || empty($ad[$e['path']])) { echo json_encode(['error' => 'Only subtitles added from the player can be deleted here.']); exit; }
    if (is_file($e['path']) && !@unlink($e['path'])) { echo json_encode(['error' => 'Could not delete the file (no permission).']); exit; }
    unset($ad[$e['path']]); @file_put_contents(__DIR__.'/../storage/subs/_added.json', json_encode($ad ?: new stdClass, JSON_UNESCAPED_UNICODE)); echo json_encode(['ok' => 1]); exit;
}
if ($a === 'scan') { $added = scan($db); require_once __DIR__.'/lib/sprite.php'; spritebg_start($added > 0); echo json_encode(['added' => $added]); exit; }   // after a scan the missing seek-bar previews are made in the background
if ($a === 'spritebg') {   // the background preview maker: op = status | start | stop | off | on
    require_once __DIR__.'/lib/sprite.php'; $sd = __DIR__.'/../storage/'; $op = $_GET['op'] ?? 'status';
    if ($op === 'start') { @unlink($sd.'spritebg.off'); spritebg_start(true); }
    elseif ($op === 'stop') touch($sd.'spritebg.stop');
    elseif ($op === 'off') { touch($sd.'spritebg.off'); touch($sd.'spritebg.stop'); }
    elseif ($op === 'on') @unlink($sd.'spritebg.off');
    $s = spritebg_state(); $s['running'] = spritebg_running() ? 1 : 0; $s['off'] = is_file($sd.'spritebg.off') ? 1 : 0; echo json_encode($s); exit;
}
if ($a === 'scanstat') {   // is a library scan running (here or started by the auto scan), how far is it
    $f = __DIR__ . '/../storage/scanprog.json'; $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; $d = is_array($d) ? $d : ['run' => 0];
    if (!empty($d['run']) && time() - (int)($d['t'] ?? 0) > 180) $d['run'] = 0;   // a scan that died: not "running" for ever
    header('Cache-Control: no-store'); echo json_encode($d); exit;
}
if ($a === 'rev') {   // ?ids= = the cards on screen: any whose file is gone are dropped right now (and their thumbnails deleted)
    $gone = [];
    register_shutdown_function(function () use ($db) { hub_finish_response(); try { autoscan($db); sweep_cache($db); } catch (Throwable $e) {} });   // the library scan runs AFTER the answer was sent: it can take minutes on a big library and nobody waits for it
    $ids = array_slice(array_values(array_filter(array_map('intval', explode(',', $_GET['ids'] ?? '')))), 0, 200);
    if ($ids && $root && is_dir($root)) {
        $in = implode(',', $ids); $have = [];
        foreach ($db->query("SELECT id,path FROM videos WHERE id IN($in)") as $r) { $have[] = (int)$r['id']; if (!is_file("$root/{$r['path']}")) $gone[] = (int)$r['id']; }
        $missing = array_values(array_diff($ids, $have));   // rows already removed elsewhere
        if ($gone) purge($db, $gone);
        $gone = array_merge($gone, $missing);
    }
    echo json_encode(['rev' => rev($db), 'gone' => $gone]); exit;
}
if ($a === 'video') {
    $st = $db->prepare('SELECT v.* FROM videos v WHERE v.id=? AND '.hidden_sql($db)); $st->execute([(int)($_GET['id'] ?? 0)]);
    echo json_encode(['video' => shape($db, $st->fetchAll(PDO::FETCH_ASSOC))[0] ?? null]); exit;
}
if ($a === 'cards') {   // slim card data for a few ids: the probe loop updates only the cards whose info changed
    $ids = array_slice(array_values(array_unique(array_filter(array_map('intval', explode(',', $_GET['ids'] ?? ''))))), 0, 200);
    if (!$ids) { echo json_encode(['videos' => []]); exit; }
    $rows = $db->query('SELECT v.* FROM videos v WHERE v.id IN('.implode(',', $ids).') AND '.hidden_sql($db))->fetchAll(PDO::FETCH_ASSOC);
    echo json_encode(['videos' => shape($db, $rows, true)]); exit;
}
if ($a === 'tag' && $_SERVER['REQUEST_METHOD'] === 'POST') {
    $t = slug($_POST['tag'] ?? ''); $id = (int)($_POST['id'] ?? 0);
    $st = $db->prepare('SELECT 1 FROM videos WHERE id=?'); $st->execute([$id]);
    if (!$st->fetchColumn()) { echo json_encode(['error' => 'That video is not in the library any more']); exit; }
    if ($t === '') { echo json_encode(['error' => 'A tag needs at least one letter or number']); exit; }
    if (($_POST['op'] ?? '') === 'del') {
        $l = $db->prepare('SELECT lvl FROM tags WHERE video_id=? AND tag=?'); $l->execute([$id, $t]); $lv = (int)$l->fetchColumn();
        if ($lv === -2) { vdict_forget($db, $id, $t); bump($db); echo json_encode(['ok' => 1, 'tag' => $t, 'dict' => 1]); exit; }   // from the name dictionary: removed here and remembered as "never tag this here"
        if ($lv != 0 && ($_POST['force'] ?? '') !== '1') { echo json_encode(['error' => 'This tag comes from the folder name or from an automatic type. Rename the folder (tag editor) or change the type (Types) to change it.']); exit; }   // folder tags are protected, like the name tags in Manga
        $db->prepare('DELETE FROM tags WHERE video_id=? AND tag=?')->execute([$id, $t]);
    } else { $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,0)')->execute([$id, $t]); vdict_adopt($db, [$id], $t); }   // (adding by hand a tag the dictionary also made: it becomes yours and stays)
    bump($db); backup_soon($db);
    echo json_encode(['ok' => 1, 'tag' => $t]); exit;
}
if ($a === 'probestat') {   // "is the length / resolution reading working?": counts, and why a file could not be read
    $c = $db->query('SELECT COALESCE(pr,0) k, COUNT(*) n FROM videos GROUP BY k')->fetchAll(PDO::FETCH_KEY_PAIR); $out = ['todo' => (int)($c[0] ?? 0), 'ok' => (int)($c[1] ?? 0), 'failed' => (int)($c[2] ?? 0) + (int)($c[3] ?? 0), 'ffprobe' => ffprobe_ok(), 'sample' => null];
    if ($out['failed'] > 0) { $r = $db->query('SELECT id,path FROM videos WHERE pr IN (2,3) ORDER BY id LIMIT 1')->fetch(PDO::FETCH_ASSOC); $f = "$root/{$r['path']}"; $raw = ''; $j = is_file($f) ? probe_run($f, $raw) : null; $out['sample'] = ['file' => $r['path'], 'exists' => is_file($f), 'readable_now' => (bool)($j && !empty($j['format'])), 'output' => mb_substr($raw, 0, 300)]; }
    if (($_GET['retry'] ?? '') === '1') { $db->exec('UPDATE videos SET pr=NULL WHERE pr IN (2,3)'); $out['retry'] = true; }
    echo json_encode($out, JSON_INVALID_UTF8_SUBSTITUTE); exit;
}
if ($a === 'probe') {   // background job: read length + resolution of a few videos; the page keeps asking until nothing is left
    set_time_limit(60); echo json_encode(probe_batch($db, array_slice(array_values(array_filter(array_map('intval', explode(',', $_GET['ids'] ?? '')))), 0, 60))); exit;
}
if ($a === 'tags') {   // search-box tag suggestions: any tag, any folder level
    $w = implode('%', preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower(trim($_GET['q'] ?? '')), -1, PREG_SPLIT_NO_EMPTY));
    $st = $db->prepare("SELECT t.tag,COUNT(DISTINCT t.video_id) c,MIN(".kind_sql().") k FROM tags t JOIN videos v ON v.id=t.video_id LEFT JOIN tagkind tk ON tk.tag=t.tag WHERE t.tag LIKE ? AND ".hidden_sql($db)." GROUP BY t.tag ORDER BY c DESC, t.tag LIMIT 24");
    $st->execute(["%$w%"]); $tg = $st->fetchAll(PDO::FETCH_ASSOC); $qq = mb_strtolower(trim($_GET['q'] ?? ''));
    if ($qq !== '') { $n = 0; foreach (vart_counts($db) as $an => $ac) { if (in_array('artist:'.$an, hidden_tags(), true)) continue; if (mb_strpos(mb_strtolower($an), $qq) !== false) { array_unshift($tg, ['tag' => 'artist:'.$an, 'c' => $ac, 'k' => 9, 'ar' => 1]); if (++$n >= 5) break; } } }   // matching artists first
    echo json_encode(['tags' => $tg]); exit;
}
$POST = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($a === 'hidden') {
    if ($POST) hidden_save(array_map('strval', (array)json_decode((string)($_POST['tags'] ?? '[]'), true)));
    echo json_encode(['hidden' => hidden_tags()], JSON_UNESCAPED_UNICODE); exit;
}
if ($a === 'filteropts') {   // everything the filter panel offers. Hidden tags stay listed so they can be unticked.
    $o = ['tags' => [], 'artist' => [], 'by' => [], 'ext' => []];
    $names = array_column(vtypes(), 'name', 'id');   // franchise, category ... are tag types; folder levels give the built-in category / character kinds
    foreach ($db->query("SELECT t.tag, COUNT(DISTINCT t.video_id) c, MIN(".kind_sql().") k, MIN(tk.kind) tk FROM tags t JOIN videos v ON v.id=t.video_id LEFT JOIN tagkind tk ON tk.tag=t.tag GROUP BY t.tag ORDER BY c DESC, t.tag LIMIT 2000") as $r)
        $o['tags'][] = [(string)$r['tag'], (int)$r['c'], (string)($names[(string)$r['tk']] ?? ([1 => 'cat', 2 => 'char'][(int)$r['k']] ?? ''))];
    foreach (vart_counts($db) as $n => $c) $o['artist'][] = [(string)$n, $c];
    $um = up_map(); $by = []; $ext = [];
    foreach ($db->query('SELECT path FROM videos') as $r) { $u = up_name($um[$r['path']] ?? null); $by[$u] = ($by[$u] ?? 0) + 1; $e = strtolower(pathinfo($r['path'], PATHINFO_EXTENSION)); $ext[$e] = ($ext[$e] ?? 0) + 1; }
    arsort($by); arsort($ext);
    foreach ($by as $n => $c) $o['by'][] = [(string)$n, $c];
    foreach ($ext as $n => $c) $o['ext'][] = [(string)$n, $c];
    echo json_encode($o, JSON_UNESCAPED_UNICODE); exit;
}
if ($a === 'edit' && $POST) {   // name + tags + favorite in one go (tags/favorite are saved even if the rename fails)
    $id = (int)($_POST['id'] ?? 0);
    $ex = $db->prepare('SELECT 1 FROM videos WHERE id=?'); $ex->execute([$id]);
    if (!$ex->fetchColumn()) { echo json_encode(['error' => 'That video is not in the library any more']); exit; }
    $want = array_values(array_unique(array_filter(array_map('slug', array_map('strval', (array)(json_decode($_POST['tags'] ?? '[]', true) ?: []))))));
    $wantRaw = $want; $dt = $db->prepare('SELECT tag FROM tags WHERE video_id=? AND lvl=-2'); $dt->execute([$id]); foreach ($dt->fetchAll(PDO::FETCH_COLUMN) as $t) if (!in_array($t, $wantRaw, true)) vdict_forget($db, $id, $t);   // a dictionary tag you took out in the editor
    $h = $db->prepare('SELECT tag FROM tags WHERE video_id=? AND lvl=0'); $h->execute([$id]); $have = $h->fetchAll(PDO::FETCH_COLUMN);   // folder tags (lvl > 0) are never removed here
    $s = $db->prepare('SELECT tag FROM tags WHERE video_id=? AND lvl<>0'); $s->execute([$id]); $want = array_values(array_diff($want, $s->fetchAll(PDO::FETCH_COLUMN)));
    $db->beginTransaction();
    foreach (array_diff($have, $want) as $t) $db->prepare('DELETE FROM tags WHERE video_id=? AND tag=?')->execute([$id, $t]);
    foreach (array_diff($want, $have) as $t) $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,0)')->execute([$id, $t]);
    if (($_POST['fav'] ?? '0') === '1') $db->prepare('INSERT OR REPLACE INTO favs VALUES(?,?,COALESCE((SELECT ts FROM favs WHERE video_id=?),?))')->execute([$id, mb_substr(trim($_POST['status'] ?? ''), 0, 40), $id, time()]);
    else $db->prepare('DELETE FROM favs WHERE video_id=?')->execute([$id]);
    bump($db); $db->commit(); backup_soon($db);
    if (isset($_POST['artist'])) { $ap = $db->prepare('SELECT path FROM videos WHERE id=?'); $ap->execute([$id]); if ($apath = $ap->fetchColumn()) vart_set((string)$apath, (string)$_POST['artist']); }   // (before the rename: the key then moves with the file)
    $err = isset($_POST['name']) ? (sess_is_owner() || vname_same($db, $id, (string)$_POST['name']) ? do_rename($db, $root, $id, $_POST['name']) : 'Only the owner can rename files (tags and artist were saved)') : '';
    echo json_encode($err === '' ? ['ok' => 1] : ['error' => $err]); exit;
}
if ($a === 'thumb' && $POST) {   // a frame picked in the edit dialog becomes the thumbnail
    $id = (int)($_POST['id'] ?? 0); $f = $_FILES['img'] ?? null;
    $st = $db->prepare('SELECT path FROM videos WHERE id=?'); $st->execute([$id]); $rel = $st->fetchColumn();
    if (!$rel || !$f || $f['error'] !== UPLOAD_ERR_OK || $f['size'] > 3000000 || !is_uploaded_file($f['tmp_name'])) { echo json_encode(['error' => 'Could not save the thumbnail']); exit; }
    $data = file_get_contents($f['tmp_name']);
    $inf = @getimagesizefromstring($data);
    if (!$inf || $inf[2] !== IMAGETYPE_JPEG || $inf[0] > 4000 || $inf[1] > 4000) { echo json_encode(['error' => 'That is not a JPEG image (max 4000 px)']); exit; }
    $dir = dirname(__DIR__).'/storage/thumbs/'; @mkdir($dir, 0777, true); $h = md5($rel); $out = $dir.$h.'.jpg';
    $rt = $out.'.re.'.getmypid().'.tmp.jpg'; $ff = $cfg['ffmpeg'] ?? 'ffmpeg'; $o = []; $rc = 1;
    if (function_exists('exec')) @exec(sprintf('"%s" -v error -y -i %s -frames:v 1 -q:v 2 %s', $ff, escapeshellarg($f['tmp_name']), escapeshellarg($rt)), $o, $rc);   // re-encoded with ffmpeg: anything hidden inside the file is dropped
    if ($rc === 0 && is_file($rt) && filesize($rt) > 0) { $re = @file_get_contents($rt); if (is_string($re) && $re !== '') $data = $re; }
    @unlink($rt);
    file_put_contents("$out.tmp", $data, LOCK_EX);
    if (!@rename("$out.tmp", $out)) { @copy("$out.tmp", $out); @unlink("$out.tmp"); }
    @unlink("$out.fail"); clearstatcache();
    echo json_encode(['ok' => 1, 'thumb' => au_media_url("thumbs/$h.jpg", 'm='.filemtime($out))]); exit;
}
if ($a === 'tagrename' && $POST) {   // renames a tag for EVERY video that has it; optionally the folder(s) on disk too
    $old = slug($_POST['old'] ?? ''); $name = trim($_POST['name'] ?? ''); $new = slug($name);
    $st = $db->prepare('SELECT v.path,t.lvl FROM tags t JOIN videos v ON v.id=t.video_id WHERE t.tag=?'); $st->execute([$old]); $rows = $st->fetchAll(PDO::FETCH_ASSOC);
    if (!$rows) { echo json_encode(['error' => 'Tag not found']); exit; }
    $folders = [];   // a tag that came from a folder: level N = the first N parts of the path
    foreach ($rows as $r) { $ps = explode('/', $r['path']); if ($r['lvl'] > 0 && count($ps) > $r['lvl']) $folders[implode('/', array_slice($ps, 0, $r['lvl']))] = 1; }
    $folders = array_keys($folders); sort($folders);
    $auto = false; foreach ($rows as $r) if ($r['lvl'] < 0) $auto = true;   // made by an automatic type: the rule decides, not you
    if ($name === '') {   // preview only (+ the tag's type: the user's choice, and what the automatic guess says now)
        $ov = $db->prepare('SELECT kind FROM tagkind WHERE tag=?'); $ov->execute([$old]);
        $ef = $db->prepare("SELECT MIN(".kind_sql().") FROM tags t JOIN videos v ON v.id=t.video_id LEFT JOIN tagkind tk ON tk.tag=t.tag WHERE t.tag=?"); $ef->execute([$old]);
        echo json_encode(['videos' => count($rows), 'folders' => $folders, 'name' => $folders ? basename($folders[0]) : $old, 'kind' => $ov->fetchColumn() ?: 'auto', 'eff' => (int)$ef->fetchColumn(), 'auto' => $auto ? 1 : 0]); exit;
    }
    if ($auto) { echo json_encode(['error' => 'This tag is made by an automatic type, so its rule decides it. Change the type in Types (you can still give the tag another type here).']); exit; }
    if ($new === '' || bad_name($name)) { echo json_encode(['error' => 'That name is empty or has characters Windows does not allow']); exit; }
    if ($new !== $old && ($_POST['merge'] ?? '') !== '1') {   // the new name is already a tag: ask first, the two tags become one
        $c = $db->prepare('SELECT COUNT(DISTINCT video_id) FROM tags WHERE tag=?'); $c->execute([$new]);
        if ($cn = (int)$c->fetchColumn()) { echo json_encode(['confirm' => 'merge', 'count' => $cn, 'tag' => $new]); exit; }
    }
    $withFolder = ($_POST['folder'] ?? '0') === '1' && $folders; $errs = []; $renamed = 0; $same = 0; $b = dirname(__DIR__).'/storage/';
    if ($withFolder) {
        if (!$root) { echo json_encode(['error' => 'The video folder was not found']); exit; }
        foreach ($folders as $F) {
            $par = dirname($F); $N = ($par === '.' ? '' : "$par/").$name;
            if ($N === $F) { $same++; continue; }
            if (file_exists("$root/$N") && strtolower($N) !== strtolower($F)) { $errs[] = "A folder named \"$N\" already exists."; continue; }
            $done = false;
            for ($i = 0; $i < 12 && !$done; $i++) { $done = @rename("$root/$F", "$root/$N"); if (!$done) { clearstatcache(); usleep(300000); } }   // Windows may still be closing a video
            if (!$done) { $errs[] = "Windows says \"$F\" is still in use. Close players using it and try again."; continue; }
            $q = $db->prepare('SELECT id,path FROM videos WHERE substr(path,1,?)=?'); $q->execute([mb_strlen("$F/"), "$F/"]);
            $db->beginTransaction(); $up = $db->prepare('UPDATE videos SET path=?,sk=? WHERE id=?');
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $v) {
                $np = "$N/".substr($v['path'], strlen($F) + 1); $up->execute([$np, sortkey($np), $v['id']]);
                $o = md5($v['path']); $n = md5($np);   // thumbnails / converted copies are named after the path: move them along
                foreach (["thumbs/$o.jpg" => "thumbs/$n.jpg", "thumbs/$o.jpg.fail" => "thumbs/$n.jpg.fail", "web/$o.mp4" => "web/$n.mp4"] as $s => $t) if (is_file($b.$s)) @rename($b.$s, $b.$t);
                move_derived($v['path'], $np);
            }
            $db->commit(); backup_move($F, $N); $renamed++;
        }
        if (!$renamed && !$same) { echo json_encode(['error' => implode(' ', $errs) ?: 'Nothing was renamed']); exit; }
    }
    if ($new !== $old) {
        $db->beginTransaction();
        $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) SELECT video_id,?,lvl FROM tags WHERE tag=?')->execute([$new, $old]);   // (merges into an existing tag of that name)
        $db->prepare('DELETE FROM tags WHERE tag=?')->execute([$old]);
        $db->prepare('INSERT OR IGNORE INTO tagkind(tag,kind) SELECT ?,kind FROM tagkind WHERE tag=?')->execute([$new, $old]);   // the chosen type follows the tag (a merge keeps the target's own choice)
        $db->prepare('DELETE FROM tagkind WHERE tag=?')->execute([$old]);
        $db->commit();
    }
    bump($db); backup_soon($db); kinds_backup($db);
    echo json_encode(['ok' => 1, 'tag' => $new, 'warn' => implode(' ', $errs)]); exit;
}
if ($a === 'dupes') {   // the same video saved twice: group by size, drop the ones whose known length differs, then compare a partial hash (first + last MB). Hashes come in small time-boxed batches (call again while left > 0).
    set_time_limit(60); $t0 = microtime(true);
    $rows = $db->query('SELECT id,path,size,COALESCE(dur,0) dur,ph FROM videos WHERE size>0 AND size IN (SELECT size FROM videos WHERE size>0 GROUP BY size HAVING COUNT(*)>1)')->fetchAll(PDO::FETCH_ASSOC);
    $by = []; foreach ($rows as $r) $by[$r['size']][] = $r;
    $cand = []; foreach ($by as $g) foreach ($g as $r) foreach ($g as $o) if ($o['id'] !== $r['id'] && ($r['dur'] <= 0 || $o['dur'] <= 0 || abs($r['dur'] - $o['dur']) <= 1.5)) { $cand[] = $r; break; }   // (a length we do not know yet never rules a file out)
    $left = 0; $up = $db->prepare('UPDATE videos SET ph=? WHERE id=?'); $hs = [];
    foreach ($cand as $r) {
        if (str_starts_with((string)$r['ph'], $r['size'] . ':')) { $hs[$r['id']] = $r['ph']; continue; }
        if (microtime(true) - $t0 > 8) { $left++; continue; }
        $f = $root . '/' . $r['path']; $h = @fopen($f, 'rb'); if (!$h) continue;   // gone or locked: skipped
        $d = (string)fread($h, 1048576); $sz = (int)$r['size'];
        if ($sz > 2097152) { fseek($h, $sz - 1048576); $d .= (string)fread($h, 1048576); }
        fclose($h); $hs[$r['id']] = $r['size'] . ':' . md5($d); $up->execute([$hs[$r['id']], $r['id']]);
    }
    $grp = []; foreach ($cand as $r) if (isset($hs[$r['id']])) $grp[$hs[$r['id']]][] = (int)$r['id'];
    $out = []; $waste = 0;
    foreach ($grp as $ids) if (count($ids) > 1) {
        $in = implode(',', $ids); $vs = [];
        foreach ($db->query("SELECT v.id,v.path,v.size,COALESCE(v.dur,0) dur,COALESCE(v.w,0) w,COALESCE(v.h,0) h,COALESCE(v.vc,'') vc,COALESCE(v.ac,'') ac,(SELECT 1 FROM favs f WHERE f.video_id=v.id) fav,(SELECT COUNT(*) FROM tags t WHERE t.video_id=v.id AND t.lvl=0) nt,(SELECT COUNT(*) FROM tags t WHERE t.video_id=v.id AND t.lvl<>0) ns FROM videos v WHERE v.id IN ($in)")->fetchAll(PDO::FETCH_ASSOC) as $r)
            $vs[] = ['id' => (int)$r['id'], 'file' => basename($r['path']), 'dir' => dirname($r['path']) === '.' ? '' : dirname($r['path']), 'size' => (int)$r['size'], 'dur' => (float)$r['dur'], 'w' => (int)$r['w'], 'h' => (int)$r['h'], 'vc' => $r['vc'], 'ac' => $r['ac'], 'fav' => (int)$r['fav'], 'tags' => (int)$r['nt'], 'thumb' => 'thumb.php?id=' . $r['id']];
        if (count($vs) > 1) { $out[] = $vs; $waste += $vs[0]['size'] * (count($vs) - 1); }
    }
    usort($out, fn($x, $y) => $y[0]['size'] * count($y) <=> $x[0]['size'] * count($x));
    echo json_encode(['groups' => $out, 'left' => $left, 'waste' => $waste]); exit;
}
if ($a === 'dupmerge' && $POST) {
    au_confirm();   // before the other copies go to the recycle bin: their own tags and favourite status are added to the copy you keep
    $keep = (int)($_POST['keep'] ?? 0); $drop = array_values(array_filter(array_map('intval', explode(',', (string)($_POST['drop'] ?? ''))), fn($x) => $x > 0 && $x !== $keep));
    if ($keep <= 0 || !$drop || !$db->query('SELECT 1 FROM videos WHERE id=' . $keep)->fetchColumn()) { echo json_encode(['error' => 'Nothing to merge']); exit; }
    $in = implode(',', $drop); $db->beginTransaction();
    $db->exec("INSERT OR IGNORE INTO tags(video_id,tag,lvl) SELECT $keep, tag, 0 FROM tags WHERE video_id IN ($in) AND lvl=0");
    $db->exec("INSERT OR IGNORE INTO favs SELECT $keep, status, ts FROM favs WHERE video_id IN ($in)");
    bump($db); $db->commit(); echo json_encode(['ok' => 1]); exit;
}
if ($a === 'watch' && $POST) {   // watch-time heartbeat from the player: s seconds of THIS video were watched (n=1: a new play started)
    $id = (int)($_POST['id'] ?? 0); $s = max(0, min(600, (int)($_POST['s'] ?? 0)));
    if ($id > 0 && $s > 0 && $db->query('SELECT 1 FROM videos WHERE id=' . $id)->fetchColumn()) {
        require_once __DIR__ . '/../Shared/statslib.php'; $day = date('Y-m-d'); $n = ($_POST['n'] ?? '0') === '1' ? 1 : 0;
        stats_update(function (&$d) use ($id, $s, $day, $n) { $e = &$d['days'][$day]; $e['vs'] = ($e['vs'] ?? 0) + $s; $e['vn'] = ($e['vn'] ?? 0) + $n; $v = &$d['vid'][$id]; $v['s'] = ($v['s'] ?? 0) + $s; $v['n'] = ($v['n'] ?? 0) + $n; $v['t'] = time(); });
    }
    echo json_encode(['ok' => 1]); exit;
}
if ($a === 'possync' && $POST) {   // continue-watching positions shared by every device. The client sends what changed on it, the newest entry per video wins, the full list comes back.
    $in = json_decode((string)file_get_contents('php://input'), true); if (!is_array($in)) $in = [];
    $now = (int)(microtime(true) * 1000); $skew = $now - (int)($in['now'] ?? $now);   // a phone's clock can be minutes off: every time is converted to the server clock
    $lk = vlock(); $st = vstate_load(); $pos = $st['pos']; $dirty = false;
    foreach (array_slice(array_values(array_filter((array)($in['items'] ?? []), 'is_array')), 0, 500) as $it) {
        $id = (int)($it['id'] ?? 0); if ($id <= 0) continue;
        $u = max(1, min($now, (int)($it['u'] ?? 0) + $skew)); if (isset($pos[$id]) && (int)$pos[$id]['u'] >= $u) continue;
        if (!empty($it['x'])) $pos[$id] = ['x' => 1, 'u' => $u];
        else { $t = round(max(0, (float)($it['t'] ?? 0)), 1); $d = round(max(0, (float)($it['d'] ?? 0)), 1); if ($t <= 0) continue; $pos[$id] = ['t' => $t, 'd' => $d, 'u' => $u]; }
        $dirty = true;
    }
    uasort($pos, fn($x, $y) => $y['u'] <=> $x['u']);
    $files = []; if ($pos) foreach ($db->query('SELECT id,path FROM videos WHERE id IN (' . implode(',', array_map('intval', array_keys($pos))) . ')')->fetchAll(PDO::FETCH_NUM) as [$vid, $vp]) $files[(int)$vid] = basename($vp);
    $keep = []; foreach ($pos as $id => $e) { if (!isset($files[(int)$id]) || (!empty($e['x']) && $now - $e['u'] > 30 * 86400000) || count($keep) >= 400) { $dirty = $dirty || true; continue; } $keep[$id] = $e; }   // gone videos, old tombstones, the 400 newest only
    if ($dirty || count($keep) !== count($st['pos'])) { $st['pos'] = $keep; atomic_write(VSTATE, json_encode($st, JSON_UNESCAPED_UNICODE)); }
    if ($lk) { flock($lk, LOCK_UN); fclose($lk); }
    $out = []; foreach ($keep as $id => $e) $out[$id] = empty($e['x']) ? ['t' => $e['t'], 'd' => $e['d'], 'a' => $now - $e['u'], 'f' => $files[(int)$id]] : ['x' => 1, 'a' => $now - $e['u']];
    echo json_encode(['pos' => $out ?: new stdClass]); exit;   // a = age in ms: the client turns it into its own clock
}
if ($a === 'types') {   // your own tag types (name, colour, automatic rule). GET = read, POST op = add | edit | delete
    $out = function () use ($db) { echo json_encode(['types' => vtypes(), 'assign' => vassign($db) ?: new stdClass], JSON_UNESCAPED_UNICODE); exit; };
    if (!$POST) $out();
    $ty = vtypes(); $op = (string)($_POST['op'] ?? ''); $id = (string)($_POST['id'] ?? '');
    if ($op === 'preview') {   // what would this rule find? Runs the rule over the library WITHOUT saving anything
        [$clean, $err] = tt_clean(array_merge($_POST, ['name' => 'preview']), [], 'add', '', true); if (!$clean) { echo json_encode(['error' => $err]); exit; }
        if ($clean['rule'] === '') { echo json_encode(['n' => 0, 'total' => 0, 'tags' => [], 'more' => 0]); exit; }
        $clean['id'] = $id !== '' ? $id : 'preview';
        $act = array_values(array_filter($ty, fn($t) => ($t['rule'] ?? '') !== '' && $t['id'] !== $id)); $act[] = $clean;
        $cnt = []; $n = 0; $total = 0;
        foreach ($db->query('SELECT path,size FROM videos') as $r) {
            $total++; $ctx = ['ext' => strtolower(pathinfo($r['path'], PATHINFO_EXTENSION)), 'size' => (int)$r['size']];
            $f = tt_eval($clean, rule_text($clean, $r['path']), $act, $ctx, true);
            if ($f) { $n++; foreach ($f as $x) $cnt[$x] = ($cnt[$x] ?? 0) + 1; }
        }
        arsort($cnt); $top = []; foreach (array_slice($cnt, 0, 12, true) as $k => $c) $top[] = [(string)$k, $c];
        echo json_encode(['n' => $n, 'total' => $total, 'tags' => $top, 'more' => max(0, count($cnt) - 12)], JSON_UNESCAPED_UNICODE); exit;
    }
    if ($op === 'reorder') {   // ids = JSON list of type ids in the new order
        $ids = json_decode((string)($_POST['ids'] ?? '[]'), true); if (!is_array($ids)) $ids = [];
        vtypes_save(tt_reorder($ty, $ids)); bump($db); $out();
    }
    if ($op === 'move') {   // every tag of type $id becomes tag type "to": top | cat | char | tag | another type id | '' (= back to Automatic, only for types without a rule)
        $to = (string)($_POST['to'] ?? ''); $from = null; foreach ($ty as $t) if ($t['id'] === $id) $from = $t;
        if (!$from) { echo json_encode(['error' => 'That type does not exist any more']); exit; }
        $okTo = $to === '' ? ($from['rule'] ?? '') === '' : (in_array($to, ['top', 'cat', 'char', 'tag'], true) || ($to !== $id && in_array($to, array_column($ty, 'id'), true)));
        if (!$okTo) { echo json_encode(['error' => $to === '' ? 'Tags of an automatic type cannot go back to Automatic: pick a type' : 'Unknown type']); exit; }
        if ($to === '') $db->prepare('DELETE FROM tagkind WHERE kind=?')->execute([$id]); else $db->prepare('UPDATE tagkind SET kind=? WHERE kind=?')->execute([$to, $id]);
        bump($db); kinds_backup($db); $out();
    }
    if ($op === 'add' || $op === 'edit') {
        [$clean, $err] = tt_clean($_POST, $ty, $op, $id, true); if (!$clean) { echo json_encode(['error' => $err]); exit; }
        if ($op === 'add') $ty[] = ['id' => 'u' . substr(md5($clean['name'] . microtime(true)), 0, 6)] + $clean;
        else { $hit = false; foreach ($ty as $i => $t) if ($t['id'] === $id) { $ty[$i] = ['id' => $id] + $clean; $hit = true; } if (!$hit) { echo json_encode(['error' => 'That type does not exist any more']); exit; } }
    } elseif ($op === 'delete') {
        $ty = array_values(array_filter($ty, fn($t) => $t['id'] !== $id));
        $db->prepare('DELETE FROM tagkind WHERE kind=?')->execute([$id]);   // its tags go back to Automatic (the ones a rule made disappear with the type)
    } else { echo json_encode(['error' => 'Unknown action']); exit; }
    vtypes_save($ty); rules_sync($db, true); kinds_backup($db); $out();
}
if ($a === 'allmarks') {   // every bookmark of every video (the overview): newest first, joined with the video's name / folder
    $mf = dirname(VSTATE) . '/vmarks.json'; $d = is_file($mf) ? json_decode((string)file_get_contents($mf), true) : null; $m = is_array($d['m'] ?? null) ? $d['m'] : []; $items = []; $total = 0;
    if ($m) { $ids = implode(',', array_map('intval', array_keys($m))); $rows = $db->query("SELECT v.id,v.path FROM videos v WHERE v.id IN ($ids) AND ".hidden_sql($db))->fetchAll(PDO::FETCH_KEY_PAIR);
        foreach ($m as $id => $arr) { if (!isset($rows[(int)$id]) || !is_array($arr)) continue; $ms = []; $newest = 0;
            foreach ($arr as $x) if (is_array($x) && isset($x['i'])) { $ms[] = ['i' => (string)$x['i'], 't' => (float)($x['t'] ?? 0), 'n' => (string)($x['n'] ?? ''), 'u' => (int)($x['u'] ?? 0)]; $newest = max($newest, (int)($x['u'] ?? 0)); }
            if (!$ms) continue; usort($ms, fn($p, $q) => $p['t'] <=> $q['t']); $total += count($ms); $pa = (string)$rows[(int)$id]; $dir = dirname($pa);
            $items[] = ['id' => (int)$id, 'name' => pathinfo($pa, PATHINFO_FILENAME), 'dir' => $dir === '.' ? '' : $dir, 'thumb' => 'thumb.php?id=' . (int)$id . '&v=' . substr(md5($pa), 0, 8), 'marks' => $ms, 'u' => $newest]; } }
    usort($items, fn($p, $q) => $q['u'] <=> $p['u']); echo json_encode(['items' => $items, 'total' => $total], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE); exit;
}
if ($a === 'marks') {   // bookmarks with a note inside a video. storage/vmarks.json = {"m":{"<video id>":[{"i":"<id>","t":seconds,"n":"note","u":ms}]}}. GET id = the list; POST op = add (id, t, n) | edit (id, i, n and / or t) | delete (id, i). The server is the truth: every device sees the same.
    $mf = dirname(VSTATE) . '/vmarks.json'; $vid = (int)($_GET['id'] ?? $_POST['id'] ?? 0);
    $mload = function () use ($mf) { $d = is_file($mf) ? json_decode((string)file_get_contents($mf), true) : null; $d = is_array($d) ? $d : []; $d['m'] = is_array($d['m'] ?? null) ? $d['m'] : []; return $d; };
    $mlist = function ($d) use ($vid) { $l = []; foreach ((array)($d['m'][$vid] ?? []) as $x) if (is_array($x) && isset($x['i'])) $l[] = ['i' => (string)$x['i'], 't' => (float)($x['t'] ?? 0), 'n' => (string)($x['n'] ?? '')]; usort($l, fn($p, $q) => $p['t'] <=> $q['t']); return $l; };
    if ($vid <= 0) { echo json_encode(['error' => 'No video given']); exit; }
    if (!$POST) { echo json_encode(['marks' => $mlist($mload())], JSON_UNESCAPED_UNICODE); exit; }
    $ex = $db->prepare('SELECT 1 FROM videos WHERE id=?'); $ex->execute([$vid]); if (!$ex->fetchColumn()) { echo json_encode(['error' => 'That video is not in the library any more']); exit; }
    $lk = vlock(); $d = $mload(); $op = (string)($_POST['op'] ?? ''); $mi = (string)($_POST['i'] ?? ''); $now = (int)round(microtime(true) * 1000); $newi = '';
    $note = fn($s) => mb_substr(trim(preg_replace('/\s+/u', ' ', (string)$s)), 0, 200);
    $arr = array_values(array_filter((array)($d['m'][$vid] ?? []), 'is_array'));
    if ($op === 'add') {
        if (count($arr) >= 200) { echo json_encode(['error' => 'That video has 200 bookmarks already']); exit; }
        $newi = bin2hex(random_bytes(4)); $arr[] = ['i' => $newi, 't' => round(max(0, min(172800, (float)($_POST['t'] ?? 0))), 1), 'n' => $note($_POST['n'] ?? ''), 'u' => $now];
    } elseif ($op === 'edit' || $op === 'delete') {
        $hit = false;
        foreach ($arr as $k => $x) if ((string)$x['i'] === $mi) {
            $hit = true;
            if ($op === 'delete') unset($arr[$k]);
            else { if (isset($_POST['n'])) $arr[$k]['n'] = $note($_POST['n']); if (isset($_POST['t'])) $arr[$k]['t'] = round(max(0, min(172800, (float)$_POST['t'])), 1); $arr[$k]['u'] = $now; }
        }
        if (!$hit) { echo json_encode(['error' => 'That bookmark does not exist any more', 'marks' => $mlist($d)], JSON_UNESCAPED_UNICODE); exit; }
    } else { echo json_encode(['error' => 'Unknown action']); exit; }
    $d['m'][$vid] = array_values($arr); if (!$d['m'][$vid]) unset($d['m'][$vid]);
    if ($d['m']) { $alive = $db->query('SELECT id FROM videos WHERE id IN (' . implode(',', array_map('intval', array_keys($d['m']))) . ')')->fetchAll(PDO::FETCH_COLUMN); foreach (array_keys($d['m']) as $k) if (!in_array((int)$k, array_map('intval', $alive), true)) unset($d['m'][$k]); }   // bookmarks of deleted videos go away
    atomic_write($mf, json_encode(['m' => $d['m'] ?: new stdClass], JSON_UNESCAPED_UNICODE));
    echo json_encode(['marks' => $mlist($d), 'i' => $newi], JSON_UNESCAPED_UNICODE); exit;
}
if ($a === 'tagkind' && $POST) {   // the user decides what a tag IS: top (folder) | cat | char | tag, or auto = back to the guess from the folder level
    $t = slug($_POST['tag'] ?? ''); $k = $_POST['kind'] ?? 'auto';
    $custom = preg_match('/^u[0-9a-f]{6}$/', (string)$k) && in_array($k, array_column(vtypes(), 'id'), true);
    if ($t === '' || !($custom || in_array($k, ['auto', 'top', 'cat', 'char', 'tag'], true))) { echo json_encode(['error' => 'Bad tag type']); exit; }
    if ($k === 'auto') $db->prepare('DELETE FROM tagkind WHERE tag=?')->execute([$t]); else $db->prepare('INSERT OR REPLACE INTO tagkind(tag,kind) VALUES(?,?)')->execute([$t, $k]);
    bump($db); kinds_backup($db); echo json_encode(['ok' => 1, 'tag' => $t, 'kind' => $k]); exit;
}
if ($a === 'tagall') {   // every tag in the library with how many videos use it: the tag manager
    echo json_encode(['tags' => $db->query('SELECT tag,COUNT(DISTINCT video_id) c,MAX(CASE WHEN lvl>0 THEN 1 ELSE 0 END) f FROM tags GROUP BY tag ORDER BY tag')->fetchAll(PDO::FETCH_ASSOC)]); exit;
}
if ($a === 'tagdelete' && $POST) {   // delete several tags at once; with folder=1 every folder level they name is lifted out of the paths on disk as well
    set_time_limit(0);
    $got = (array)($_POST['tags'] ?? []);
    $want = array_values(array_unique(array_filter(array_map('slug', array_map('strval', $got)))));
    if (!$want) { echo json_encode(['error' => 'No tag given']); exit; }
    $ca = $db->prepare('SELECT COUNT(*) FROM tags WHERE tag=? AND lvl<0');
    foreach ($want as $w) { $ca->execute([$w]); if ((int)$ca->fetchColumn()) { echo json_encode(['error' => '“' . $w . '” is made by an automatic type, so it would come back. Change or delete the type in Types instead.']); exit; } }
    $lift = ($_POST['folder'] ?? '0') === '1'; $b = dirname(__DIR__).'/storage/'; $errs = []; $moved = [];
    $plan = [];   // depth => folders. Collected for ALL selected tags first, so a tag on a/b and one on a/b/c are both lifted, deepest one first.
    foreach ($want as $old) {
        $st = $db->prepare('SELECT v.path,t.lvl FROM tags t JOIN videos v ON v.id=t.video_id WHERE t.tag=?'); $st->execute([$old]);
        foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) { $ps = explode('/', $r['path']); if ($r['lvl'] > 0 && count($ps) > $r['lvl']) $plan[$r['lvl']][implode('/', array_slice($ps, 0, $r['lvl']))] = 1; }
    }
    if ($lift && $root && $plan) {
        krsort($plan);   // a/b/c is emptied into a/b before a/b is emptied into a
        foreach ($plan as $set) foreach (array_keys($set) as $F) {
            if (!is_dir("$root/$F")) continue;
            $par = dirname($F); $par = $par === '.' ? '' : $par;
            $q = $db->prepare('SELECT id,path FROM videos WHERE path=? OR substr(path,1,?)=?'); $q->execute([$F, mb_strlen("$F/"), "$F/"]);
            foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $v) {
                $np = ($par === '' ? '' : "$par/").substr($v['path'], strlen($F) + 1);
                $nd = dirname("$root/$np"); if (!is_dir($nd) && !@mkdir($nd, 0777, true)) { $errs[] = 'Could not create a folder for ' . basename($np); continue; }
                if (file_exists("$root/$np") && strtolower($np) !== strtolower($v['path'])) { $errs[] = basename($np) . ' already exists'; continue; }
                $od = dirname($v['path']); $od = $od === '.' ? '' : $od; $td = dirname($np); $td = $td === '.' ? '' : $td;
                $os = pathinfo($v['path'], PATHINFO_FILENAME); $ns = pathinfo($np, PATHINFO_FILENAME); $subs = sub_files($v['path']);
                if (!move_file("$root/{$v['path']}", "$root/$np")) { $errs[] = basename($v['path']); continue; }
                foreach ($subs as $sf) { $x = $ns.substr($sf, mb_strlen($os)); if (!file_exists("$root/$td/$x")) move_file("$root/$od/$sf", "$root/$td/$x"); }   // subtitles keep following their video
                $o = md5($v['path']); $n = md5($np);   // thumbnails / converted copies are named after the path: move them along
                foreach (["thumbs/$o.jpg" => "thumbs/$n.jpg", "thumbs/$o.jpg.fail" => "thumbs/$n.jpg.fail", "web/$o.mp4" => "web/$n.mp4"] as $s2 => $t2) if (is_file($b.$s2)) @rename($b.$s2, $b.$t2);
                move_derived($v['path'], $np);
                $db->prepare('UPDATE videos SET path=?,sk=? WHERE id=?')->execute([$np, sortkey($np), $v['id']]); backup_move($v['path'], $np); $moved[$v['id']] = 1;
            }
            @rmdir("$root/$F");
        }
    }
    $db->prepare('DELETE FROM tags WHERE tag IN (' . implode(',', array_fill(0, count($want), '?')) . ')')->execute($want);
    $db->prepare('DELETE FROM tagkind WHERE tag IN (' . implode(',', array_fill(0, count($want), '?')) . ')')->execute($want); kinds_backup($db);
    bump($db); backup_soon($db);
    echo json_encode(['ok' => 1, 'tags' => count($want), 'moved' => count($moved), 'warn' => implode(' · ', array_slice(array_unique($errs), 0, 3))]); exit;
}
function do_delete($db, $root, $id, $backup = true) {   // $backup = false: the caller writes the backup once at the end of a batch   // returns '' or the reason. NEVER erases: the file (and its subtitles) is MOVED into storage/recycle bin/videos/
    $st = $db->prepare('SELECT path FROM videos WHERE id=?'); $st->execute([$id]); $rel = $st->fetchColumn();
    if (!$rel || !$root) return 'Video not found';
    $bin = dirname(__DIR__).'/storage/recycle bin/videos';   // one shared recycle bin: every section uses storage/recycle bin/<section> (videos, manga ...)
    $rd = dirname($rel); $dd = $rd === '.' ? $bin : "$bin/$rd";   // same sub-folder layout inside, so you can see where it came from and move it back
    if (!is_dir($dd) && !@mkdir($dd, 0777, true)) return 'Could not create the recycle bin folder';   // one failure must not stop a whole selection
    $info = pathinfo($rel); $pre = $rd === '.' ? '' : "$rd/"; $n = 1; $target = $rel;
    while (file_exists("$bin/$target")) { $n++; $target = $pre.$info['filename']." ($n)".(isset($info['extension']) ? '.'.$info['extension'] : ''); }   // never overwrite an older deleted copy
    $subs = sub_files($rel);
    $tq = $db->prepare('SELECT tag,lvl FROM tags WHERE video_id=? AND lvl>=0'); $tq->execute([$id]);
    $fq = $db->prepare('SELECT status,ts FROM favs WHERE video_id=?'); $fq->execute([$id]); $fv = $fq->fetch(PDO::FETCH_NUM);
    $meta = ['tags' => array_map(fn($r) => [(string)$r[0], (int)$r[1]], $tq->fetchAll(PDO::FETCH_NUM)), 'fav' => $fv ? [(string)$fv[0], (int)$fv[1]] : null];
    if (!move_file("$root/$rel", "$bin/$target")) return 'Could not move the file (is it still open in another tab or program?). Close it and try again.';
    bi_add('videos', $target, $rel, $meta);   // where it came from + its tags and favorite: it goes back under its own name, exactly as it was
    $sd = $rd === '.' ? '' : "$rd/"; $td = dirname($target) === '.' ? '' : dirname($target).'/';
    $ts = pathinfo($target, PATHINFO_FILENAME);   // subtitles take the name the video got in the bin, so they stay paired with it
    foreach ($subs as $sf) { $x = $ts.substr($sf, strlen($info['filename'])); if (!file_exists("$bin/$td$x")) move_file("$root/$sd$sf", "$bin/$td$x"); }
    if ($backup) backup($db);       // tags + favorite stay saved in tags.json / favs.json: moving the file back restores them
    purge($db, [$id]); // removes it from the library (+ its cached thumbnail / converted copy)
    return '';
}
function epmark($name) {   // "Kaede to Suzu - 12 [1080p].mkv" -> "12"; '' when the name has no episode number
    $s = mb_strtolower(pathinfo($name, PATHINFO_FILENAME));
    $s = preg_replace('/\b(?:\d{3,4}p|\d{3,4}x\d{3,4}|[xh]\.?26[45]|10bit|\d{2,3}fps)\b|\[[0-9a-f]{8}\]/iu', ' ', $s) ?? $s;
    return preg_match('/\b(?:ep?|episode|part|pt|ch|chapter|vol|v)\s*\.?\s*(\d{1,4})\b/u', $s, $m) ? $m[1] : '';
}

/* ---- Info: every fact about one video (the library's numbers + a full ffprobe read of the file) ---- */
function probe_full($file) {   // ffprobe with streams, format and chapters; stopped after 15 s. null when it cannot be read
    global $cfg; $nul = DIRECTORY_SEPARATOR === '\\' ? 'NUL' : '/dev/null'; $raw = '';
    $cmd = [$cfg['ffprobe'] ?? 'ffprobe', '-v', 'error', '-probesize', '20000000', '-analyzeduration', '10000000', '-show_format', '-show_streams', '-show_chapters', '-of', 'json', $file];
    $p = function_exists('proc_open') ? @proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['file', $nul, 'w']], $pipes) : false; if (!is_resource($p)) return null;
    stream_set_blocking($pipes[1], false); $t0 = microtime(true);
    while (true) { $raw .= (string)stream_get_contents($pipes[1]); $s = proc_get_status($p); if (!$s['running']) { $raw .= (string)stream_get_contents($pipes[1]); break; } if (microtime(true) - $t0 > 15) { @proc_terminate($p); break; } usleep(15000); }
    fclose($pipes[1]); @proc_close($p); $j = json_decode($raw, true); return is_array($j) ? $j : null;
}
if ($a === 'info') {
    $id = (int)($_GET['id'] ?? 0); $q = $db->prepare('SELECT path,size,mtime,dur,w,h FROM videos WHERE id=?'); $q->execute([$id]); $r = $q->fetch(PDO::FETCH_ASSOC);
    $file = $r && $root ? "$root/{$r['path']}" : ''; if (!$r || !is_file($file)) { echo json_encode(['error' => 'Video not found']); exit; }
    $rel = (string)$r['path']; $fd = dirname($rel);
    $t = $db->prepare('SELECT tag,lvl FROM tags WHERE video_id=? ORDER BY lvl,tag COLLATE NOCASE'); $t->execute([$id]); $tags = []; $ftags = [];
    foreach ($t->fetchAll(PDO::FETCH_NUM) as $x) { if ((int)$x[1] === 0) $tags[] = (string)$x[0]; elseif ((int)$x[1] > 0) $ftags[] = (string)$x[0]; }
    $f = $db->prepare('SELECT status,ts FROM favs WHERE video_id=?'); $f->execute([$id]); $fv = $f->fetch(PDO::FETCH_NUM);
    $out = ['ok' => 1, 'id' => $id, 'path' => $rel, 'name' => basename($rel), 'folder' => $fd === '.' ? '' : $fd, 'size' => (int)filesize($file), 'mtime' => (int)filemtime($file), 'dur' => (float)$r['dur'],
        'tags' => $tags, 'ftags' => $ftags, 'fav' => $fv ? ['status' => (string)$fv[0], 'ts' => (int)$fv[1]] : null, 'subs_files' => sub_files($rel), 'probed' => false, 'video' => [], 'audio' => [], 'subs_in' => []];
    if (!ffprobe_ok()) { $out['noprobe'] = true; if ($r['w']) $out['video'][] = ['w' => (int)$r['w'], 'h' => (int)$r['h']]; echo json_encode($out, JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE); exit; }
    $p = probe_full($file);
    if ($p) {
        $out['probed'] = true; $fm = $p['format'] ?? [];
        $out['container'] = (string)($fm['format_long_name'] ?? $fm['format_name'] ?? ''); $out['bitrate'] = (int)($fm['bit_rate'] ?? 0); if (!empty($fm['duration'])) $out['dur'] = (float)$fm['duration'];
        $out['chapters'] = count($p['chapters'] ?? []);
        $fr = function ($s) { $a = explode('/', (string)$s); return count($a) === 2 && (float)$a[1] > 0 && (float)$a[0] > 0 ? round((float)$a[0] / (float)$a[1], 3) + 0 : null; };
        foreach (($p['streams'] ?? []) as $s) {
            $ty = $s['codec_type'] ?? ''; $tg = $s['tags'] ?? []; $lang = (string)($tg['language'] ?? ''); $ti = (string)($tg['title'] ?? '');
            if ($ty === 'video' && (($s['disposition']['attached_pic'] ?? 0) != 1)) {
                $tr = (string)($s['color_transfer'] ?? ''); $hdr = $tr === 'smpte2084' ? 'HDR10' : ($tr === 'arib-std-b67' ? 'HLG' : '');
                $out['video'][] = ['codec' => (string)($s['codec_name'] ?? ''), 'profile' => (string)($s['profile'] ?? ''), 'w' => (int)($s['width'] ?? 0), 'h' => (int)($s['height'] ?? 0), 'dar' => (string)($s['display_aspect_ratio'] ?? ''),
                    'fps' => $fr($s['avg_frame_rate'] ?? '') ?: $fr($s['r_frame_rate'] ?? ''), 'pix' => (string)($s['pix_fmt'] ?? ''), 'bits' => (int)($s['bits_per_raw_sample'] ?? 0), 'hdr' => $hdr, 'br' => (int)($s['bit_rate'] ?? 0)];
            } elseif ($ty === 'audio') {
                $out['audio'][] = ['codec' => (string)($s['codec_name'] ?? ''), 'ch' => (string)($s['channel_layout'] ?? (isset($s['channels']) ? $s['channels'].' ch' : '')), 'hz' => (int)($s['sample_rate'] ?? 0), 'br' => (int)($s['bit_rate'] ?? 0), 'lang' => $lang, 'title' => $ti];
            } elseif ($ty === 'subtitle') {
                $out['subs_in'][] = ['codec' => (string)($s['codec_name'] ?? ''), 'lang' => $lang, 'title' => $ti];
            }
        }
    }
    echo json_encode($out, JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE); exit;
}
if ($a === 'delete' && $POST) {
    au_confirm();   // PIN again (only when a PIN is set)   // one video: the same move do_delete() does for a whole selection
    set_time_limit(0);   // a big file that has to be copied to another drive can take a while
    $err = do_delete($db, $root, (int)($_POST['id'] ?? 0));
    if ($err !== '') { echo json_encode(['error' => $err]); exit; }
    echo json_encode(['ok' => 1]); exit;
}
if ($a === 'bulk' && $POST) {   // the same action for a whole selection at once
    set_time_limit(0);
    $raw = $_POST['ids'] ?? [];   // the page sends "1,2,3"; a plain form can send ids[]; a JSON array also works
    if (is_string($raw)) { $j = json_decode($raw, true); $raw = is_array($j) ? $j : explode(',', $raw); }
    $ids = array_values(array_unique(array_filter(array_map('intval', array_map('strval', (array)$raw)))));
    if (!$ids) { echo json_encode(['error' => 'Nothing selected']); exit; }
    $live = $db->query('SELECT id FROM videos WHERE id IN (' . implode(',', $ids) . ')')->fetchAll(PDO::FETCH_COLUMN);   // ids that vanished in the meantime are reported, never acted on
    $op = (string)($_POST['op'] ?? ''); $okIds = []; $fail = [];
    if ($op === 'delete') au_confirm();   // fail: id => reason, so the page keeps exactly those selected
    foreach (array_diff($ids, array_map('intval', $live)) as $id) $fail[$id] = 'not in the library any more';
    $ids = array_map('intval', $live); $in = $ids ? implode(',', $ids) : '0';
    if ($op === 'fav') {
        $db->beginTransaction();
        if (($_POST['on'] ?? '0') === '1') {   // a video that is already a favorite keeps its own label unless a label was picked for all
            $st = mb_substr(trim($_POST['status'] ?? ''), 0, 40); $set = ($_POST['setstatus'] ?? '0') === '1';
            if ($set) { $q = $db->prepare('INSERT OR REPLACE INTO favs VALUES(?,?,COALESCE((SELECT ts FROM favs WHERE video_id=?),?))'); foreach ($ids as $id) $q->execute([$id, $st, $id, time()]); }
            else { $q = $db->prepare('INSERT OR IGNORE INTO favs VALUES(?,?,?)'); foreach ($ids as $id) $q->execute([$id, $st, time()]); }
        } else $db->exec('DELETE FROM favs WHERE video_id IN (' . $in . ')');
        $db->commit(); $okIds = $ids;
    } elseif ($op === 'artist') {
        $ps = $db->query('SELECT path FROM videos WHERE id IN (' . $in . ')')->fetchAll(PDO::FETCH_COLUMN); vart_set_many($ps, (string)($_POST['artist'] ?? '')); $okIds = $ids;
    } elseif ($op === 'tagadd' || $op === 'tagdel') {
        $tg = slug($_POST['tag'] ?? ''); if ($tg === '') { echo json_encode(['error' => 'A tag needs at least one letter or number']); exit; }
        $db->beginTransaction();
        if ($op === 'tagadd') { $q = $db->prepare('INSERT OR IGNORE INTO tags(video_id,tag,lvl) VALUES(?,?,0)'); foreach ($ids as $id) $q->execute([$id, $tg]); vdict_adopt($db, $ids, $tg); $okIds = $ids; }   // IGNORE: a video that already has it simply keeps it
        else {
            $dq = $db->prepare('SELECT video_id FROM tags WHERE tag=? AND lvl=-2 AND video_id IN (' . $in . ')'); $dq->execute([$tg]); foreach ($dq->fetchAll(PDO::FETCH_COLUMN) as $id) vdict_forget($db, (int)$id, $tg);   // dictionary tags can be taken off
            $sys = $db->prepare('SELECT video_id FROM tags WHERE tag=? AND lvl<>0 AND video_id IN (' . $in . ')'); $sys->execute([$tg]);
            foreach ($sys->fetchAll(PDO::FETCH_COLUMN) as $id) $fail[(int)$id] = 'it comes from the folder name or an automatic type';   // folder tags are protected here too
            $db->prepare('DELETE FROM tags WHERE tag=? AND lvl=0 AND video_id IN (' . $in . ')')->execute([$tg]);
            $okIds = array_values(array_diff($ids, array_keys($fail)));
        }
        $db->commit();
    } elseif ($op === 'rename') {
        $name = trim($_POST['name'] ?? '');
        if ($name === '' || bad_name($name)) { echo json_encode(['error' => 'That name is empty or has characters Windows does not allow']); exit; }
        $q = $db->prepare('SELECT name FROM videos WHERE id=?');
        foreach ($ids as $id) { $q->execute([$id]); $old = (string)$q->fetchColumn(); $e = epmark($old); $err = do_rename($db, $root, $id, $e === '' ? $name : "$name $e"); if ($err === '') $okIds[] = $id; else $fail[$id] = basename($old) . ': ' . $err; }
    } elseif ($op === 'delete') {
        try { backup($db); } catch (Throwable $e) {}   // once, BEFORE the files leave the library: their tags / favourite stay saved in tags.json / favs.json
        foreach ($ids as $id) { try { $err = do_delete($db, $root, $id, false); } catch (Throwable $e) { $err = 'Unexpected error: '.$e->getMessage(); } if ($err === '') $okIds[] = $id; else $fail[$id] = $err; }
    } else { echo json_encode(['error' => 'Unknown action']); exit; }
    bump($db); backup_soon($db);
    echo json_encode(['ok' => 1, 'done' => count($okIds), 'okIds' => array_values($okIds), 'failed' => (object)$fail, 'warn' => implode(' · ', array_slice(array_unique(array_values($fail)), 0, 3))]); exit;
}
if ($a === 'rename' && $POST) { $err = do_rename($db, $root, (int)$_POST['id'], $_POST['name'] ?? ''); echo json_encode($err === '' ? ['ok' => 1] : ['error' => $err]); exit; }
if ($a === 'fav' && $POST) {
    $id = (int)$_POST['id'];
    if (($_POST['on'] ?? '0') === '1') $db->prepare('INSERT OR REPLACE INTO favs VALUES(?,?,?)')->execute([$id, mb_substr(trim($_POST['status'] ?? ''), 0, 40), time()]);
    else $db->prepare('DELETE FROM favs WHERE video_id=?')->execute([$id]);
    bump($db); backup_soon($db); echo json_encode(['ok' => 1]); exit;
}
if ($a === 'seen' && $POST) {   // last 24 videos you played (the newest are first)
    $db->prepare('INSERT OR REPLACE INTO recent VALUES(?,?)')->execute([(int)$_POST['id'], time()]);
    $db->exec('DELETE FROM recent WHERE video_id NOT IN (SELECT video_id FROM recent ORDER BY ts DESC LIMIT 24)');
    echo json_encode(['ok' => 1]); exit;
}
if ($a === 'verify') {   // the player could not play it: is the file really gone?
    $st = $db->prepare('SELECT path FROM videos WHERE id=?'); $st->execute([(int)($_GET['id'] ?? 0)]); $p = $st->fetchColumn();
    $ok = $p !== false && (!$root || is_file("$root/$p"));
    if ($p !== false && !$ok && $root && is_dir($root)) purge($db, [(int)$_GET['id']]);
    echo json_encode(['ok' => $ok]); exit;
}
if ($a === 'episodes') {
    $st = $db->prepare('SELECT id,path,name FROM videos WHERE id=?'); $st->execute([(int)($_GET['id'] ?? 0)]); $r = $st->fetch(PDO::FETCH_ASSOC); $list = [];
    if ($r) {
        $dir = dirname($r['path']); $pre = $dir === '.' ? '' : $dir.'/'; $len = mb_strlen($pre);
        $q = $db->prepare("SELECT id,name FROM videos WHERE substr(path,1,?)=? AND instr(substr(path,?),'/')=0 AND ".hidden_sql($db, 'videos')); $q->execute([$len, $pre, $len + 1]);
        $list = ep_list($r, $q->fetchAll(PDO::FETCH_ASSOC));
    }
    echo json_encode(['list' => $list]); exit;
}
if (!$db->query('SELECT 1 FROM videos LIMIT 1')->fetch()) scan($db);

if ($a === 'related') {   // up to 18 videos that share a tag. Random on every visit; more shared tags = better odds of being picked
    $st = $db->prepare('SELECT b.video_id id, COUNT(*) sh FROM tags a JOIN tags b ON a.tag=b.tag AND b.video_id!=a.video_id
        JOIN videos v ON v.id=b.video_id WHERE a.video_id=? AND '.hidden_sql($db).' GROUP BY b.video_id');
    $st->execute([(int)($_GET['id'] ?? 0)]); $sh = []; $key = [];
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) { $sh[$r['id']] = (int)$r['sh']; $key[$r['id']] = log(mt_rand(1, mt_getrandmax()) / mt_getrandmax()) / ($r['sh'] ** 3); }   // weighted random sample (weight = shared^3)
    arsort($key); $rows = [];
    $one = $db->prepare('SELECT * FROM videos WHERE id=?');
    foreach (array_slice(array_keys($key), 0, 18) as $id) { $one->execute([$id]); if ($r = $one->fetch(PDO::FETCH_ASSOC)) $rows[] = $r + ['sh' => $sh[$id]]; $one->closeCursor(); }
    echo json_encode(['videos' => shape($db, $rows)]); exit;
}

$per = 24; $lim = min(300, (int)($_GET['limit'] ?? 0)); $page = (int)($_GET['page'] ?? 0); $w = ['1']; $p = [];
$view = $_GET['view'] ?? 'all'; $status = $_GET['status'] ?? '';
search_clauses((string)($_GET['q'] ?? ''), $w, $p);   // words + operators (tag: size: dur: res: ext: fav: in: ...), see search_clauses() in Video/lib/db.php
$tags = array_values(array_filter(explode(',', $_GET['tags'] ?? '')));
$arts = []; $tags = array_values(array_filter($tags, function ($t) use (&$arts) { if (strncmp($t, 'artist:', 7) === 0) { $arts[] = substr($t, 7); return false; } return true; }));   // "artist:Name" in the tag list = only that artist's videos (the artists are listed with the tags)
if ($tags) {
    $w[] = 'v.id IN(SELECT video_id FROM tags WHERE tag IN('.implode(',', array_fill(0, count($tags), '?')).') GROUP BY video_id HAVING COUNT(*)='.count($tags).')';
    $p = array_merge($p, $tags);
}
foreach ($arts as $an) { $ap = array_keys(array_filter(vart_all(), fn($x) => $x === $an)); if ($ap) { $w[] = 'v.path IN(SELECT value FROM json_each(?))'; $p[] = json_encode($ap, JSON_UNESCAPED_UNICODE); } else $w[] = '0'; }
if ($view === 'fav') {
    $join = 'JOIN favs f ON f.video_id=v.id'; $order = 'v.sk';
    if ($status === '_none') $w[] = "(f.status IS NULL OR f.status='')"; elseif ($status !== '') { $w[] = 'f.status=?'; $p[] = $status; }
} elseif ($view === 'recent') { $join = 'JOIN recent r ON r.video_id=v.id'; $order = 'r.ts DESC';
} elseif ($view === 'resume') {   // videos stopped halfway: the browser sends their ids, newest first
    $join = ''; $ids = array_slice(array_values(array_unique(array_filter(array_map('intval', explode(',', $_GET['ids'] ?? ''))))), 0, 100);
    $w[] = $ids ? 'v.id IN('.implode(',', $ids).')' : '0';
    $order = $ids ? 'CASE v.id '.implode(' ', array_map(fn($i, $k) => "WHEN $i THEN $k", $ids, array_keys($ids))).' ELSE 999 END' : 'v.sk';
}
else { $join = 'LEFT JOIN favs f ON f.video_id=v.id'; $order = '(f.video_id IS NULL), v.sk'; }   // favorites come first
if ($a === 'combos') {   // every container + codec combination in the library: the browser tests each with canPlayType and tells us which ones it cannot play
    $o = [];
    foreach ($db->query("SELECT path, COALESCE(vc,'') vc, COALESCE(ac,'') ac FROM videos")->fetchAll(PDO::FETCH_NUM) as [$pa, $vc, $ac]) { $k = strtolower(pathinfo($pa, PATHINFO_EXTENSION)) . '|' . $vc . '|' . $ac; $o[$k] = ($o[$k] ?? 0) + 1; }
    arsort($o); echo json_encode(['combos' => array_map(fn($k, $n) => ['k' => $k, 'n' => $n], array_keys($o), $o)]); exit;
}
$bad = array_slice(array_filter(array_map('trim', explode(',', (string)($_GET['bad'] ?? ''))), fn($x) => preg_match('/^[a-z0-9]{1,5}\|[a-z0-9_]{0,24}\|[a-z0-9_]{0,24}$/', $x)), 0, 80);   // "Can't play here": combos the browser said no to
if ($bad) { $or = []; foreach ($bad as $b) { [$be, $bv, $ba] = explode('|', $b); $or[] = "(v.path LIKE ? AND COALESCE(v.vc,'')=? AND COALESCE(v.ac,'')=?)"; array_push($p, '%.' . $be, $bv, $ba); } $w[] = '(' . implode(' OR ', $or) . ')'; }
$minlen = max(0, (int)($_GET['minlen'] ?? 0)); if ($minlen) $w[] = 'v.dur>='.$minlen;   // filters: length / quality
$minh = max(0, (int)($_GET['minh'] ?? 0)); if ($minh) $w[] = 'v.h>='.$minh;
$maxlen = max(0, (int)($_GET['maxlen'] ?? 0)); if ($maxlen) $w[] = '(v.dur>0 AND v.dur<'.$maxlen.')';
$days = max(0, (int)($_GET['days'] ?? 0)); if ($days) $w[] = 'v.mtime>='.(time() - $days * 86400);
$ext = (string)($_GET['ext'] ?? ''); if (preg_match('/^[a-z0-9]{1,5}$/', $ext)) $w[] = "v.path LIKE '%.$ext'";
if (($by = (string)($_GET['by'] ?? '')) !== '') {
    $um = up_map();
    if ($by === up_owner()) { $others = array_keys(array_filter($um, fn($u) => up_name($u) !== $by)); if ($others) { $w[] = 'v.path NOT IN(SELECT value FROM json_each(?))'; $p[] = json_encode($others, JSON_UNESCAPED_UNICODE); } }
    else { $w[] = 'v.path IN(SELECT value FROM json_each(?))'; $p[] = json_encode(array_keys(array_filter($um, fn($u) => up_name($u) === $by)), JSON_UNESCAPED_UNICODE); }
}
$hid = hidden_sql($db); if ($hid !== '1') $w[] = $hid;
$SORTS = ['long' => 'v.dur DESC, v.id', 'short' => '(v.dur IS NULL OR v.dur<=0), v.dur, v.id', 'res' => 'v.h DESC, v.id', 'name' => 'v.name COLLATE NOCASE, v.id', 'name-desc' => 'v.name COLLATE NOCASE DESC, v.id', 'new' => 'v.id DESC', 'old' => 'v.id', 'size' => 'v.size DESC, v.id', 'folder' => 'v.sk'];
$sort = (string)($_GET['sort'] ?? '');
if (isset($SORTS[$sort]) && $view !== 'recent' && $view !== 'resume') $order = $SORTS[$sort];   // Recent / Continue keep their own order (newest first)
if ($a === 'ids') {   // "Select all": every video that matches the current search + filters, not only the cards loaded so far
    $st = $db->prepare("SELECT v.id FROM videos v $join WHERE ".implode(' AND ', $w)." ORDER BY $order LIMIT 5000");
    $st->execute($p); echo json_encode(['ids' => array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN))]); exit;
}
if ($a === 'facets') {   // categories + characters inside the current result set (folder levels below the top folder)
    $sql = "SELECT t.tag, COUNT(DISTINCT t.video_id) c, MIN(".kind_sql().") k, MIN(tk.kind) ck
        FROM videos v $join JOIN tags t ON t.video_id=v.id LEFT JOIN tagkind tk ON tk.tag=t.tag
        WHERE ".implode(' AND ', $w).($tags ? ' AND t.tag NOT IN('.implode(',', array_fill(0, count($tags), '?')).')' : '')."
        GROUP BY t.tag HAVING k IN (1,2,4) ORDER BY c DESC, t.tag LIMIT 600";
    $fk = null; if ($view === 'all') { $fk = 'facets-'.md5($sql.json_encode([$p, $tags])); $rv0 = rev($db); if (($fc = hc_get($fk, 2592000, $rv0)) !== null) { echo $fc; exit; } }   // same library + same search = same answer
    $st = $db->prepare($sql); $st->execute(array_merge($p, $tags)); $out = ['cat' => [], 'char' => []];
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) { $key = (int)$r['k'] === 4 ? (string)$r['ck'] : ((int)$r['k'] === 2 ? 'char' : 'cat'); if (!isset($out[$key])) $out[$key] = []; if (count($out[$key]) < 60) $out[$key][] = ['tag' => $r['tag'], 'c' => (int)$r['c']]; }
    $fj = json_encode($out); if ($fk) { hc_put($fk, $rv0, $fj); hc_prune('facets-', 40); } echo $fj; exit;
}
$n = $lim ?: $per;
$off = isset($_GET['offset']) ? max(0, (int)$_GET['offset']) : ($lim ? 0 : $page * $per);   // offset = cards the page already has (a reload of N cards used to skip the rest of page 1)
if ($view === 'all' && $w === ['1'] && !$p && $order === '(f.video_id IS NULL), v.sk') {
    // Favourites first, then everything else by name. Same order as "ORDER BY (f.video_id IS NULL), v.sk", but done in two steps that walk the sort index and stop after one page:
    // the old form sorted the WHOLE library on every page (slower the bigger the library is).
    $nf = (int)$db->query('SELECT COUNT(*) FROM favs f JOIN videos v ON v.id=f.video_id')->fetchColumn(); $rows = [];
    if ($off < $nf) $rows = $db->query("SELECT v.* FROM videos v JOIN favs f ON f.video_id=v.id ORDER BY v.sk LIMIT $n OFFSET $off")->fetchAll(PDO::FETCH_ASSOC);
    if (count($rows) < $n) { $need = $n - count($rows); $o2 = max(0, $off - $nf); $rows = array_merge($rows, $db->query("SELECT v.* FROM videos v WHERE v.id NOT IN (SELECT video_id FROM favs) ORDER BY v.sk LIMIT $need OFFSET $o2")->fetchAll(PDO::FETCH_ASSOC)); }
    $raw = count($rows);
} else {
    $st = $db->prepare("SELECT v.* FROM videos v $join WHERE ".implode(' AND ', $w)." ORDER BY $order LIMIT $n OFFSET $off");
    $st->execute($p); $rows = $st->fetchAll(PDO::FETCH_ASSOC); $raw = count($rows);
}
$res = ['videos' => shape($db, $rows, !empty($_GET['slim'])), 'per' => $n, 'done' => $raw < $n];   // &slim=1: only the card fields (the page asks a=video when it opens a video)
if ($page === 0 && empty($_GET['lite'])) {   // tag list is cached on disk until something changes (lite=1: the hub home only wants the cards)
    $tf = dirname(__DIR__).'/storage/tagcache.json'; $rv = rev($db);
    $tc = is_file($tf) ? json_decode(file_get_contents($tf), true) : null;
    if (!$tc || $tc['rev'] !== $rv || ($tc['v'] ?? 0) !== 5) {
        $tc = ['rev' => $rv, 'v' => 5, 'tags' => $db->query("SELECT t.tag,COUNT(DISTINCT t.video_id) c,MIN(t.lvl) m,MIN(".kind_sql().") kd FROM tags t JOIN videos v ON v.id=t.video_id LEFT JOIN tagkind tk ON tk.tag=t.tag GROUP BY t.tag HAVING kd IN (0,3) ORDER BY CASE WHEN kd=0 THEN 0 ELSE 1 END, CASE WHEN kd=0 THEN t.tag END, c DESC, t.tag LIMIT 120")->fetchAll(PDO::FETCH_ASSOC)];
        file_put_contents($tf, json_encode($tc));
    }
    $res['tags'] = $tc['tags'];
    foreach (array_slice(vart_counts($db), 0, 200, true) as $n => $c) $res['tags'][] = ['tag' => 'artist:'.$n, 'c' => $c, 'm' => 1, 'kd' => 9, 'ar' => 1];   // artists join the tag list (the row "Artist"): written by hand, so not part of the cached tags
    if (hidden_tags()) $res['tags'] = array_values(array_filter($res['tags'], fn($t) => !in_array($t['tag'], hidden_tags(), true)));
    $res['rev'] = $rv; $res['types'] = vtypes(); $res['assign'] = vassign($db) ?: new stdClass;
}
echo json_encode($res);
