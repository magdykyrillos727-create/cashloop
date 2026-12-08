# Import files

Source files the catalogue was built from, kept in the repo so nothing lives only on a machine.

- `medicine_import_2026-12-08-fb95187e.json` - the 1,650 chefaa medicines, with chefaa_id, name_ar, price,
  image, url, brand, type, rx and the parsed pack (pack_count, pack_unit).
- `pharmacy_image_manifest-b37e5bef.csv` - the manifest that maps each chefaa image to the file saved under
  `public/img/products/ext/`.
- `pharmacy_images_bundle-3e85aa49.zip` - the 1,062 product images as delivered.

The applied rows live in `data/additions/` and the change lists in `data/catalogue-changes/`.
