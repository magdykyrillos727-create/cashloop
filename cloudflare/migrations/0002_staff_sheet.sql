-- 0002 - the staff side: who may touch a catalogue, and the record of every sheet upload.

-- A staff token is stored as a hash, never as the token itself. merchant_id NULL means admin,
-- which may act on any merchant. Revoking is a timestamp, not a delete, so the history stays.
CREATE TABLE IF NOT EXISTS staff_tokens (
  token_hash  TEXT PRIMARY KEY,
  merchant_id INTEGER REFERENCES merchants(id),
  role        TEXT NOT NULL CHECK (role IN ('merchant','admin')),
  label       TEXT,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  revoked_at  TEXT
);

-- One row per dry run or apply. A chunked upload writes one row and every chunk points at it.
CREATE TABLE IF NOT EXISTS import_runs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  merchant_id  INTEGER NOT NULL REFERENCES merchants(id),
  kind         TEXT NOT NULL CHECK (kind IN ('dry','apply')),
  rows_in      INTEGER NOT NULL DEFAULT 0,
  added        INTEGER NOT NULL DEFAULT 0,
  changed      INTEGER NOT NULL DEFAULT 0,
  unchanged    INTEGER NOT NULL DEFAULT 0,
  failed       INTEGER NOT NULL DEFAULT 0,
  chunks_expected INTEGER NOT NULL DEFAULT 1,
  chunks_done  INTEGER NOT NULL DEFAULT 0,
  created_by   TEXT,
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  finished_at  TEXT
);
CREATE INDEX IF NOT EXISTS idx_import_runs_merchant ON import_runs(merchant_id, created_at DESC);

-- The report: one row per input line that was not unchanged. Unchanged lines are counted in
-- import_runs and not stored, so a 9,940 row sheet that changes nothing costs 9,940 reads and
-- no writes.
CREATE TABLE IF NOT EXISTS import_rows (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id    INTEGER NOT NULL REFERENCES import_runs(id) ON DELETE CASCADE,
  line_no   INTEGER NOT NULL,
  sku       TEXT,
  action    TEXT NOT NULL CHECK (action IN ('added','changed','failed')),
  field     TEXT,
  old_value TEXT,
  new_value TEXT,
  error     TEXT
);
CREATE INDEX IF NOT EXISTS idx_import_rows_run ON import_rows(run_id, action);
