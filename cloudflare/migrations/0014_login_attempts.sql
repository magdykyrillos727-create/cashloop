-- Sign-in attempts are counted per number and per device, inside a short window. A handful of misses
-- inside it is answered with a cool-down instead of another try, and the answer is the same whether or
-- not the number is registered. The rows only matter for the window, so the limiter deletes old ones.
CREATE TABLE IF NOT EXISTS login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_key ON login_attempts(key, at);
