#!/usr/bin/env bash
# Put the storefront together into site/out: the app shell, its API shim, the built data, the images.
# build.py writes the catalogue shards to /tmp/site; this copies the shell around them so the Pages
# deploy has one directory to publish and nothing is left to remember by hand.
set -euo pipefail
cd "$(dirname "$0")"
# The bundle this build ships has to be the one that was measured. It used to be whatever sat in
# site/static-api.js, and that file was four versions behind the work: the deploy shipped v224 and
# every fix since was invisible. This stops the build instead of shipping the wrong file.
python3 ../scripts/check_bundle.py || { echo "الباندل مش مطابق للمقاس — البناء وقف"; exit 1; }
# A global a search writes and never clears answers the next question with the last one's state.
python3 ../scripts/check_state.py --strict || { echo "فيه متغير بيسرّب بين الاستعلامات — البناء وقف"; exit 1; }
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
# الأحجام: كل مقاس في الكتالوج لازم يكون في الملفات اللي التطبيق بيقراها. الفيتشر كان موجود في D1 من ١٤
# ديسمبر و`variants` كان متشال هنا في slim_p، فاللينك فضل بيوري مقاس واحد لكل وجبة ومحدش عرف. البوابة دي
# بتوقف البناء بدل ما الفقد يعدي تاني.
python3 ../scripts/check_variants.py "${CATALOGUE_JSON:-/tmp/catalogue.json}" "$OUT" || {
  echo "الأحجام مش مطابقة للكتالوج — البناء وقف"; exit 1; }
# صورة واحدة على منتجين مختلفين: 15541 و15542 و15543 كان ليهم نفس الصورة، فالعميل شاف شريط أقراص تحت اسم
# «٧ أكياس» وافتكر إن الاسم غلط. الفحص بيقارن بخط أساس محفوظ، وأي صورة مشتركة جديدة بتوقف البناء.
python3 ../scripts/check_photo_unique.py || {
  echo "صورة واحدة بقت على أكتر من منتج — البناء وقف"; exit 1; }
