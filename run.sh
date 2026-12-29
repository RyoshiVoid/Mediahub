#!/bin/sh
# Starts the Media Hub with PHP's built-in server.   ./run.sh  (asks for a port)   ./run.sh 9000   ./run.sh --change-port
#   - several workers (default 8): with ONE worker a playing video blocks every other request (pages, thumbnails, the API) - that is what makes it feel slow
#   - router.php: byte-range video streaming (seeking works, playback starts at once), blocks downloads of storage/*.db / *.json, caches scripts
#   - no sudo needed: a port above 1024 is open to everybody.  (Port 80 without sudo:  sudo setcap 'cap_net_bind_service=+ep' "$(readlink -f "$(command -v php)")" )
#   - once, if you ran it with sudo before, the files it made belong to root:   sudo chown -R "$USER":"$USER" storage
cd "$(dirname "$0")" || exit 1
export PHP_CLI_SERVER_WORKERS="${WORKERS:-16}"
# Own PHP in bin/ (the folder with the big built-in files). Downloaded once; on later starts you are ASKED before a newer 8.3 release replaces it.
# Upstream's smaller "common" PHP build has no OPcache, which this launcher relies on, so the bundle stays "bulk".
PHP_URL=https://dl.static-php.dev/static-php-cli/bulk
# cwebp: official static build from the libwebp releases (fast covers, page thumbnails, avatars and data-saver copies;
# PHP GD stays enabled as the fallback). WEBP_VER is the current stable release.
WEBP_VER=1.6.0
WEBP_URL=https://storage.googleapis.com/downloads.webmproject.org/releases/webp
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
php_ok() { "$1" -r 'foreach (["pdo_sqlite","mbstring"] as $e) if (!extension_loaded($e)) exit(1);' >/dev/null 2>&1; }
php_missing_optional() { "$1" -r '$m=[]; foreach (["gd","zip"] as $e) if (!extension_loaded($e)) $m[]=$e; echo implode(", ", $m);' 2>/dev/null; }

# 0. Port: argument or PORT=... wins; otherwise use the saved choice or ask.
# Remembered choice lives in bin/.run-port (git-ignored, and bin/ is blocked from the web).
CONF="$BIN/.run-port"
ENV_PORT="${PORT:-}"
CLI_PORT=""; FORCE_PORT_PROMPT=0
case "${1:-}" in
  --change-port|--reset-port) FORCE_PORT_PROMPT=1 ;;
  ?*) CLI_PORT=$1 ;;
esac
SAVED_PORT=""; ASK_EVERY=1
if [ -f "$CONF" ]; then
  while IFS='=' read -r key val; do
    val=$(printf '%s' "$val" | tr -d '\r')
    case "$key" in
      port) SAVED_PORT=$val ;;
      ask) ASK_EVERY=$val ;;
    esac
  done < "$CONF"
