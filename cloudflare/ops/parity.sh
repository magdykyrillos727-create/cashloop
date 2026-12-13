#!/usr/bin/env bash
# Is what is live the same as what is on GitHub?
#
#   ops/parity.sh            check the live Worker and the live storefront against this commit
#
# Two questions, both answered from the live services, never from a note in the repo:
#   1. The Worker's /api/version carries the commit it was built from. It must be this commit, and this
#      commit must be the one on origin/main.
#   2. Every file the storefront serves must be byte-for-byte the file in the repo. The scripts and
#      stylesheets are copied to the deploy as they are, so their md5 has to match the repo's; the shell
#      is stamped with a ?v=<hash> on each asset link, so that stamp is removed from both sides first.
#
# Exit 0 only when both hold. Anything else prints which file or which commit disagreed and exits 1.
set -uo pipefail
cd "$(dirname "$0")/.."

API=https://cashloop-api.cashloop.workers.dev
SITE=https://cashloop.pages.dev
fail=0

say() { printf '%s\n' "$*"; }
bad() { printf 'PARITY: %s\n' "$*" >&2; fail=1; }

# 1. the Worker's commit against the repo's
HEAD_SHA=$(git rev-parse --short HEAD)
UP_SHA=$(git rev-parse --short origin/main 2>/dev/null || echo "no-origin/main")
[ "$HEAD_SHA" = "$UP_SHA" ] || bad "HEAD $HEAD_SHA is not origin/main $UP_SHA - push before you call this live"

# A Worker takes a few seconds to answer from the new version everywhere; ask again rather than call a
# fresh deploy a failure on its first breath.
LIVE_COMMIT=""
for _ in 1 2 3 4 5 6; do
  LIVE_COMMIT=$(curl -s --max-time 20 "$API/api/version?cb=$RANDOM$RANDOM" | python3 -c 'import sys,json
try: print((json.load(sys.stdin) or {}).get("commit") or "")
except Exception: print("")')
  [ "$LIVE_COMMIT" = "$HEAD_SHA" ] && break
  sleep 3
done
[ -n "$LIVE_COMMIT" ] || bad "the live Worker reports no commit - it was deployed before the commit was stamped in"
[ "$LIVE_COMMIT" = "$HEAD_SHA" ] || bad "the live Worker is commit '${LIVE_COMMIT:-none}', the repo is $HEAD_SHA"
say "worker commit: live ${LIVE_COMMIT:-none} / repo $HEAD_SHA"

# 2. every served file against the file in the repo
UNSTAMP='s/(["'"'"'])(\/[A-Za-z0-9_.-]+\.(js|css))\?v=[^"'"'"']*/\1\2?v=/g'
# The build stamp is filled at deploy time (the commit being published), so both sides are compared with it blank.
UNBUILD='s/data-build="[^"]*">[^<]*</data-build="B">B</g'

check_file() { # path-in-repo  url  [strip]
  local f="$1" url="$2" strip="${3:-}"
  [ -f "$f" ] || { bad "$f is missing from the repo"; return; }
  local live repo
  if [ "$strip" = "strip" ]; then
    repo=$(sed -E "$UNSTAMP" "$f" | sed -E "$UNBUILD" | md5sum | cut -d' ' -f1)
    live=$(curl -s --max-time 20 "$url" | sed -E "$UNSTAMP" | sed -E "$UNBUILD" | md5sum | cut -d' ' -f1)
  else
    repo=$(md5sum "$f" | cut -d' ' -f1)
    live=$(curl -s --max-time 20 "$url" | md5sum | cut -d' ' -f1)
  fi
  # Pages takes a few seconds to serve a file that was just published, and a file added in this deploy
  # has no older copy to fall back on: ask again before calling a fresh publish a disagreement.
  local _n=0
  while [ "$live" != "$repo" ] && [ "$_n" -lt 4 ]; do
    sleep 3; _n=$((_n + 1))
    if [ "$strip" = "strip" ]; then
      live=$(curl -s --max-time 20 "$url" | sed -E "$UNSTAMP" | sed -E "$UNBUILD" | md5sum | cut -d' ' -f1)
    else
      live=$(curl -s --max-time 20 "$url" | md5sum | cut -d' ' -f1)
    fi
  done
  if [ "$live" = "$repo" ]; then
    say "  same  $url"
  else
    bad "$url does not match $f (live $live, repo $repo)"
  fi
}

say "storefront files:"
# the shell is served at the root: /index.html answers with a 308 to / on Pages
check_file site/index.html        "$SITE/"              strip
check_file site/static-api.js    "$SITE/static-api.js"
check_file site/live-test.html   "$SITE/live-test"
check_file site/quote.js         "$SITE/quote.js"
check_file site/live.js          "$SITE/live.js"
check_file site/voice2.js        "$SITE/voice2.js"
check_file site/char.js          "$SITE/char.js"
check_file site/common.js        "$SITE/common.js"
check_file site/box.js           "$SITE/box.js"
check_file site/style.css        "$SITE/style.css"
check_file site/theme.css        "$SITE/theme.css"
check_file site/prototype.css    "$SITE/prototype.css"
check_file site/char.css         "$SITE/char.css"
check_file site/orb.css          "$SITE/orb.css"

if [ "$fail" = "0" ]; then
  say "PARITY OK: the live Worker is $HEAD_SHA and every served file matches the repo."
  exit 0
fi
say "PARITY FAILED: live and GitHub disagree (see above)."
exit 1
