-- The store page draws a chip per section, in the order the printed menu has them. The old app read that
-- order from this table; the Cloudflare rebuild never carried the table across, so every restaurant page
-- in production shows a single «الكل» chip and the customer cannot jump to بيتزا or الكريب. Same shape as
-- the table the old catalogue had, so the printed order travels unchanged.
CREATE TABLE IF NOT EXISTS store_sections (
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  category    TEXT NOT NULL,
  label       TEXT,
  position    INTEGER NOT NULL DEFAULT 0,
  hidden      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (merchant_id, category)
);
