<?php
// CLI entry point of the PHP conversion helper (see mtlib.php for the commands and comments).
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
error_reporting(E_ALL & ~E_NOTICE & ~E_DEPRECATED); ini_set('display_errors', '0'); ini_set('log_errors', '1');
set_time_limit(0); ignore_user_abort(true);
require __DIR__.'/mtlib.php';
exit(mt_main($argv));
