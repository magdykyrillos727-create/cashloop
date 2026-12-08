-- Accounts and sessions for the storefront.
-- The Node app keeps a scrypt hash and a session token on the user row. Workers have no scrypt, so
-- the hash here is PBKDF2-SHA256 and the stored string carries its own parameters
-- (pbkdf2$iterations$salt$hash), which means a future change can rehash on the next sign-in instead
-- of locking anyone out. A session is a random token on the row: D1 is durable, so a token survives
-- a Worker restart, a redeploy and a cold start.
ALTER TABLE users ADD COLUMN pass_hash TEXT;
ALTER TABLE users ADD COLUMN token TEXT;
ALTER TABLE users ADD COLUMN token_issued_at TEXT;
ALTER TABLE users ADD COLUMN active INTEGER NOT NULL DEFAULT 1;
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'customer';
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_token ON users(token);
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
