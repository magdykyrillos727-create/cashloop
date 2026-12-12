#!/bin/sh
# The live check after a deploy, run by hand: every line prints the number it measured, so the report writes itself.
#
#   sh ops/live_check.sh                      # against the live Worker
#   API=https://staging.example sh ops/live_check.sh
#
# What it does NOT do: it never confirms an order. The one place_order it triggers prepares an order and then
# cancels the token, so the order table stays untouched - placing a real order needs Kyrillos on the screen.
#
# The microphone itself is not covered here: /assistant/voice wants a recording. That part of the check is a
# person saying a sentence into the app, or a recorded clip posted to the route; this script proves the HTTP
# paths underneath it.
set -u
API="${API:-https://cashloop-api.cashloop.workers.dev}"
DEV="${DEV:-live-check-$(date +%s)}"
H="x-device-id: $DEV"

rows_of() { grep -i '^x-d1-rows' /tmp/lc.h | tr -d '\r' | awk '{print $2}'; }
ask() {
  curl -s -D /tmp/lc.h -o /tmp/lc.b -H "$H" -H 'content-type: application/json' \
    -X POST "$API/api/assistant" -d "{\"q\":\"$1\"}"
  python3 - "$1" "$(rows_of)" <<'PY'
import json, sys
q, rows = sys.argv[1], sys.argv[2]
try:
    d = json.load(open('/tmp/lc.b'))
except Exception:
    print(f'  {q}: NO JSON'); raise SystemExit
mode = d.get('mode')
names = [r.get('name') for r in (d.get('results') or [])][:3]
intent = d.get('intent')
print(f'  {q:<34} rows={rows:<6} mode={mode}')
print(f'      answer: {(d.get("answer") or d.get("spoken") or "")[:100]}')
if names: print(f'      names: {names}')
if intent: print(f'      INTENT {intent.get("id")} total={intent.get("total_egp")} items={len(intent.get("items") or [])}')
PY
}

echo "== 1. a page load reads nothing"
curl -s -D /tmp/lc.h -o /dev/null -H "$H" "$API/api/settings"
echo "   /api/settings rows=$(rows_of)"

echo "== 2. the loose and drug names: the answers that must not change"
for q in "فيليكس" "ميرندا" "سيلوميباتال" "فيزرت" "فيزرت 100"; do ask "$q"; done

echo "== 3. the new shelf tools"
ask "إيه اللي عندكم في المشروبات تحت 20 جنيه"
ask "إيه أرخص زيت"
ask "بنادول"
ask "بنادول 750 مجم"

echo "== 4. place_order prepares and does not place"
ask "عايز ٢ أرز و١ سكر"
TOKEN=$(python3 -c "import json;d=json.load(open('/tmp/lc.b'));print((d.get('intent') or {}).get('id') or '')")
if [ -n "$TOKEN" ]; then
  echo "   prepared: $TOKEN"
  echo "   cancelling the token (no order is placed, and none should be)"
  curl -s -o /tmp/lc.c -H "$H" -H 'content-type: application/json' \
    -X POST "$API/api/orders/intent/cancel" -d "{\"intent_id\":\"$TOKEN\"}"
  cat /tmp/lc.c; echo
else
  echo "   NO INTENT: the assistant did not prepare an order (check the sentence, or the tool did not run)"
fi

echo "== 5. the orders this device created (must be none from this run)"
curl -s -H "$H" "$API/api/orders" | python3 -c "import json,sys;d=json.load(sys.stdin);print('   orders:',len(d.get('orders') or d.get('items') or d))" 2>/dev/null || echo "   could not read the order list"

echo "== 6. what the console recorded"
echo "   (run: sh ops/console.sh, or the D1 query in ops/README)"
