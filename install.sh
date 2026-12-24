#!/usr/bin/env bash
# Installs both halves of the plugin into OpenCode's config, or removes them.
set -euo pipefail

usage() {
  cat <<USAGE
Usage: ./install.sh [--remove | --help]

  (no option)  install or update the plugin
  --remove     remove it and bring back the built-in /btw
USAGE
}

here="$(cd "$(dirname "$0")" && pwd)"
config="${XDG_CONFIG_HOME:-$HOME/.config}"
gui="$config/rune-opencode.stable/plugins-override/btw"
server="$config/opencode/plugins/btw-chat"

case "${1:-}" in
  "")
    rm -rf "$gui" "$server"
    mkdir -p "$gui" "$server"
    cp -r "$here/gui/btw/." "$gui/"
    cp "$here/server/index.ts" "$server/"
    echo "Installed. Restart OpenCode and accept the \"BTW Chat\" prompt."
    ;;
  --remove)
    rm -rf "$gui" "$server"
    echo "Removed. Restart OpenCode to get the built-in /btw back."
    ;;
  -h | --help) usage ;;
  *)
    usage >&2
    exit 2
    ;;
esac
