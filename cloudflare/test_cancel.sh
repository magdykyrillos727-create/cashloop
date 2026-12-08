#!/bin/bash
# Cancel before delivery: the order stops, and a wallet-paid order gets its money back once.
B=${B:-https://cashloop-api.cashloop.workers.dev}
D="x-device-id: c-test-$RANDOM$RANDOM"
J='content-type: application/json'
pass=0; fail=0
ok(){ if [ "$2" = "$3" ]; then echo "PASS  $1 ($2)"; pass=$((pass+1)); else echo "FAIL  $1 expected [$3] got [$2]"; fail=$((fail+1)); fi; }
get(){ python3 -c "import json,sys;d=json.load(sys.stdin);print($1)" 2>/dev/null; }

echo "== cash order, then cancel"
R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"items":[{"merchant_id":3,"product_id":3349,"qty":1}],"address":"بني مزار","payment":"cash","idem_key":"c1"}' "$B/api/orders/direct")
PID=$(echo "$R" | get "(d.get('order') or {}).get('public_id','')")
echo "   order $PID"
R=$(curl -sS -X POST -H "$J" -H "$D" "$B/api/orders/$PID/cancel")
ok "cancelled" "$(echo "$R" | get "(d.get('order') or {}).get('status','')")" "cancelled"
R=$(curl -sS -X POST -H "$J" -H "$D" "$B/api/orders/$PID/cancel")
ok "second cancel is harmless" "$(echo "$R" | get "d.get('already')")" "True"

echo "== wallet order, then cancel refunds exactly once"
# Needs a balance on this fresh device, so this part is skipped unless one is seeded first:
#   wrangler d1 execute cashloop --remote --command "INSERT INTO wallet_entries
#     (user_id,type,amount_cents,idem_key,note) VALUES ('guest:<device>','ADJUST',100000,'topup','test top-up')"
BALW=$(curl -sS -H "$D" "$B/api/wallet" | get "d['balance_cents']")
if [ "${BALW:-0}" -lt 25000 ]; then echo "SKIP  wallet cancel (no balance on this device)"; echo; echo "RESULT pass=$pass fail=$fail"; exit 0; fi
R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"items":[{"merchant_id":3,"product_id":3349,"qty":1}],"address":"بني مزار","payment":"wallet","idem_key":"w2"}' "$B/api/orders/direct")
PID2=$(echo "$R" | get "(d.get('order') or {}).get('public_id','')")
echo "   wallet order $PID2  (this needs a balance; see the top-up in the test notes)"
BAL0=$(curl -sS -H "$D" "$B/api/wallet" | get "d['balance_cents']")
R=$(curl -sS -X POST -H "$J" -H "$D" "$B/api/orders/$PID2/cancel")
echo "   cancel: $(echo "$R" | head -c 160)"
BAL1=$(curl -sS -H "$D" "$B/api/wallet" | get "d['balance_cents']")
echo "   balance before=$BAL0 after=$BAL1"
ok "balance came back after the cancel" "$([ -n "$BAL0" ] && [ "$BAL1" -gt "$BAL0" ] && echo yes)" "yes"
R=$(curl -sS -X POST -H "$J" -H "$D" "$B/api/orders/$PID2/cancel")
BAL2=$(curl -sS -H "$D" "$B/api/wallet" | get "d['balance_cents']")
ok "a second cancel does not refund twice" "$BAL2" "$BAL1"
echo
echo "RESULT pass=$pass fail=$fail"