fi
port_number() {   # print a valid port 1..65535 without leading zeros; fail otherwise
  case "$1" in ''|*[!0-9]*) return 1 ;; esac
  p=$(printf '%s' "$1" | sed 's/^0*//')
  [ -n "$p" ] && [ "$p" -ge 1 ] && [ "$p" -le 65535 ] || return 1
  printf '%s\n' "$p"
}
SAVED_VALID=0
if DEFAULT_PORT=$(port_number "$SAVED_PORT" 2>/dev/null); then SAVED_VALID=1; else DEFAULT_PORT=8080; fi
save_port_choice() {   # $1 = port, $2 = 1 ask every run / 0 ask only this time
  mkdir -p "$BIN"
  tmp="$BIN/.run-port.$$"
  if printf 'port=%s\nask=%s\n' "$1" "$2" > "$tmp" && mv -f "$tmp" "$CONF"; then
    return 0
  fi
  rm -f "$tmp"
  echo "Could not save $CONF; the port question will be asked again next time."
}
port_in_use() {   # $1 = port; true when a TCP listener already has it
  if command -v ss >/dev/null 2>&1; then
    ss -ltn 2>/dev/null | awk 'NR > 1 { sub(/.*[:.]/, "", $4); print $4 }' | grep -qx "$1"
  elif command -v netstat >/dev/null 2>&1; then
    netstat -ltn 2>/dev/null | awk 'NR > 2 { sub(/.*[:.]/, "", $4); print $4 }' | grep -qx "$1"
  else
    return 1   # no listener tool: let PHP report a busy port
  fi
}
suggest_port() {   # $1 = busy port; print the next free port (up to 200 ahead), else fail
  p=$1; n=0
  while [ "$n" -lt 200 ] && [ "$p" -lt 65535 ]; do
    p=$((p + 1)); n=$((n + 1))
    if ! port_in_use "$p"; then printf '%s\n' "$p"; return 0; fi
  done
  return 1
}
ask_port() {   # $1 = default; sets PORT to a valid, free port
  def=$1
  while :; do
    printf 'Port to host Media Hub on [%s]: ' "$def"
    if ! read -r chosen; then echo; exit 1; fi
    chosen=${chosen:-$def}
    if ! p=$(port_number "$chosen"); then
      echo "Enter a port number from 1 to 65535."
      continue
    fi
    if port_in_use "$p"; then
      echo "Port $p is already in use."
      def=$(suggest_port "$p") || def=8080
      continue
    fi
    PORT=$p
    return 0
  done
}
ask_port_mode() {   # $PORT is chosen; remember or ask again next time
  while :; do
    printf 'Ask for the port every run, or only this time (remember %s)? [e]very run / [o]nly this time: ' "$PORT"
    if ! read -r mode; then echo; exit 1; fi
    case "$mode" in
      [eE]*) save_port_choice "$PORT" 1; echo "Will ask for the port next run (default $PORT)."; return 0 ;;
      [oO]*|'') save_port_choice "$PORT" 0; echo "Using port $PORT on future runs without asking."; return 0 ;;
      *) echo "Answer e (ask every run) or o (only this time)." ;;
    esac
  done
}
use_explicit_port() {   # $1 = argument or PORT=...; offer another if busy and interactive
  raw=$1
  if ! p=$(port_number "$raw"); then
    echo "Invalid port '$raw'. Use a number from 1 to 65535." >&2
    exit 1
  fi
  PORT=$p
  if port_in_use "$PORT"; then
    echo "Port $PORT is already in use."
    if [ -t 0 ]; then
      def=$(suggest_port "$PORT") || def=8080
      ask_port "$def"
    else
      echo "Choose another port with ./run.sh <port> or ./run.sh --change-port." >&2
      exit 1
    fi
  fi
}
if [ "$FORCE_PORT_PROMPT" = 1 ]; then
  if [ ! -t 0 ]; then echo "--change-port needs an interactive terminal." >&2; exit 1; fi
  def=$DEFAULT_PORT
  if port_in_use "$def"; then
    echo "Port $def is already in use."
    def=$(suggest_port "$def") || def=8080
  fi
  ask_port "$def"
  ask_port_mode
elif [ -n "$CLI_PORT" ]; then
  use_explicit_port "$CLI_PORT"
elif [ -n "$ENV_PORT" ]; then
  use_explicit_port "$ENV_PORT"
elif [ -t 0 ]; then
  if [ "$ASK_EVERY" = "0" ] && [ "$SAVED_VALID" = 1 ] && ! port_in_use "$DEFAULT_PORT"; then
    PORT=$DEFAULT_PORT
  else
    def=$DEFAULT_PORT
    if port_in_use "$def"; then
      if [ "$ASK_EVERY" = "0" ] && [ "$SAVED_VALID" = 1 ]; then
        echo "Saved port $def is already in use."
      else
        echo "Port $def is already in use."
      fi
      def=$(suggest_port "$def") || def=8080
    fi
    ask_port "$def"
    ask_port_mode
  fi
else
  PORT=$DEFAULT_PORT
  if port_in_use "$PORT"; then
    echo "Port $PORT is already in use. Run ./run.sh --change-port or pass another port." >&2
    exit 1
  fi
