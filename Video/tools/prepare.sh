#!/usr/bin/env bash
# Run from the project root:  bash Video/tools/prepare.sh
# 1) makes a thumbnail for every video   2) makes an iPhone-friendly, fast-seeking MP4 for
# anything that isn't already H.264/AAC (mkv, ts, hevc...) or isn't "faststart".
# Originals are never touched. Uses bin/ffmpeg + bin/ffprobe when they are there, otherwise your PATH.
cd "$(dirname "$0")/../.." || exit 1
FF=ffmpeg; FP=ffprobe
[ -x bin/ffmpeg ] && FF=bin/ffmpeg
[ -x bin/ffprobe ] && FP=bin/ffprobe
V=storage/videos; mkdir -p storage/thumbs storage/web
find "$V" -type f \( -iname '*.mp4' -o -iname '*.mkv' -o -iname '*.ts' -o -iname '*.265' -o -iname '*.hevc' -o -iname '*.h265' -o -iname '*.webm' -o -iname '*.mov' -o -iname '*.m4v' -o -iname '*.ogg' \) \
 -not -path '*/converted_cache/*' -print0 | while IFS= read -r -d '' f; do
  rel="${f#$V/}"; h=$(printf '%s' "$rel" | md5sum | cut -d' ' -f1)
  if [ ! -f "storage/thumbs/$h.jpg" ]; then
    d=$($FP -v error -show_entries format=duration -of csv=p=0 "$f" 2>/dev/null | cut -d. -f1); d=${d:-10}
    "$FF" -v error -y -ss $((d/10)) -i "$f" -frames:v 1 -vf scale=480:-2 "storage/thumbs/$h.jpg" </dev/null
  fi
  [ -f "storage/web/$h.mp4" ] && continue
  vc=$($FP -v error -select_streams v:0 -show_entries stream=codec_name -of csv=p=0 "$f" 2>/dev/null)
  ac=$($FP -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$f" 2>/dev/null)
  echo "→ $rel ($vc/$ac)"
  if [ "$vc" = h264 ] && { [ "$ac" = aac ] || [ -z "$ac" ]; } && [[ "${f,,}" == *.mp4 || "${f,,}" == *.m4v || "${f,,}" == *.mov ]]; then
    "$FF" -v error -y -i "$f" -c copy -movflags +faststart "storage/web/$h.mp4" </dev/null   # fast: just re-pack
  else
    "$FF" -v error -y -i "$f" -c:v libx264 -preset veryfast -crf 23 -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart "storage/web/$h.mp4" </dev/null
  fi
done
echo done
