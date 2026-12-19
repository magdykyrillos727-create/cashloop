#!/usr/bin/env bash
# Prove what is live, without writing anything.
#
#   ops/verify-live.sh              the read-only checks (no model call)
#   ops/verify-live.sh --assistant  also ask the assistant one question (costs a Gemini call, still no write)
#
# Nothing here places an order, delivers one, cancels one, creates an account or touches a cart. The one
# write the whole project ever needs on live is a migration, and that is a separate, explicit step
# (`ops/deploy.sh migrate` or the procedure in RUNBOOK.md §6) - never a side effect of checking.
set -uo pipefail
# حارس الحصة قبل أي قراءة على الحي: ١٩ ديسمبر الحصة اليومية لـD1 اتعدّت، والحي رد 503 لكل مسار بيقرا من
# القاعدة. الحارس بيقرا العدّاد من Analytics (مش من D1) وبيمنع الفحص لو قربنا من الحد.
if [ -f "$(dirname "$0")/d1_quota.mjs" ]; then
  node "$(dirname "$0")/d1_quota.mjs" || { echo "VERIFY STOPPED - D1 quota guard"; exit 1; }
fi
API=https://cashloop-api.cashloop.workers.dev
SITE=https://cashloop.pages.dev
DEV=verify-readonly-001
fail=0
ok()   { printf '  ok   %s\n' "$*"; }
bad()  { printf '  FAIL %s\n' "$*"; fail=1; }

echo "1. the build that is live"
fingerprint=$(curl -s "$SITE/data/BUILD.json" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("generated",""))' 2>/dev/null)
[ -n "$fingerprint" ] && ok "BUILD.json fingerprint $fingerprint" || bad "BUILD.json did not answer"
stamp=$(curl -s "$SITE/" | grep -oE 'data-build="[0-9a-f]{7,40}"' | head -1 | sed 's/.*="//; s/"//')
[ -n "$stamp" ] && ok "the page was built from $stamp" || bad "the page carries no build stamp"
commit=$(curl -s "$API/api/version" | python3 -c 'import sys,json;print(json.load(sys.stdin).get("commit",""))' 2>/dev/null)
[ -n "$commit" ] && ok "the Worker reports commit $commit" || bad "/api/version did not answer"
here=$(git rev-parse --short HEAD)
if [ "$commit" = "$here" ]; then
  ok "the Worker is this checkout ($here)"
else
  # A docs-only commit ahead of live is not a deployment gap: nothing that runs has changed. Anything else is.
  code_ahead=$(git diff --name-only "$commit"..HEAD 2>/dev/null | grep -v '\.md$' | head -5 | tr '\n' ' ')
  if [ -z "$code_ahead" ]; then
    ok "the Worker is $commit; this checkout ($here) is ahead by docs only"
  else
    bad "the Worker is $commit but this checkout has code it does not: $code_ahead"
  fi
fi

echo "2. the page"
code=$(curl -s -o /dev/null -w '%{http_code}' "$SITE/")
[ "$code" = "200" ] && ok "home 200" || bad "home answered $code"

echo "3. the rules that only hold if the deployment is right"
code=$(curl -s -o /tmp/vl-direct.json -w '%{http_code}' -X POST "$API/api/orders/direct" \
  -H 'content-type: application/json' -H "x-device-id: $DEV" \
  -d '{"items":[{"merchant_id":1,"product_id":101,"qty":1}],"address":"شارع الجمهورية 5"}')
[ "$code" = "400" ] && ok "/orders/direct without idem_key and shown_total answers 400" || bad "/orders/direct answered $code (expected 400)"
code=$(curl -s -o /dev/null -w '%{http_code}' -H "x-device-id: $DEV" "$API/api/img/p/999999999.webp")
[ "$code" = "404" ] && ok "a product photo that does not exist answers 404" || bad "/api/img/p answered $code (expected 404; 503 means a table is missing)"