fi
if ! PORT=$(port_number "$PORT"); then
  echo "Invalid port '$PORT'. Use a number from 1 to 65535." >&2
  exit 1
fi

# 1. PHP: our own in bin/, else the computer's, else offer the download
have=$(./$BIN/php -r 'echo PHP_VERSION;' 2>/dev/null)
if [ -n "$have" ]; then
  PHP=./$BIN/php
  latest=$(curl -fsL --max-time 5 "$PHP_URL/?format=json" 2>/dev/null | grep -oE 'php-8\.3\.[0-9]+-cli-linux-x86_64\.tar\.gz' | cut -d- -f2 | sort -V | tail -n 1)
  if [ -n "$latest" ] && [ "$latest" != "$have" ] && [ "$(printf '%s\n%s\n' "$have" "$latest" | sort -V | tail -n 1)" = "$latest" ]; then
    ask "PHP $latest is available (you have $have). Update?" && get_php "$latest"
  fi
elif php_ok php; then
  PHP=php; echo "Using this computer's PHP."
  missing=$(php_missing_optional php)
  [ -z "$missing" ] || echo "Note: PHP is missing $missing; manga thumbnails/avatars or CBZ/ZIP archives will be limited."
elif [ -n "$LINUX" ] && ask "A PHP with SQLite and mbstring support was not found. Download it into bin/?"; then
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

# 3. cwebp (WebP tools): use an existing copy (bin/, PATH or MEDIAHUB_CWEBP), else offer the official download
cwebp_ok() { "$1" -version >/dev/null 2>&1; }
CWEBP_PLATFORM=""
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64|Linux-amd64) CWEBP_PLATFORM=linux-x86-64 ;;
  Linux-aarch64|Linux-arm64) CWEBP_PLATFORM=linux-aarch64 ;;
esac
get_cwebp() {   # static build from Google's libwebp release; old bin/cwebp stays unless the new one runs
  echo "Downloading cwebp ..."
  rm -rf "$BIN/new"; mkdir -p "$BIN/new"
  arc="libwebp-$WEBP_VER-$CWEBP_PLATFORM.tar.gz"
  if curl -fL -o "$BIN/new/$arc" "$WEBP_URL/$arc" && tar -xzf "$BIN/new/$arc" -C "$BIN/new" && cp "$BIN"/new/libwebp-*/bin/cwebp "$BIN/new/cwebp" && chmod +x "$BIN/new/cwebp" && cwebp_ok "$BIN/new/cwebp"; then
    mv -f "$BIN/new/cwebp" "$BIN/cwebp"
  else
    echo "cwebp download failed, nothing was changed."
  fi
  rm -rf "$BIN/new"
}
if [ -n "${MEDIAHUB_CWEBP+x}" ]; then
  :   # set by the user: a path chooses the binary, 0 or an invalid path turns cwebp off
elif [ -x "$BIN/cwebp" ] && cwebp_ok "$BIN/cwebp"; then
  :
elif command -v cwebp >/dev/null 2>&1 && cwebp_ok cwebp; then
  echo "Using this computer's cwebp."
else
  if [ -n "$CWEBP_PLATFORM" ] && ask "cwebp was not found. Download it into bin/?"; then
    get_cwebp
  else
    echo "Without cwebp, PHP GD is used as fallback for covers, thumbnails and avatars."
  fi
fi

if [ "$(id -u)" = "0" ]; then echo "Warning: running as root. It works, but any bug in the hub could then change ANY file of this computer. Run it as your normal user (see the notes in run.sh)."; fi
IP=$(hostname -I 2>/dev/null | awk '{print $1}')
echo "Media Hub:  http://localhost:$PORT   (phone / other PCs:  http://${IP:-<this-pc-ip>}:$PORT)    stop: Ctrl+C"
# opcache: PHP keeps the compiled scripts (api.php is big) instead of reading and compiling them again for every request. No effect when the extension is missing.
exec "$PHP" -d opcache.enable_cli=1 -d opcache.memory_consumption=128 -d opcache.validate_timestamps=1 -d opcache.revalidate_freq=2 -S "0.0.0.0:$PORT" -t . router.php
