<?php
require_once __DIR__.'/../authlib.php'; au_gate_json();
require_once __DIR__.'/../dlslots.php';
header('Content-Type: application/json'); header('Cache-Control: no-store');
echo json_encode(['busy' => dl_busy()]);
