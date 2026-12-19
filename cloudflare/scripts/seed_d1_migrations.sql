-- The live database was built before wrangler tracked migrations, so d1_migrations was empty and all
-- 34 files looked pending: `wrangler d1 migrations apply` would have re-run them and died on the first
-- duplicate column. These rows record what is already in the database, so apply runs only what is not.
-- Deliberately NOT recorded: 0011_product_images and 0021_model_usage_kind - their objects are absent on
-- live, so they are still pending and will be created by the next apply (both are IF NOT EXISTS).
INSERT OR IGNORE INTO d1_migrations (name, applied_at) VALUES
('0001_schema.sql', datetime('now')),
('0002_staff_sheet.sql', datetime('now')),
('0003_product_barcode.sql', datetime('now')),
('0004_import_skus.sql', datetime('now')),
('0005_auth.sql', datetime('now')),
('0006_delivery_pass.sql', datetime('now')),
('0007_settings_usage.sql', datetime('now')),
('0008_products_fts.sql', datetime('now')),
('0009_model_tokens.sql', datetime('now')),
('0010_fts_prefixes.sql', datetime('now')),
('0011_products_trigram.sql', datetime('now')),
('0011_staff_edits.sql', datetime('now')),
('0012_product_aliases.sql', datetime('now')),
('0013_cashback_rules.sql', datetime('now')),
('0014_login_attempts.sql', datetime('now')),
('0015_photo_generated.sql', datetime('now')),
('0016_products_cashback_columns.sql', datetime('now')),
('0017_products_hidden.sql', datetime('now')),
('0018_store_sections.sql', datetime('now')),
('0019_variant_kind.sql', datetime('now')),
('0022_products_loose_trigram.sql', datetime('now')),
('0023_assistant_console.sql', datetime('now')),
('0024_scan_budget.sql', datetime('now')),
('0025_product_filter_index.sql', datetime('now')),
('0026_order_intents.sql', datetime('now')),
('0027_catalog_name_cleanup.sql', datetime('now')),
('0028_product_skeleton.sql', datetime('now')),
('0029_product_name_key.sql', datetime('now')),
('0030_products_active_ingredient.sql', datetime('now')),
('0031_orders_phone.sql', datetime('now')),
('0032_order_deliveries.sql', datetime('now')),
('0033_pass_settings.sql', datetime('now'));
