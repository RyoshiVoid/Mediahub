<?php
// Run:  C:\xampp\php\php.exe Video\tools\convert.php [--level high] [--hw auto] [--limit 5] [--dry-run]
// Makes a copy that plays everywhere (H.264 8-bit + AAC stereo, index at the front, HDR turned into normal colours) of every video that needs one.
// Copies go to storage/web with the SAME NAME as the original. Videos that already play directly are left alone. Originals are never touched.
// (The player can also do this for one video at a time: it asks when a video cannot play on your device.)
require __DIR__.'/_run.php'; run_batch('convert', $argv);
