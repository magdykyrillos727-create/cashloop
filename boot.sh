#!/usr/bin/env bash
# Every restart is a deploy. This is the only deploy path: the panel pulls this branch, runs this file.
#
#  1. pull the branch's own tarball and unpack the CODE only - data/ is never touched, so the live
#     database and its orders survive every deploy;
#  2. install production dependencies;
#  3. load the real pharmacy catalogue when the shelf is still thin (the importer is idempotent, so a
#     second boot changes nothing);
#  4. start the server.
set -u
cd /home/container || exit 1
BRANCH="${DEPLOY_BRANCH:-deploy-img}"
REPO="magdykyrillos727-create/cashloop"
[ -f .env ] && set -a && . ./.env && set +a
AUTH=()
[ -n "${GHT:-}" ] && AUTH=(-H "Authorization: token $GHT")
echo "boot: branch=$BRANCH"
curl -fsSL "${AUTH[@]}" "https://api.github.com/repos/$REPO/tarball/$BRANCH" \
  | tar xz --strip-components=1 --exclude='data/*' --exclude='.git/*' || echo "boot: pull failed, starting what is on disk"
npm install --omit=dev --no-audit --no-fund || echo "boot: npm install failed, starting what is on disk"
if [ -f data/pharmacy_second_source_clean.csv ]; then
  node src/import-catalogue.js --clean data/pharmacy_second_source_clean.csv --merchant 3 --apply 2>&1 | tail -3 || echo "boot: catalogue import skipped"
fi
exec node src/server.js
