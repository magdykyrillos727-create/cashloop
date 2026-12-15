-- (د) The match moves into D1: one trigram index over the consonant skeleton of every name, and the ranking
-- stays in the Worker on the few hundred rows the lookup returns. The in-memory index cost ~1 second of CPU to
-- build and the free plan gives a request 10 ms, so it could never be built on a request. This table is one row
-- per product (18k), written once at deploy - inside the free plan's 100k rows written a day - and kept current by
-- the triggers below, so a product added or renamed is searchable immediately, the way products_tri already is.
-- The skeleton is the same folding the Worker applies to what he said (skel() in scripts/build_skeleton.mjs):
-- hamza forms, ى and ة folded, then ا و ي removed, so a name heard with its vowels damaged still shares its
-- trigrams. The `names` column keeps the raw Arabic and English names for the ranking, unindexed.
-- Reversible: DROP the triggers, DROP TABLE products_skel_tri.
CREATE VIRTUAL TABLE IF NOT EXISTS products_skel_tri USING fts5(
  skel_text,
  names UNINDEXED,
  tokenize='trigram'
);

INSERT INTO products_skel_tri(rowid, skel_text, names)
SELECT id,
replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(COALESCE(name_ar, '') || ' ' || COALESCE(name_en, '')), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' '), ' ال', ' '), ' وال', ' '), ' بال', ' '), ' كال', ' '), ' فال', ' '), ' لل', ' '), ' ', ''), 'ا', ''), 'و', ''), 'ي', ''),
  COALESCE(name_ar, '') || char(9) || COALESCE(name_en, '')
FROM products;

CREATE TRIGGER IF NOT EXISTS products_skel_tri_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_skel_tri(rowid, skel_text, names) VALUES (new.id,
replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(COALESCE(new.name_ar, '') || ' ' || COALESCE(new.name_en, '')), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' '), ' ال', ' '), ' وال', ' '), ' بال', ' '), ' كال', ' '), ' فال', ' '), ' لل', ' '), ' ', ''), 'ا', ''), 'و', ''), 'ي', ''),
    COALESCE(new.name_ar, '') || char(9) || COALESCE(new.name_en, '')  );
END;

CREATE TRIGGER IF NOT EXISTS products_skel_tri_ad AFTER DELETE ON products BEGIN
  DELETE FROM products_skel_tri WHERE rowid = old.id;
END;

CREATE TRIGGER IF NOT EXISTS products_skel_tri_au AFTER UPDATE OF name_ar, name_en ON products BEGIN
  DELETE FROM products_skel_tri WHERE rowid = old.id;
  INSERT INTO products_skel_tri(rowid, skel_text, names) VALUES (new.id,
replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(COALESCE(new.name_ar, '') || ' ' || COALESCE(new.name_en, '')), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' '), ' ال', ' '), ' وال', ' '), ' بال', ' '), ' كال', ' '), ' فال', ' '), ' لل', ' '), ' ', ''), 'ا', ''), 'و', ''), 'ي', ''),
    COALESCE(new.name_ar, '') || char(9) || COALESCE(new.name_en, '')  );
END;
