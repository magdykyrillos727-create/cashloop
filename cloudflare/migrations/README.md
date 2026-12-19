## The wrangler tracker on the live database

The live D1 was built before `wrangler d1 migrations` tracked anything, so `d1_migrations` was empty and every
file looked pending: `wrangler d1 migrations apply` would have re-run them and died on the first duplicate
column. `scripts/seed_d1_migrations.sql` records what is already in the database, so apply only runs what is not.

Two files are deliberately left out of that seed because their objects are genuinely absent on live, so the
tracker still reports them as pending (both are safe to run: they use IF NOT EXISTS):

- `0011_product_images.sql` — the `product_images` table, which `src/index.js` and `src/staff.js` read.
- `0021_model_usage_kind.sql` — the per-kind usage counter, not referenced by the worker.
