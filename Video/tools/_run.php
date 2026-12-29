<?php
// Shared by convert.php and enhance.php: runs the PHP helper's batch command with the paths and the choices from Settings > Video & Manga > Conversion.
// Anything you add on the command line wins over the settings, e.g.  --level high  --strength strong  --hw auto  --limit 5  --dry-run
if (PHP_SAPI !== 'cli') exit;
// These two files must be loaded HERE, at the top level of the script, and not inside run_batch(): a file that is required inside a function puts its
// variables ($cfg, $root, $db) into that function only, and the "global $cfg, $root" below would then point at empty globals (found by reading, not yet run on real PHP).
require __DIR__.'/../lib/db.php'; require_once __DIR__.'/../lib/jobs.php';   // gives $cfg and $root
require_once __DIR__.'/mtlib.php';
function run_batch($kind, $argv) {
    global $cfg, $root;
    if (!$root) { fwrite(STDERR, "The video folder storage/videos was not found.\n"); exit(1); }
    $c = conv_cfg(); $a = ['kind' => $kind, 'root' => $root, 'web' => sto().'web', 'variants' => var_dir(), 'cache' => job_dir().'/scan-cache.json', 'ffmpeg' => $cfg['ffmpeg'] ?? 'ffmpeg', 'ffprobe' => $cfg['ffprobe'] ?? 'ffprobe', 'level' => $c['level'], 'strength' => $c['strength']];
    if ($c['hw'] !== 'off') $a['hw'] = $c['hw'];
    for ($i = 1; $i < count($argv); $i++) {   // --name value   or   --switch
        if (strpos($argv[$i], '--') !== 0) continue; $k = substr($argv[$i], 2);
        if (strpos($k, '=') !== false) { [$k, $v] = explode('=', $k, 2); $a[$k] = $v; }
        elseif (isset($argv[$i + 1]) && strpos($argv[$i + 1], '--') !== 0) $a[$k] = $argv[++$i]; else $a[$k] = '1';
    }
    @mkdir(sto().'web', 0777, true);
    echo "Originals are never changed. Copies go to storage/web with their real names.\n"; exit(mt_cmd_batch($a));
}
