<?php
// Tag type manager and rule evaluator, assembled from tagtypes/*.js.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/tagtypes', 'js', 'text/javascript; charset=utf-8');
