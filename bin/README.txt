This is the bin/ folder: the big files the hub uses.
  php (Linux) / php.exe + ext/ + php.ini (Windows)   the bundled PHP (downloaded by run.sh / start.bat)
  ffmpeg, ffprobe                                    video thumbnails, previews, conversions (downloaded by run.sh / start.bat when they are not already installed)
Video/config.php looks for ffmpeg and ffprobe here first, then in the old Video/tools/ffmpeg/ folder, C:\ffmpeg\bin\ and your PATH.
The conversion helper is plain PHP (Video/tools/mediatool.php + mtlib.php), so no helper binaries live here.
This folder is blocked from the web (router.php and bin/.htaccess); nothing here is downloaded by visitors.
