Video/tools  -  making copies of videos
========================================

mediatool.php   the conversion helper: a PHP command line program (source in mtlib.php) that does the
                converting with ffmpeg. The web pages only ask it to do things and show its progress.
                Nothing to build or install and no per-system binaries: it runs with the same PHP as the hub
                (bin/php, downloaded by run.sh / start.bat) and needs ffmpeg and ffprobe, which Video/config.php
                already points to.

From the player (one video):   player settings > Quality  (4K 2K 1080p 720p 480p, "Make an enhanced copy")
                               a video that cannot play on your device asks to be converted when you open it
From the command line (all):   php Video\tools\convert.php      copies that play everywhere  -> storage/web/<same name>.mp4
                               php Video\tools\enhance.php      fix for videos stored with too few bits -> storage/web/<same name> [enhanced].mp4
                               add  --dry-run  to only see the list,  --limit 5  to do a few,  --level high  --strength strong  --hw auto
Where things go:   storage/web/            converted and enhanced copies (same folders and names as your videos)
                   next to the original    resized copies (4K, 720p ...), named after what they became ("Show 1080p" -> "Show 720p"); the library does not list them twice
                   storage/lite/           the small "light" copies for slow connections
Delete them:       Settings > Video & Manga > Conversion  (one button for each kind)
Direct use:        php Video/tools/mediatool.php probe <file>
                   php Video/tools/mediatool.php scan --root <videos> [--json]
                   php Video/tools/mediatool.php batch --kind enhance|convert --root <videos> --web <storage/web> ...
                   php Video/tools/mediatool.php hw
                   php Video/tools/mediatool.php plan <job.json>    show the ffmpeg command and size estimate, do nothing
                   php Video/tools/mediatool.php run <job.json>     do one job (what the web pages start)
                   (see the top of Video/tools/mtlib.php)
The job files and progress files are plain JSON in storage/jobs (format described at the top of Video/lib/jobs.php), so any other program can use them.

The web pages start the helper in the background with the command line PHP program. Normally the bundled bin/php
or the running PHP CLI is found by itself. If the hub runs under Apache / php-fpm and a conversion never starts,
set the full path of a PHP CLI (8.0 or newer, with json and pcre) in Video/config.php ('php_cli') or in the
environment variable MEDIAHUB_PHP.

Graphics card (Settings > Video & Manga > Conversion > "Use the graphics card")
   AMD / Intel on Linux:  choose "AMD / Intel on Linux (VAAPI)" (or Automatic). It needs the Mesa VA-API driver (Arch / CachyOS: mesa, plus libva-utils to test with "vainfo")
   and the user that runs the web server (php-fpm / apache / nginx: "http" on Arch) must be allowed to open /dev/dri/renderD128:   sudo usermod -aG render,video http   then restart the web server.
   Check it from a terminal as that user:  sudo -u http php Video/tools/mediatool.php hw      (prints vaapi when it works, "none" otherwise)
   If several graphics cards exist, force one with the environment variable MEDIATOOL_VAAPI_DEVICE=/dev/dri/renderD129.
   While a job runs, the progress message tells why the CPU was used when the card failed.
