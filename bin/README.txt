This is the bin/ folder: the big files the hub ships with.
  php (Linux) / php.exe + ext/ + php.ini (Windows)   the bundled PHP (downloaded by run.sh / start.bat)
  ffmpeg, ffprobe                                    video thumbnails, previews, conversions (downloaded by run.sh / start.bat)
  mediatool-*                                        the conversion helper (see Video/tools/README.txt)
Video/config.php looks for ffmpeg and ffprobe here first, then in the old Video/tools/ffmpeg/ folder, C:\ffmpeg\bin\ and your PATH.
This folder is blocked from the web (router.php and bin/.htaccess); nothing here is downloaded by visitors.
