<?php
// Change the cover of a folder: pick one of its own pages, or upload a picture.
// The cover is the cached file api/cover.php serves, so the card shows it from now on.
error_reporting(0); ini_set('display_errors', '0');
ini_set('memory_limit', '768M'); set_time_limit(60);
require __DIR__.'/../lib/fs.php';
header('Content-Type: application/json; charset=utf-8');
$fail = function ($m) { echo json_encode(['error' => $m]); exit; };
$a = $_GET['a'] ?? ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' ? ($_POST['a'] ?? '') : '';
$a = $_POST['a'] ?? $_GET['a'] ?? '';
if ($a !== 'pick' && $a !== 'upload') $fail('Unknown action');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') $fail('POST only');
$rel = (string)crel(trim(str_replace('\\', '/', $_POST['path'] ?? ''), '/'));
$dir = $rel === '' ? null : safeDir($rel);   // canonical path: also refuses "." = the whole library
if (!$dir) $fail('Folder not found');

if ($a === 'pick') {
    $i = (int)($_POST['i'] ?? -1); $src = null;
    if (is_file($dir)) {                      // a .cbz / .zip chapter: the pictures are inside the archive
        $zl = zipImages($dir);
        if (isset($zl[$i])) $src = 'ZIP|' . $dir . '|' . $zl[$i];
    } else {                                  // a plain folder: the n-th picture in it, in the same order the reader shows them
        $n = 0;
        foreach (natList($dir) as $f) {
            $p = $dir.DIRECTORY_SEPARATOR.$f;
            if (is_file($p) && in_array(strtolower(pathinfo($f, PATHINFO_EXTENSION)), IMG, true) && $n++ === $i) { $src = $p; break; }
        }
    }
    if ($src === null) $fail('That page could not be found');
} else {
    $f = $_FILES['img'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK) $fail('The upload did not arrive');
    if ($f['size'] > 12000000) $fail('That picture is too big (12 MB is the limit)');
    if (!is_uploaded_file($f['tmp_name'])) $fail('That upload was not accepted');
    $src = $f['tmp_name'];
}
$cd = sroot() . '/mthumbs'; @mkdir($cd, 0777, true);
$out = $cd . '/' . md5($rel) . '.jpg';
$made = makeThumb($src, $out);
if (!$made) $fail('That picture could not be turned into a cover (no cwebp/GD, or an image format they cannot read)');
@unlink("$out.none");   // the "this folder has no picture" marker must not keep hiding the new cover
echo json_encode(['ok' => 1, 'm' => (int)filemtime($made)]);
