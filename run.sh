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
if [ "$(uname -s)-$(uname -m)" = "Linux-x86_64" ]; then
  have=$(./$BIN/php -r 'echo PHP_VERSION;' 2>/dev/null)
  latest=$(curl -fsL --max-time 5 "$PHP_URL/?format=json" 2>/dev/null | grep -oE 'php-8\.3\.[0-9]+-cli-linux-x86_64\.tar\.gz' | cut -d- -f2 | sort -V | tail -n 1)
  if [ -z "$have" ]; then
    echo "Downloading PHP ..."; get_php "${latest:-8.3.32}"
  elif [ -n "$latest" ] && [ "$latest" != "$have" ] && [ "$(printf '%s\n%s\n' "$have" "$latest" | sort -V | tail -n 1)" = "$latest" ] && [ -t 0 ]; then
    printf 'PHP %s is available (you have %s). Update? [y/N] ' "$latest" "$have"
    read -r answer
    case "$answer" in [yY]*) get_php "$latest" ;; esac
  fi
fi
# Own ffmpeg + ffprobe, in bin/ (the folder Video/config.php looks in first). Downloaded once.
FF=bin
ff_ok() { "$1/ffmpeg" -version >/dev/null 2>&1 && "$1/ffprobe" -version >/dev/null 2>&1; }
if [ "$(uname -s)-$(uname -m)" = "Linux-x86_64" ] && ! ff_ok "$FF" && ! ff_ok Video/tools/ffmpeg; then
  echo "Downloading ffmpeg (large, only once) ..."
  rm -rf "$FF/new"; mkdir -p "$FF/new"
  if curl -fL -o "$FF/new/ff.tar.xz" https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-linux64-gpl.tar.xz && tar -xJf "$FF/new/ff.tar.xz" -C "$FF/new" && cp "$FF"/new/*/bin/ffmpeg "$FF"/new/*/bin/ffprobe "$FF/new/" && chmod +x "$FF/new/ffmpeg" "$FF/new/ffprobe" && ff_ok "$FF/new"; then
    mv -f "$FF/new/ffmpeg" "$FF/new/ffprobe" "$FF/"
  else
    echo "Could not set up ffmpeg here, the system's ffmpeg will be used if there is one."
    rm -f "$FF/ffmpeg" "$FF/ffprobe"   # a copy that does not run would still be picked first
  fi
  rm -rf "$FF/new"
fi
if ./$BIN/php -v >/dev/null 2>&1; then PHP=./$BIN/php; elif ./php/php -v >/dev/null 2>&1; then PHP=./php/php; else PHP=php; echo "Using the system's PHP."; fi
if [ "$(id -u)" = "0" ]; then echo "Warning: running as root. It works, but any bug in the hub could then change ANY file of this computer. Run it as your normal user (see the notes in run.sh)."; fi
IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo "Media Hub:  http://localhost:$PORT   (phone / other PCs:  http://${IP:-<this-pc-ip>}:$PORT)    stop: Ctrl+C"
# opcache: PHP keeps the compiled scripts (api.php is big) instead of reading and compiling them again for every request. No effect when the extension is missing.
exec "$PHP" -d opcache.enable_cli=1 -d opcache.memory_consumption=128 -d opcache.validate_timestamps=1 -d opcache.revalidate_freq=2 -S "0.0.0.0:$PORT" -t . router.php
