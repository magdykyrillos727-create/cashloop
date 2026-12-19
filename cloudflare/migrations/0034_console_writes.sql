-- The console counted rows read and statements run; it never counted rows written. On D1 the two budgets are
-- separate (5,000,000 reads a day, 100,000 writes), so a request that writes ten rows is cheap in reads and
-- expensive in the budget that runs out first. Both numbers, one row per request, same log line.
ALTER TABLE assistant_console ADD COLUMN rows_written INTEGER NOT NULL DEFAULT 0;
ALTER TABLE assistant_console ADD COLUMN statements INTEGER NOT NULL DEFAULT 0;
