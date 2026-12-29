<?php
if (!is_file(__DIR__.'/../storage/.enable_selftest')) { http_response_code(404); exit; }   // create an empty file storage/.enable_selftest to use this page, delete it afterwards
// Open http://localhost/<your-folder>/Manga/selftest.php once after copying the update. Every line should say OK. Delete the file afterwards.
if (!in_array($_SERVER['REMOTE_ADDR'] ?? '', ['127.0.0.1', '::1'], true)) { http_response_code(403); exit('localhost only'); }
header('Content-Type: text/plain; charset=utf-8');
require __DIR__.'/lib/fs.php';
$n = 0; $bad = 0;
function t($name, $ok, $extra = '') { global $n, $bad; $n++; if (!$ok) $bad++; echo ($ok ? 'OK    ' : 'FAIL  ').$name.($extra !== '' ? '  ['.$extra.']' : '')."\n"; }
echo 'PHP '.PHP_VERSION.' / cwebp '.(img_cwebp_bin() !== '' ? 'yes' : 'no').' / GD '.(function_exists('imagecreatetruecolor') ? 'yes' : 'NO')."\n\n";
t('storage/manga found', (bool)mroot(), (string)mroot());
t('storage folder found', is_dir(sroot()), sroot());
t('storage folder is writable', is_writable(sroot()));
t('library is not empty (mlive)', mlive());
t('skip() hides ._x.jpg, @eaDir, .DS_Store', skip('._001.jpg') && skip('@eaDir') && skip('.DS_Store'));
t('skip() keeps ".hack" and "Chapter 1"', !skip('.hack') && !skip('Chapter 1'));
t('the "( for delete )" folder is hidden and cannot be opened', skip(TRASH) && safeDir(TRASH) === null);
t('mslug() exists (tag editor)', function_exists('mslug') && mslug('Sci Fi') !== '', mslug('Sci Fi'));
t('junk() sees junk inside a path', junk('Ch 1/@eaDir/x.jpg') && !junk('Ch 1/001.jpg'));
t('crel() rejects "." and ".." (library root)', crel('.') === null && crel('') === null && crel('a/..') === null);
t('safeDir() rejects traversal', safeDir('../') === null && safeDir("a\0b") === null);
$top = ($l = listing('')) ? $l['dirs'] : [];
t('listing() sees folders', count($top) > 0, count($top).' folders');
if ($top) { $c = crel($top[0]); t('crel() gives the same name back', $c === $top[0], (string)$c); }
$f = sroot().'/selftest.tmp';
t('matomic() writes a file', matomic($f, 'abc') && file_get_contents($f) === 'abc');
t('matomic() replaces it', matomic($f, 'defg') && file_get_contents($f) === 'defg');
t('matomic() refuses empty / false data', matomic($f, '') === false && matomic($f, false) === false && file_get_contents($f) === 'defg');
@unlink($f);
t('ZipArchive available (.cbz / .zip chapters)', class_exists('ZipArchive'), class_exists('ZipArchive') ? '' : 'enable extension=zip in php.ini (XAMPP: it is usually on)');
if (class_exists('ZipArchive')) {
    $zf = sroot().'/selftest.cbz'; $z = new ZipArchive;
    $okz = $z->open($zf, ZipArchive::CREATE | ZipArchive::OVERWRITE) === true && $z->addFromString('b/10.jpg', 'x') && $z->addFromString('b/2.jpg', 'x') && $z->addFromString('__MACOSX/._2.jpg', 'x') && $z->addFromString('readme.txt', 'x') && $z->close();
    t('zipImages(): natural order, junk and non-pictures skipped', $okz && zipImages($zf) === ['b/2.jpg', 'b/10.jpg'], json_encode(zipImages($zf)));
    @unlink($zf);
}
$rb = sroot().'/recycle bin/manga'; @mkdir($rb, 0777, true); t('recycle bin folder (storage/recycle bin/manga) exists / can be created', is_dir($rb) && is_writable($rb));
$h = mlock(); t('mlock() gives a lock', (bool)$h); if ($h) { flock($h, LOCK_UN); fclose($h); }
$tmp = sroot().'/mcache/selftest.json'; @mkdir(dirname($tmp), 0777, true);
t('mcache is writable', matomic($tmp, '{}')); @unlink($tmp);
$st = st_load(); t('mstate.json is readable', is_array($st['favs']) && is_array($st['recent']), count($st['favs']).' favorites, '.count($st['recent']).' recent');
$m = mtags_load(); t('mtags.json is readable', is_array($m), count($m).' folders with tags');
echo "\n".($bad ? "$bad of $n checks FAILED - send this page to Claude" : "all $n checks OK")."\n";
