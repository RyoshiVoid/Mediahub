<?php
// A picture of an account:  avatar.php?u=<id>&v=<version>  (404 = none: the page draws the first letter instead)
error_reporting(0); ini_set('display_errors', '0');
require_once __DIR__.'/../authlib.php'; au_gate_plain();
require_once __DIR__.'/../sociallib.php';
$f = acct_on() ? soc_avatar_file((int)($_GET['u'] ?? 0)) : '';
if ($f === '' || !is_file($f)) { http_response_code(404); exit; }
header('Content-Type: '.soc_avatar_mime($f)); header('Content-Length: '.filesize($f)); header('Cache-Control: private, max-age=2592000, immutable'); header('X-Content-Type-Options: nosniff');
readfile($f);
