#!/usr/bin/env bash
# usage: case.sh <name> <seconds> <events json>   fresh desktop profile (unless KEEP=1) and fresh main session
S="$(cd "$(dirname "$0")/.." && pwd)"; R=$S/.runs/gui; B=http://127.0.0.1:47268; C=(curl -s -u opencode:btw-test -H content-type:application/json)
[ -n "$KEEP" ] || rm -rf "$R/rune"; mkdir -p "$R/rune"
M=$("${C[@]}" $B/api/session -d "{\"location\":{\"directory\":\"$R/proj\"},\"title\":\"${TITLE:-Main session}\"}" | python3 -I -c 'import json,sys; print(json.load(sys.stdin)["data"]["id"])')
"${C[@]}" $B/api/session/$M/prompt -d "{\"text\":\"${FIRST:-hello MAIN1}\"}" >/dev/null; "${C[@]}" $B/api/experimental/session/$M/wait -d '{}' >/dev/null
echo "$3" > $S/.runs/$1.json
EXTRA="--session $M ${PLUG:---plugin-dir $S/gui}" $S/tests/gui.sh $S/.runs/$1.json $2 $S/.runs/$1.png > $S/.runs/$1.log 2>&1
echo "$1 main=$M unauthorized=$(grep -c 'status=401' $R/data/opencode/log/opencode.log)"; grep -iE 'plugin.*(error|fail)|panicked' $S/.runs/$1.log | head -5
