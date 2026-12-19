#!/usr/bin/env bash
# handoff_check.sh - the handover checks itself.
#
#   bash handover/handoff_check.sh          check the working tree
#   bash handover/handoff_check.sh --quiet  only print failures
#
# Exit 0 = the package is complete. Exit 1 = at least one thing is missing or has drifted back to an older
# state, and the failing line names the file and what to do. Run it before every release; a release that
# fails this is a package someone else has to fix.
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1
ROOT=$(pwd)
QUIET=0
[ "${1:-}" = "--quiet" ] && QUIET=1

fail=0
n=0
ok()   { n=$((n+1)); [ "$QUIET" = "1" ] || printf '  ok   %s\n' "$*"; }
bad()  { fail=$((fail+1)); printf '  FAIL %s\n' "$*"; }
have() { [ -e "$1" ]; }

echo "handoff_check: $ROOT"

# ---------------------------------------------------------------- 1. the documents exist
echo "1. documents"
for f in README.md RUNBOOK.md \
         handover/ACCESS.md handover/MEMORY-ONLY.md handover/KNOWN-GAPS.md \
         handover/SCHEMA.md handover/TESTS.md handover/ASSISTANT.md handover/MANIFEST.md \
         handover/handoff_check.sh; do
  have "$f" && ok "$f" || bad "$f is missing"
done

# The entry point has to point at the runbook, or a new reader lands nowhere.
if have README.md; then
  grep -q 'RUNBOOK.md' README.md && ok "README.md points at RUNBOOK.md" || bad "README.md does not mention RUNBOOK.md"
  grep -qi 'deploy.sh' README.md && ok "README.md shows the deploy command" || bad "README.md never shows how to deploy"
fi

# Every handover file the runbook promises must be there.
for ref in $(grep -o 'handover/[A-Za-z-]*\.md' RUNBOOK.md | sort -u); do
  have "$ref" && ok "RUNBOOK references $ref (present)" || bad "RUNBOOK references $ref but it does not exist"
done

# ---------------------------------------------------------------- 2. one migration path
echo "2. one migration path"
have cloudflare/migrate.py && ok "cloudflare/migrate.py" || bad "cloudflare/migrate.py is missing"
have cloudflare/ops/deploy.sh && ok "cloudflare/ops/deploy.sh" || bad "cloudflare/ops/deploy.sh is missing"
if have cloudflare/ops/deploy-cloudflare.md; then
  grep -q 'مهجور\|OBSOLETE\|obsolete' cloudflare/ops/deploy-cloudflare.md \
    && ok "ops/deploy-cloudflare.md is marked obsolete" \
    || bad "ops/deploy-cloudflare.md is back to being a live deploy guide - it must stay an obsolete pointer"
