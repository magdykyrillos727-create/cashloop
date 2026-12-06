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
if [ "${SKIP_PULL:-0}" != "1" ]; then
  curl -fsSL "${AUTH[@]}" "https://api.github.com/repos/$REPO/tarball/$BRANCH" \
    | tar xz --strip-components=1 --exclude='data/cashloop.db*' --exclude='.git/*' || echo "boot: pull failed, starting what is on disk"
fi
npm install --omit=dev --no-audit --no-fund || echo "boot: npm install failed, starting what is on disk"
# a copy of the database before anything touches the catalogue: a bad load can always be undone
node src/backup-db.js 2>&1 | tail -1 || echo "boot: backup skipped"
# every catalogue is merged, never replaced: the importers insert by sku and only fill empty fields
if [ -f data/pharmacy_second_source_clean.csv ]; then
  node src/import-catalogue.js --clean data/pharmacy_second_source_clean.csv --merchant 3 --apply 2>&1 | tail -2 || echo "boot: pharmacy import skipped"
fi
if [ -f data/pharmacy_second_source_clean.csv ]; then
  node src/classify-catalogue.js --clean data/pharmacy_second_source_clean.csv --apply 2>&1 | tail -2 || echo "boot: classification skipped"
fi
if [ -f data/catalog/hyper1.csv ]; then
  node src/import-catalog-file.js --file data/catalog/hyper1.csv,data/catalog/hyper2.csv,data/catalog/hyper3.csv,data/catalog/hyper4.csv --names data/catalog/hyper_names.csv --merchant 1 2>&1 | tail -2 || echo "boot: hyper import skipped"
  node src/import-catalog-file.js --file data/catalog/fresh.csv --merchant 2 2>&1 | tail -2 || echo "boot: fresh import skipped"
  node src/import-catalog-file.js --file data/catalog/clothes.csv,data/catalog/shoes.csv --merchant 4 2>&1 | tail -2 || echo "boot: clothes import skipped"
fi
exec node src/server.js
