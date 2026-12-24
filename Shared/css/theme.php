<?php
// The visual theme layer, assembled from theme/*.css.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/theme', 'css', 'text/css; charset=utf-8');
