#!/bin/sh
# Builds the firmware's game for this machine and checks it against the browser engine:
# same seed and key presses in, same state and same pixels out, every frame.
# Usage: host/check.sh [seeds per player, default 10]
set -eu
cd "$(dirname "$0")/.."
seeds="${1:-10}"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/src" "$work/raw"
cp ../src/game.ts ../src/pixels.ts "$work/src/"
# Node cannot import a PNG or an extensionless module; the browser bundler can.
sed -e "s|^import nightUrl from .*|const nightUrl = 'night'|" -e "s|^import yardUrl from .*|const yardUrl = 'yard'|" \
    -e "s|from './game'|from './game.ts'|" -e "s|from './pixels'|from './pixels.ts'|" ../src/render.ts > "$work/src/render.ts"
python3 -I tools/art.py ../src/assets "$work/art.h" "$work/raw" > /dev/null
cmp -s "$work/art.h" src/art.h || { echo "src/art.h is stale: run tools/art.py"; exit 1; }
mkdir -p host/build
c++ -std=c++17 -O1 -ffp-contract=off -Wall -Wextra -o host/build/sim host/sim.cpp src/game.cpp src/render.cpp src/probe.cpp
fail=0
for kind in bot sloppy chaos; do
  node host/gen.mjs "$work/src" "$kind" 1 "$seeds" > "$work/$kind.txt"
  node host/ref.mjs "$work/src" "$work/raw" < "$work/$kind.txt" > "$work/$kind.ref"
  host/build/sim < "$work/$kind.txt" > "$work/$kind.sim"
  frames="$(awk '$1 == "f" { n += $2 } END { print n }' "$work/$kind.txt")"
  lines="$(wc -l < "$work/$kind.ref" | tr -d ' ')"
  if cmp -s "$work/$kind.ref" "$work/$kind.sim"; then
    echo "$kind: $seeds seeds, $frames frames, $lines compared lines, all equal"
    awk '$1 == "S" { n++; if (substr($5, 3) + 0 > top) top = substr($5, 3) + 0
           if ($2 == "m2") brk++; if ($2 == "m3") over++; if ($3 == "p1") paused++; if ($4 == "h1") help++
           if ($13 != "br-1") jam++; if ($14 == "ru1") replay++; if ($18 != "W-") warn++; if ($19 != "L-") link++ }
         END { printf "  seen: top shift %d, break %d, game over %d, paused %d, help %d, jam %d, jam warning %d, link %d, replay used %d of %d states\n", top, brk, over, paused, help, jam, warn, link, replay, n }' "$work/$kind.ref"
  else
    echo "$kind: DIFFERENT"; diff "$work/$kind.ref" "$work/$kind.sim" | head -6 | cut -c1-300; fail=1
  fi
done
exit $fail