echo "4. the priced invoice"
code=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API/api/quote" -H 'content-type: application/json' \
  -H "x-device-id: $DEV" -d '{"items":[{"merchant_id":1,"product_id":101,"qty":1}],"address":"شارع الجمهورية 5"}')
[ "$code" = "200" ] && ok "/api/quote 200" || bad "/api/quote answered $code"

echo "5. the migrations"
if command -v npx >/dev/null 2>&1; then
  # wrangler prints the answer on stdout and its progress on stderr; the success line wears a ✅. Both are read,
  # and a run that failed for another reason says so instead of being reported as a pending migration.
  out=$(npx -y wrangler@3.114.0 d1 migrations list cashloop --remote 2>&1 || true)
  if printf '%s' "$out" | grep -q 'No migrations to apply'; then
    ok "no migrations pending on the live database"
  elif printf '%s' "$out" | grep -qiE 'not authenticated|CLOUDFLARE_API_TOKEN|10000|Authentication error'; then
    echo "  (skipped: this check needs CLOUDFLARE_API_TOKEN - the rest of the run does not)"
  else
    bad "the live database still has migrations pending - see RUNBOOK.md §6"
  fi
else
  echo "  (skipped: npx is not here)"
fi

# 5. The link is serving THIS checkout, not an older deployment, and the sizes it serves are the shelf's.
#    «خلص» means in the published build and checked on the link - the commit the page carries is that check.
want=$(git -C "$(dirname "$0")/.." rev-parse --short HEAD 2>/dev/null || echo "")
got=$(curl -s "$SITE/" | grep -o 'data-build="[^"]*"' | head -1 | sed 's/.*="//;s/"//')
if [ -n "$want" ] && [ "$want" = "$got" ]; then ok "the link serves this checkout ($got)"
else bad "the link serves '${got:-nothing}' but this checkout is '${want:-unknown}' - deploy it, or check which project owns $SITE"; fi
# A meal's sizes are the case that was published empty for weeks: the shard the product page reads must carry them.
sizes=$(curl -s "$SITE/data/p/$((11790 % 24)).json" | python3 -c 'import sys,json;d=json.load(sys.stdin);print(len((d.get("11790") or {}).get("variants") or []))' 2>/dev/null)
[ "${sizes:-0}" -ge 2 ] && ok "the published shard carries both sizes of 11790 ($sizes)" || bad "the published shard carries ${sizes:-0} sizes of 11790 - the build dropped them (scripts/check_variants.py)"

# 6. The page's own code has to run: a helper used by two renderers must be defined where both can see it.
#    88323d90 shipped wordForUnits inside prodRow while the product page called it from outside - a ReferenceError
#    that emptied every product page with sizes, and no test noticed because nothing ran the page.
page=$(curl -s "$SITE/")
def=$(printf '%s' "$page" | grep -n 'const wordForUnits=' | head -1 | cut -d: -f1)
use=$(printf '%s' "$page" | grep -n 'wordForUnits(units' | head -1 | cut -d: -f1)
if [ -n "$def" ] && [ -n "$use" ] && [ "$def" -lt "$use" ]; then ok "the page defines wordForUnits before the renderer that uses it"
else bad "wordForUnits is not defined ahead of its use in the shipped page - product pages will be blank (see 88323d90)"; fi

if [ "${1:-}" = "--assistant" ]; then
  echo "6. the assistant"
  answer=$(curl -s -X POST "$API/api/assistant" -H 'content-type: application/json' -H "x-device-id: $DEV" \
    -d '{"text":"بنادول بكام؟"}' | python3 -c 'import sys,json;d=json.load(sys.stdin);print(d.get("answer","")[:80])' 2>/dev/null)
  [ -n "$answer" ] && ok "the assistant answered: $answer" || bad "the assistant did not answer"
fi

echo
if [ "$fail" = "0" ]; then echo "VERIFY OK - live matches this checkout"; else echo "VERIFY FAILED - see the lines above"; fi
exit "$fail"
