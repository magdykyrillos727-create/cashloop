-- 0012: the spellings we write down ourselves for a product.
--
-- A customer types «جلكوفاج» for «جلوكوفاج», «فينتولين» for «فنتولين», «فيسرالجين» for «فيسيرالجين».
-- The search matches whole words, so one different letter is nothing. The fix is not fuzzy matching:
-- guessing a medicine name is the one guess this app must never make. Instead each alias here is a
-- spelling a person wrote down against one specific product, and the build indexes it as a name word.
--
-- The same table is the only list the "هل تقصد" hint may look in: when a search comes back empty, the
-- screen offers the nearest alias from this table and nothing else. No alias, no suggestion.
--
-- Reversible: DROP TABLE product_aliases; the build treats a missing table as no aliases.

CREATE TABLE IF NOT EXISTS product_aliases (
  product_id INTEGER NOT NULL,
  alias      TEXT NOT NULL,
  PRIMARY KEY (product_id, alias)
);

CREATE INDEX IF NOT EXISTS product_aliases_alias ON product_aliases(alias);

-- كونترولوك (Controloc 40mg) — the row shipped with a Latin-only name, so Arabic never reached it
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'كنترولوك' FROM products WHERE id=15385;
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'كونترولك' FROM products WHERE id=15385;
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'كنترولك' FROM products WHERE id=15385;
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'controloc' FROM products WHERE id=15385;

-- سبازموبيرالجين (Spasmopyralgin): the catalogue writes it as two words
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'سبازمو بيرالجين' FROM products WHERE id=2145;
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'سبازموبرالجين' FROM products WHERE id=2145;

-- فيسيرالجين (Visceralgine): the catalogue wrote فيسرالجين
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'فيسرالجين' FROM products WHERE id=760;

-- إيزوبتين (Isoptin): the catalogue wrote أيسوبتن
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'ايزوبتين' FROM products WHERE id=4187;
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'ايسوبتن' FROM products WHERE id=4187;

-- جلوكوفاج (Glucophage)
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'جلكوفاج' FROM products WHERE sku IN ('PH-26006','PH-26007','PH-26008');
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'جلوكفاج' FROM products WHERE sku IN ('PH-26006','PH-26007','PH-26008');

-- ليبيتور (Lipitor)
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'لبيتور' FROM products WHERE sku IN ('PH-26013','PH-26014');

-- دوفاستون (Duphaston)
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'دوفستون' FROM products WHERE sku='PH-26015';

-- أنتينال (Antinal)
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'انتنال' FROM products WHERE sku IN ('PH-26016','PH-26017');
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'انتينال' FROM products WHERE sku IN ('PH-26016','PH-26017');

-- موتيليوم (Motilium)
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'موتليوم' FROM products WHERE sku='PH-26018';

-- إكسفورج (Exforge)
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'اكسفور' FROM products WHERE sku IN ('PH-26019','PH-26020');

-- تريتاس (Tritace)
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'تريتس' FROM products WHERE sku IN ('PH-26021','PH-26022','PH-26023');

-- فنتولين (Ventolin): the source itself writes فينتولين on two of the packs
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'فينتولين' FROM products WHERE sku IN ('PH-26024','PH-26025','PH-26026','PH-26027');
INSERT OR IGNORE INTO product_aliases (product_id, alias) SELECT id, 'فنتولن' FROM products WHERE sku IN ('PH-26024','PH-26025','PH-26026','PH-26027');
