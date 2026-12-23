<?php
// The shared hub script, assembled from hub/*.js.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/hub', 'js', 'text/javascript; charset=utf-8');
