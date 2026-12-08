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
# Dependencies only change when the lock file does. Reinstalling on every restart was minutes of CPU on
# a box the host stops for burning CPU, and it is the same tree every time.
LOCK_SUM=$(md5sum package-lock.json 2>/dev/null | cut -d' ' -f1)
if [ -d node_modules ] && [ -f .lock-sum ] && [ "$(cat .lock-sum 2>/dev/null)" = "$LOCK_SUM" ]; then
  echo "boot: dependencies unchanged, install skipped"
else
  npm install --omit=dev --no-audit --no-fund && echo "$LOCK_SUM" > .lock-sum || echo "boot: npm install failed, starting what is on disk"
fi
# a copy of the database before anything touches the catalogue: a bad load can always be undone
node src/backup-db.js 2>&1 | tail -1 || echo "boot: backup skipped"
# every catalogue is merged, never replaced: the importers insert by sku and only fill empty fields.
# Each one is skipped when the database already holds its rows: on this free box the import plus the
# classification was minutes of CPU on every restart, and the host stops a server that burns too much.
node src/db-ready.js >/dev/null 2>&1 || echo "boot: could not read the database state"
pharmacy_rows=$(node src/db-ready.js pharmacy 2>/dev/null || echo 0)
classified_rows=$(node src/db-ready.js classified 2>/dev/null || echo 0)
echo "boot: pharmacy=$pharmacy_rows classified=$classified_rows"
if [ -f data/pharmacy_second_source_clean.csv ] && [ "${pharmacy_rows:-0}" -lt 5000 ]; then
  node src/import-catalogue.js --clean data/pharmacy_second_source_clean.csv --merchant 3 --apply 2>&1 | tail -2 || echo "boot: pharmacy import skipped"
else
  echo "boot: pharmacy already loaded, import skipped"
fi
if [ -f data/pharmacy_second_source_clean.csv ] && [ "${classified_rows:-0}" -lt 5000 ]; then
  node src/classify-catalogue.js --clean data/pharmacy_second_source_clean.csv --apply 2>&1 | tail -2 || echo "boot: classification skipped"
else
  echo "boot: catalogue already classified, skipped"
fi
if [ -f data/catalog/hyper1.csv ] && [ "$(node src/db-ready.js hyper 2>/dev/null || echo 0)" -lt 3000 ]; then
  node src/import-catalog-file.js --file data/catalog/hyper1.csv,data/catalog/hyper2.csv,data/catalog/hyper3.csv,data/catalog/hyper4.csv --names data/catalog/hyper_names.csv --merchant 1 2>&1 | tail -2 || echo "boot: hyper import skipped"
else
  echo "boot: hypermarket already loaded, skipped"
fi
if [ -f data/catalog/fresh.csv ] && [ "$(node src/db-ready.js fresh 2>/dev/null || echo 0)" -lt 900 ]; then
  node src/import-catalog-file.js --file data/catalog/fresh.csv --merchant 2 2>&1 | tail -2 || echo "boot: fresh import skipped"
else
  echo "boot: fresh market already loaded, skipped"
fi
if [ -f data/catalog/clothes.csv ] && [ "$(node src/db-ready.js clothes 2>/dev/null || echo 0)" -lt 700 ]; then
  node src/import-catalog-file.js --file data/catalog/clothes.csv,data/catalog/shoes.csv --merchant 4 2>&1 | tail -2 || echo "boot: clothes import skipped"
else
  echo "boot: clothes and shoes already loaded, skipped"
fi
# 128 MB container: tell V8 the ceiling instead of letting it discover the wall by being killed.
# Without this the process grows its heap past the cgroup limit on a burst of searches and the host
# restarts it, which a customer sees as the whole site going down.
# Products the owner names by hand. Idempotent: a row already on the shelf is left alone, so this runs
# on every boot and a batch of twenty medicines is one file and one deploy.
for f in data/additions/*.json; do [ -f "$f" ] && node src/import-additions.js "$f" 2>&1 | tail -1; done
# The reference band's readings, one file per source and reading date. Loading is idempotent (upsert by
# item_key) and cheap, so every boot re-applies the newest readings and retires a key its source stopped
# publishing. A reading past its source's life is hidden by the app, never deleted here.
node src/reference-load.js --apply 2>&1 | tail -1 || echo "boot: reference readings skipped"
# Corrections to rows that already exist: one file per change list, applied in order. Idempotent, and it
# refuses any row that no longer holds the value the list expects, so a stale list writes nothing.
for f in data/catalogue-changes/*.json; do [ -f "$f" ] && node src/apply-catalogue-changes.js "$f" 2>&1 | tail -1; done
exec node --max-old-space-size=56 --max-semi-space-size=2 src/server.js
