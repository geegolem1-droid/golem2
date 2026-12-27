#!/bin/sh
# Runs the whole app on a virtual screen: test/e2e/run.sh [words from the names of the steps]
# Needs xvfb, openbox, xcompmgr, xdotool and imagemagick.
cd "$(dirname "$0")/../.." || exit 1
OUT=${ANANSI_OUT:-/tmp/anansi-e2e}; mkdir -p "$OUT"
export ANANSI_OUT="$OUT" ANANSI_ONLY="$1"
rm -f "$OUT/results.json"
DATA=$(mktemp -d /tmp/anansi-data-XXXXXX)
xvfb-run -a -s "-screen 0 ${SIZE:-1366x768x24} -ac" sh -c "openbox >/dev/null 2>&1 & xcompmgr >/dev/null 2>&1 & sleep 0.7; ${WALL:-true}; exec node_modules/electron/dist/electron test/e2e/boot.js --no-sandbox --disable-gpu-sandbox --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --user-data-dir=$DATA --lang=en-US" 2>&1 | grep -v "dbus\|safeStorage\|NODE_OPTION\|NameHasOwner"
rm -rf "$DATA"
grep -q '"ok": false' "$OUT/results.json" && exit 1; exit 0
