-- Cashback can be set on a whole category, the same way it can be set on one product. The order of
-- precedence is: the product's own setting, then its category's, then the shop's rate in merchants.cashback_bp.
-- kind is 'percent' (value in basis points, 300 = 3%) or 'amount' (value in piasters per unit).
CREATE TABLE IF NOT EXISTS cashback_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  merchant_id INTEGER NOT NULL,
  category TEXT NOT NULL,
  kind TEXT NOT NULL,
  value INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT,
  UNIQUE(merchant_id, category)
);
CREATE INDEX IF NOT EXISTS idx_cb_rules_merchant ON cashback_rules(merchant_id);
