-- The assistant console: what each request did and what it cost.
--
-- The row is a report about one request, not a recording of a person: the path, the tool names and how many
-- rows each returned, the rows this request read from D1 and how long it took. The sentence itself is kept
-- only for the owner's own typed requests; a voice request stores the tools and the counts, never what was
-- said. Rows older than seven days are deleted by the console itself, so the window is a rule, not a habit.
CREATE TABLE IF NOT EXISTS assistant_console (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          TEXT NOT NULL,
  day         TEXT NOT NULL,
  kind        TEXT NOT NULL DEFAULT 'api',   -- api | assistant | live | voice
  path        TEXT NOT NULL DEFAULT '',
  text        TEXT,                          -- the owner's own typed sentence; NULL for anything spoken
  tools       TEXT NOT NULL DEFAULT '',      -- "search_products:6 | add_to_cart:1", counts not payloads
  rows_read   INTEGER NOT NULL DEFAULT 0,
  ms          INTEGER NOT NULL DEFAULT 0,
  heavy       INTEGER NOT NULL DEFAULT 0,    -- 1 when this one request read more than 20,000 rows
  user_id     TEXT
);

CREATE INDEX IF NOT EXISTS assistant_console_day ON assistant_console(day);
CREATE INDEX IF NOT EXISTS assistant_console_ts ON assistant_console(ts);
