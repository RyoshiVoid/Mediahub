<?php
// Run:  C:\xampp\php\php.exe Video\tools\enhance.php [--strength light|medium|strong] [--level balanced|high|max] [--hw auto] [--limit 5] [--min-nbpp 0.06] [--dry-run]
// Finds videos that are stored with too few bits for their size (a 1080p file that looks like 480p) and makes a cleaner copy: blocks and banding are smoothed,
// edges are sharpened a little and it is saved with more bits so it does not get worse. It cannot bring back detail that was never in the file.
// Copies go to storage/web as "<name> [enhanced].mp4". Your original stays as it is: open the video, player settings > Quality, and compare the two.
// Put --dry-run to see the list first.
require __DIR__.'/_run.php'; run_batch('enhance', $argv);
