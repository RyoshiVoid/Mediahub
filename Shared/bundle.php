<?php
// Tiny asset bundler. The readable sources of the big scripts and styles live in numbered parts in a folder;
// this serves them as ONE response, in filename order. Scripts therefore still share one scope (like the
// original single file) and CSS keeps its cascade. The response is cached like a normal static asset.
function bundle_files($dir, $ext) {
    $files = glob(rtrim($dir, '/\\').'/*.'.$ext) ?: [];
    sort($files, SORT_NATURAL);
    return array_values(array_filter($files, 'is_file'));
}
function bundle_mtime($dir, $ext = 'js') {
    $m = 0; foreach (bundle_files($dir, $ext) as $f) $m = max($m, (int)@filemtime($f)); return $m;
}
function bundle_send($dir, $ext, $type) {
    $files = bundle_files($dir, $ext);
    if (!$files) { http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); exit('No bundle parts'); }
    $mt = 0; foreach ($files as $f) $mt = max($mt, (int)@filemtime($f));
    $etag = '"'.dechex($mt).'-'.count($files).'-'.$ext.'"';
    header('Content-Type: '.$type);
    header('Vary: Accept-Encoding');
    header('ETag: '.$etag);
    header('Last-Modified: '.gmdate('D, d M Y H:i:s', $mt).' GMT');
    header('Cache-Control: '.(isset($_GET['v']) ? 'public, max-age=2592000, immutable' : 'no-cache'));
    if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'HEAD') exit;
    foreach ($files as $f) { echo '/* === '.basename($f).' === */'."\n"; readfile($f); echo "\n"; }
    exit;
}
