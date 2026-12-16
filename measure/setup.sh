#!/bin/sh
# prepares the environment: data files where the scripts expect them + typesense 30.2
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p /tmp/cl/pilot
cp -n "$HERE"/data/* /tmp/cl/pilot/ 2>/dev/null || true
if [ ! -x /tmp/tsroot/usr/bin/typesense-server ]; then
  echo "downloading typesense-server 30.2 ..."
  curl -sL -o /tmp/ts.tar.gz https://dl.typesense.org/releases/30.2/typesense-server-30.2-amd64.deb
  mkdir -p /tmp/tsroot && dpkg-deb -x /tmp/ts.tar.gz /tmp/tsroot 2>/dev/null || (cd /tmp && ar x /tmp/ts.tar.gz && tar xf data.tar.* -C /tmp/tsroot)
fi
echo "ready: /tmp/cl/pilot has $(ls /tmp/cl/pilot | wc -l) files"
