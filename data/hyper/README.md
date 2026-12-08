# Hyper One catalogue (hypermarket, merchant 1)

Rebuilt on 2026-12-07 from Hyper One Egypt's own online store (ar_EG store view), read from
the site's public GraphQL catalogue. Names, brands, categories and prices are the source's own
strings; nothing here was written or derived by us. Prices were read at 13:20 on 2026-12-07 and
are Hyper One's, not a Beni Mazar shop's.

- `catalogue.json` — 5,655 products. `{meta, products[]}`. Each product carries `sku`,
  `barcode`, `name_ar`, `price` in piasters, `category`, `in_stock`, `brand`, `source_url`,
  `price_read_at`, and `image_file` (`img/products/hyper/<sku>.jpg`, or `.png` for 466 rows).
- `wave1.json` — the 593 products of the first wave, same shape.
- `images.tsv` — `file_name<TAB>source_url`, one line per photo.
- `fetch-images.sh` — fetches every photo into `public/img/products/hyper/`. Run from the repo
  root: `bash data/hyper/fetch-images.sh data/hyper/images.tsv public/img/products/hyper`.
  It skips files that already exist, so it resumes.

Photos are committed at `public/img/products/hyper/`: 5,655 files, resized to fit 480px, JPEG
quality 80, PNG quantised to 256 colours, ~160 MB. They keep the exact names in `image_file`.

`public/img/products/hyper/*.webp` are the earlier 400px set from the previous catalogue and
belong to the deployed storefront; they are not referenced by this catalogue.
