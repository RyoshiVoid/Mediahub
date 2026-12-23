<?php
// The Settings page logic, assembled from settings_page/*.js.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/settings_page', 'js', 'text/javascript; charset=utf-8');
