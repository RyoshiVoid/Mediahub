<?php
// Run every tests/test_*.php in its own PHP process. No framework or extension is required beyond
// the ones Mediahub itself needs (pdo_sqlite is used for the video database).
$files = glob(__DIR__.'/test_*.php') ?: [];
sort($files);
if (!$files) { fwrite(STDERR, "No test files found.\n"); exit(1); }
$failed = 0;
foreach ($files as $file) {
    echo '== '.basename($file).' =='.PHP_EOL;
    $cmd = escapeshellarg(PHP_BINARY).' '.escapeshellarg($file);
    system($cmd, $code);
    if ($code !== 0) $failed++;
}
if ($failed) { echo PHP_EOL.$failed.' test file(s) failed.'.PHP_EOL; exit(1); }
echo PHP_EOL.'All test files passed.'.PHP_EOL;
