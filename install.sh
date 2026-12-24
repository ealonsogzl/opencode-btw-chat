#!/usr/bin/env bash
# Copies both halves into OpenCode's config. `./install.sh --remove` takes them out again.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
config="${XDG_CONFIG_HOME:-$HOME/.config}"
gui="$config/rune-opencode.stable/plugins-override/btw"
server="$config/opencode/plugins/btw-chat"

if [ "${1:-}" = "--remove" ]; then
  rm -rf "$gui" "$server"
  echo "Desinstalado. Reinicia OpenCode para recuperar el /btw original."
  exit 0
fi

mkdir -p "$gui" "$server"
cp "$here"/gui/btw/* "$gui/"
cp "$here/server/index.ts" "$server/"
echo "Instalado. Reinicia OpenCode y acepta el aviso de «BTW (chat)»."
