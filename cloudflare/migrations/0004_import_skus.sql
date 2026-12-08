-- 0004 - the skus a sheet carried, so a complete sheet can retire in one statement.

-- Working out retirements used to pull every in-stock product of a merchant into the Worker and
-- diff it in memory: a full table scan per sheet run, and at 50,000 products that is the wrong
-- shape whatever the tier. The skus a sheet names go here for the length of its run, and one
-- statement answers "what does this store sell that the sheet does not".
CREATE TABLE IF NOT EXISTS import_skus (
  run_id INTEGER NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
  sku    TEXT NOT NULL,
  PRIMARY KEY (run_id, sku)
) WITHOUT ROWID;
