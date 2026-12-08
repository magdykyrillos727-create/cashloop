#!/bin/bash
# The confirm button tapped twice on a slow link: the UI guard stops the second tap, and the
# server makes it harmless even if it arrives. Exactly one order must exist afterwards.
B=${B:-https://cashloop-api.cashloop.workers.dev}
D="x-device-id: dt-$RANDOM$RANDOM"
J='content-type: application/json'
KEY="tap-$RANDOM$RANDOM"
BODY="{\"items\":[{\"merchant_id\":3,\"product_id\":3349,\"qty\":1}],\"address\":\"بني مزار\",\"payment\":\"cash\",\"idem_key\":\"$KEY\"}"
curl -sS -X POST -H "$J" -H "$D" -d "$BODY" "$B/api/orders/direct" > /tmp/dt1.json &
P1=$!
curl -sS -X POST -H "$J" -H "$D" -d "$BODY" "$B/api/orders/direct" > /tmp/dt2.json &
P2=$!
wait $P1 $P2
echo "  first:  $(head -c 160 /tmp/dt1.json)"
echo "  second: $(head -c 160 /tmp/dt2.json)"
N=$(curl -sS -H "$D" "$B/api/orders" | python3 -c "import json,sys;print(len(json.load(sys.stdin)))")
P1ID=$(python3 -c "import json;d=json.load(open('/tmp/dt1.json'));print((d.get('order') or {}).get('public_id',''))")
P2ID=$(python3 -c "import json;d=json.load(open('/tmp/dt2.json'));print((d.get('order') or {}).get('public_id',''))")
echo "  order ids: $P1ID / $P2ID"
ok(){ if [ "$2" = "$3" ]; then echo "PASS  $1 ($2)"; else echo "FAIL  $1 expected [$3] got [$2]"; fi; }
ok "exactly one order exists" "$N" "1"
ok "both taps name the same order" "$([ -n "$P1ID" ] && [ "$P1ID" = "$P2ID" ] && echo yes)" "yes"
