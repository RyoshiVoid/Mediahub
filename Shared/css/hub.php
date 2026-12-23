<?php
// The shared hub look, assembled from hub/*.css.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/hub', 'css', 'text/css; charset=utf-8');
