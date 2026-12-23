<?php
// Web app manifest for Add to Home Screen (Android / desktop browsers).
// Served as a PHP file so the MIME type is right on every web server (Apache, Nginx, PHP's built-in server).
header('Content-Type: application/manifest+json; charset=utf-8');
header('Cache-Control: public, max-age=86400');
$script = str_replace('\\', '/', (string)($_SERVER['SCRIPT_NAME'] ?? '/Shared/manifest.php'));
$base = rtrim(str_replace('\\', '/', dirname(dirname($script))), '/');
$base = ($base === '' ? '/' : $base.'/');
echo json_encode([
    'name' => 'Mediahub',
    'short_name' => 'Mediahub',
    'description' => 'A private Video + Manga library that runs on your own computer.',
    'start_url' => $base.'index.php?home=1',
    'scope' => $base,
    'display' => 'standalone',
    'background_color' => '#04050d',
    'theme_color' => '#04050d',
    'icons' => [
        ['src' => $base.'Shared/img/mediahub-192.png', 'sizes' => '192x192', 'type' => 'image/png', 'purpose' => 'any maskable'],
        ['src' => $base.'Shared/img/mediahub-512.png', 'sizes' => '512x512', 'type' => 'image/png', 'purpose' => 'any maskable'],
    ],
], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
