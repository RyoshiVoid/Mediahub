<?php
require __DIR__.'/lib.php';

// Moving a dictionary entry to "Videos only" must take its automatic tag off existing manga.
$sb = t_sandbox();
@mkdir($sb.'/storage/manga/SectionTest/My Series/Chapter 1', 0777, true);
file_put_contents($sb.'/storage/manga/SectionTest/My Series/Chapter 1/001.jpg', str_repeat('A', 120));

$r = t_php_json($sb, <<<'PHP'
define('AU_NOGATE', 1);
require 'Shared/dict.php';
require 'Manga/lib/mdb.php';
require 'Manga/lib/mdict.php';
$d = dict_db();
$id = dict_add('franchise', 'SectionTest');
$d->prepare("UPDATE entries SET section='' WHERE id=?")->execute([$id]);
dict_touch();
mdb_scan();
mdict_sync(true);
$db = mdict_db();
$before = (int)$db->query("SELECT COUNT(*) FROM dtags WHERE tag='sectiontest'")->fetchColumn();
$m1 = count(dict_match([['text' => 'SectionTest', 'label' => 'test']], dict_index('manga'))['tags']);
$v1 = count(dict_match([['text' => 'SectionTest', 'label' => 'test']], dict_index('video'))['tags']);
$d->prepare("UPDATE entries SET section='video' WHERE id=?")->execute([$id]);
dict_touch();
mdict_sync();
$after = (int)$db->query("SELECT COUNT(*) FROM dtags WHERE tag='sectiontest'")->fetchColumn();
$m2 = count(dict_match([['text' => 'SectionTest', 'label' => 'test']], dict_index('manga'))['tags']);
$v2 = count(dict_match([['text' => 'SectionTest', 'label' => 'test']], dict_index('video'))['tags']);
echo json_encode(compact('before', 'm1', 'v1', 'after', 'm2', 'v2'));
PHP, 'run dictionary section filter in manga sandbox');

t_assert($r['before'] > 0, 'entry in both sections tags existing manga');
t_assert($r['m1'] === 1 && $r['v1'] === 1, 'entry in both sections matches manga and video');
t_same($r['after'], 0, 'video-only entry loses its manga tag on sync');
t_same($r['m2'], 0, 'video-only entry no longer matches manga');
t_same($r['v2'], 1, 'video-only entry still matches video');

t_done('dictionary sections');
