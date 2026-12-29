This is the bin/ folder: the big files the hub uses.
  php (Linux) / php.exe + ext/ + php.ini (Windows)   the bundled PHP (downloaded by run.sh / start.bat)
  ffmpeg, ffprobe                                    video thumbnails, previews, conversions (downloaded by run.sh / start.bat when they are not already installed)
  cwebp.exe (Windows) / cwebp (Linux)                fast WebP covers, page thumbnails, avatars and data-saver copies (downloaded by run.sh / start.bat when no cwebp is installed; without it PHP GD is the fallback)
  .run-port                                          remembered launcher port for run.sh / start.bat (run with --change-port or delete it to be asked again)
Video/config.php looks for ffmpeg and ffprobe here first, then in the old Video/tools/ffmpeg/ folder, C:\ffmpeg\bin\ and your PATH.
The conversion helper is plain PHP (Video/tools/mediatool.php + mtlib.php), so no helper binaries live here.
This folder is blocked from the web (router.php and bin/.htaccess); nothing here is downloaded by visitors.
