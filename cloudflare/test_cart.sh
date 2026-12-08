#!/bin/bash
# End-to-end cart + order test against the Cloudflare Worker.
B=${B:-https://cashloop-api.cashloop.workers.dev}
D="x-device-id: dev-test-$RANDOM$RANDOM"   # fresh device each run, so an old cashback cannot leak in
J='content-type: application/json'
pass=0; fail=0
ok(){ if [ "$2" = "$3" ]; then echo "PASS  $1 ($2)"; pass=$((pass+1)); else echo "FAIL  $1 expected [$3] got [$2]"; fail=$((fail+1)); fi; }

echo "== health"
curl -sS "$B/api/health"; echo

echo "== 1 add one unit of product 3349"
R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"merchant_id":3,"product_id":3349,"qty":1}' "$B/api/cart/items")
LINES=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print(len(d['items']))" 2>/dev/null)
QTY=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['items'][0]['qty'])" 2>/dev/null)
ok "one line" "$LINES" "1"
ok "qty 1" "$QTY" "1"
CART=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin)['cart_id'])" 2>/dev/null)
SUB1=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin)['subtotal_cents'])" 2>/dev/null)

echo "== 2 double tap: same add again must stay one line, qty 2"
R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"merchant_id":3,"product_id":3349,"qty":1}' "$B/api/cart/items")
LINES=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print(len(d['items']))" 2>/dev/null)
QTY=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d['items'][0]['qty'])" 2>/dev/null)
SUB2=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin)['subtotal_cents'])" 2>/dev/null)
ok "still one line" "$LINES" "1"
ok "qty 2" "$QTY" "2"
ok "subtotal doubled" "$SUB2" "$((SUB1*2))"

echo "== 3 second product, same merchant"
R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"merchant_id":3,"product_id":5684,"qty":1}' "$B/api/cart/items")
LINES=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print(len(d['items']))" 2>/dev/null)
ok "two lines" "$LINES" "2"
ITEM=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print([i['id'] for i in d['items'] if i['product_id']==5684][0])" 2>/dev/null)

echo "== 4 quantity change"
R=$(curl -sS -X PATCH -H "$J" -H "$D" -d '{"qty":3}' "$B/api/cart/items/$ITEM")
Q=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print([i['qty'] for i in d['items'] if i['product_id']==5684][0])" 2>/dev/null)
ok "qty 3" "$Q" "3"

echo "== 5 remove line"
R=$(curl -sS -X PATCH -H "$J" -H "$D" -d '{"qty":0}' "$B/api/cart/items/$ITEM")
LINES=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print(len(d['items']))" 2>/dev/null)
ok "back to one line" "$LINES" "1"

echo "== 6 wrong merchant is refused"
R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"merchant_id":1,"product_id":3349}' "$B/api/cart/items")
ERR=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin).get('error',''))" 2>/dev/null)
ok "refused" "$([ -n "$ERR" ] && echo yes)" "yes"

echo "== 7 cart survives a new request (persistence)"
R=$(curl -sS -H "$D" "$B/api/cart?merchant_id=3")
LINES=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print(len(d['items']))" 2>/dev/null)
ok "persisted" "$LINES" "1"

echo "== 8 place the order (cash)"
R=$(curl -sS -X POST -H "$J" -H "$D" -d "{\"cart_id\":\"$CART\",\"merchant_id\":3,\"payment\":\"cash\",\"address\":\"بني مزار\"}" "$B/api/orders")
OID=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print((d.get('order') or {}).get('id',''))" 2>/dev/null)
PID=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print((d.get('order') or {}).get('public_id',''))" 2>/dev/null)
CB=$(echo "$R" | python3 -c "import json,sys;d=json.load(sys.stdin);print((d.get('order') or {}).get('cashback_cents',''))" 2>/dev/null)
ok "order created" "$([ -n "$OID" ] && echo yes)" "yes"
echo "   order $PID id=$OID cashback=$CB"

echo "== 9 delivering it credits cashback exactly once"
R=$(curl -sS -X POST -H "$J" -H "$D" "$B/api/orders/$OID/deliver")
W=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin).get('credited'))" 2>/dev/null)
ok "credited" "$W" "True"
R=$(curl -sS -X POST -H "$J" -H "$D" "$B/api/orders/$OID/deliver")
W=$(echo "$R" | python3 -c "import json,sys;print(json.load(sys.stdin).get('credited'))" 2>/dev/null)
ok "second deliver does not credit again" "$W" "False"

echo "== 10 wallet balance equals the sum of entries"
BAL=$(curl -sS -H "$D" "$B/api/wallet" | python3 -c "import json,sys;print(json.load(sys.stdin).get('balance_cents'))" 2>/dev/null)
echo "   balance=$BAL expected=$CB"
ok "balance matches cashback" "$BAL" "$CB"

echo
echo "RESULT pass=$pass fail=$fail"
