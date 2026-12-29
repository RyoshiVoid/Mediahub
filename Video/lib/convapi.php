<?php
// The conversion actions of Video/api.php (included from there; $db, $root, $cfg and $a exist).
//   GET  a=variants&id=N   what exists / can be made for this video: converted copy, enhanced copy, 4K 2K 1080p 720p 480p, estimates, free disk space
//   POST a=convert&id=N    make a copy that plays on devices that cannot play the original  -> storage/web/<real name>.mp4
//   POST a=resize&id=N&h=720[&level=][&strength=]   make it bigger or smaller, next to the original, named after what it became
//   POST a=enhance&id=N    low-bitrate fix -> storage/web/<real name> [enhanced].mp4 (the original is not touched)
//   GET  a=jobstatus&job=ID   {state, pct, eta, speed, message, url}      POST a=jobcancel&job=ID
//   GET  a=derived         how much space the copies use      POST a=cleanup&what=converted|enhanced|resized|light
//   GET/POST a=convcfg     the conversion settings (quality level, cleaning strength, graphics card)
//   GET  a=lowbitrate      videos that look starved of bitrate for their size
require_once __DIR__.'/jobs.php';
$TH = [2160, 1440, 1080, 720, 480]; $mt = mt_find($cfg); $isPost = $_SERVER['REQUEST_METHOD'] === 'POST'; $in = $isPost ? $_POST : $_GET;
function cv_row($db, $id) { $s = $db->prepare('SELECT id,path,COALESCE(w,0) w,COALESCE(h,0) h,COALESCE(dur,0) dur,COALESCE(size,0) size,COALESCE(vc,\'\') vc FROM videos WHERE id=?'); $s->execute([(int)$id]); return $s->fetch(PDO::FETCH_ASSOC) ?: null; }
function cv_json($d, $code = 200) { http_response_code($code); echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES); exit; }
function cv_active($out) { $f = job_dir().'/out-'.md5($out).'.id'; if (!is_file($f)) return null; $id = trim((string)@file_get_contents($f)); $s = job_status($id); if (in_array($s['state'] ?? '', ['starting', 'running'], true)) return ['job' => $id] + $s; @unlink($f); return null; }
function cv_eff($vc) { return ['hevc' => 1.6, 'h265' => 1.6, 'vp9' => 1.4, 'av1' => 2.0, 'mpeg4' => 0.7, 'msmpeg4v3' => 0.7, 'mpeg2video' => 0.7, 'wmv3' => 0.7, 'vc1' => 0.7][strtolower($vc)] ?? 1.0; }
function cv_nbpp($r) { if ($r['dur'] <= 0 || $r['w'] <= 0 || $r['h'] <= 0) return 0; $br = $r['size'] * 8 / $r['dur']; $v = max($br - 160000, $br * 0.5); return $v / ($r['w'] * $r['h'] * 24) * cv_eff($r['vc']); }   // bits per pixel, corrected for the codec; fps is assumed 24 here (the tool uses the real one)
function cv_free($dir) { $f = @disk_free_space(is_dir($dir) ? $dir : dirname($dir)); return $f === false ? 0 : (int)$f; }
function cv_dir_stats($dir, $pred) { $n = 0; $b = 0; if (!is_dir($dir)) return [0, 0]; foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS)) as $f) if ($f->isFile() && $pred($f->getFilename())) { $n++; $b += $f->getSize(); } return [$n, $b]; }
function cv_prune_empty($dir) { if (!is_dir($dir)) return; foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS), RecursiveIteratorIterator::CHILD_FIRST) as $f) if ($f->isDir()) @rmdir($f->getPathname()); }
function cv_delete($dir, $pred) { $n = 0; $b = 0; if (!is_dir($dir)) return [0, 0]; foreach (new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS)) as $f) if ($f->isFile() && $pred($f->getFilename())) { $s = $f->getSize(); if (@unlink($f->getPathname())) { $n++; $b += $s; } } cv_prune_empty($dir); return [$n, $b]; }
/* " [enhanced].mp4" is 15 characters long (the space counts) */
$isEnh = fn($n) => substr($n, -15) === ' [enhanced].mp4';
$isMp4 = fn($n) => substr($n, -4) === '.mp4' && substr($n, -5) !== '.part';

