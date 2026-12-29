<?php
// Owner-only upload. POST ?id=<32 hex>&name=<file>&off=<bytes already sent>&total=<size>, body = next chunk.
error_reporting(0); ini_set('display_errors', '0'); set_time_limit(0);
require_once __DIR__.'/../authlib.php'; au_gate_json();
require_once __DIR__.'/../uploaders.php';
function up_out($d, $code = 200) { au_json($code, $d); }
if (acct_role() !== 'owner') up_out(['error' => 'Only the owner can upload'], 403);
if ($_SERVER['REQUEST_METHOD'] !== 'POST') up_out(['error' => 'POST only'], 405);
$id = (string)($_GET['id'] ?? ''); $name = trim(basename(str_replace('\\', '/', (string)($_GET['name'] ?? ''))));
$off = (int)($_GET['off'] ?? -1); $total = (int)($_GET['total'] ?? 0); $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
$video = in_array($ext, ['mp4', 'mkv', 'webm', 'mov', 'm4v', 'ts', 'ogg'], true); $manga = in_array($ext, ['cbz', 'zip'], true);
if (!preg_match('/^[0-9a-f]{32}$/', $id) || $off < 0 || $total <= 0) up_out(['error' => 'Bad request'], 400);
if ((!$video && !$manga) || $name[0] === '.' || preg_match('#[:*?"<>|\x00-\x1f]#', $name) || mb_strlen($name) > 180) up_out(['error' => 'Only video files or .cbz / .zip manga, with a normal file name'], 400);
$store = dirname(__DIR__, 2).'/storage'; $tmpd = "$store/upload-tmp"; @mkdir($tmpd, 0777, true); $part = "$tmpd/$id.tmp";
foreach (glob("$tmpd/*.tmp") ?: [] as $old) if (time() - filemtime($old) > 86400) @unlink($old);
clearstatcache(); $have = is_file($part) ? filesize($part) : 0;
if ($off !== $have) up_out(['have' => $have]);
if (@disk_free_space($tmpd) < $total - $have + 100e6) up_out(['error' => 'Not enough free disk space'], 507);
$in = fopen('php://input', 'rb'); $out = fopen($part, 'ab'); $n = stream_copy_to_stream($in, $out); fclose($in); fclose($out);
clearstatcache(); $have = filesize($part);
if ($n === false || $have > $total) { @unlink($part); up_out(['error' => 'Upload failed'], 500); }
if ($have < $total) up_out(['have' => $have]);
$sub = $video ? 'videos/uploads' : 'manga'; @mkdir("$store/$sub", 0777, true);
$stem = pathinfo($name, PATHINFO_FILENAME); $final = $name;
for ($i = 2; file_exists("$store/$sub/$final"); $i++) $final = "$stem ($i).$ext";
if (!rename($part, "$store/$sub/$final")) up_out(['error' => 'Could not save the file'], 500);
$by = sess_name();
if ($video) { require_once __DIR__.'/../../Video/lib/db.php'; up_set('videos', "uploads/$final", $by); scan_one($db, "uploads/$final"); bump($db); }
else up_set('manga', $final, $by);
up_out(['done' => 1, 'name' => $final]);
