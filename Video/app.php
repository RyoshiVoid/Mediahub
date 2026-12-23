<?php
// The Video page script, assembled from app/*.js (readable parts; one browser script, same scope as before).
require_once __DIR__.'/../Shared/bundle.php';
bundle_send(__DIR__.'/app', 'js', 'text/javascript; charset=utf-8');
