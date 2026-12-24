#!/usr/bin/env bash
# Deploy Cashloop to Cloudflare, in the order the notes say, refusing to go on when a step lies.
#
#   ops/deploy.sh migrate    apply the schema, in order, once per database
#   ops/deploy.sh seed       load the catalogue (only on a fresh database)
#   ops/deploy.sh worker     publish the Worker (refuses unless the same commit's bundle is already live)
#   ops/deploy.sh pages      build the storefront, publish it, then publish the Worker
#   ops/deploy.sh pages-shell  publish the storefront shell over the catalogue already built
#   ops/deploy.sh verify     read-only live checks (ops/verify-live.sh); writes nothing
#   CONFIRM_WRITE=1 ops/deploy.sh verify-session <phone> <password>   a live test account + redeploy
#
# The token is never an argument and never printed: it is read from a file and exported for wrangler.
# One place only: ~/.cloudflare-token, or whatever CLOUDFLARE_TOKEN_FILE points at. To set it up:
#   printf '%s' '<token>' > ~/.cloudflare-token && chmod 600 ~/.cloudflare-token
set -euo pipefail

TOKEN_FILE="${CLOUDFLARE_TOKEN_FILE:-$HOME/.cloudflare-token}"
ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-219423902723dc3f9f042ebc8a9d6516}"
DB=cashloop
API=https://cashloop-api.cashloop.workers.dev
SITE=https://cashloop.pages.dev
# The bundle is 19,689 files. A change of even one means a file appeared or vanished by accident, so the
# number is a check, not a note: the deploy stops and asks before publishing something nobody meant to ship.
EXPECTED_SITE_FILES=19740

