-- The unit is how the shelf writes a product, not what the customer asks for: «قطرة هاي فريش 10 مل» found
-- nothing while «قطرة هاي فريش» found row 4006, and «PANADOL JOINT 24 TAB» missed while «PANADOL JOINT 24» hit. The
-- index now holds a key with the units, sizes, pack counters and dosage-form abbreviations taken out, and the
-- question is keyed the same way before it is searched. The retry that repeated a search after an empty answer is
-- gone. A dosage form is NOT a unit: «قطرة» and «جل» are what he asked for, so they stay in the key.
-- The stripping runs as staged UPDATEs because one nested replace() per word overflows SQLite's parser.
-- Reversible: DROP the triggers, DROP TABLE products_name_key.
CREATE VIRTUAL TABLE IF NOT EXISTS products_name_key USING fts5(name_key, tokenize='unicode61');

CREATE TABLE IF NOT EXISTS _name_key(rowid INTEGER PRIMARY KEY, k TEXT);
DELETE FROM _name_key;
INSERT INTO _name_key(rowid, k)
SELECT id, lower(replace(replace(replace(replace(replace(replace(replace(COALESCE(name_ar,'') || ' ' || COALESCE(name_en,''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ة', 'ه'), 'ـ', '')) FROM products;
UPDATE _name_key SET k = replace(' ' || k || ' ', ' مل ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' ملي ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' مجم ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' ملجم ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' جم ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' جرام ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كجم ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كيلو ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' لتر ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' قرص ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' اقراص ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' أقراص ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كبسوله ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كبسولة ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كبسولات ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' امبول ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' امبولات ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' أمبول ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' اكياس ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' أكياس ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' كيس ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' عبوه ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' عبوة ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' عبوات ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' علبه ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' علبة ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' علب ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' زجاجه ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' زجاجة ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' شريط ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' شرايط ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' شرائط ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' tab ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' tabs ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' tablet ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' tablets ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' cap ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' caps ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' capsule ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' capsules ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' ml ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' mg ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' gm ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' kg ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' supp ', ' ');
UPDATE _name_key SET k = replace(' ' || k || ' ', ' susp ', ' ');
INSERT INTO products_name_key(rowid, name_key)
SELECT rowid, trim(replace(replace(replace(k, '  ', ' '), '  ', ' '), '  ', ' ')) FROM _name_key;
DROP TABLE _name_key;

-- A row written after this migration gets the folded name in the key. Its units stay in the document, which is fine:
-- the question is keyed without them, and a query's words only have to be present in the row.
CREATE TRIGGER IF NOT EXISTS products_name_key_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_name_key(rowid, name_key) VALUES (new.id, lower(replace(replace(replace(replace(replace(replace(replace(COALESCE(new.name_ar,'') || ' ' || COALESCE(new.name_en,''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ة', 'ه'), 'ـ', '')));
END;
CREATE TRIGGER IF NOT EXISTS products_name_key_au AFTER UPDATE OF name_ar, name_en ON products BEGIN
  DELETE FROM products_name_key WHERE rowid = old.id;
  INSERT INTO products_name_key(rowid, name_key) VALUES (new.id, lower(replace(replace(replace(replace(replace(replace(replace(COALESCE(new.name_ar,'') || ' ' || COALESCE(new.name_en,''), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ة', 'ه'), 'ـ', '')));
END;
CREATE TRIGGER IF NOT EXISTS products_name_key_ad AFTER DELETE ON products BEGIN
  DELETE FROM products_name_key WHERE rowid = old.id;
END;
