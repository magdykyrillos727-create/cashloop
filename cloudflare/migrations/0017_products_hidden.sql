-- A product can be taken off the shelf without being deleted: hidden = 1 keeps the row, its photo and its
-- history, and every read that serves customers filters it out. Added to the live products table by hand
-- before this file existed, which is why a database rebuilt from the repository had no such column and
-- the order tests died on "no such column: hidden".
ALTER TABLE products ADD COLUMN hidden INTEGER NOT NULL DEFAULT 0;
