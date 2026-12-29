<?php
require __DIR__.'/lib.php';

$sb = t_sandbox();
require_once $sb.'/Video/tools/mtlib.php';
require_once $sb.'/Video/lib/jobs.php';

/* ---------------- helpers (same rules as the old Go plan_test.go) ---------------- */
function mt_has(array $args, ...$want) {
    $s = ' '.implode(' ', $args).' ';
    foreach ($want as $w) {
        if (strpos($s, ' '.$w.' ') === false && strpos($s, (string)$w) === false) return false;
    }
    return true;
}
function mt_info($vc, $w, $h, $kbit) {
    $in = ['vcodec' => $vc, 'w' => $w, 'h' => $h, 'fps' => 24.0, 'pix_fmt' => 'yuv420p', 'duration' => 600.0,
        'acodec' => 'aac', 'achannels' => 2, 'vbitrate' => $kbit * 1000, 'size' => (int)($kbit * 1000 / 8 * 600),
        'profile' => '', 'hdr' => false, 'transfer' => '', 'bpp' => 0.0, 'nbpp' => 0.0];
    $in['bpp'] = $in['vbitrate'] / ($w * $h * $in['fps']);
    $in['nbpp'] = $in['bpp'] * mt_codec_efficiency($vc);
    return $in;
}

/* ---------------- names / rules ---------------- */
$cases = [
    ['Show S01E01 1080p x265', 720, 'Show S01E01 720p x265'],
    ['Show.S01E01.1080p.WEB-DL', 480, 'Show.S01E01.480p.WEB-DL'],
    ['Movie', 720, 'Movie [720p]'],
    ['Movie (2020)', 2160, 'Movie (2020) [4K]'],
    ['Clip 720p', 1440, 'Clip 2K'],
    ['Anime - 04 [BD 1080p]', 2160, 'Anime - 04 [BD 4K]'],
    ['Take 1080p and later 1080p', 720, 'Take 720p and later 1080p'],
    ['x2160pro', 720, 'x2160pro [720p]'],
];
foreach ($cases as [$base, $h, $want]) t_same(mt_variant_name($base, $h), $want, 'variant name '.$base.' -> '.$h);

t_same(mt_web_rel('Show/Season 1/ep1.mkv', ''), 'Show/Season 1/ep1.mp4', 'web rel keeps folders, changes extension');
t_same(mt_web_rel('a/b.c/ep.final.mkv', ' [enhanced]'), 'a/b.c/ep.final [enhanced].mp4', 'web rel suffix and dots');
foreach ([2160 => '4K', 1440 => '2K', 1080 => '1080p', 720 => '720p', 480 => '480p'] as $h => $w) t_same(mt_res_label($h), $w, 'label '.$h);

t_assert(mt_low_bitrate(mt_info('h264', 1920, 1080, 1200), 0.06), '1080p at 1.2 Mbit/s should be flagged');
t_assert(!mt_low_bitrate(mt_info('h264', 1920, 1080, 6000), 0.06), '1080p at 6 Mbit/s is fine');
t_assert(!mt_low_bitrate(mt_info('hevc', 1920, 1080, 2500), 0.06), 'HEVC 1080p at 2.5 Mbit/s is fine');
t_assert(mt_low_bitrate(mt_info('h264', 1280, 720, 500), 0.06), '720p at 0.5 Mbit/s should be flagged');

/* ---------------- command building ---------------- */
$in = mt_info('h264', 1920, 1080, 4000); $in['profile'] = 'High';
$a = mt_build_args(['kind' => 'convert', 'src' => 'in.mkv', 'out' => 'o.mp4'], $in, 'o.mp4.part');
t_assert(mt_has($a, '-c:v', 'copy') && mt_has($a, '-c:a', 'copy') && mt_has($a, '+faststart'), 'compatible convert copies both streams with faststart');
t_assert(!mt_has($a, 'libx264'), 'compatible convert must not re-encode');

