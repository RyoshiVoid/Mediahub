<?php
// Slow-connection loading modes, assembled from loadmode/*.js.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/loadmode', 'js', 'text/javascript; charset=utf-8');
