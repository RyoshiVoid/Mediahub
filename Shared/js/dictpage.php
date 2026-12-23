<?php
// The dictionary page logic, assembled from dictpage/*.js.
require_once __DIR__.'/../bundle.php';
bundle_send(__DIR__.'/dictpage', 'js', 'text/javascript; charset=utf-8');