# The collected photo for a product, applied to the rows before anything is projected from them: r.json and the
# per-shard files both read these rows, so the picture is the same everywhere.
python3 ../scripts/apply_image_map.py "$OUT"
# The words the build cut and the words the page cuts have to be the same cut, and the manifest has to name it.
# Runs here because it reads the built shards, not the source.
python3 ../scripts/check_tokenizer.py "$OUT" || { echo "التوكنزر في المانيفست مش مطابق — البناء وقف"; exit 1; }
# The bundle asks for /data/p2/<bucket>.json first and falls back to /data/p/. Serving both keeps that
# fallback from costing a 404 on every product load; one copy is the same bytes under two names.
cp -r "$OUT"/data/p "$OUT"/data/p2 2>/dev/null || true
# The form shards the search bundle reads: one file per form word, so a query that names a form does not
# have to walk the catalogue. They are data, not build output, and Pages serves a missing path as the app
# shell - so a shard that never reached the deploy comes back as HTML and the page reads it as nothing.
if [ -d data/forms ]; then mkdir -p "$OUT"/data/forms && cp data/forms/*.json "$OUT"/data/forms/; fi
# The photos the cards draw. A card must never point at a file the deploy does not carry.
if [ -d ../public/img ]; then cp -r ../public/img "$OUT"/img; fi
# The character still the home page draws is a WebP now (360x450, 39 KB against the 378 KB PNG it replaces) and
# index.html names it. The PNG stays in the repository as the source; it does not need to travel in the deploy.
rm -f "$OUT"/img/char/cl-silver.png "$OUT"/img/char/cl-cut.png
# The word index is one 1.78 MB file today, and a first search downloads all of it before it can answer. The same
# words split by their first letter let the page fetch the two or three letters a question needs. pk_v.json stays
# in place: the bundle still loads it until it reads the shards.
python3 ../scripts/split_pk.py "$OUT"
# Three files that turn many small requests into one each: the ranking projection in one file, the seven boot lists
# in one, and the letter index merged across merchants. A Worker may make 50 subrequests and the assistant's first
# search came to 51 - one over the limit - so the count is what this is for, not the bytes.
python3 ../scripts/merge_boot.py "$OUT"
# The spelling list, split by first letter the way the key index is: /data/promo/<hex>.json, one or two shards per
# question instead of the 9 MB table. It is built here, not shipped as a table, and it reads the built r.json and
# pk_v.json so a shard only carries spellings the key index does not already know. A missing table stops the build:
# the bundle would fetch a 404 and fall back in silence, which is a feature that looks shipped and is not.
# الشرائح اللي وكيل البحث سلّمها (v328) بتتنسخ زي ما هي: المولّد بتاعه محتاج مجلد بيانات مش موجود في الريبو،
# والشرائح نفسها محفوظة في promo-prebuild مع بصمة كل واحدة في MANIFEST.json.
# شرائح البحث الدلالي (v330): نفس الطريقة — منسوخة زي ما سلّمها وكيل البحث، وبصمة كل واحدة في MANIFEST.json.
# الحاجز الطبي: جدول ثابت بيتنسخ زي شرائح sem.
# الحاجز v2 (١٠٠ عَرَض) **مش** بينزل في أصول النشر: كل صفوفه reviewed:false، وأي ملف تحت /data/ على
# Pages بيتحمّل بالرابط مهما كان الفلاج مقفول. الملف بيفضل في الريبو (site/escalate-prebuild/) وبيتنشر
# في الدورة اللي بعد توقيع الصيدلي، ومعاها MED_GATE=1.
if [ -f escalate-prebuild/escalate.json ]; then
  cp escalate-prebuild/escalate.json "$OUT/data/escalate.json"
  echo "escalate: copied"
fi
# **الحاجز الطبي v2 بينزل مع النشر.** `search-core-worker.mjs` بيطلبه من /data/escalate-v2.json
# ومقفول بـMED_GATE (مش في wrangler) — فلو الفلاج اتفتح بكرة والملف مش منشور، بيرجع 404 في صمت
# والحاجز بيبقى ميت وهو شكله شغال. النسخ هنا بيخلّي الفلاج هو المفتاح الوحيد.
if [ -f escalate-prebuild/escalate-v2.json ]; then
  cp escalate-prebuild/escalate-v2.json "$OUT/data/escalate-v2.json"
  echo "escalate-v2: copied"
fi
# **الحاجز الطبي v2.** `search-core-worker.mjs:120` بيطلبه ومقفول بـMED_GATE (مش في wrangler).
# من غير النسخ ده، فتح الفلاج بكرة = ٤٠٤ في صمت والحاجز ميت وهو شكله شغال.
if [ -f escalate-prebuild/escalate-v2.json ]; then
  cp escalate-prebuild/escalate-v2.json "$OUT/data/escalate-v2.json"
  echo "escalate-v2: copied"
fi
# **الصيغ: الشاردات هي اللي بتنزل، مش الملف المصدر.** التطبيق بيقرا /data/promo/<hex>.json
# (43c82e31: promoFor) — و`catalogue_variants.json` مش بيتقرا وقت التشغيل خالص، هو مدخل
# `scripts/build_promo.mjs` بس. نسخه لـout/data مش بيصلّح الـ٤٠٤ — لازم يتولّد الأول.
if [ -d promo ]; then
  mkdir -p "$OUT/data/promo"
  cp promo/*.json "$OUT/data/promo/" 2>/dev/null && echo "promo: $(ls promo/*.json 2>/dev/null | wc -l) shards"
fi
if [ -d sem-prebuild ] && [ -f sem-prebuild/MANIFEST.json ]; then
  rm -rf "$OUT/data/sem"; mkdir -p "$OUT/data/sem"
  cp sem-prebuild/*.json "$OUT/data/sem/"
  rm -f "$OUT/data/sem/MANIFEST.json"
  echo "sem: $(ls "$OUT/data/sem" | wc -l) شريحة من sem-prebuild"
fi
if [ -d promo-prebuild ] && [ -f promo-prebuild/MANIFEST.json ]; then
  rm -rf "$OUT/data/promo"; mkdir -p "$OUT/data/promo"
  cp promo-prebuild/*.json "$OUT/data/promo/"
  rm -f "$OUT/data/promo/MANIFEST.json"
  echo "promo: $(ls "$OUT/data/promo" | wc -l) شريحة من promo-prebuild"
else
[ -f ../../data/catalogue_variants.json ] || { echo "ملف الصيغ data/catalogue_variants.json مش موجود — البناء وقف"; exit 1; }
node ../scripts/build_promo.mjs --variants ../../data/catalogue_variants.json --data "$OUT/data" --out "$OUT/data/promo" || {
  rm -rf "$OUT"; echo "تقسيم الصيغ فشل — البناء وقف"; exit 1; }
fi
# شرائح متجهات البحث الهجين (@cf/baai/bge-m3 IVF-128 int8): ١٢٨ شريحة ثابتة تحت /data/vec/
if [ -f ../bank/emb/emb-v1.tar.gz ] && [ -f ../bank/emb/vec-v1-centroids.bin ]; then
  VEC_TMP=$(mktemp -d)
  tar -xzf ../bank/emb/emb-v1.tar.gz -C "$VEC_TMP"
  node ../scripts/build_vec_shards.mjs --emb "$VEC_TMP" --centroids ../bank/emb/vec-v1-centroids.bin --out "$OUT/data/vec" || {
    rm -rf "$VEC_TMP" "$OUT"; echo "بناء شرائح المتجهات فشل — البناء وقف"; exit 1; }
  rm -rf "$VEC_TMP"
  echo "vec: $(ls "$OUT/data/vec"/*.bin 2>/dev/null | wc -l) شريحة متجهات IVF-128"
fi
# Every photo the built catalogue actually names, from whichever tree has it. The repository's public/img
# and this project's copy had drifted apart, so a photo that lived only in the repository's copy was named
# by the data and missing from the deploy, and its card fell back to a grey placeholder. Copying what the
# data names keeps that from happening without shipping the thousands of photos nothing points at.
# An empty bucket for every letter the page can ask about: a missing one is a 404 in the console on a phone.
# It runs after every data file is in place, because a bucket written before the index lands is overwritten.
python3 ../scripts/fill_idx_empty.py "$OUT/data"
python3 ../scripts/swap_placeholder.py "$OUT/data"
python3 ../scripts/copy_referenced_images.py "$OUT"
# What every card will draw, and the one thing that must stop a publish: a card naming a photo the deploy
# does not carry. The counts are printed on every build so a store losing its photos is visible, not
# discovered by a customer.
python3 ../scripts/check_images.py "$OUT" ${ARGS[@]+"${ARGS[@]}"}
# Nothing falls out between builds: a store losing rows, a product losing its photo, or a photo file leaving
# the repository stops the build. Adding something new must never take something old away.
python3 ../scripts/check_no_loss.py "$OUT"
# One number, one source. The cards are drawn from data/p and the cart is quoted by the Worker from D1; a build
# made from a saved catalogue, or a price edited after the export, ships a shelf that shows one price and charges
# another. This reads the live D1 and compares it row by row, and stops the build on any difference.
# `--skip-price-gate` builds anyway and says so: only for a local build against a catalogue that is not in D1 yet.
SKIP_GATE=0; ARGS=()
for a in "$@"; do
  if [ "$a" = "--skip-price-gate" ]; then SKIP_GATE=1; else ARGS+=("$a"); fi
done
if [ "$SKIP_GATE" = "1" ]; then
  echo "⚠️  بوابة السعر متخطية (--skip-price-gate): البناء ده مش مطابق لقاعدة D1، ومش للعرض."
else
  # A stopped build leaves a half-written out/, and a half-written out/ can still be published. It is deleted
  # so the only thing a failed build can produce is no build at all.
  python3 ../scripts/check_prices.py "$OUT" --prod --strict || {
    rm -rf "$OUT"; echo "السعر اللي في الملفات مش سعر القاعدة — البناء وقف، والـout اتشال"; exit 1; }
fi
# The Arabic and Latin faces the stylesheet names. Without them /fonts/* answers with the app shell as HTML and
# the page quietly falls back to a system font.
if [ -d ../public/fonts ]; then cp -r ../public/fonts "$OUT"/fonts; fi
for extra in manifest.webmanifest favicon-32.png icon-192.png icon-512.png apple-touch-icon-180.png icon-maskable-512.png; do
  [ -f "../public/$extra" ] && cp "../public/$extra" "$OUT"/ || true
done
# Every script and stylesheet link carries its own content hash. A fixed ?v= means a phone that cached
# yesterday's script keeps it: the fix is live and the customer never sees it.
python3 stamp_assets.py "$OUT"
# The fingerprint is the last thing computed, over every file under data/ - including the ones this script wrote
# after the build. It used to be computed in build.py, before r.json, boot.json, the merged letter index, the word
# shards and the taxonomy shards existed, so one fingerprint could describe two different deployments.
python3 ../scripts/stamp_fingerprint.py "$OUT"
# A path that is not there must say so. Pages answers an unknown path with the app shell - 146 KB of HTML and a
# 200 - so a missing data file looked like an answer and code could read HTML as JSON. A real 404 makes a wrong
# path visible on the first request instead of costing every visitor a page.
cat > "$OUT/_redirects" <<'RED'
/data/*  /404.html  404
RED
cat > "$OUT/404.html" <<'HTML'
<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>مش موجود</title>
<body style="font:16px system-ui;padding:2rem">الصفحة أو الملف ده مش موجود.</body></html>
HTML
echo "site/out: $(find "$OUT" -type f | wc -l) files, $(du -sh "$OUT" | cut -f1)"
