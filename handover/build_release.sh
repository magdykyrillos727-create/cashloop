#!/usr/bin/env bash
# build_release.sh - build the archive that gets handed over, and refuse if it is not what is live.
#
#   bash handover/build_release.sh                 build dist/cashloop-<sha>.tar.gz from HEAD
#   bash handover/build_release.sh --publish       ...and create the tag + GitHub Release
#   bash handover/build_release.sh --tag release-2026-12-20
#   bash handover/build_release.sh --source-only   package the source tree, no built catalogue (the normal case)
#
# It refuses, in this order, when:
#   1. the working tree is dirty, or HEAD is not origin/main          (the archive must be a commit anyone can read)
#   2. handover/handoff_check.sh fails                                (the package is incomplete)
#   3. cloudflare/site/out/data/BUILD.json is missing                 (nothing was built - build first)
#   4. that BUILD.json's fingerprint is not the one live serves       (the archive would ship a different catalogue)
#
# The fingerprint is the whole point: the live storefront publishes /data/BUILD.json with the fingerprint of the
# catalogue it was built from. If your build does not carry that fingerprint, you are packaging a catalogue that
# is not the one customers see - the exact failure that made an older handover archive stale.
set -euo pipefail

cd "$(dirname "$0")/.." || exit 1
ROOT=$(pwd)
SITE_URL="${SITE_URL:-https://cashloop.pages.dev}"
TAG=""
PUBLISH=0
SOURCE_ONLY=0
while [ $# -gt 0 ]; do
  case "$1" in
    --publish) PUBLISH=1 ;;
    --source-only) SOURCE_ONLY=1 ;;
    --tag) shift; TAG="${1:-}" ;;
    *) echo "usage: bash handover/build_release.sh [--publish] [--tag release-YYYY-MM-DD]" >&2; exit 2 ;;
  esac
  shift
done

die() { echo "STOP: $*" >&2; exit 1; }

echo "1. the archive is a pushed commit"
git rev-parse --git-dir >/dev/null 2>&1 || die "not a git checkout"
[ -z "$(git status --porcelain)" ] || die "the working tree is dirty - commit first, then package"
SHA=$(git rev-parse --short HEAD)
git fetch -q origin || die "could not reach origin"
[ "$(git rev-parse --short origin/main)" = "$SHA" ] || die "HEAD $SHA is not origin/main - push first, then package"
echo "   HEAD = $SHA"

echo "2. the package is complete"
bash handover/handoff_check.sh --quiet || die "handoff_check failed - fix the package before packaging it"

echo "3/4. the catalogue, if one is packaged"
BUILD=cloudflare/site/out/data/BUILD.json
live=$(curl -s -m 20 "$SITE_URL/data/BUILD.json" | python3 -c 'import json,sys;print((json.load(sys.stdin) or {}).get("generated",""))' 2>/dev/null || true)
[ -n "$live" ] || die "could not read $SITE_URL/data/BUILD.json - is the site up?"
if [ -f "$BUILD" ]; then
  mine=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("generated",""))' "$BUILD")
  [ -n "$mine" ] || die "$BUILD has no fingerprint"
  [ "$mine" = "$live" ] || die "the build here is $mine and live is $live - rebuild from the live catalogue (export_catalogue.py -> build.py -> assemble.sh) before packaging"
  echo "   catalogue fingerprint $mine matches live"
else
  [ "$SOURCE_ONLY" = "1" ] || die "no $BUILD - either build the storefront first (python3 site/build.py && ./site/assemble.sh) so the package can be checked against live, or say --source-only to ship the source tree with no built catalogue"
  echo "   source-only package: no built catalogue inside. live serves $live (recorded in the release notes)"
  mine="$live"
fi

echo "5. the archive"
mkdir -p dist
OUT="dist/cashloop-$SHA.tar.gz"
git archive --format=tar.gz --prefix="cashloop-$SHA/" -o "$OUT" HEAD
echo "   $OUT ($(du -h "$OUT" | cut -f1))"

if [ "$PUBLISH" = "0" ]; then
  cat <<EOF

built. to publish:
  bash handover/build_release.sh --publish --tag release-$(date +%F)

needs a GitHub token with Contents: write (and nothing else) in \$GITHUB_TOKEN_FILE or ~/.github-token.
EOF
  exit 0
fi

echo "6. tag and release"
[ -n "$TAG" ] || TAG="release-$(date +%F)"
TOKEN_FILE="${GITHUB_TOKEN_FILE:-$HOME/.github-token}"
[ -r "$TOKEN_FILE" ] || die "no GitHub token at $TOKEN_FILE - a fine-grained token with Contents: write on this repo (see handover/ACCESS.md §2.1)"
TOKEN=$(cat "$TOKEN_FILE")
API="https://api.github.com/repos/magdykyrillos727-create/cashloop"

git tag -a "$TAG" -m "تسليم $SHA" "$SHA" 2>/dev/null || true
git push origin "$TAG"

if [ "$SOURCE_ONLY" = "1" ]; then
  BODY="الكود: $SHA · فحص الحزمة: PASS · بصمة الكتالوج اللي على الحي وقت التسليم: $mine · الحزمة مصدر بس: الكتالوج بيتبني من D1 الحية وقت النشر"
else
  BODY="الكود: $SHA · فحص الحزمة: PASS · بصمة الكتالوج: $mine (مطابقة للحي)"
fi
code=$(curl -s -o /tmp/release.json -w '%{http_code}' -X POST "$API/releases" \
  -H "Authorization: token $TOKEN" -H 'content-type: application/json' \
  -d "$(python3 -c 'import json,sys;print(json.dumps({"tag_name":sys.argv[1],"name":"Cashloop — تسليم "+sys.argv[1],"draft":False,"body":sys.argv[2]}))' "$TAG" "$BODY")")
[ "$code" = "201" ] || die "release creation failed (HTTP $code): $(head -c 300 /tmp/release.json)"
upload=$(python3 -c 'import json;print(json.load(open("/tmp/release.json")).get("upload_url",""))')
echo "   release $TAG created"

# The source zip GitHub makes is not the archive: it has no dist/ and no build stamp. Attach the real one.
upload_url="${upload%\{*}"
code=$(curl -s -o /tmp/asset.json -w '%{http_code}' -X POST "$upload_url?name=$(basename "$OUT")" \
  -H "Authorization: token $TOKEN" -H 'content-type: application/gzip' --data-binary "@$OUT")
[ "$code" = "201" ] || echo "   note the archive was not attached (HTTP $code) - upload it by hand from dist/"
echo "   done: $TAG"
