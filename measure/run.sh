#!/bin/sh
# usage: ./run.sh script.py [args...]
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
DATA="${TS_DATA:-/tmp/tsdata_run}"
rm -rf "$DATA" && mkdir -p "$DATA"
/tmp/tsroot/usr/bin/typesense-server --data-dir="$DATA" --api-key=xyz --api-port=8108 --api-address=127.0.0.1 >/tmp/ts_run.log 2>&1 &
TS=$!
trap 'kill $TS 2>/dev/null' EXIT
i=0; while [ $i -lt 40 ]; do sleep 0.5; curl -sf -o /dev/null http://127.0.0.1:8108/health && break; i=$((i+1)); done
S="$1"; shift
cd "${PILOT_DIR:-$HERE/pilot}" && python3 "$HERE/scripts/$S" "$@"
