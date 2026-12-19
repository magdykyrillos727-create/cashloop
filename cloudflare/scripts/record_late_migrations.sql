-- Run on the live database on 19 Dec 2026, after the two migrations whose objects were missing were applied by
-- hand: 0011_product_images (the table the image route and the staff upload read) and 0021_model_usage_kind.
-- 0021 needed a corrected body: model_usage already carries a kind column, so the file's copy with a constant
-- 'all' collided on the primary key (day, model, kind). The copy kept each row's own kind.
INSERT OR IGNORE INTO d1_migrations (name, applied_at) VALUES
  ('0011_product_images.sql', datetime('now')),
  ('0021_model_usage_kind.sql', datetime('now'));
