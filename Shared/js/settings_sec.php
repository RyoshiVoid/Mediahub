<?php
// The extra Settings panes (Privacy, Speed, Data saver, Loading, Accounts), assembled from settings_sec/*.js.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/settings_sec', 'js', 'text/javascript; charset=utf-8');
