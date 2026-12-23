<?php
// Comments.  GET ?scope=video|mseries|mchapter&target=<id>  ->  the thread.   POST a = add | edit | delete
// Read: every signed-in account.  Write: member + owner (guests read only).  Delete: your own, or any as the owner.
error_reporting(0); ini_set('display_errors', '0');
require_once __DIR__.'/../authlib.php'; au_gate_json();
require_once __DIR__.'/../sociallib.php';
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$out = function ($d, $c = 200) { au_json($c, $d); }; $err = function ($m, $c = 400) use ($out) { $out(['error' => $m], $c); };
$me = acct_current(); if (!$me) $err('Sign in first', 401);
$POST = ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST'; $db = soc_db();
function co_row($r, $users, $me) {
    $u = $users[(int)$r['uid']] ?? null; $own = (int)$r['uid'] === (int)$me['id'];
    return ['id' => (int)$r['id'], 'uid' => (int)$r['uid'], 'who' => $u ? $u['display'] : 'Removed account', 'av' => $u ? $u['av'] : 0, 'role' => $u ? $u['role'] : '',
        'body' => (int)$r['deleted'] ? '' : (string)$r['body'], 'deleted' => (int)$r['deleted'], 't' => $r['t'] === null ? null : (float)$r['t'], 'parent' => $r['parent'] === null ? null : (int)$r['parent'],
        'created' => (int)$r['created'], 'edited' => (int)$r['edited'], 'mine' => $own, 'can_delete' => $own || $me['role'] === 'owner'];
}
function co_thread($db, $scope, $target, $me) {
    $s = $db->prepare('SELECT * FROM comments WHERE scope=? AND target=? ORDER BY created, id'); $s->execute([$scope, $target]); $rows = $s->fetchAll(PDO::FETCH_ASSOC);
    $ch = [];   // a series also shows what was written on its chapters, with the chapter's name
    if ($scope === 'mseries' && is_file($mf = dirname(__DIR__, 2).'/storage/manga.db')) {
        $m = new PDO('sqlite:'.$mf); $q = $m->prepare("SELECT id,title,path FROM nodes WHERE parent=? AND kind='chapter'"); $q->execute([$target]);
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $n) $ch[(int)$n['id']] = $n;
        foreach (array_chunk(array_keys($ch), 500) as $ids) { $s = $db->prepare("SELECT * FROM comments WHERE scope='mchapter' AND target IN (".implode(',', $ids).')'); $s->execute(); $rows = array_merge($rows, $s->fetchAll(PDO::FETCH_ASSOC)); }
        usort($rows, fn($a, $b) => [$a['created'], $a['id']] <=> [$b['created'], $b['id']]);
    }
    $has = []; foreach ($rows as $r) if ($r['parent'] !== null && !(int)$r['deleted']) $has[(int)$r['parent']] = 1;
    $rows = array_values(array_filter($rows, fn($r) => !(int)$r['deleted'] || isset($has[(int)$r['id']])));   // a deleted comment stays only as a gap when it has answers
    $users = soc_user_map(array_column($rows, 'uid'));
    return ['ok' => 1, 'on' => true, 'me' => ['id' => (int)$me['id'], 'role' => $me['role']], 'total' => count(array_filter($rows, fn($r) => !(int)$r['deleted'])), 'items' => array_map(function ($r) use ($users, $me, $ch) { $o = co_row($r, $users, $me); if ($r['scope'] === 'mchapter' && isset($ch[(int)$r['target']])) { $n = $ch[(int)$r['target']]; $o['ch'] = $n['title']; $o['chpath'] = $n['path']; } return $o; }, $rows)];
}
if (!$POST) {
    $scope = (string)($_GET['scope'] ?? ''); $target = (int)($_GET['target'] ?? 0);
    if (!soc_scope_ok($scope) || $target <= 0) $err('Bad request');
    $out(co_thread($db, $scope, $target, $me));
}
au_csrf();
$a = (string)($_POST['a'] ?? '');
if ($me['role'] === 'guest') $err('Guests can read comments but not write them', 403);
if ((int)$me['id'] === 0) $err('Make your owner account first (Settings > Accounts), then you can comment', 403);
if ($a === 'add') {
    $scope = (string)($_POST['scope'] ?? ''); $target = (int)($_POST['target'] ?? 0); $body = trim(str_replace("\r\n", "\n", (string)($_POST['body'] ?? '')));
    if (!soc_scope_ok($scope) || $target <= 0) $err('Bad request');
    if ($body === '') $err('Write something first'); if (mb_strlen($body) > 2000) $err('That is too long (2000 characters at most)');
    $body = preg_replace('/\n{4,}/', "\n\n\n", $body);
    if (!soc_target_exists($scope, $target)) $err('That item is not in the library any more');
    $n = $db->prepare('SELECT COUNT(*) FROM comments WHERE uid=? AND created>?'); $n->execute([$me['id'], time() - 60]); if ((int)$n->fetchColumn() >= 8) $err('Slow down a little: wait a minute', 429);
    $t = null; if ($scope === 'video' && isset($_POST['t']) && $_POST['t'] !== '') $t = max(0, min(172800, (float)$_POST['t']));
    $parent = null;
    if (!empty($_POST['parent'])) {   // one level of answers: an answer to an answer goes under the same top comment
        $q = $db->prepare('SELECT id,parent FROM comments WHERE id=? AND scope=? AND target=?'); $q->execute([(int)$_POST['parent'], $scope, $target]); $pr = $q->fetch(PDO::FETCH_ASSOC);
        if (!$pr) $err('The comment you answer is gone'); $parent = $pr['parent'] !== null ? (int)$pr['parent'] : (int)$pr['id']; $t = null;
    }
    $db->prepare('INSERT INTO comments(scope,target,uid,body,t,parent,created) VALUES(?,?,?,?,?,?,?)')->execute([$scope, $target, $me['id'], $body, $t, $parent, time()]);
    $out(co_thread($db, $scope, $target, $me));
}
$id = (int)($_POST['id'] ?? 0); $q = $db->prepare('SELECT * FROM comments WHERE id=?'); $q->execute([$id]); $c = $q->fetch(PDO::FETCH_ASSOC);
if (!$c || (int)$c['deleted']) $err('That comment is gone');
if ($a === 'edit') {
    if ((int)$c['uid'] !== (int)$me['id']) $err('You can only edit your own comments', 403);
    $body = trim(str_replace("\r\n", "\n", (string)($_POST['body'] ?? ''))); if ($body === '') $err('Write something first'); if (mb_strlen($body) > 2000) $err('That is too long (2000 characters at most)');
    $db->prepare('UPDATE comments SET body=?, edited=? WHERE id=?')->execute([$body, time(), $id]); $out(co_thread($db, $c['scope'], (int)$c['target'], $me));
}
if ($a === 'delete') {
    if ((int)$c['uid'] !== (int)$me['id'] && $me['role'] !== 'owner') $err('You can only delete your own comments', 403);
    $db->prepare('UPDATE comments SET deleted=1, body=\'\' WHERE id=?')->execute([$id]); $out(co_thread($db, $c['scope'], (int)$c['target'], $me));
}
$err('Unknown action');
