-- The loose pass is the fallback for a name spelled differently from the shelf («فيليكس» for «فليكس»), and it ran
-- as a LIKE over the folded name of every row in products. On a database with a 5M row-read allowance a day, one
-- ask that misses the strict index walked all 18,000 rows, and every ask after it did too.
-- This is the same loose folding, in an index: the folded name with the long vowels dropped and the look-alike
-- letters folded together, indexed by every three letters, so a loose word is a lookup instead of a walk.
-- The LIKE path stays in the Worker as the fallback for a database that has not had this migration.
-- Reversible: DROP the triggers, DROP TABLE products_loose_tri.
CREATE VIRTUAL TABLE IF NOT EXISTS products_loose_tri USING fts5(
  name_loose,
  tokenize='trigram'
);

INSERT INTO products_loose_tri(rowid, name_loose)
SELECT id,
  replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
    lower(COALESCE(name_ar, '') || ' ' || COALESCE(name_en, '')),
  'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ة', 'ه'), 'ي', ''), 'و', ''),
  'ش', 'س'), 'ص', 'س'), 'ض', 'ط'), 'ت', 'ط'), 'ـ', '')
FROM products;

CREATE TRIGGER IF NOT EXISTS products_loose_tri_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_loose_tri(rowid, name_loose) VALUES (new.id,
    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
      lower(COALESCE(new.name_ar, '') || ' ' || COALESCE(new.name_en, '')),
    'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ة', 'ه'), 'ي', ''), 'و', ''),
    'ش', 'س'), 'ص', 'س'), 'ض', 'ط'), 'ت', 'ط'), 'ـ', ''));
END;

CREATE TRIGGER IF NOT EXISTS products_loose_tri_ad AFTER DELETE ON products BEGIN
  DELETE FROM products_loose_tri WHERE rowid = old.id;
END;

CREATE TRIGGER IF NOT EXISTS products_loose_tri_au AFTER UPDATE OF name_ar, name_en ON products BEGIN
  DELETE FROM products_loose_tri WHERE rowid = old.id;
  INSERT INTO products_loose_tri(rowid, name_loose) VALUES (new.id,
    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
      lower(COALESCE(new.name_ar, '') || ' ' || COALESCE(new.name_en, '')),
    'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ة', 'ه'), 'ي', ''), 'و', ''),
    'ش', 'س'), 'ص', 'س'), 'ض', 'ط'), 'ت', 'ط'), 'ـ', ''));
END;
