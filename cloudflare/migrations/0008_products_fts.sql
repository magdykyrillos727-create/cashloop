-- 0008: search without reading the whole catalogue.
--
-- Every product search today is a LIKE '%word%' over products joined to merchants. That cannot use an
-- index, so SQLite reads all 16,163 rows every time, and one spoken sentence runs that scan once per word
-- plus once for the search itself. On the free tier (5M rows a day) that is what took the app down.
--
-- This adds a normalised name column and an FTS5 index over it. The normalisation mirrors norm() in the
-- Worker: أ إ آ -> ا, ى -> ي, ة -> ه, ؤ -> و, ئ -> ي, tashkeel removed by the tokenizer. That is the whole
-- point of the index - «أرز» and «ارز» must be the same word, and «جل» must still find «جل» inside
-- «جل شعر». The tokenizer splits on everything that is not a letter or a digit, so a word is a word.
--
-- Reversible: DROP the triggers, DROP TABLE products_fts, then (optionally) drop the column.
-- The search falls back to the LIKE path on any error, so this migration is safe to apply and to undo.

ALTER TABLE products ADD COLUMN name_search TEXT;

UPDATE products SET name_search =
  replace(replace(replace(replace(replace(replace(
  replace(replace(replace(replace(
    lower(COALESCE(name_ar, '') || ' ' || COALESCE(name_en, '')),
  'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'),
  'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' ');

CREATE VIRTUAL TABLE IF NOT EXISTS products_fts USING fts5(
  name_search,
  content='products',
  content_rowid='id',
  tokenize='unicode61 remove_diacritics 2'
);

INSERT INTO products_fts(products_fts) VALUES('rebuild');

CREATE TRIGGER IF NOT EXISTS products_fts_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_fts(rowid, name_search) VALUES (new.id, new.name_search);
END;

CREATE TRIGGER IF NOT EXISTS products_fts_ad AFTER DELETE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, name_search) VALUES ('delete', old.id, old.name_search);
END;

CREATE TRIGGER IF NOT EXISTS products_fts_au AFTER UPDATE OF name_ar, name_en ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, name_search) VALUES ('delete', old.id, old.name_search);
  INSERT INTO products_fts(rowid, name_search) VALUES (new.id,
    replace(replace(replace(replace(replace(replace(
    replace(replace(replace(replace(
      lower(COALESCE(new.name_ar, '') || ' ' || COALESCE(new.name_en, '')),
    'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'),
    'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' '));
END;
