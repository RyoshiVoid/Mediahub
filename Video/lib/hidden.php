<?php
// Tags this person chose to hide (Filters > Hide). One list per session, so it follows the person to every device.
function hidden_tags($set = null) { static $c = null; if ($set !== null) return $c = $set; if ($c !== null) return $c; $f = sess_file('hidden.json'); $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; return $c = is_array($d) ? array_values(array_filter($d, 'is_string')) : []; }
function hidden_save(array $t) { $t = array_slice(array_values(array_unique(array_filter($t, fn($x) => $x !== '' && strlen($x) < 200))), 0, 500); atomic_write(sess_file('hidden.json'), json_encode($t, JSON_UNESCAPED_UNICODE)); return hidden_tags($t); }
function hidden_sql($db, $a = 'v') {   // SQL condition that is true for videos that may be shown ("1" when nothing is hidden)
    $tags = []; $arts = [];
    foreach (hidden_tags() as $t) { if (strncmp($t, 'artist:', 7) === 0) $arts[] = substr($t, 7); else $tags[] = $db->quote($t); }
    $c = [];
    if ($tags) $c[] = "$a.id NOT IN(SELECT video_id FROM tags WHERE tag IN(".implode(',', $tags)."))";
    if ($arts) { $paths = array_keys(array_filter(vart_all(), fn($x) => in_array($x, $arts, true))); if ($paths) $c[] = "$a.path NOT IN(SELECT value FROM json_each(".$db->quote(json_encode($paths, JSON_UNESCAPED_UNICODE))."))"; }
    return $c ? '('.implode(' AND ', $c).')' : '1';
}
