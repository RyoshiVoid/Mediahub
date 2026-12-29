<?php
// Links for player apps (VLC ...): one video file, for 12 hours. Only a signed-in visitor can have one made (Video/api.php?a=playlink).
function pl_secret() { $f = au_dir().'/link-secret'; if (!is_file($f)) @file_put_contents($f, bin2hex(random_bytes(32)), LOCK_EX); return trim((string)@file_get_contents($f)); }
function pl_sign($f, $e) { return hash_hmac('sha256', $f.'|'.$e, pl_secret()); }
function pl_ok($f, $e, $k) { return $k !== '' && strpos($f, 'videos/') === 0 && (int)$e >= time() && pl_secret() !== '' && hash_equals(pl_sign($f, $e), $k); }
function pl_query($f) { $e = time() + 43200; return 'f='.rawurlencode($f).'&e='.$e.'&k='.pl_sign($f, (string)$e); }
