#!/bin/sh
cd /downloads/cfw/cloudflare || exit 1
cp src/assistant.js /tmp/audit_new.js
python3 -m http.server 8765 --directory site/out >/tmp/http.log 2>&1 &
SRV=$!
sleep 1
echo "=== AFTER (branch) ==="
for q in "5 مجم" "7.5 مجم" "50 مجم" "30" "شمس"; do node ./tmp_audit.mjs "$q"; done
git show main:cloudflare/src/assistant.js > src/assistant.js
echo "=== BEFORE (main) ==="
for q in "5 مجم" "7.5 مجم" "50 مجم" "30" "شمس"; do node ./tmp_audit.mjs "$q"; done
cp /tmp/audit_new.js src/assistant.js
kill $SRV 2>/dev/null
echo "(restored)"