switch ($a) {
case 'convcfg':
    if ($isPost) { $c = conv_cfg(); foreach (['level', 'strength', 'hw'] as $k) if (isset($_POST[$k])) $c[$k] = (string)$_POST[$k]; file_put_contents(sto().'convert.json', json_encode($c)); }
    cv_json(['ok' => 1, 'cfg' => conv_cfg(), 'tool' => $mt ? basename(mt_helper()) : null]);

case 'variants': {
    $v = cv_row($db, $in['id'] ?? 0); if (!$v) cv_json(['error' => 'Video not found'], 404); $c = conv_cfg(); $mine = variants_index()['by_src'][$v['path']] ?? [];
    $web = derived_file('web', $v['path']); $enh = derived_file('web', $v['path'], ' [enhanced]');
    $items = [];
    foreach ($TH as $th) {
        $found = null; foreach ($mine as $m) if ((int)$m['h'] === $th && is_file("$root/{$m['path']}")) $found = $m;
        $outRel = (dirname($v['path']) === '.' ? '' : dirname($v['path']).'/').variant_name(noext(basename($v['path'])), $th).'.mp4';
        $act = cv_active("$root/$outRel"); [$lo, $hi] = est_range('resize', $c['level'], $v['w'], $v['h'], $v['dur'], $th, $v['size']);
        $items[] = ['h' => $th, 'label' => res_label($th), 'same' => abs($th - $v['h']) <= 8, 'up' => $th > $v['h'] + 8, 'ready' => (bool)$found, 'url' => $found ? au_media_url('videos/'.$found['path'], 'm='.(int)@filemtime("$root/{$found['path']}")) : null, 'size' => $found ? (int)@filesize("$root/{$found['path']}") : 0, 'est' => [$lo, $hi], 'job' => $act['job'] ?? null, 'pct' => $act['pct'] ?? 0];
    }
    $nb = cv_nbpp($v); $en = est_range('enhance', $c['level'], $v['w'], $v['h'], $v['dur'], 0, $v['size']); $cv = est_range('convert', $c['level'], $v['w'], $v['h'], $v['dur'], 0, $v['size']);
    cv_json(['video' => ['id' => (int)$v['id'], 'w' => $v['w'], 'h' => $v['h'], 'dur' => $v['dur'], 'size' => $v['size'], 'vc' => $v['vc']], 'tool' => (bool)$mt, 'cfg' => $c, 'items' => $items,
        'web' => ['ready' => (bool)$web, 'url' => $web ? derived_url('web', $web) : null, 'size' => $web ? (int)filesize($web) : 0, 'est' => $cv, 'job' => ($x = cv_active(sto().'web/'.web_rel($v['path']))) ? $x['job'] : null, 'pct' => $x['pct'] ?? 0],
        'enhanced' => ['ready' => (bool)$enh, 'url' => $enh ? derived_url('web', $enh) : null, 'size' => $enh ? (int)filesize($enh) : 0, 'est' => $en, 'job' => ($x = cv_active(sto().'web/'.web_rel($v['path'], ' [enhanced]'))) ? $x['job'] : null, 'pct' => $x['pct'] ?? 0],
        'nbpp' => round($nb, 4), 'low' => $nb > 0 && $nb < 0.06 && $v['h'] >= 360 && $v['dur'] > 20, 'free' => cv_free($root)]);
}

case 'convert': case 'resize': case 'enhance': {
    if (!$isPost) cv_json(['error' => 'POST only'], 405);
    $v = cv_row($db, $in['id'] ?? 0); if (!$v) cv_json(['error' => 'Video not found'], 404); $src = "$root/{$v['path']}"; if (!is_file($src)) cv_json(['error' => 'The original file is missing'], 404);
    if (!$mt) cv_json(['error' => 'The conversion helper could not start: make sure Video/tools/mediatool.php is there and PHP can be run from the command line (see Video/tools/README.txt).'], 500);
    $c = conv_cfg(); $level = in_array($in['level'] ?? '', ['balanced', 'high', 'max'], true) ? $in['level'] : $c['level']; $str = in_array($in['strength'] ?? '', ['light', 'medium', 'strong'], true) ? $in['strength'] : $c['strength']; $h = 0; $reg = '';
    if ($a === 'resize') {
        $h = (int)($in['h'] ?? 0); if (!in_array($h, $TH, true)) cv_json(['error' => 'Choose 4K, 2K, 1080p, 720p or 480p'], 400);
        if (abs($h - $v['h']) <= 8) cv_json(['error' => 'The video already is '.res_label($v['h'])], 400);
        $dir = dirname($v['path']) === '.' ? '' : dirname($v['path']).'/'; $base = variant_name(noext(basename($v['path'])), $h); $outRel = $dir.$base.'.mp4'; $out = "$root/$outRel";
        $mine = variants_index()['by_src'][$v['path']] ?? []; $own = false; foreach ($mine as $m) if ($m['path'] === $outRel && (int)$m['h'] === $h) $own = true;
        if (is_file($out) && !$own) { for ($i = 2; is_file("$root/$dir$base ($i).mp4"); $i++); $outRel = "$dir$base ($i).mp4"; $out = "$root/$outRel"; }   // never overwrite one of your own files
        if (is_file($out) && filesize($out) > 0) cv_json(['ready' => 1, 'url' => au_media_url('videos/'.$outRel), 'size' => (int)filesize($out)]);
        $reg = variant_marker($outRel);
    } else { $out = sto().'web/'.web_rel($v['path'], $a === 'enhance' ? ' [enhanced]' : ''); if (is_file($out) && filesize($out) > 0) cv_json(['ready' => 1, 'url' => derived_url('web', $out), 'size' => (int)filesize($out)]); }
    if ($x = cv_active($out)) cv_json(['job' => $x['job'], 'state' => $x['state'], 'pct' => $x['pct'] ?? 0]);   // the same job is already running: join it
    if ($b = job_busy()) cv_json(['busy' => 1, 'job' => $b['job'], 'kind' => $b['kind'] ?? '', 'pct' => $b['pct'] ?? 0]);   // one at a time (two encodes only slow each other down)
    [$lo, $hi] = est_range($a, $level, $v['w'], $v['h'], $v['dur'], $h, $v['size']); $free = cv_free(dirname($out));
    if ($hi > 0 && $free > 0 && $free < $hi * 1.15 + 200 * 1048576) cv_json(['error' => 'Not enough free disk space: this needs up to about '.round($hi / 1073741824, 1).' GB, '.round($free / 1073741824, 1).' GB are free.'], 507);
    $id = bin2hex(random_bytes(6)); $ff = $cfg['ffmpeg'] ?? 'ffmpeg'; $fp = $cfg['ffprobe'] ?? 'ffprobe';
    $job = ['id' => $id, 'kind' => $a, 'src' => $src, 'out' => $out, 'level' => $level, 'strength' => $str, 'ffmpeg' => $ff, 'ffprobe' => $fp, 'lowpriority' => true];
    if ($h) $job['height'] = $h; if ($c['hw'] !== 'off') $job['hw'] = $c['hw']; if ($reg) { $job['registry'] = $reg; file_put_contents($reg, json_encode(['path' => $outRel, 'src' => $v['path'], 'label' => res_label($h), 'h' => $h, 'kind' => 'resize', 'made' => time()], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)); }
    $jf = job_write($job); file_put_contents(job_dir().'/out-'.md5($out).'.id', $id); job_gc();
    file_put_contents(job_dir().'/'.$id.'.progress.json', json_encode(['state' => 'starting', 'pct' => 0, 'kind' => $a, 'updated' => time()]));   // so a second click is told "busy" at once, before the tool has even started
    pclose(popen(mt_spawn_cmd($mt, $jf, DIRECTORY_SEPARATOR === '\\'), 'r'));
    cv_json(['job' => $id, 'state' => 'starting', 'pct' => 0, 'est' => [$lo, $hi], 'kind' => $a, 'label' => $h ? res_label($h) : '']);
}

case 'jobstatus': {
    $s = job_status($in['job'] ?? ''); $jf = job_dir().'/'.preg_replace('/[^a-f0-9]/', '', (string)($in['job'] ?? '')).'.json'; $j = is_file($jf) ? json_decode((string)@file_get_contents($jf), true) : null;
    if (is_array($j)) { $s['kind'] = $j['kind'] ?? ''; if (($s['state'] ?? '') === 'done') { $o = str_replace('\\', '/', $j['out']); $rr = str_replace('\\', '/', (string)$root).'/'; $s['url'] = strpos($o, $rr) === 0 ? au_media_url('videos/'.substr($o, strlen($rr)), 'm='.(int)@filemtime($j['out'])) : derived_url('web', $j['out']); @unlink(job_dir().'/out-'.md5($j['out']).'.id'); } }
    cv_json($s);
}
case 'jobcancel': if (!$isPost) cv_json(['error' => 'POST only'], 405); cv_json(['ok' => job_cancel($in['job'] ?? '')]);

case 'derived': {
    [$cn, $cb] = cv_dir_stats(sto().'web', fn($n) => $isMp4($n) && !$isEnh($n)); [$en, $eb] = cv_dir_stats(sto().'web', fn($n) => $isEnh($n)); [$ln, $lb] = cv_dir_stats(sto().'lite', $isMp4); $rn = 0; $rb = 0;
    foreach (variants_index()['paths'] as $p => $_) if (is_file("$root/$p")) { $rn++; $rb += (int)filesize("$root/$p"); }
    cv_json(['converted' => ['n' => $cn, 'bytes' => $cb], 'enhanced' => ['n' => $en, 'bytes' => $eb], 'resized' => ['n' => $rn, 'bytes' => $rb], 'light' => ['n' => $ln, 'bytes' => $lb], 'busy' => (bool)job_busy()]);
}
case 'cleanup': {
    if (!$isPost) cv_json(['error' => 'POST only'], 405); if (job_busy()) cv_json(['error' => 'A conversion is running right now. Wait for it or cancel it first.'], 409);
    $w = (string)($in['what'] ?? ''); $n = 0; $b = 0;
    if ($w === 'converted') [$n, $b] = cv_delete(sto().'web', fn($f) => ($isMp4($f) && !$isEnh($f)) || substr($f, -9) === '.mp4.part');
    elseif ($w === 'enhanced') [$n, $b] = cv_delete(sto().'web', fn($f) => $isEnh($f));
    elseif ($w === 'light') [$n, $b] = cv_delete(sto().'lite', fn($f) => $isMp4($f) || substr($f, -5) === '.prog' || substr($f, -4) === '.err');
    elseif ($w === 'resized') {   // only files that are registered as a resized copy AND really inside the library folder
        $rr = realpath($root); foreach (variants_index()['by_src'] as $list) foreach ($list as $m) { $f = realpath("$root/{$m['path']}"); if ($f && $rr && strpos($f, $rr) === 0 && is_file($f)) { $s = filesize($f); if (@unlink($f)) { $n++; $b += $s; } } @unlink(variant_marker($m['path'])); }
        foreach ((array)@scandir(var_dir()) as $x) if (is_string($x) && substr($x, -5) === '.json') { $m = json_decode((string)@file_get_contents(var_dir()."/$x"), true); if (is_array($m) && !is_file("$root/".($m['path'] ?? ''))) @unlink(var_dir()."/$x"); }   // markers of files that no longer exist
    } else cv_json(['error' => 'Unknown kind'], 400);
    if ($n) bump($db);
    cv_json(['ok' => 1, 'removed' => $n, 'bytes' => $b]);
}
case 'lowbitrate': {
    $min = max(0.01, min(0.2, (float)($in['min'] ?? 0.06))); $out = []; $tot = 0;
    foreach ($db->query('SELECT id,path,COALESCE(w,0) w,COALESCE(h,0) h,COALESCE(dur,0) dur,COALESCE(size,0) size,COALESCE(vc,\'\') vc FROM videos WHERE dur>20 AND h>=360 AND w>0') as $r) {
        $nb = cv_nbpp($r); if ($nb > 0 && $nb < $min) { $tot++; $out[] = ['id' => (int)$r['id'], 'path' => $r['path'], 'w' => (int)$r['w'], 'h' => (int)$r['h'], 'kbit' => (int)round(max($r['size'] * 8 / $r['dur'] - 160000, $r['size'] * 4 / $r['dur']) / 1000), 'nbpp' => round($nb, 4), 'enhanced' => (bool)derived_file('web', $r['path'], ' [enhanced]')]; }
    }
    usort($out, fn($x, $y) => $x['nbpp'] <=> $y['nbpp']); cv_json(['threshold' => $min, 'total' => $tot, 'items' => array_slice($out, 0, 200)]);
}
}
