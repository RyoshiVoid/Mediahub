<?php // Folders outside storage/ that the owner added: each one is a link at storage/videos/<name> or storage/manga/<name>.
function fd_file() { return dirname(__DIR__).'/storage/folders.json'; }
function fd_list() { $d = is_file(fd_file()) ? json_decode((string)file_get_contents(fd_file()), true) : null; return is_array($d) ? $d : []; }
function fd_removed($set = null) {   // folders taken out on purpose (so an empty library is not mistaken for an unplugged drive)
    $f = dirname(__DIR__).'/storage/folders-removed.json';
    if ($set !== null) return file_put_contents($f, json_encode((object)$set), LOCK_EX);
    $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null; return is_array($d) ? $d : [];
}
function fd_save($d) { return file_put_contents(fd_file(), json_encode((object)$d, JSON_PRETTY_PRINT), LOCK_EX) !== false; }
function fd_within($path, $dir) {   // is $path the folder $dir or somewhere inside it?
    $a = rtrim(str_replace('\\', '/', $path), '/').'/'; $b = rtrim(str_replace('\\', '/', $dir), '/').'/';
    return DIRECTORY_SEPARATOR === '\\' ? strncasecmp($a, $b, strlen($b)) === 0 : strncmp($a, $b, strlen($b)) === 0;
}
function fd_allowed($full) {   // inside one of the added folders (both resolved)
    foreach (fd_list() as $target) { $t = realpath($target); if ($t && fd_within($full, $t)) return true; }
    return false;
}
function fd_add($kind, $name, $target) {   // returns an error text, or '' when done
    if (!in_array($kind, ['videos', 'manga'], true)) return 'Choose videos or manga';
    $name = trim($name);
    if ($name === '' || $name[0] === '.' || preg_match('~[\\\\/:*?"<>|\x00-\x1f]~', $name)) return 'That name cannot be used';
    $t = realpath($target); $hub = realpath(dirname(__DIR__));
    if (!$t || !is_dir($t)) return 'Folder not found';
    if (dirname($t) === $t) return 'A whole drive cannot be added, choose a folder in it';
    if (fd_within($t, $hub) || fd_within($hub, $t)) return 'That folder contains the hub, or is inside it';
    $base = dirname(__DIR__).'/storage/'.$kind; if (!is_dir($base)) @mkdir($base, 0775, true);
    $first = $name; for ($i = 2; file_exists("$base/$name") || is_link("$base/$name"); $i++) $name = "$first ($i)";   // same name twice: the second gets a number
    $link = "$base/$name";
    if (DIRECTORY_SEPARATOR === '\\') { exec('mklink /J "'.str_replace('/', '\\', $link).'" "'.$t.'" 2>&1', $out, $code); $ok = $code === 0; if (!$ok) return 'Windows could not create the link: '.implode(' ', $out); }   // " cannot be in a Windows path; escapeshellarg would damage names with ! or %
    else $ok = @symlink($t, $link);
    if (!$ok) return 'Could not create the link (the drive with storage/ may not support links)';
    $r = fd_removed(); unset($r["$kind/$name"]); fd_removed($r);
    $d = fd_list(); $d["$kind/$name"] = $t; return fd_save($d) ? '' : 'Could not write storage/folders.json';
}
function fd_unlist($key) {   // a folder inside storage/: moved aside so it is no longer read, nothing is deleted
    if (!preg_match('~^(videos|manga)/[^/\\\\]+$~', $key) || strpos($key, '..') !== false) return 'Not in the list';
    $from = dirname(__DIR__).'/storage/'.$key; $to = dirname(__DIR__).'/storage/unlisted/'.$key;
    if (!is_dir($from)) return 'Folder not found'; if (file_exists($to)) return 'A folder with this name is already set aside';
    if (!is_dir(dirname($to))) @mkdir(dirname($to), 0775, true);
    return @rename($from, $to) ? '' : 'Could not move the folder (is a file in it open?)';
}
function fd_relist($key) {
    if (!preg_match('~^(videos|manga)/[^/\\\\]+$~', $key) || strpos($key, '..') !== false) return 'Not in the list';
    $to = dirname(__DIR__).'/storage/'.$key; if (file_exists($to)) return 'That name is already used';
    return @rename(dirname(__DIR__).'/storage/unlisted/'.$key, $to) ? '' : 'Could not move the folder back';
}
function fd_remove($key) {   // removes only the link, never the files in the folder
    $d = fd_list(); if (!isset($d[$key])) return 'Not in the list';
    $link = dirname(__DIR__).'/storage/'.$key;
    $ok = DIRECTORY_SEPARATOR === '\\' ? (!file_exists($link) || @rmdir($link)) : (!is_link($link) || @unlink($link));
    if (!$ok) return 'Could not remove the link';
    unset($d[$key]); $r = fd_removed(); $r[$key] = 1; fd_removed($r); return fd_save($d) ? '' : 'Could not write storage/folders.json';
}
