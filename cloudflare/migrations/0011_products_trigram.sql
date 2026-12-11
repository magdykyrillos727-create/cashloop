-- A word has to be found in the middle of a name: «برفان» sits inside «شامبو برفانات», and a prefix index only
-- matches from the start of a token. The LIKE that answered it read every row of the catalogue, which is the one
-- thing the free row allowance cannot pay for - one ask read the whole products table three times.
-- This is the same substring match through an index: every three letters of the folded name, so a word of three
-- letters or more is a lookup instead of a walk. The LIKE path stays in the Worker as the fallback for short
-- words and for a database that has not had this migration.
--
-- It is a table of its own, not a view on products.name_search: the triggers below write the folded name they
-- compute, so an insert, a rename and a delete always agree with each other. (0008's update trigger and its
-- delete trigger disagree about which text to remove, which is a trap this one does not inherit.)
-- Reversible: DROP the triggers, DROP TABLE products_tri.
CREATE VIRTUAL TABLE IF NOT EXISTS products_tri USING fts5(
  name_search,
  tokenize='trigram'
);

INSERT INTO products_tri(rowid, name_search)
SELECT id,
  replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
  replace(replace(replace(replace(replace(replace(
    lower(COALESCE(name_ar, '') || ' ' || COALESCE(name_en, '')),
  'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'),
  'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' '),
  ' ال', ' '), ' وال', ' '), ' بال', ' '), ' كال', ' '), ' فال', ' '), ' لل', ' ')
FROM products;

CREATE TRIGGER IF NOT EXISTS products_tri_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_tri(rowid, name_search) VALUES (new.id,
    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
    replace(replace(replace(replace(replace(replace(
      lower(COALESCE(new.name_ar, '') || ' ' || COALESCE(new.name_en, '')),
    'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'),
    'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' '),
    ' ال', ' '), ' وال', ' '), ' بال', ' '), ' كال', ' '), ' فال', ' '), ' لل', ' '));
END;

CREATE TRIGGER IF NOT EXISTS products_tri_ad AFTER DELETE ON products BEGIN
  DELETE FROM products_tri WHERE rowid = old.id;
END;

CREATE TRIGGER IF NOT EXISTS products_tri_au AFTER UPDATE OF name_ar, name_en ON products BEGIN
  DELETE FROM products_tri WHERE rowid = old.id;
  INSERT INTO products_tri(rowid, name_search) VALUES (new.id,
    replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
    replace(replace(replace(replace(replace(replace(
      lower(COALESCE(new.name_ar, '') || ' ' || COALESCE(new.name_en, '')),
    'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'),
    'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' '),
    ' ال', ' '), ' وال', ' '), ' بال', ' '), ' كال', ' '), ' فال', ' '), ' لل', ' '));
END;
