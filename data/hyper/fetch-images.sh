#!/bin/bash
# Fetch the Hyper One product photos for the Cashloop hypermarket catalogue into the repo.
# Run from the repo root. Reads images.tsv (sku<TAB>url), writes public/img/products/hyper/<sku>.jpg
set -u
TSV="${1:-data/hyper/images.tsv}"
OUT="${2:-public/img/products/hyper}"
mkdir -p "$OUT"
while IFS=$'\t' read -r name url; do
  [ -s "$OUT/$name" ] && continue
  curl -sL --max-time 20 -o "$OUT/$name" "$url" &
  while [ "$(jobs -rp | wc -l)" -ge 12 ]; do wait -n; done
done < "$TSV"
wait
echo "downloaded: $(ls "$OUT" | wc -l) files"
