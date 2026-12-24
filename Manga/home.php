<?php
// The Manga home page style, assembled from home/*.css.
require_once __DIR__.'/../Shared/bundle.php';
bundle_send(__DIR__.'/home', 'css', 'text/css; charset=utf-8');
