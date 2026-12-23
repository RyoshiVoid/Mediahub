<?php
require __DIR__.'/../lib/fs.php';   // sets up error logging (storage/error.log) and the helpers
if (!defined('INFO_AS_LIB')) header('Content-Type: application/json; charset=utf-8');   // (counts.php uses the functions below without printing)
// Facts about a series / chapter / archive for the Info dialog: pages, size, picture formats, last update, size of the first page.
// Cached per folder in storage/mcache/info-<md5>.json (valid while the folder's own date is unchanged).
const INFO_V = 1;
function info_pics($dir) {   // pictures / PDFs directly inside a folder: [name, bytes, mtime] in natural order
    $o = []; $ok = array_merge(IMG, ['pdf']);
    foreach (natList($dir) as $n) { $f = $dir.DIRECTORY_SEPARATOR.$n; if (is_file($f) && in_array(strtolower(pathinfo($n, PATHINFO_EXTENSION)), $ok, true)) $o[] = [$n, (int)@filesize($f), (int)@filemtime($f)]; }
    return $o;
}
function info_has_kids($dir) { foreach (natList($dir) as $n) if (is_dir($dir.DIRECTORY_SEPARATOR.$n) || isArc($n)) return true; return false; }
function info_pic(&$t, $name, $bytes, $mtime) { $e = strtolower(pathinfo($name, PATHINFO_EXTENSION)); $t['pages']++; $t['size'] += $bytes; $t['fmt'][$e] = ($t['fmt'][$e] ?? 0) + 1; $t['new'] = max($t['new'], $mtime); }
function info_walk($dir, $depth, &$t, $t0) {   // adds everything below $dir to $t; sub-folders and archives are the chapters
    foreach (natList($dir) as $n) {
        if (microtime(true) - $t0 > 6) { $t['partial'] = true; return; }   // a huge library on a slow drive: stop and say so
        $f = $dir.DIRECTORY_SEPARATOR.$n;
        if (is_dir($f)) {
            if ($depth < 3 && info_has_kids($f)) { info_walk($f, $depth + 1, $t, $t0); continue; }   // a folder of chapters (e.g. "Volume 1"): look inside
            $pics = info_pics($f); $t['chapters']++; $t['new'] = max($t['new'], (int)@filemtime($f));
            if (!$pics) $t['empty']++;
            foreach ($pics as $p) info_pic($t, $p[0], $p[1], $p[2]);
        } elseif (isArc($n)) {
            $t['chapters']++; $t['archives']++; $t['size'] += (int)@filesize($f); $t['new'] = max($t['new'], (int)@filemtime($f)); $es = zipImages($f);
            if (!$es) $t['empty']++;
            foreach ($es as $e) { $x = strtolower(pathinfo($e, PATHINFO_EXTENSION)); $t['pages']++; $t['fmt'][$x] = ($t['fmt'][$x] ?? 0) + 1; }
        }
    }
}
function info_get($rel) {   // the facts about one folder / archive (cached per folder), or ['error' => ...]
    $dir = $rel === '' ? null : safeDir($rel); if (!$dir) return ['error' => 'Folder not found'];
    $cache = sroot().'/mcache/info-'.md5($rel).'.json'; $m = (int)@filemtime($dir);
    if (is_file($cache) && ($c = json_decode(@file_get_contents($cache), true)) && ($c['m'] ?? 0) === $m && ($c['v'] ?? 0) === INFO_V) return $c['d'];
    $out = ['name' => basename($rel), 'path' => $rel, 'dim' => null];
    if (is_file($dir)) {   // .cbz / .zip chapter
        $es = zipImages($dir); $fmt = [];
        foreach ($es as $e) { $x = strtolower(pathinfo($e, PATHINFO_EXTENSION)); $fmt[$x] = ($fmt[$x] ?? 0) + 1; }
        $out += ['kind' => 'archive', 'pages' => count($es), 'size' => (int)@filesize($dir), 'formats' => (object)$fmt, 'newest' => (int)@filemtime($dir)];
        if ($es && ($b = zipData('ZIP|'.$dir.'|'.$es[0])) && ($g = @getimagesizefromstring($b))) $out['dim'] = [$g[0], $g[1]];
    } elseif (!info_has_kids($dir)) {   // a chapter folder
        $t = ['pages' => 0, 'size' => 0, 'fmt' => [], 'new' => (int)@filemtime($dir)]; $pics = info_pics($dir);
        foreach ($pics as $p) info_pic($t, $p[0], $p[1], $p[2]);
        $out += ['kind' => 'chapter', 'pages' => $t['pages'], 'size' => $t['size'], 'formats' => (object)$t['fmt'], 'newest' => $t['new']];
        foreach ($pics as $p) if (strtolower(pathinfo($p[0], PATHINFO_EXTENSION)) !== 'pdf') { if ($g = @getimagesize($dir.DIRECTORY_SEPARATOR.$p[0])) $out['dim'] = [$g[0], $g[1]]; break; }
    } else {   // a series (or a folder of volumes)
        $t = ['pages' => 0, 'size' => 0, 'fmt' => [], 'new' => (int)@filemtime($dir), 'chapters' => 0, 'empty' => 0, 'archives' => 0, 'partial' => false];
        foreach (info_pics($dir) as $p) info_pic($t, $p[0], $p[1], $p[2]);   // loose pictures right inside the series folder count as pages too
        info_walk($dir, 0, $t, microtime(true));
        $kids = array_values(array_filter(natList($dir), fn($n) => is_dir($dir.DIRECTORY_SEPARATOR.$n) || isArc($n)));
        $out += ['kind' => 'series', 'pages' => $t['pages'], 'size' => $t['size'], 'formats' => (object)$t['fmt'], 'newest' => $t['new'], 'chapters' => $t['chapters'], 'empty' => $t['empty'], 'archives' => $t['archives'], 'partial' => $t['partial'],
                 'first' => $kids ? $kids[0] : null, 'last' => $kids ? $kids[count($kids) - 1] : null];
        // first picture of the first chapter for the page size
        foreach ($kids as $k) { $f = $dir.DIRECTORY_SEPARATOR.$k; if (is_dir($f)) { foreach (info_pics($f) as $p) if (strtolower(pathinfo($p[0], PATHINFO_EXTENSION)) !== 'pdf') { if ($g = @getimagesize($f.DIRECTORY_SEPARATOR.$p[0])) $out['dim'] = [$g[0], $g[1]]; break 2; } } }
    }
    if (empty($out['partial'])) { @mkdir(dirname($cache), 0777, true); matomic($cache, json_encode(['v' => INFO_V, 'm' => $m, 'd' => $out], JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE)); }
    return $out;
}
if (!defined('INFO_AS_LIB')) {
    $rel = (string)crel(trim(str_replace('\\', '/', $_GET['path'] ?? ''), '/'));
    $o = info_get($rel); if (empty($o['error'])) { $ma = mart_load(); if (!empty($ma[$rel])) $o['artist'] = (string)$ma[$rel]; }   // (not part of the cached facts: it changes without the folder changing)
    echo json_encode($o, JSON_INVALID_UTF8_SUBSTITUTE | JSON_UNESCAPED_UNICODE);
}