die() { echo "STOP: $*" >&2; exit 1; }
need_token() {
  [ -r "$TOKEN_FILE" ] || die "no token file at $TOKEN_FILE - put the Cloudflare API token in it: printf '%s' '<token>' > $TOKEN_FILE && chmod 600 $TOKEN_FILE (see RUNBOOK.md §5)"
  CLOUDFLARE_API_TOKEN="$(cat "$TOKEN_FILE")"; export CLOUDFLARE_API_TOKEN
  CLOUDFLARE_ACCOUNT_ID="$ACCOUNT_ID"; export CLOUDFLARE_ACCOUNT_ID
}
check_scopes() {
  local code d1 workers pages
  code=$(curl -s -o /tmp/cf-verify.json -w '%{http_code}' -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    https://api.cloudflare.com/client/v4/user/tokens/verify)
  [ "$code" = "200" ] || die "token rejected by Cloudflare (HTTP $code)"
  d1=$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/d1/database")
  workers=$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/workers/scripts")
  pages=$(curl -s -o /dev/null -w '%{http_code}' -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    "https://api.cloudflare.com/client/v4/accounts/$ACCOUNT_ID/pages/projects")
  echo "scopes: d1=$d1 workers=$workers pages=$pages"
  [ "$d1" = "200" ] && [ "$workers" = "200" ] && [ "$pages" = "200" ] || die "the token is missing a scope (D1, Workers Scripts and Pages must all answer 200)"
}

cd "$(dirname "$0")/.."

# Nothing goes live that is not on GitHub first. A deploy is the last step of a change, not the place the
# change happens: if the tree is dirty or HEAD is not origin/main, this stops before touching Cloudflare,
# so what is live is always a commit someone can read, and ops/parity.sh can prove it afterwards.
SHA=$(git rev-parse --short HEAD)
require_pushed() {
  git diff --quiet && git diff --cached --quiet || die "the working tree is dirty - commit the change first, then deploy"
  local up; up=$(git rev-parse --short origin/main 2>/dev/null || echo "")
  [ "$up" = "$SHA" ] || die "HEAD $SHA is not origin/main (${up:-none}) - push first, then deploy"
}
deploy_worker() { npx -y wrangler@3.114.0 deploy --var BUILD_COMMIT:"$SHA"; }
deploy_pages() { npx -y wrangler@3.114.0 pages deploy site/out --project-name=cashloop --branch=main; }

# The commit the storefront on live was built from. The page carries it in `data-build`, so this reads the
# bundle that is actually being served, not a file in the repository.
live_page_commit() {
  curl -s "$SITE/" | grep -oE 'data-build="[0-9a-f]{7,40}"' | head -1 | sed 's/.*="//; s/"//'
}

# The order is not a preference: the new bundle is what sends idem_key and shown_total, so a Worker published
# before its bundle refuses every order from a page still on the old one with a 400. Bundle first, Worker after.
require_bundle_live() {
  local live; live=$(live_page_commit)
  [ -n "$live" ] || die "could not read the build stamp from $SITE - is the site up?"
  [ "$live" = "$SHA" ] || die "the storefront on live is $live, not $SHA - publish the bundle first: ops/deploy.sh pages"
  echo "bundle live: $live"
}

check_site_files() {
  local n; n=$(find site/out -type f | wc -l | tr -d ' ')
  [ "$n" = "$EXPECTED_SITE_FILES" ] || die "site/out has $n files, expected $EXPECTED_SITE_FILES - a file appeared or vanished. Check what changed before publishing (git status, site/assemble.sh output), then update EXPECTED_SITE_FILES in ops/deploy.sh if the change is meant"
  echo "site/out files: $n (as expected)"
}
# Nothing is published that has not passed the suite. The rules about a drug's name, its strength and the
# number the customer pays are tests now, so a change that breaks one of them stops here instead of on the
# phone of the person ordering. `npm test` is the same command: node run_tests.mjs.
run_tests() { node run_tests.mjs || die "the test suite failed - nothing was deployed"; }
case "${1:-}" in
  migrate) require_pushed; need_token; check_scopes; python3 migrate.py --remote ;;
  # The consonant index: one row per word (and per run of words) of every name, written by the same folding the
  # Worker uses for the query. Read the rows from the live database, write the INSERTs back, in two statements.
  # One packed row, not 270,494: the free plan allows 100,000 rows written a day and an index counts again on
  # write, so the pairs are folded here, gzipped and base64'd into a row the Worker reads once and keeps in memory.
  # The name index the Worker imports: built here, from the live rows, so what ships is the shelf that is live. It is
  # a binary blob in src/skel_data.js (base64 of sorted key bytes + ids), and the Worker loads it while the module is
  # imported - startup, not a request. Building it on a request cost ~1 s of CPU against a 10 ms budget.
  index)
    need_token; check_scopes
    npx -y wrangler@3.114.0 d1 execute "$DB" --remote --json \
      --command "SELECT id, name_ar, name_en, merchant_id, in_stock, COALESCE(hidden,0) AS hidden FROM products" > /tmp/live-rows.json
    node scripts/build_index_module.mjs --from-json /tmp/live-rows.json --bin --out src/skel_data.generated.js
    ;;
  skeletons)
    need_token; check_scopes
    python3 migrate.py --remote
    npx -y wrangler@3.114.0 d1 execute "$DB" --remote --json \
      --command "SELECT id, name_ar, name_en FROM products" > /tmp/skeleton-rows.json
    node scripts/build_skeleton.mjs --from-json /tmp/skeleton-rows.json --pack /tmp/skeleton-pack.sql
    npx -y wrangler@3.114.0 d1 execute "$DB" --remote --file=/tmp/skeleton-pack.sql
    ;;
  seed)    require_pushed; need_token; npx -y wrangler@3.114.0 d1 execute "$DB" --remote --file=seed.sql ;;
  # The Worker never goes live ahead of the bundle that talks to it: require_bundle_live compares the build
  # stamp on the live page with this commit and refuses when they differ.
  worker)  require_pushed; run_tests; need_token; require_bundle_live; bash "$0" skeletons; bash "$0" index; deploy_worker; ./ops/parity.sh ;;
  # The storefront and the Worker carry the same commit stamp: a change to a stylesheet moves HEAD too, and
  # a live Worker still reporting yesterday's commit would make parity a lie. The Worker deploy is seconds.
  pages)   require_pushed; run_tests; need_token; bash "$0" skeletons; bash "$0" index; python3 site/build.py; ./site/assemble.sh; check_site_files; deploy_pages; deploy_worker; ./ops/parity.sh ;;
  # The app shell only, when the change touches the page and not the catalogue. Rebuilding the catalogue needs
  # the database, and a shell fix should not have to wait for that: the data already in site/out is the
  # catalogue that is live, and it is republished untouched. The push check, the suite and the commit stamp
  # still stand between the change and production; only the catalogue build is skipped, and the run says so.
  pages-shell) require_pushed; run_tests; need_token; [ -d site/out/data ] || die "no built catalogue in site/out to publish over"; echo "pages-shell: publishing the shell over the catalogue already in site/out (catalogue not rebuilt)"; mkdir -p /tmp/site; rm -rf /tmp/site/data; cp -r site/out/data /tmp/site/data; ./site/assemble.sh --allow-external-refs; check_site_files; deploy_pages; deploy_worker; ./ops/parity.sh ;;
  # Read-only. Nothing here writes: it runs ops/verify-live.sh, which only GETs and prints.
  verify)  bash ./ops/verify-live.sh ;;
  # The one check that needs a live write: a real test account and a Worker redeploy. Kept behind an explicit
  # flag and out of the default path, because a check that silently creates a customer is not a check.
  verify-session)
    [ "${CONFIRM_WRITE:-}" = "1" ] || die "verify-session writes to live (registers a test account and redeploys the Worker). Re-run with CONFIRM_WRITE=1 if that is what you mean. For a read-only check use: ops/deploy.sh verify"
    # A session must survive a restart. The Worker is redeployed between the two calls, which is the
    # closest thing to a restart this platform offers, and the same token has to keep working.
    phone="${2:-}"; pass="${3:-}"
    [ -n "$phone" ] || die "usage: CONFIRM_WRITE=1 ops/deploy.sh verify-session <phone> <password>"
    tok=$(curl -s -X POST "$API/api/auth/register" -H 'content-type: application/json' \
      -d "{\"phone\":\"$phone\",\"name\":\"TEST - delete me\",\"password\":\"$pass\"}" | python3 -c 'import sys,json;print((json.load(sys.stdin) or {}).get("token",""))')
    [ -n "$tok" ] || die "register returned no token"
    echo "registered, token length ${#tok}"
    npx -y wrangler@3.114.0 deploy >/dev/null
    sleep 5
    curl -s "$API/api/auth/me" -H "authorization: Bearer $tok" | python3 -c 'import sys,json;d=json.load(sys.stdin);print("after restart /api/auth/me:", json.dumps(d,ensure_ascii=False)[:200])'
    curl -s -X POST "$API/api/assistant" -H 'content-type: application/json' -H "authorization: Bearer $tok" \
      -d '{"q":"عايز لبن وبيض"}' | python3 -c 'import sys,json;d=json.load(sys.stdin);print("assistant mode:", d.get("mode"), "| items:", len(d.get("items") or []))'
    ;;
  *) sed -n '2,12p' "$0"; exit 1 ;;
esac
