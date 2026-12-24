#!/bin/sh
# Starts the Media Hub with PHP's built-in server.      ./run.sh          (port 8080)       ./run.sh 9000
#   - several workers (default 8): with ONE worker a playing video blocks every other request (pages, thumbnails, the API) - that is what makes it feel slow
#   - router.php: byte-range video streaming (seeking works, playback starts at once), blocks downloads of storage/*.db / *.json, caches scripts
#   - no sudo needed: a port above 1024 is open to everybody.  (Port 80 without sudo:  sudo setcap 'cap_net_bind_service=+ep' "$(readlink -f "$(command -v php)")" )
#   - once, if you ran it with sudo before, the files it made belong to root:   sudo chown -R "$USER":"$USER" storage
cd "$(dirname "$0")" || exit 1
PORT="${1:-${PORT:-8080}}"
export PHP_CLI_SERVER_WORKERS="${WORKERS:-8}"
# Own PHP in bin/ (the folder with the big built-in files). Downloaded once; on later starts you are ASKED before a newer 8.3 release replaces it.
PHP_URL=https://dl.static-php.dev/static-php-cli/bulk
BIN=bin
mkdir -p "$BIN"
get_php() {   # $1 = version. The old PHP stays unless the new one downloads and runs.
  rm -rf "$BIN/new"; mkdir -p "$BIN/new"
  if curl -fL -o "$BIN/new/php.tar.gz" "$PHP_URL/php-$1-cli-linux-x86_64.tar.gz" && tar -xzf "$BIN/new/php.tar.gz" -C "$BIN/new" && chmod +x "$BIN/new/php" && "$BIN/new/php" -v >/dev/null 2>&1; then
    mv -f "$BIN/new/php" "$BIN/php"
  else
    echo "PHP download failed, nothing was changed."
  fi
  rm -rf "$BIN/new"
}
ask() {   # ask "question": yes only when somebody is there and answers y
  [ -t 0 ] || return 1; printf '%s [y/N] ' "$1"; read -r answer; case "$answer" in [yY]*) return 0 ;; *) return 1 ;; esac
}
LINUX=""; [ "$(uname -s)-$(uname -m)" = "Linux-x86_64" ] && LINUX=1
php_ok() { "$1" -r 'foreach (["pdo_sqlite","zip","mbstring","gd"] as $e) if (!extension_loaded($e)) exit(1);' >/dev/null 2>&1; }

# 1. PHP: our own in bin/, else the computer's, else offer the download
have=$(./$BIN/php -r 'echo PHP_VERSION;' 2>/dev/null)
if [ -n "$have" ]; then
  PHP=./$BIN/php
  latest=$(curl -fsL --max-time 5 "$PHP_URL/?format=json" 2>/dev/null | grep -oE 'php-8\.3\.[0-9]+-cli-linux-x86_64\.tar\.gz' | cut -d- -f2 | sort -V | tail -n 1)
  if [ -n "$latest" ] && [ "$latest" != "$have" ] && [ "$(printf '%s\n%s\n' "$have" "$latest" | sort -V | tail -n 1)" = "$latest" ]; then
    ask "PHP $latest is available (you have $have). Update?" && get_php "$latest"
  fi
elif php_ok php; then PHP=php; echo "Using this computer's PHP."
elif [ -n "$LINUX" ] && ask "PHP (with sqlite, zip, mbstring, gd) was not found. Download it into bin/?"; then
  get_php 8.3.32; PHP=./$BIN/php
else echo "PHP is needed. Install it, or run this in a terminal and answer y."; exit 1
fi

# 2. ffmpeg + ffprobe
FF=bin; STAMP="$FF/ffmpeg.stamp"
FF_URL=https://github.com/BtbN/FFmpeg-Builds/releases/download/latest
FF_NAME=ffmpeg-master-latest-linux64-gpl.tar.xz
ff_ok() { "$1/ffmpeg" -version >/dev/null 2>&1 && "$1/ffprobe" -version >/dev/null 2>&1; }
ff_sum() { curl -fsL --max-time 10 "$FF_URL/checksums.sha256" 2>/dev/null | grep -F "$FF_NAME" | cut -d' ' -f1; }
get_ff() {
  echo "Downloading ffmpeg (large) ..."
  rm -rf "$FF/new"; mkdir -p "$FF/new"; sum=$(ff_sum)
  if curl -fL -o "$FF/new/ff.tar.xz" "$FF_URL/$FF_NAME" && tar -xJf "$FF/new/ff.tar.xz" -C "$FF/new" && cp "$FF"/new/*/bin/ffmpeg "$FF"/new/*/bin/ffprobe "$FF/new/" && ff_ok "$FF/new"; then
    mv -f "$FF/new/ffmpeg" "$FF/new/ffprobe" "$FF/"; printf '%s\n' "$sum" > "$STAMP"
  else echo "ffmpeg download failed, nothing was changed."
  fi
  rm -rf "$FF/new"
}
if ff_ok "$FF"; then   # our own copy: look for a newer build 30 days after the last one
  [ -f "$STAMP" ] || : > "$STAMP"
  if [ -n "$LINUX" ] && [ -t 0 ] && [ -n "$(find "$STAMP" -mtime +29)" ]; then
    new=$(ff_sum)
    if [ -n "$new" ]; then
      if [ "$new" != "$(cat "$STAMP")" ] && ask "A newer ffmpeg build is available. Update?"; then get_ff; else touch "$STAMP"; fi
    fi
  fi
elif ff_ok Video/tools/ffmpeg || { ffmpeg -version >/dev/null 2>&1 && ffprobe -version >/dev/null 2>&1; }; then :
elif [ -n "$LINUX" ] && ask "ffmpeg / ffprobe were not found. Download them into bin/?"; then get_ff
else echo "Without ffmpeg, thumbnails and conversions will not work."
fi

if [ "$(id -u)" = "0" ]; then echo "Warning: running as root. It works, but any bug in the hub could then change ANY file of this computer. Run it as your normal user (see the notes in run.sh)."; fi
IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo "Media Hub:  http://localhost:$PORT   (phone / other PCs:  http://${IP:-<this-pc-ip>}:$PORT)    stop: Ctrl+C"
# opcache: PHP keeps the compiled scripts (api.php is big) instead of reading and compiling them again for every request. No effect when the extension is missing.
exec "$PHP" -d opcache.enable_cli=1 -d opcache.memory_consumption=128 -d opcache.validate_timestamps=1 -d opcache.revalidate_freq=2 -S "0.0.0.0:$PORT" -t . router.php
