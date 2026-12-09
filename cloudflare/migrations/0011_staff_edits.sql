-- 0011 - the record of a shop editing its own catalogue from the sheet screen.
--
-- The CSV sheet already records what a file did, in import_runs/import_rows. The screen edits one
-- product at a time instead, and it needs the same record: one row per field, with the value before
-- and after, so a price typed wrong on a phone can be seen and put back. It is a log, not a state -
-- nothing reads it to draw a screen, and a missing row never breaks a shelf.

CREATE TABLE IF NOT EXISTS staff_edits (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  product_id  INTEGER,
  action      TEXT NOT NULL CHECK (action IN ('changed','added','category')),
  field       TEXT,
  old_value   TEXT,
  new_value   TEXT,
  actor       TEXT,
  note        TEXT,
  at          TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_staff_edits_merchant ON staff_edits(merchant_id, at DESC);
CREATE INDEX IF NOT EXISTS idx_staff_edits_product  ON staff_edits(product_id, at DESC);
