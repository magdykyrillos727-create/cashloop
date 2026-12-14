-- A name spelled the way it sounds: the consonants of every word of every name, in one table, so a brand the
-- transcriber mangled is a lookup instead of a walk over the catalogue.
--
-- The skeleton keeps only the letters that carry a name: the short vowels (ا و ي), the hamza forms, ى/ة and the
-- diacritics are folded away, and everything that is not an Arabic letter or a digit is dropped. «شامبو نيزابكس
-- للقشرة» becomes three rows: شمب, نزبكس, للقشر. «نيزابيكس» and «نزا بكس» are both نزبكس, so they land on it.
--
-- The rows are written by scripts/build_skeleton.mjs (the same folding, in one place), because SQLite cannot
-- strip a character class or split a name into words on its own. The table is created here so a database always
-- has the shape, even before the rows are written.
-- Reversible: DROP TABLE product_skel.
CREATE TABLE IF NOT EXISTS product_skel (
  skel       TEXT NOT NULL,
  product_id INTEGER NOT NULL,
  word_no    INTEGER NOT NULL,
  PRIMARY KEY (skel, product_id, word_no)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_product_skel_prefix ON product_skel (skel, product_id);
