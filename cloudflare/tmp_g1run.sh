set -u
cd /downloads/cfw/cloudflare
mkdir -p /tmp/save && cp src/assistant.js src/siteindex.js /tmp/save/
python3 -m http.server 8765 --directory site/out >/tmp/srv.log 2>&1 &
SRV=$!
sleep 1
run_side () {
  side="$1"
  for q in "5 مجم" "7.5 مجم" "50 مجم" "شارنوزام 30" "شارنوزام ٣٠" "شمس"; do
    SITE_ORIGIN=http://127.0.0.1:8765 node tmp_audit.mjs "$q" 2>/dev/null | sed "s/^/$side INDEX /"
  done
  SITE_ORIGIN= node tmp_audit.mjs "7.5 مجم" 2>/dev/null | sed "s/^/$side NOIDX /"
}
git checkout -- src/assistant.js src/siteindex.js
echo "== BEFORE (main)"
run_side BEFORE
cp /tmp/save/assistant.js /tmp/save/siteindex.js src/
echo "== AFTER (feat/catalog-audit)"
run_side AFTER
kill $SRV 2>/dev/null
wait $SRV 2>/dev/null
