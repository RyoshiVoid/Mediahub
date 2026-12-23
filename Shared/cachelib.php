<?php
// A tiny disk cache for answers that are slow to work out but rarely change: storage/cache/<name>.json
//   hc_sig([...])            a fingerprint of some storage files (their size + modification time): the answer is reused until one of them changes
//   hc_get($name, $ttl, $sig)  the stored answer when it is younger than $ttl seconds AND was made with the same fingerprint, else null
//   hc_put($name, $sig, $value)
function hc_dir() { $d = dirname(__DIR__).'/storage/cache'; if (!is_dir($d)) @mkdir($d, 0777, true); return $d; }
function hc_sig(array $names) {
    $d = dirname(__DIR__).'/storage/'; $s = '';
    foreach ($names as $n) { clearstatcache(true, $d.$n); $s .= (is_file($d.$n) ? filemtime($d.$n).':'.filesize($d.$n) : '-').','; }
    return $s;
}
function hc_get($name, $ttl, $sig = '') {
    $f = hc_dir().'/'.$name.'.json'; if (!is_file($f)) return null;
    $c = json_decode((string)@file_get_contents($f), true);
    if (!is_array($c) || !isset($c['t']) || !array_key_exists('v', $c) || time() - (int)$c['t'] > $ttl || (string)($c['s'] ?? '') !== (string)$sig) return null;
    return $c['v'];
}
function hc_put($name, $sig, $value) {
    $f = hc_dir().'/'.$name.'.json'; $tmp = $f.'.'.getmypid().'.tmp';
    if (@file_put_contents($tmp, json_encode(['t' => time(), 's' => (string)$sig, 'v' => $value])) === false) return false;
    if (!@rename($tmp, $f)) { @copy($tmp, $f); @unlink($tmp); }
    return true;
}
function hc_prune($prefix, $keep) {   // keep only the newest $keep files whose name starts with $prefix
    $l = []; foreach ((array)@scandir(hc_dir()) as $n) if (is_string($n) && strpos($n, $prefix) === 0 && substr($n, -5) === '.json') $l[$n] = (int)@filemtime(hc_dir().'/'.$n);
    if (count($l) <= $keep) return; asort($l); foreach (array_slice(array_keys($l), 0, count($l) - $keep) as $n) @unlink(hc_dir().'/'.$n);
}
function hc_reply_early($json) {   // send the answer now and let the script carry on (a background refresh); compression is switched off for this one answer, otherwise Apache would hold it back until the end
    if (function_exists('apache_setenv')) @apache_setenv('no-gzip', '1');   // (only exists under Apache's own PHP module)
    @ini_set('zlib.output_compression', '0'); ignore_user_abort(true);
    header('Content-Length: '.strlen($json)); header('Connection: close'); echo $json;
    while (ob_get_level()) @ob_end_flush(); @flush(); if (function_exists('fastcgi_finish_request')) @fastcgi_finish_request();
}
