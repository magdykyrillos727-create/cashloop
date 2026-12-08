-- The numbers the app charges come from here, not from constants in the code: the delivery fee and the
-- cashback rate can be changed in the admin panel and take effect on the next answer.
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  note  TEXT
);

INSERT OR IGNORE INTO settings (key, value, note) VALUES
  ('delivery_fee_cents', '2000', 'رسوم التوصيل بالقرش - 20 جنيه'),
  ('cashback_bp', '300', 'الكاش باك على السلع المدفوعة كاش - 300 = 3%'),
  ('model_daily_limit_order', '20', 'أقصى عدد نداءات للموديل في اليوم لكل موديل');

-- One row per model per day: the app knows when it has spent the day's free requests and stops calling.
CREATE TABLE IF NOT EXISTS model_usage (
  day   TEXT NOT NULL,
  model TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, model)
);
