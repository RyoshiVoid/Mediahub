<?php
// ffmpeg / ffprobe are looked for in this order:
//   1. bin/                  (put ffmpeg.exe + ffprobe.exe here; start.bat / run.sh download them for you)
//   2. Video/tools/ffmpeg/   (the old place, still works)
//   3. C:\ffmpeg\bin\        (the old Windows place)
//   4. your PATH
// To force a path, put the full path in the two 'override' lines below, e.g. 'D:\\tools\\ffmpeg\\bin\\ffmpeg.exe'
$override = ['ffmpeg' => '', 'ffprobe' => ''];
$find = function ($name) use ($override) {
    if ($override[$name] !== '') return $override[$name];
    $exe = DIRECTORY_SEPARATOR === '\\' ? '.exe' : '';
    $bin = dirname(__DIR__).'/bin/'.$name.$exe;   // the big binaries live in the hub's bin/ folder
    foreach ([$bin, __DIR__.'/tools/ffmpeg/'.$name.$exe, 'C:\\ffmpeg\\bin\\'.$name.'.exe'] as $p) if (is_file($p)) return $p;
    return $name;
};
return ['ffmpeg' => $find('ffmpeg'), 'ffprobe' => $find('ffprobe')];
