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
  -- 0 when the row's product is a medicine. Pharmacy is answered by its exact name or not at all: a consonant
  -- match offered «يونديرماكان» for «تويسونايد» and «ايجي فيرون» for «جاافيرونا», and a wrong drug offered to
  -- someone is worse than «مش لاقي». The flag is carried here so the counting pass stays a single index scan.
  ok         INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (skel, product_id, word_no)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_product_skel_prefix ON product_skel (skel, product_id);
CREATE INDEX IF NOT EXISTS idx_product_skel_ok ON product_skel (skel, ok);

-- The index the Worker actually reads. 270,494 rows is more than the free plan's 100,000 rows written per day, and
-- indexes count again on write, so the rows above are the local shape and this is what production carries: the same
-- pairs, gzipped and base64'd, in a couple of rows the Worker reads once and keeps in memory.
-- Reversible: DROP TABLE product_skel_pack.
CREATE TABLE IF NOT EXISTS product_skel_pack (
  part    INTEGER PRIMARY KEY,
  -- 'skel' is the key index, 'names' is one line per product: its id, the skeleton of its brand word, and the
  -- skeleton of its whole name. The fuzzy scan reads the names; it is 18k lines, not 600k keys.
  kind    TEXT NOT NULL DEFAULT 'skel',
  payload TEXT NOT NULL
);
