<?php
// Data saver (slow connections) + server speed profile.   GET a=status   POST a=remote | perf | remote_reset | remote_clear   GET a=remote_stat
// Who may: the data saver choices (who gets smaller pictures, page quality ...) are PER ACCOUNT - everybody can set their own (a guest too).
//          The space for the small copies, the statistics, deleting the copies and the server's speed profile belong to the owner (Shared/acctlib.php acct_need).
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0');
require_once __DIR__.'/../authlib.php';
require_once __DIR__.'/../remotelib.php';
require_once dirname(__DIR__, 2).'/Video/lib/gpu.php';
$a = $_POST['a'] ?? $_GET['a'] ?? 'status'; $POST = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST'; $perfF = au_dir().'/perf.json';
function perf_get() { global $perfF; $d = is_file($perfF) ? json_decode((string)@file_get_contents($perfF), true) : null; $d = is_array($d) ? $d : []; return ['mode' => in_array($d['mode'] ?? '', ['lite', 'balanced', 'max'], true) ? $d['mode'] : 'balanced', 'jobs' => max(1, min(6, (int)($d['jobs'] ?? 2))), 'hw' => array_key_exists('hw', $d) ? !empty($d['hw']) : gpu_available()]; }
au_gate_json();   // signed in (a guest counts); acct_need() decides who may do what
if ($a === 'status') au_json(200, ['ok' => 1, 'perf' => acct_role() === 'owner' ? perf_get() : null, 'remote' => rm_status(), 'owner' => acct_role() === 'owner']);
if ($a === 'remote_stat') au_json(200, ['ok' => 1] + rm_cache_stat());
if (!$POST) au_json(405, ['error' => 'POST only']);
if ($a === 'remote') {   // data saver for slow connections (Manga pages, covers and video thumbnails are re-encoded smaller before they are sent)
    $n = [];
    if (isset($_POST['mode'])) { if (!in_array($_POST['mode'], ['off', 'auto', 'all'], true)) au_json(400, ['error' => 'Bad mode']); $n['mode'] = $_POST['mode']; }
    if (isset($_POST['profile'])) { if (!isset(RM_PROFILES[$_POST['profile']]) && $_POST['profile'] !== 'custom') au_json(400, ['error' => 'Bad profile']); $n['profile'] = $_POST['profile']; }
    if (isset($_POST['width'])) $n['width'] = max(500, min(1600, (int)$_POST['width']));
    if (isset($_POST['quality'])) $n['quality'] = max(20, min(90, (int)$_POST['quality']));
    if (isset($_POST['thumbs'])) $n['thumbs'] = $_POST['thumbs'] === '1';
    if (isset($_POST['cache'])) { if (acct_role() !== 'owner') au_json(403, ['error' => 'Only the owner can change the space for the small copies']); $n['cache'] = max(0.25, min(50, (float)$_POST['cache'])); }
    if (!rm_set($n)) au_json(500, ['error' => 'Could not save the data saver settings (is storage/ writable?)']);
    au_json(200, ['ok' => 1, 'remote' => rm_status()]);
}
if ($a === 'remote_reset') { rm_stat_reset(); au_json(200, ['ok' => 1]); }
if ($a === 'remote_clear') { au_json(200, ['ok' => 1] + rm_cache_clear()); }
if ($a === 'perf') {   // speed profile used by the server (parallel ffmpeg jobs, hardware decoding)
    $mode = (string)($_POST['mode'] ?? 'balanced'); if (!in_array($mode, ['lite', 'balanced', 'max'], true)) au_json(400, ['error' => 'Bad mode']);
    $d = ['mode' => $mode, 'jobs' => max(1, min(6, (int)($_POST['jobs'] ?? 2))), 'hw' => ($_POST['hw'] ?? '0') === '1'];
    @file_put_contents($perfF, json_encode($d), LOCK_EX); au_json(200, ['ok' => 1, 'perf' => perf_get()]);
}
au_json(400, ['error' => 'Unknown action']);
