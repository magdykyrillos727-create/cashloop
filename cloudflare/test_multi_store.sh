#!/bin/bash
# One basket across several stores: one order, one delivery fee, one payment, cashback per store.
B=${B:-https://cashloop-api.cashloop.workers.dev}
D="x-device-id: multi-test-$RANDOM$RANDOM"
J='content-type: application/json'
pass=0; fail=0
ok(){ if [ "$2" = "$3" ]; then echo "PASS  $1 ($2)"; pass=$((pass+1)); else echo "FAIL  $1 expected [$3] got [$2]"; fail=$((fail+1)); fi; }
get(){ python3 -c "import json,sys;d=json.load(sys.stdin);print($1)" 2>/dev/null; }

R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"merchant_id":1,"product_id":1,"qty":2}' "$B/api/cart/items")
CART=$(echo "$R" | get "d['cart_id']")
R=$(curl -sS -X POST -H "$J" -H "$D" -d '{"merchant_id":3,"product_id":3349,"qty":1}' "$B/api/cart/items")
ok "two stores in one cart" "$(echo "$R" | get "len(d['items'])")" "2"

R=$(curl -sS -X POST -H "$J" -H "$D" -d "{\"cart_id\":\"$CART\",\"payment\":\"cash\",\"address\":\"بني مزار\"}" "$B/api/orders")
echo "   response: $(echo "$R" | head -c 260)"
MC=$(echo "$R" | get "(d.get('order') or {}).get('merchant_count','')")
FEES=$(echo "$R" | get "(d.get('order') or {}).get('delivery_fee_cents','')")
SUB=$(echo "$R" | get "(d.get('order') or {}).get('subtotal_cents','')")
TOT=$(echo "$R" | get "(d.get('order') or {}).get('total_cents','')")
CB=$(echo "$R" | get "(d.get('order') or {}).get('cashback_cents','')")
MID=$(echo "$R" | get "(d.get('order') or {}).get('merchant_id','')")
OID=$(echo "$R" | get "(d.get('order') or {}).get('id','')")
ok "one order, two stores" "$MC" "2"
ok "delivery charged once" "$FEES" "2000"
ok "total is subtotal plus one fee" "$TOT" "$((SUB+2000))"
ok "cashback summed over both stores" "$([ "$CB" -gt 0 ] && echo yes)" "yes"
ok "order is not filed under one store" "$MID" "None"
ok "order id returned" "$([ -n "$OID" ] && echo yes)" "yes"

R2=$(curl -sS -X POST -H "$J" -H "$D" -d "{\"cart_id\":\"$CART\",\"payment\":\"cash\"}" "$B/api/orders")
ok "second submit of the same cart is refused" "$(echo "$R2" | get "d.get('error','')!=''")" "True"
echo
echo "RESULT pass=$pass fail=$fail"
