<?php
// The motion layer scripts, assembled from motion/*.js.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/motion', 'js', 'text/javascript; charset=utf-8');
