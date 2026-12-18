#!/usr/bin/env bash
# Put the storefront together into site/out: the app shell, its API shim, the built data, the images.
# build.py writes the catalogue shards to /tmp/site; this copies the shell around them so the Pages
# deploy has one directory to publish and nothing is left to remember by hand.
set -euo pipefail
cd "$(dirname "$0")"
OUT=out
rm -rf "$OUT"; mkdir -p "$OUT"
cp index.html static-api.js "$OUT"/
# The live test page: one extra route on the same link, so the phone can open it without the app changing.
[ -f live-test.html ] && cp live-test.html "$OUT"/
# The shell links five stylesheets; a missing one does not error, it just leaves the page unstyled.
cp ./*.css ./*.js "$OUT"/ 2>/dev/null || true
cp ./*.png ./*.webmanifest "$OUT"/ 2>/dev/null || true
[ -f style.css ] && cp style.css "$OUT"/ || true
cp -r /tmp/site/data "$OUT"/data
# The search bundle reads two files that are not built from the catalogue: the key index (word -> product ids)
# and the spelling aliases. They live in the repository under site/data and have to reach the deploy, or the
# page fetches a 404 and falls back to the older path without saying so.
cp data/*.json "$OUT"/data/ 2>/dev/null || true
# A search result reads fourteen fields from p/; the rest of the record only matters when a product page opens.
# slim_p.py splits them so the buckets a query downloads stay small, and writes the remainder to data/detail/.
python3 slim_p.py "$OUT"
# The bundle asks for /data/p2/<bucket>.json first and falls back to /data/p/. Serving both keeps that
# fallback from costing a 404 on every product load; one copy is the same bytes under two names.
cp -r "$OUT"/data/p "$OUT"/data/p2 2>/dev/null || true
# The form shards the search bundle reads: one file per form word, so a query that names a form does not
# have to walk the catalogue. They are data, not build output, and Pages serves a missing path as the app
# shell - so a shard that never reached the deploy comes back as HTML and the page reads it as nothing.
if [ -d data/forms ]; then mkdir -p "$OUT"/data/forms && cp data/forms/*.json "$OUT"/data/forms/; fi
# The photos the cards draw. A card must never point at a file the deploy does not carry.
if [ -d ../public/img ]; then cp -r ../public/img "$OUT"/img; fi
# Every photo the built catalogue actually names, from whichever tree has it. The repository's public/img
# and this project's copy had drifted apart, so a photo that lived only in the repository's copy was named
# by the data and missing from the deploy, and its card fell back to a grey placeholder. Copying what the
# data names keeps that from happening without shipping the thousands of photos nothing points at.
python3 ../scripts/copy_referenced_images.py "$OUT"
# What every card will draw, and the one thing that must stop a publish: a card naming a photo the deploy
# does not carry. The counts are printed on every build so a store losing its photos is visible, not
# discovered by a customer.
python3 ../scripts/check_images.py "$OUT" "$@"
# Nothing falls out between builds: a store losing rows, a product losing its photo, or a photo file leaving
# the repository stops the build. Adding something new must never take something old away.
python3 ../scripts/check_no_loss.py "$OUT"
# The Arabic and Latin faces the stylesheet names. Without them /fonts/* answers with the app shell as HTML and
# the page quietly falls back to a system font.
if [ -d ../public/fonts ]; then cp -r ../public/fonts "$OUT"/fonts; fi
for extra in manifest.webmanifest favicon-32.png icon-192.png icon-512.png apple-touch-icon-180.png icon-maskable-512.png; do
  [ -f "../public/$extra" ] && cp "../public/$extra" "$OUT"/ || true
done
# Every script and stylesheet link carries its own content hash. A fixed ?v= means a phone that cached
# yesterday's script keeps it: the fix is live and the customer never sees it.
python3 stamp_assets.py "$OUT"
echo "site/out: $(find "$OUT" -type f | wc -l) files, $(du -sh "$OUT" | cut -f1)"