fi
grep -rq 'wrangler d1 migrations apply' cloudflare/ops/*.md 2>/dev/null \
  && bad "an ops doc tells you to run 'wrangler d1 migrations apply' - that re-applies every file on live" \
  || ok "no ops doc tells you to run 'wrangler d1 migrations apply'"
grep -q 'REFUSED: the two migration trackers disagree' cloudflare/migrate.py \
  && ok "migrate.py refuses when the two trackers disagree" \
  || bad "migrate.py lost its tracker-drift guard (it would re-apply files on live)"
grep -q 'test-orders-local' RUNBOOK.md \
  && bad "RUNBOOK still names test-orders-local.mjs; the file is test_orders_local.mjs" \
  || ok "RUNBOOK names the test file as it is (test_orders_local.mjs)"

# ---------------------------------------------------------------- 3. one token path
echo "3. one token path"
grep -q '\.vault/cloudflare-token' cloudflare/ops/deploy.sh \
  && bad "deploy.sh still defaults to a ~/.vault path that only one machine ever had" \
  || ok "deploy.sh does not use a ~/.vault token path"
grep -q 'CLOUDFLARE_TOKEN_FILE:-$HOME/.cloudflare-token' cloudflare/ops/deploy.sh \
  && ok "deploy.sh defaults to ~/.cloudflare-token" \
  || bad "deploy.sh default token path is not ~/.cloudflare-token (documented in RUNBOOK §5)"
grep -rq '/tmp/cf\.env' handover/*.md RUNBOOK.md 2>/dev/null \
  && bad "some doc still points at /tmp/cf.env - there is one token path only" \
  || ok "no doc points at /tmp/cf.env"

# ---------------------------------------------------------------- 4. verify does not write
echo "4. read-only checks"
awk '/^  verify\)/{f=1;next} f&&/^  [a-z-]*\)/{f=0} f&&/auth\/register/{print; exit}' cloudflare/ops/deploy.sh | grep -q . \
  && bad "ops/deploy.sh verify registers a live account - a check must not write" \
  || ok "ops/deploy.sh verify does not register anyone"
grep -q 'verify)  bash ./ops/verify-live.sh' cloudflare/ops/deploy.sh \
  && ok "verify runs ops/verify-live.sh" \
  || bad "verify no longer runs ops/verify-live.sh"
grep -q 'CONFIRM_WRITE' cloudflare/ops/deploy.sh \
  && ok "the one writing check is behind CONFIRM_WRITE=1" \
  || bad "the live-writing session check lost its CONFIRM_WRITE guard"

# ---------------------------------------------------------------- 5. it runs locally
echo "5. runs locally"
have cloudflare/wrangler.dev.toml && ok "cloudflare/wrangler.dev.toml" || bad "cloudflare/wrangler.dev.toml is missing (wrangler dev cannot start without it)"
have cloudflare/src/dev-entry.js && ok "cloudflare/src/dev-entry.js" || bad "cloudflare/src/dev-entry.js is missing"
grep -q 'main = "src/dev-entry.js"' cloudflare/wrangler.dev.toml 2>/dev/null \
  && ok "the dev config enters through dev-entry.js" \
  || bad "wrangler.dev.toml does not enter through src/dev-entry.js"

# ---------------------------------------------------------------- 6. the suite is the gate
echo "6. the suite"
files=$(ls cloudflare/test_*.mjs 2>/dev/null | wc -l | tr -d ' ')
[ "$files" -ge 60 ] && ok "$files test files" || bad "only $files test files found - the suite looks truncated"
grep -q 'OFFLINE_SKIP = new Set()' cloudflare/run_tests.mjs \
  && ok "run_tests.mjs skips nothing" \
  || bad "run_tests.mjs has a skip list - a skipped test is a test nobody runs"
have .github/workflows/tests.yml && grep -q 'node run_tests.mjs' .github/workflows/tests.yml \
  && ok "CI runs the same suite" \
  || bad "CI does not run run_tests.mjs"

# ---------------------------------------------------------------- 7. the docs' numbers match the repo
echo "7. numbers"
grep -q '0001..0020' RUNBOOK.md handover/SCHEMA.md 2>/dev/null \
  && bad "a doc still says the schema is 0001..0020; there are 34 files and no 0020" \
  || ok "no doc claims a 20-file schema"
grep -q '16 ملف' RUNBOOK.md handover/TESTS.md handover/MANIFEST.md 2>/dev/null \
  && bad "a doc still says the suite is 16 files" \
  || ok "no doc claims a 16-file suite"
migs=$(ls cloudflare/migrations/*.sql 2>/dev/null | wc -l | tr -d ' ')
[ "$migs" -ge 30 ] && ok "$migs migration files" || bad "only $migs migration files - the schema looks truncated"
grep -q 'migrations/\*.sql | wc -l' RUNBOOK.md \
  && ok "RUNBOOK points at the live migration count instead of a hardcoded number" \
  || bad "RUNBOOK states a hardcoded migration count - it goes stale every time a file is added"

# ---------------------------------------------------------------- 8. no secrets, no dead references
echo "8. secrets and dead references"
if grep -rIlE '(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{30,})' \
     --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=public --exclude='*.generated.js' \
     --exclude-dir=data --exclude='*.db' . 2>/dev/null | grep -q .; then
  bad "something in the tree looks like a real key/token: $(grep -rIlE '(ghp_[A-Za-z0-9]{20,}|AIza[0-9A-Za-z_-]{30,})' --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=public --exclude='*.generated.js' --exclude-dir=data --exclude='*.db' . | head -3 | tr '\n' ' ')"
else
  ok "no token-shaped strings in the tree"
fi
for dead in cloudflare/schema.sql cloudflare/test_wallet.sh cloudflare/smoke.mjs; do
  if grep -rq "$(basename "$dead")" cloudflare/README.md cloudflare/package.json cloudflare/run_tests.mjs 2>/dev/null; then
    bad "$(basename "$dead") is referenced but does not exist"
  fi
done
grep -q 'schema.sql' cloudflare/README.md 2>/dev/null && bad "cloudflare/README.md still points at schema.sql" || ok "cloudflare/README.md points at migrations/"

# ---------------------------------------------------------------- 9. the package is a commit, not a working tree
echo "9. version control"
if git rev-parse --git-dir >/dev/null 2>&1; then
  [ -z "$(git status --porcelain | head -1)" ] && ok "working tree is clean" || bad "working tree has uncommitted changes - commit before packaging"
  tag=$(git tag -l 'release-*' --sort=-creatordate | head -1)
  [ -n "$tag" ] && ok "newest release tag: $tag" || bad "no release-* tag exists"
  [ -n "$tag" ] && [ "$(git rev-list -n1 "$tag")" = "$(git rev-parse HEAD)" ] \
    && ok "the newest release tag is this commit" \
    || echo "  note the newest release tag is not HEAD (expected while work is in progress)"
else
  echo "  skip not a git checkout"
fi

echo
if [ "$fail" -eq 0 ]; then
  echo "handoff_check: PASS ($n checks)"
  exit 0
fi
echo "handoff_check: FAIL ($fail problem(s)) - the handover is not complete"
exit 1
