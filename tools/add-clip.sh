#!/bin/bash
# Готовит ролик для сайта: tools/add-clip.sh ~/Downloads/ролик.mp4 15 [reverse]
#   reverse — развернуть задом наперёд (предмет улетал, а нужно, чтобы прилетал)
# Снимает с ролика пометку soon в clips.js, после этого он сразу виден на сайте.
set -euo pipefail
[ $# -ge 2 ] || { echo "Использование: $0 <файл.mp4> <номер> [reverse]"; exit 1; }
in="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
cd "$(dirname "$0")/.." && mkdir -p video
out="video/$2"; line="$(grep "id: '$2'" clips.js || true)"
[ -n "$line" ] || echo "Внимание: ролика '$2' нет в clips.js, добавьте строку сами"
rev=""; [ "${3:-}" = reverse ] && rev=",reverse"
enc() { ffmpeg -v error -y -i "$in" -an -vf "scale=$1:-2$rev" -c:v libx264 -preset slow -g 12 -crf "$2" -pix_fmt yuv420p -movflags +faststart "$3"; }
enc 1920 21 "$out.mp4" & a=$!
enc 1280 25 "$out-m.mp4" & b=$!
wait $a; wait $b
# Постер: у обычных роликов первый кадр, у белых последний — там предмет уже на месте
if [[ "$line" == *"paper: true"* ]]; then ffmpeg -v error -y -sseof -0.2 -i "$out.mp4" -update 1 -vf scale=1280:-2 -q:v 4 "$out.jpg"
else ffmpeg -v error -y -i "$out.mp4" -frames:v 1 -vf scale=1280:-2 -q:v 5 "$out.jpg"; fi
# Лента из 12 миниатюр для слоя «монтаж»
frames=$(ffprobe -v error -select_streams v:0 -count_packets -show_entries stream=nb_read_packets -of default=nk=1:nw=1 "$out.mp4" | head -1)
step=$(( frames / 12 )); [ "$step" -ge 1 ] || step=1
ffmpeg -v error -y -i "$out.mp4" -vf "select='not(mod(n,$step))',scale=160:90:force_original_aspect_ratio=increase,crop=160:90,tile=12x1" -frames:v 1 -q:v 5 "$out-strip.jpg"
sed -i '' -E "/id: '$2'/s/, soon: true//" clips.js
du -h "$out".mp4 "$out"-m.mp4 "$out".jpg "$out"-strip.jpg
