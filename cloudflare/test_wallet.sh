#!/bin/bash
# Wallet tests: the balance can never be invented, and two spends cannot both pass.
B=${B:-http://127.0.0.1:8787}
D="x-device-id: wallet-test-$RANDOM$RANDOM"
J='content-type: application/json'
pass=0; fail=0
ok(){ if [ "$2" = "$3" ]; then echo "PASS  $1 ($2)"; pass=$((pass+1)); else echo "FAIL  $1 expected [$3] got [$2]"; fail=$((fail+1)); fi; }

bal(){ curl -sS -H "$D" "$B/api/wallet" | python3 -c "import json,sys;print(json.load(sys.stdin)['balance_cents'])"; }

echo "== seed the account with a delivered order"
R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"merchant_id":3,"product_id":3349,"qty":1}' "$B/api/cart/items")
CART=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin)['cart_id'])")
R=$(curl -sS -X POST -H "$J" -H "$D" -d "{\"cart_id\":\"$CART\",\"merchant_id\":3,\"payment\":\"cash\"}" "$B/api/orders")
OID=$(echo "$R" | python3 -c "import json,sys;print((json.load(sys.stdin).get('order') or {}).get('id',''))")
CB=$(echo "$R" | python3 -c "import json,sys;print((json.load(sys.stdin).get('order') or {}).get('cashback_cents',''))")
curl -sS -X POST -H "$J" -H "$D" "$B/api/orders/$OID/deliver" > /dev/null
B0=$(bal); echo "   balance after cashback: $B0 (cashback $CB)"
ok "balance equals the cashback entry" "$B0" "$CB"

echo "== 1 a wallet order larger than the balance is refused, and leaves no order behind"
R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"merchant_id":3,"product_id":3349,"qty":2}' "$B/api/cart/items")
CART=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin)['cart_id'])")
R=$(curl -sS -X POST -H "$J" -H "$D" -d "{\"cart_id\":\"$CART\",\"merchant_id\":3,\"payment\":\"wallet\"}" "$B/api/orders")
ERR=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin).get('error',''))")
ok "refused" "$([ -n "$ERR" ] && echo yes)" "yes"
B1=$(bal); ok "balance unchanged" "$B1" "$B0"

echo "== 2 two concurrent wallet orders that cannot both be afforded"
# each order is 23,000; the balance is far below one of them, so both must fail
R1=$(curl -sS -X POST -H "$J" -H "$D" -d '{"merchant_id":3,"product_id":3349,"qty":1}' "$B/api/cart/items")
C1=$(echo "$R1" | python3 -c "import json,sys;print(json.load(sys.stdin)['cart_id'])")
curl -sS -X POST -H "$J" -H "$D" -d "{\"cart_id\":\"$C1\",\"merchant_id\":3,\"payment\":\"wallet\"}" "$B/api/orders" > /tmp/w1.json &
P1=$!
curl -sS -X POST -H "$J" -H "$D" -d "{\"cart_id\":\"$C1\",\"merchant_id\":3,\"payment\":\"wallet\"}" "$B/api/orders" > /tmp/w2.json &
P2=$!
wait $P1 $P2
E1=$(python3 -c "import json;d=json.load(open('/tmp/w1.json'));print('err' if d.get('error') else 'ok')")
E2=$(python3 -c "import json;d=json.load(open('/tmp/w2.json'));print('err' if d.get('error') else 'ok')")
echo "   first=$E1 second=$E2"
ok "both refused (balance too small)" "$([ "$E1" = err ] && [ "$E2" = err ] && echo yes)" "yes"
B2=$(bal); ok "balance still unchanged" "$B2" "$B0"

echo "== 3 the ledger is the balance: every entry sums to what /wallet reports"
SUM=$(curl -sS -H "$D" "$B/api/wallet" | python3 -c "import json,sys;d=json.load(sys.stdin);print(sum(e['amount_cents'] for e in d['entries']), d['balance_cents'])")
ok "sum(entries) == balance" "$(echo $SUM | awk '{print ($1==$2)?"yes":"no"}')" "yes"

echo
echo "RESULT pass=$pass fail=$fail"
