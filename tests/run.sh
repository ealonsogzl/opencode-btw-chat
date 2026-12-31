#!/usr/bin/env bash
# usage: run.sh <cli binary> <tag> <server port> <model port>
set -u
S="$(cd "$(dirname "$0")/.." && pwd)"
CLI="$1"; TAG="$2"; PORT="$3"; MPORT="$4"
R="$S/.runs/$TAG"; rm -rf "$R"; mkdir -p "$R"/{rt,rune,home,config/opencode/plugins/btw-chat,data,state,cache,proj}
cp "$S/server/index.ts" "$R/config/opencode/plugins/btw-chat/index.ts"
echo "contents of notes" > "$R/proj/notes.txt"
cat > "$R/config/opencode/opencode.json" <<EOF
{
  "\$schema": "https://opencode.ai/config.json",
  "model": "fake/m1",
  "providers": {
    "fake": {
      "name": "Fake",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "http://127.0.0.1:$MPORT/v1", "apiKey": "none" },
      "models": { "m1": { "name": "M1", "limit": { "context": 200000, "output": 8000 }, "capabilities": { "tools": true } },
        "m2": { "name": "M2", "limit": { "context": 200000, "output": 8000 }, "capabilities": { "tools": true }, "variants": [{ "id": "low" }, { "id": "high" }] } }
    },
    "other": {
      "name": "Other",
      "package": "@opencode/ai/providers/openai-compatible",
      "settings": { "baseURL": "http://127.0.0.1:$MPORT/v1", "apiKey": "none" },
      "models": { "m3": { "name": "M3", "limit": { "context": 200000, "output": 8000 }, "capabilities": { "tools": true } } }
    }
  }
}
EOF
python3 "$S/tests/model.py" "$MPORT" "$R/requests.jsonl" & M=$!
env -i PATH="$PATH" HOME="$R/home" XDG_CONFIG_HOME="$R/config" XDG_DATA_HOME="$R/data" XDG_STATE_HOME="$R/state" \
  XDG_CACHE_HOME="$R/cache" OPENCODE_PASSWORD=btw-test OPENCODE_SERVER_PASSWORD=btw-test \
  "$CLI" serve --hostname 127.0.0.1 --port "$PORT" > "$R/server.log" 2>&1 & O=$!
trap 'kill $O $M 2>/dev/null; wait 2>/dev/null' EXIT
python3 "$S/tests/${DRIVE:-checks.py}" "http://127.0.0.1:$PORT" "$R"
