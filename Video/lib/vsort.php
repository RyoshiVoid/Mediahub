<?php
// Sort the videos of an inbox folder into the folders the name dictionary points to (Franchise / Character, or the artist). Nothing moves without a preview and a click.
require_once __DIR__.'/../../Shared/dict.php'; require_once __DIR__.'/../../Shared/sorter.php';
function vsort_inbox() { return trim((string)dict_set('sort_inbox_video', ''), '/'); }   // '' = the files that lie loose at the top of the library
function vsort_plan($db, $root) {
    $inbox = vsort_inbox(); $rows = []; $skip = []; $none = 0; $idxE = dict_index('video');
    foreach ($db->query('SELECT id,path,name FROM videos ORDER BY sk') as $v) {
        $dir = dirname($v['path']); $dir = $dir === '.' ? '' : $dir; if ($dir !== $inbox) continue;
        $m = dict_match(dict_sources($v['path']), $idxE);
        if ($m['ambiguous']) { $skip[] = ['path' => $v['path'], 'why' => 'undecided: “'.$m['ambiguous'][0]['alias'].'” could be '.count($m['ambiguous'][0]['options']).' different things']; continue; }
        $f = $m['folder']; if (empty($f['path'])) { if (($f['reason'] ?? '') === 'nothing found') $none++; else $skip[] = ['path' => $v['path'], 'why' => (string)$f['reason']]; continue; }
        $to = sort_clean_path($f['path']); if ($to === '') { $none++; continue; } $to = sort_match_case($root, $to);
        if ($to === $dir) continue; $newRel = $to.'/'.$v['name'];
        if (file_exists("$root/$newRel")) { $skip[] = ['path' => $v['path'], 'why' => 'a file with that name is already in “'.$to.'”']; continue; }
        $rows[] = ['id' => (int)$v['id'], 'from' => $v['path'], 'to' => $newRel, 'reason' => $f['reason'], 'tags' => array_column($m['tags'], 'tag')];
    }
    return ['inbox' => $inbox, 'rows' => $rows, 'skipped' => $skip, 'nothing' => $none];
}
function vsort_run($db, $root, ?array $ids) {   // $ids = null: everything in the plan ("Move all")   // recomputes the plan on the server and only moves what is in it AND was approved: the browser never decides a path
    $plan = vsort_plan($db, $root); $want = $ids === null ? null : array_flip($ids); $moves = []; $made = []; $fail = []; backup_defer();
    foreach ($plan['rows'] as $r) {
        if ($want !== null && !isset($want[$r['id']])) continue;
        $newDir = dirname($r['to']); $mk = sort_made_dirs($root, $newDir === '.' ? '' : $newDir);
        $err = do_move($db, $root, $r['id'], $r['to'], true);
        if ($err === '') { $moves[] = ['id' => $r['id'], 'from' => $r['from'], 'to' => $r['to']]; $made = array_merge($made, $mk); } else $fail[] = ['path' => $r['from'], 'why' => $err];
    }
    backup_move_flush();   // saved tags / favourites of every moved file follow it (once)
    $batch = $moves ? sort_batch_add('video', $moves, array_values(array_unique($made))) : null;
    return ['moved' => count($moves), 'failed' => $fail, 'batch' => $batch];
}
function vsort_undo($db, $root, $batchId) {
    $all = sort_log(); $res = ['restored' => 0, 'failed' => []];
    foreach ($all as $i => $b) {
        if ($b['id'] !== $batchId || $b['src'] !== 'video' || !empty($b['undone'])) continue;
        backup_defer();
        foreach (array_reverse($b['moves']) as $m) {
            $q = $db->prepare('SELECT path FROM videos WHERE id=?'); $q->execute([$m['id']]); $now = $q->fetchColumn();
            if ($now !== $m['to']) { $res['failed'][] = ['path' => $m['to'], 'why' => 'it was moved or renamed since']; continue; }
            $err = do_move($db, $root, (int)$m['id'], $m['from'], true); if ($err === '') $res['restored']++; else $res['failed'][] = ['path' => $m['to'], 'why' => $err];
        }
        backup_move_flush();
        foreach (array_reverse($b['made'] ?? []) as $d) @rmdir("$root/$d");   // only folders this sort created, and only when they are empty again
        $all[$i]['undone'] = true; sort_log_save($all); return $res;
    }
    return ['restored' => 0, 'failed' => [['path' => '', 'why' => 'That batch was not found or is already undone']]];
}
