-- One account-wide budget for the whole-catalogue read.
--
-- The in-memory guard in assistant.js is per isolate: Cloudflare runs several, and each starts clean after a
-- restart, so 20 an hour in one isolate is not 20 an hour for the account. This table is the account's own
-- count. It is touched only when a statement is about to read the whole catalogue, never on an indexed search,
-- a shelf page, the cart or an order - those paths do not call it at all, so the counter cannot become a cost.
--
-- One row per day, one statement per reservation (an upsert that returns the new count), so a reservation is
-- one row written and no read. 18,000 rows is what one whole-catalogue statement costs, and the cap is set so
-- the day's 5,000,000 can never be in reach.
CREATE TABLE IF NOT EXISTS scan_budget (
  day        TEXT PRIMARY KEY,
  scans      INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);