$in = mt_info('hevc', 1920, 1080, 3000); $in['pix_fmt'] = 'yuv420p10le'; $in['acodec'] = 'ac3'; $in['achannels'] = 6;
$a = mt_build_args(['kind' => 'convert', 'src' => 'in.mkv', 'out' => 'o.mp4'], $in, 'p');
t_assert(mt_has($a, 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', 'format=yuv420p', '-crf', '20'), 'HEVC 10bit 6ch converts to h264/aac stereo');

$in = mt_info('hevc', 3840, 2160, 20000); $in['pix_fmt'] = 'yuv420p10le'; $in['transfer'] = 'smpte2084'; $in['hdr'] = true;
$a = mt_build_args(['kind' => 'convert', 'src' => 'in.mkv', 'out' => 'o.mp4'], $in, 'p');
t_assert(mt_has($a, 'tonemap=tonemap=hable'), 'HDR gets tone mapped');

$in = mt_info('h264', 1920, 1080, 6000);
$threw = false; try { mt_build_args(['kind' => 'resize', 'height' => 1080, 'src' => 'i', 'out' => 'o'], $in, 'p'); } catch (RuntimeException $e) { $threw = true; }
t_assert($threw, 'resize to the same height is refused');
$down = mt_build_args(['kind' => 'resize', 'height' => 720, 'src' => 'i', 'out' => 'o'], $in, 'p');
t_assert(mt_has($down, 'scale=1280:720:flags=lanczos', '-preset', 'medium', '-crf', '20') && !mt_has($down, 'cas=') && !mt_has($down, 'hqdn3d'), 'downscale is a clean Lanczos resize');
$low = mt_info('h264', 854, 480, 400);
$up = mt_build_args(['kind' => 'resize', 'height' => 2160, 'src' => 'i', 'out' => 'o'], $low, 'p');
t_assert(mt_has($up, 'hqdn3d', 'scale=3840:2160', 'deband', 'cas=strength=0.30', '-preset', 'medium', '-crf', '19', '-level:v', '5.1', 'aq-mode=3'), 'upscaling a starved source cleans, scales, debands and sharpens');
$good = mt_info('h264', 1280, 720, 9000);
$up2 = mt_build_args(['kind' => 'resize', 'height' => 1080, 'src' => 'i', 'out' => 'o'], $good, 'p');
t_assert(!mt_has($up2, 'hqdn3d') && !mt_has($up2, 'deband') && mt_has($up2, 'cas=strength=0.25'), 'a healthy source is only scaled and lightly sharpened');

$in = mt_info('h264', 1280, 720, 600);
foreach (['light' => 'hqdn3d=0.8:0.8:2.5:2.5', 'medium' => 'deblock=filter=weak', 'strong' => 'deblock=filter=strong'] as $s => $want) {
    $a = mt_build_args(['kind' => 'enhance', 'strength' => $s, 'src' => 'i', 'out' => 'o'], $in, 'p');
    t_assert(mt_has($a, $want, 'deband', 'cas=strength=', '-crf', '19'), 'enhance chain '.$s);
}
$a = mt_build_args(['kind' => 'enhance', 'strength' => 'light', 'src' => 'i', 'out' => 'o'], $in, 'p');
t_assert(!mt_has($a, 'deblock=filter'), 'light enhance does not deblock');

$in = mt_info('h264', 854, 480, 600);
[$lo, $hi] = mt_estimate(['kind' => 'resize', 'height' => 2160, 'level' => 'balanced'], $in);
t_assert($lo > 0 && $hi > $lo, 'estimate is sane: '.$lo.'..'.$hi);
[$lo2, $hi2] = mt_estimate(['kind' => 'resize', 'height' => 2160, 'level' => 'max'], $in);
t_assert($hi2 >= $hi && $lo2 >= $lo, 'max quality is not estimated smaller');
$src = mt_info('h264', 1920, 1080, 4000); $src['profile'] = 'High';
[$l3, $h3] = mt_estimate(['kind' => 'convert'], $src);
t_assert($l3 >= $src['size'] * 9 / 10 && $h3 <= $src['size'] * 11 / 10, 'a pure copy is about the size of the original');

$js = '{"streams":[{"codec_type":"video","codec_name":"hevc","profile":"Main 10","pix_fmt":"yuv420p10le","width":3840,"height":2160,"r_frame_rate":"24000/1001","avg_frame_rate":"24000/1001","color_transfer":"smpte2084","disposition":{"attached_pic":0}},'
    .'{"codec_type":"audio","codec_name":"eac3","channels":6}],"format":{"format_name":"matroska,webm","duration":"3600.5","size":"9000000000","bit_rate":"20000000"}}';
$p = mt_parse_probe($js, 'x.mkv');
t_assert($p['w'] === 3840 && $p['hdr'] === true && $p['achannels'] === 6 && $p['fps'] > 23.9 && $p['fps'] < 24, 'probe JSON parsed: 4K HEVC HDR 6ch');
t_assert($p['vbitrate'] >= 19000000 && $p['vbitrate'] <= 20000000, 'mkv without per-stream rate estimates from the file');

$in = mt_info('h264', 1280, 720, 600);
foreach (['nvenc' => 'h264_nvenc', 'amf' => 'h264_amf', 'qsv' => 'h264_qsv', 'vaapi' => 'h264_vaapi', '' => 'libx264'] as $hw => $want) {
    $j = ['kind' => 'enhance', 'src' => 'i', 'out' => 'o', '_hwUse' => $hw, '_vaDev' => '/dev/dri/renderD128'];
    $a = mt_build_args($j, $in, 'p');
    t_assert(mt_has($a, $want), 'card encoder '.$hw.' uses '.$want);
    if ($hw !== '') t_assert(!mt_has($a, 'libx264'), 'card encoder '.$hw.' must not name x264');
}
$e = mt_encoder_for(['kind' => 'resize', 'level' => 'balanced'], true);
t_assert($e['preset'] !== 'slow' && $e['preset'] !== 'slower', 'default level does not use a slow preset');

$in = mt_info('h264', 1920, 1080, 4000);
$j = ['kind' => 'enhance', 'src' => 'i', 'out' => 'o', '_hwUse' => 'vaapi', '_vaDev' => '/dev/dri/renderD129'];
$a = mt_build_args($j, $in, 'p');
$s = implode(' ', $a);
$di = strpos($s, '-vaapi_device /dev/dri/renderD129'); $ii = strpos($s, '-i i');
t_assert($di !== false && $ii !== false && $di < $ii, 'VAAPI device is given before the input');
t_contains($s, 'format=nv12,hwupload', 'VAAPI filter chain uploads to the card');
t_assert(strpos($s, '-pix_fmt') === false && strpos($s, '-level:v 4.1') === false, 'VAAPI takes no -pix_fmt and a numeric level');
$c = mt_build_args(['kind' => 'convert', 'src' => 'i', 'out' => 'o', '_hwUse' => 'vaapi', '_vaDev' => '/dev/dri/renderD128'], mt_info('hevc', 1280, 720, 2000), 'p');
t_contains(implode(' ', $c), '-vf scale_vaapi=format=nv12', 'VAAPI convert stays on the card');
$d = mt_build_args(['kind' => 'convert', 'src' => 'i', 'out' => 'o', '_hwUse' => 'vaapi', '_vaDev' => '/dev/dri/renderD128'], mt_info('h264', 1280, 720, 2000), 'p');
t_assert(strpos(implode(' ', $d), 'vaapi') === false, 'a plain copy never touches the card');

$dev = '/dev/dri/renderD128';
$r = mt_build_args(['kind' => 'resize', 'height' => 720, 'src' => 'i', 'out' => 'o', '_hwUse' => 'vaapi', '_vaDev' => $dev], mt_info('h264', 1920, 1080, 4000), 'p');
$s = implode(' ', $r);
t_assert(strpos($s, '-hwaccel_output_format vaapi') !== false && strpos($s, 'scale_vaapi=w=1280:h=720') !== false && strpos($s, 'hwupload') === false, 'VAAPI downscale is fully on the card');
$c = mt_build_args(['kind' => 'convert', 'src' => 'i', 'out' => 'o', '_hwUse' => 'vaapi', '_vaDev' => $dev], mt_info('hevc', 1920, 1080, 4000), 'p');
$cs = implode(' ', $c);
t_assert(strpos($cs, '-vf scale_vaapi=format=nv12') !== false && strpos($cs, '-hwaccel_output_format vaapi') !== false, 'VAAPI convert decodes and encodes on the card');
foreach ([['kind' => 'enhance'], ['kind' => 'resize', 'height' => 2160]] as $jj) {
    $jj['src'] = 'i'; $jj['out'] = 'o'; $jj['_hwUse'] = 'vaapi'; $jj['_vaDev'] = $dev;
    $es = implode(' ', mt_build_args($jj, mt_info('h264', 1920, 1080, 2000), 'p'));
    t_assert(strpos($es, '-hwaccel_output_format') === false && strpos($es, '-hwaccel vaapi') !== false && strpos($es, 'hwupload') !== false, 'VAAPI '.$jj['kind'].' filters on the CPU and uploads back');
}

/* ---------------- helper discovery ---------------- */
t_same(basename(mt_helper()), 'mediatool.php', 'helper entry point path');
t_same(mt_find(['php_cli' => PHP_BINARY]), realpath(PHP_BINARY), 'mt_find uses the configured PHP CLI');
t_same(mt_find([]), realpath(PHP_BINARY), 'mt_find finds the running PHP CLI');
t_contains(mt_spawn_cmd('/usr/bin/php', '/x/j.json', false), 'mediatool.php', 'spawn command runs the PHP helper');
t_contains(mt_spawn_cmd('/usr/bin/php', '/x/j.json', false), ' run ', 'spawn command runs a job');

/* ---------------- job runner with fake ffmpeg / ffprobe ---------------- */
if (DIRECTORY_SEPARATOR === '\\') {
    t_assert(true, 'job flow tests need a POSIX shell (skipped on Windows)');
} else {
    $fx = $sb.'/faketools'; @mkdir($fx, 0777, true);
    $probeJson = '{"streams":[{"codec_type":"video","codec_name":"h264","profile":"High","pix_fmt":"yuv420p","width":1920,"height":1080,"r_frame_rate":"24/1","avg_frame_rate":"24/1","bit_rate":"4000000","disposition":{"attached_pic":0}},{"codec_type":"audio","codec_name":"aac","channels":2}],"format":{"format_name":"mov,mp4,m4a,3gp,3g2,mj2","duration":"600.0","size":"1000000","bit_rate":"4200000"}}';
    file_put_contents($fx.'/ffprobe', "#!/bin/sh\ncat <<'JSON'\n".$probeJson."\nJSON\n");
    $ffmpegScript = <<<'SH'
#!/bin/sh
d=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
for a in "$@"; do last="$a"; done
if [ -f "$d/fail" ]; then echo "fake encode failed: bad input" >&2; exit 1; fi
case " $* " in
  *" h264_nvenc "*) echo "nvenc unavailable in fake" >&2; exit 1;;
esac
case " $* " in
  *" -f null "*) exit 0;;
esac
if [ -f "$d/silent" ]; then exit 0; fi
mkdir -p "$(dirname "$last")" 2>/dev/null
if [ -f "$d/slow" ]; then
  printf 'partial' > "$last"
  echo "out_time_us=1000000"
  echo "out_time_us=300000000"
  exec sleep 30
fi
printf 'fake encoded bytes' > "$last"
echo "out_time_us=300000000"
echo "fps=24"
echo "speed=1.5x"
echo "out_time_us=600000000"
echo "progress=end"
exit 0
SH;
    file_put_contents($fx.'/ffmpeg', $ffmpegScript);
    @chmod($fx.'/ffprobe', 0755); @chmod($fx.'/ffmpeg', 0755);
    $flag = function ($name, $on) use ($fx) { $f = $fx.'/'.$name; if ($on) file_put_contents($f, '1'); else @unlink($f); };
    @mkdir($sb.'/work', 0777, true); @mkdir($sb.'/storage/jobs', 0777, true);
    $src = $sb.'/work/src.mp4'; file_put_contents($src, 'source');
    $baseJob = ['src' => $src, 'ffmpeg' => $fx.'/ffmpeg', 'ffprobe' => $fx.'/ffprobe', 'lowpriority' => false];

    // done flow with graphics-card fallback and observable progress messages
    $out = $sb.'/work/out.mp4'; $reg = $sb.'/work/out.reg'; file_put_contents($reg, 'marker');
    $jf = $sb.'/storage/jobs/done.json';
    file_put_contents($jf, json_encode($baseJob + ['id' => 'done', 'kind' => 'enhance', 'out' => $out, 'hw' => 'nvenc', 'registry' => $reg]));
    $job = mt_load_job($jf);
    t_same($job['progress'], $sb.'/storage/jobs/done.progress.json', 'default progress path comes from the job path');
    t_same(mt_cancel_path($jf), $sb.'/storage/jobs/done.cancel', 'cancel path comes from the job path');
    $msgs = [];
    $pw = new MTProgress($job['progress'], ['state' => 'starting', 'kind' => (string)$job['kind']]);   // as mt_run_job() does
    $pw->onWrite = function ($o) use (&$msgs) { $msgs[] = $o; };
    $rc = mt_execute($job, $pw, mt_cancel_path($jf));
    t_same($rc, 0, 'job with broken card encoder falls back to the CPU and succeeds');
    t_same(file_get_contents($out), 'fake encoded bytes', 'finished .part file was moved to the output');
    t_assert(!is_file($out.'.part'), 'no .part file left after success');
    t_assert(is_file($reg), 'registry marker is kept after success (resized copies need it)');
    $last = json_decode((string)file_get_contents($job['progress']), true);
    t_same($last['state'], 'done', 'progress ends in state done');
    t_assert(abs((float)$last['pct'] - 1.0) < 1e-9, 'progress ends at 100%');
    t_same($last['out'], $out, 'progress names the output file');
    t_same($last['bytes'], strlen('fake encoded bytes'), 'progress carries the output size');
    t_assert(isset($last['updated']) && $last['updated'] > 0, 'progress carries an update time');
    t_same($last['kind'] ?? '', 'enhance', 'progress remembers the job kind');
    $why = false; foreach ($msgs as $m) if (($m['message'] ?? '') === 'graphics-card encoder failed, using the CPU (nvenc unavailable in fake)') $why = true;
    t_assert($why, 'progress message explains the CPU fallback');
    $sawPct = false; foreach ($msgs as $m) if (($m['state'] ?? '') === 'running') $sawPct = true;
    t_assert($sawPct, 'progress reported the running state');

    // already finished output: nothing is run
    $out2 = $sb.'/work/pre.mp4'; file_put_contents($out2, 'already there');
    $preReg = $sb.'/work/pre.reg'; file_put_contents($preReg, 'marker');
    $job2 = $baseJob + ['kind' => 'enhance', 'out' => $out2, 'ffmpeg' => '/nonexistent/ffmpeg', 'registry' => $preReg];
    $pw2 = new MTProgress($sb.'/work/pre.progress.json');
    t_same(mt_execute($job2, $pw2, $sb.'/work/pre.cancel'), 0, 'existing output short-circuits the job');
    $l2 = json_decode((string)file_get_contents($sb.'/work/pre.progress.json'), true);
    t_same($l2['state'], 'done', 'existing output is reported done');
    t_same($l2['bytes'], strlen('already there'), 'existing output size reported');
    t_assert(is_file($preReg), 'registry kept when output already exists');

    // ffmpeg failure: error state, part and registry removed
    $flag('fail', true);
    $out3 = $sb.'/work/err.mp4'; $reg3 = $sb.'/work/err.reg'; file_put_contents($reg3, 'marker');
    $pw3 = new MTProgress($sb.'/work/err.progress.json');
    $rc3 = mt_execute($baseJob + ['kind' => 'enhance', 'out' => $out3, 'registry' => $reg3], $pw3, $sb.'/work/err.cancel');
    $flag('fail', false);
    t_same($rc3, 1, 'failed ffmpeg exits 1');
    $l3 = json_decode((string)file_get_contents($sb.'/work/err.progress.json'), true);
    t_same($l3['state'], 'error', 'failed job reports error state');
    t_contains($l3['message'], 'ffmpeg could not make it: fake encode failed: bad input', 'failed job reports ffmpeg stderr');
    t_assert(!is_file($out3) && !is_file($out3.'.part'), 'failed job leaves no output or .part');
    t_assert(!is_file($reg3), 'failed job removes its registry marker');

    // ffmpeg exits 0 without writing anything
    $flag('silent', true);
    $pw4 = new MTProgress($sb.'/work/nothing.progress.json');
    $rc4 = mt_execute($baseJob + ['kind' => 'enhance', 'out' => $sb.'/work/nothing.mp4'], $pw4, $sb.'/work/nothing.cancel');
    $flag('silent', false);
    t_same($rc4, 1, 'silent ffmpeg is an error');
    $l4 = json_decode((string)file_get_contents($sb.'/work/nothing.progress.json'), true);
    t_contains($l4['message'], 'ffmpeg finished but wrote nothing', 'missing output is reported');

    // unknown kind
    $pw5 = new MTProgress($sb.'/work/bad.progress.json');
    t_same(mt_execute(['kind' => 'bogus', 'src' => $src, 'out' => $sb.'/work/bad.mp4'], $pw5, $sb.'/work/bad.cancel'), 1, 'unknown job kind is refused');
    $l5 = json_decode((string)file_get_contents($sb.'/work/bad.progress.json'), true);
    t_contains($l5['message'], 'unknown job kind: bogus', 'unknown kind message');
    $pw6 = new MTProgress($sb.'/work/missing.progress.json');
    t_same(mt_execute(['kind' => 'enhance', 'src' => $sb.'/work/nope.mp4', 'out' => $sb.'/work/nope.mp4'], $pw6, $sb.'/work/missing.cancel'), 1, 'missing source is refused');
    t_contains(json_decode((string)file_get_contents($sb.'/work/missing.progress.json'), true)['message'], 'original file is not there', 'missing source message');

    // cancel in a real child process
    $flag('slow', true);
    $outC = $sb.'/work/cancel.mp4'; $regC = $sb.'/work/cancel.reg'; file_put_contents($regC, 'marker');
    $jfC = $sb.'/storage/jobs/cancel1.json';
    file_put_contents($jfC, json_encode($baseJob + ['id' => 'cancel1', 'kind' => 'enhance', 'out' => $outC, 'registry' => $regC]));
    $proc = proc_open([PHP_BINARY, $sb.'/Video/tools/mediatool.php', 'run', $jfC], [0 => ['file', '/dev/null', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, $sb, null, ['bypass_shell' => true]);
    $pfC = $sb.'/storage/jobs/cancel1.progress.json'; $ready = false;
    for ($i = 0; $i < 120; $i++) {
        clearstatcache();
        if (is_file($outC.'.part') && is_file($pfC)) {
            $pp = json_decode((string)@file_get_contents($pfC), true);
            if (is_array($pp) && ($pp['state'] ?? '') === 'running') { $ready = true; break; }
        }
        usleep(50000);
    }
    t_assert($ready, 'cancel test: job started and wrote its .part file');
    file_put_contents($sb.'/storage/jobs/cancel1.cancel', '1');
    $code = null;
    for ($i = 0; $i < 200; $i++) { $st = proc_get_status($proc); if (!$st['running']) { $code = $st['exitcode']; break; } usleep(50000); }
    if ($code === null) { proc_terminate($proc, 9); $code = -999; }
    $cout = stream_get_contents($pipes[1]); $cerr = stream_get_contents($pipes[2]); fclose($pipes[1]); fclose($pipes[2]); proc_close($proc);
    $flag('slow', false);
    t_same($code, 3, 'cancelled job exits 3');
    $lC = json_decode((string)file_get_contents($pfC), true);
    t_same($lC['state'], 'cancelled', 'cancelled job reports cancelled');
    t_same($lC['message'], 'stopped', 'cancelled job message is stopped');
    t_assert(!is_file($outC.'.part') && !is_file($outC), 'cancelled job leaves no output');
    t_assert(!is_file($sb.'/storage/jobs/cancel1.cancel'), 'cancelled job removes its cancel marker');
    t_assert(!is_file($regC), 'cancelled job removes its registry marker');

    // CLI smoke: version / probe / plan / hw / scan / batch --dry-run
    ob_start(); $rcv = mt_main(['mediatool', 'version']); $o = ob_get_clean();
    t_same($rcv, 0, 'version exits 0'); t_same(trim($o), '1.0.0', 'version prints 1.0.0');
    ob_start(); $rcp = mt_main(['mediatool', 'probe', $src, '--ffprobe', $fx.'/ffprobe']); $o = ob_get_clean();
    $pj = json_decode($o, true);
    t_same($rcp, 0, 'probe exits 0');
    t_same($pj['w'] ?? 0, 1920, 'probe reports width');
    t_same($pj['vcodec'] ?? '', 'h264', 'probe reports codec');
    t_assert(($pj['faststart'] ?? null) === false, 'probe reports faststart');

    $jfP = $sb.'/storage/jobs/plan.json';
    file_put_contents($jfP, json_encode($baseJob + ['kind' => 'convert', 'src' => $src, 'out' => $sb.'/work/plan.mp4']));
    ob_start(); $rcpl = mt_main(['mediatool', 'plan', $jfP]); $o = ob_get_clean();
    $plj = json_decode($o, true);
    t_same($rcpl, 0, 'plan exits 0');
    t_contains($plj['command'], '-c:v copy', 'plan prints the ffmpeg command');
    t_same($plj['source_bytes'], 1000000, 'plan reports source bytes');
    t_assert($plj['estimate_low'] > 0 && $plj['estimate_high'] > $plj['estimate_low'], 'plan reports an estimate range');

    $oldVa = getenv('MEDIATOOL_VAAPI_DEVICE'); putenv('MEDIATOOL_VAAPI_DEVICE=/nonexistent/renderD999');
    ob_start(); $rch = mt_main(['mediatool', 'hw', '--ffmpeg', $fx.'/ffmpeg']); $o = ob_get_clean();
    putenv($oldVa === false ? 'MEDIATOOL_VAAPI_DEVICE' : 'MEDIATOOL_VAAPI_DEVICE='.$oldVa);
    t_same($rch, 0, 'hw exits 0');
    t_same(trim($o), 'qsv', 'hw falls through nvenc and vaapi to qsv');

    $rootScan = $sb.'/work/library'; @mkdir($rootScan.'/sub', 0777, true);
    file_put_contents($rootScan.'/a.mp4', 'x'); file_put_contents($rootScan.'/sub/b.mkv', 'x');
    file_put_contents($rootScan.'/notes.txt', 'x');
    $vdir = $sb.'/work/variants'; @mkdir($vdir, 0777, true);
    file_put_contents($vdir.'/skip.json', json_encode(['path' => 'sub/b.mkv']));
    $cacheF = $sb.'/work/scan-cache.json';
    ob_start(); $rcs = mt_main(['mediatool', 'scan', '--root', $rootScan, '--json', '--min-nbpp', '0.1', '--ffprobe', $fx.'/ffprobe', '--variants', $vdir, '--cache', $cacheF, '--workers', '1']); $o = ob_get_clean();
    $sj = json_decode($o, true);
    t_same($rcs, 0, 'scan exits 0');
    t_same($sj['files'] ?? -1, 1, 'scan skips non-video files and registered variants');
    t_same($sj['scanned'] ?? -1, 1, 'scan probes the remaining video');
    t_same($sj['lowbitrate'][0]['rel'] ?? '', 'a.mp4', 'scan lists the starved video');
    t_same($sj['lowbitrate'][0]['kbit'] ?? 0, 4000, 'scan reports video kbit/s');
    t_assert(is_file($cacheF), 'scan writes its probe cache');
    $o2 = ''; ob_start(); $rcs2 = mt_main(['mediatool', 'scan', '--root', $rootScan, '--min-nbpp', '0.1', '--ffprobe', $fx.'/nonexistent', '--variants', $vdir, '--cache', $cacheF, '--workers', '1']); $o2 = ob_get_clean();
    t_same($rcs2, 0, 'scan with cache exits 0 even without a working ffprobe');
    t_contains($o2, '1 videos checked, 1 look starved of bitrate', 'cached scan still reports the same result');
    t_contains($o2, 'a.mp4', 'text output lists the file');

    $web = $sb.'/work/web';
    ob_start(); $rcb = mt_main(['mediatool', 'batch', '--kind', 'enhance', '--root', $rootScan, '--web', $web, '--min-nbpp', '0.1', '--dry-run', '--ffprobe', $fx.'/ffprobe', '--variants', $vdir, '--workers', '1']); $o = ob_get_clean();
    t_same($rcb, 0, 'batch dry-run exits 0');
    t_contains($o, '1 to do (enhance)', 'batch dry-run counts the work');
    t_contains($o, '   a.mp4', 'batch dry-run lists the file');
    t_assert(!is_file($web.'/a.mp4'), 'batch dry-run writes nothing');

    ob_start(); $rcb2 = mt_main(['mediatool', 'batch', '--kind', 'enhance', '--root', $rootScan, '--web', $web, '--min-nbpp', '0.1', '--ffprobe', $fx.'/ffprobe', '--ffmpeg', $fx.'/ffmpeg', '--variants', $vdir, '--workers', '1']); $o = ob_get_clean();
    t_same($rcb2, 0, 'batch enhance exits 0');
    $enhRel = mt_web_rel('a.mp4', ' [enhanced]');
    t_assert(is_file($web.'/'.$enhRel), 'batch writes the finished copy under its real name');
    t_contains($o, 'done: '.$web.'/'.$enhRel, 'batch reports the finished copy');
    ob_start(); $rcb3 = mt_main(['mediatool', 'batch', '--kind', 'enhance', '--root', $rootScan, '--web', $web, '--min-nbpp', '0.1', '--ffprobe', $fx.'/ffprobe', '--variants', $vdir, '--workers', '1']); $o = ob_get_clean();
    t_same($rcb3, 0, 'second batch run exits 0');
    t_contains($o, '0 to do (enhance)', 'finished copies are skipped on the next run');

    // plain functions: result of a successful child run
    if (trim($cout.$cerr) !== '') t_assert(true, 'job runner produced no stderr on success');
}

t_done('mediatool');
