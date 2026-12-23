<?php
// The Manga page script, assembled from script/*.js (readable parts; one browser script, same scope as before).
require_once __DIR__.'/../Shared/bundle.php';
bundle_send(__DIR__.'/script', 'js', 'text/javascript; charset=utf-8');
