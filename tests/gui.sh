#!/usr/bin/env bash
# usage: gui.sh <script.json> <seconds> <out.png>   real desktop, offscreen, against the isolated server
S="$(cd "$(dirname "$0")/.." && pwd)"; R=$S/.runs/gui
env -i PATH="$PATH" HOME="$R/home" XDG_CONFIG_HOME="$R/config" XDG_DATA_HOME="$R/data" XDG_STATE_HOME="$R/state" XDG_CACHE_HOME="$R/cache" \
  XDG_RUNTIME_DIR="$R/rt" RUNE_DIRS_ROOT="$R/rune" OPENCODE_SERVER_PASSWORD=btw-test OPENCODE_RUNE_OTEL=0 OPENCODE_RUNE_HOLD_UPDATER_DORMANT=1 \
  timeout 90 /usr/bin/opencode --server "http://127.0.0.1:47268" --live --realtime --harness-writes \
  --directory "$R/proj" --language ${UI_LANG:-en} --theme dark --size 1280x820 --scale 1 $EXTRA \
  $TREE --script "$1" --at "$2" --snap "$3"
