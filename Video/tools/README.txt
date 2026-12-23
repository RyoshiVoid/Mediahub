Video/tools  -  making copies of videos
========================================

bin/mediatool-windows-amd64.exe   Windows (XAMPP)           bin/mediatool-linux-amd64     Linux / NAS
bin/mediatool-darwin-arm64        Mac (Apple chip)           bin/mediatool-darwin-amd64    Mac (Intel)
(all of them live in the bin/ folder at the hub root, together with the bundled php, ffmpeg and ffprobe)

It is a small program (written in Go, source in mediatool/) that does the converting with ffmpeg. The web pages only ask it to do things and show its progress.
Nothing to install: it needs ffmpeg and ffprobe, which Video/config.php already points to. If antivirus complains about an unknown .exe, allow it (or build it
yourself: install Go, then in Video/tools/mediatool run  go build -o ../../../bin/mediatool-windows-amd64.exe  with GOOS=windows).  bin/SHA256SUMS.txt has the checksums.

From the player (one video):   player settings > Quality  (4K 2K 1080p 720p 480p, "Make an enhanced copy")
                               a video that cannot play on your device asks to be converted when you open it
From the command line (all):   php Video\tools\convert.php      copies that play everywhere  -> storage/web/<same name>.mp4
                               php Video\tools\enhance.php      fix for videos stored with too few bits -> storage/web/<same name> [enhanced].mp4
                               add  --dry-run  to only see the list,  --limit 5  to do a few,  --level high  --strength strong  --hw auto
Where things go:   storage/web/            converted and enhanced copies (same folders and names as your videos)
                   next to the original    resized copies (4K, 720p ...), named after what they became ("Show 1080p" -> "Show 720p"); the library does not list them twice
                   storage/lite/           the small "light" copies for slow connections
Delete them:       Settings > Video & Manga > Conversion  (one button for each kind)
Direct use:        mediatool probe <file> | mediatool scan --root <videos> | mediatool batch ... | mediatool hw   (see the top of mediatool/main.go)
The job files and progress files are plain JSON in storage/jobs (format described at the top of Video/lib/jobs.php), so any other program can use them.

Graphics card (Settings > Video & Manga > Conversion > "Use the graphics card")
   AMD / Intel on Linux:  choose "AMD / Intel on Linux (VAAPI)" (or Automatic). It needs the Mesa VA-API driver (Arch / CachyOS: mesa, plus libva-utils to test with "vainfo")
   and the user that runs the web server (php-fpm / apache / nginx: "http" on Arch) must be allowed to open /dev/dri/renderD128:   sudo usermod -aG render,video http   then restart the web server.
   Check it from a terminal as that user:  sudo -u http bin/mediatool-linux-amd64 hw      (prints vaapi when it works, "none" otherwise)
   If several graphics cards exist, force one with the environment variable MEDIATOOL_VAAPI_DEVICE=/dev/dri/renderD129.
   While a job runs, the progress message tells why the CPU was used when the card failed.
