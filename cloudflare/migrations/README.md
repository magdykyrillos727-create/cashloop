# Migrations

## The wrangler tracker on the live database

The live D1 was built before `wrangler d1 migrations` tracked anything, so `d1_migrations` was empty and every
file looked pending: `wrangler d1 migrations apply` would have re-run them and died on the first duplicate
column. `scripts/seed_d1_migrations.sql` records what is already in the database, so apply only runs what is not.

Two files were genuinely absent on live and were applied by hand on 19 Dec 2026, then recorded by
`scripts/record_late_migrations.sql`:

- `0011_product_images.sql` - the `product_images` table, which `src/index.js` serves photos from and
  `src/staff.js` uploads into.
- `0021_model_usage_kind.sql` - the per-kind usage counter. Its copy statement needed a correction: `model_usage`
  already has a `kind` column, so copying with a constant `'all'` collided on `(day, model, kind)`. The copy that
  ran kept each row's own kind.

`wrangler d1 migrations list --remote` answers `No migrations to apply!` after this.
