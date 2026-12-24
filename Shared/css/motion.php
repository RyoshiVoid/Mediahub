<?php
// The motion layer styles, assembled from motion/*.css.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/motion', 'css', 'text/css; charset=utf-8');
