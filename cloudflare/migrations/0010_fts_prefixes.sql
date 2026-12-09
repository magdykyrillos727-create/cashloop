-- The index has to find a word that carries the article. «الأرز» is a different token from «ارز», and a
-- prefix match only matches from the start of a token, so every word beginning with ال was invisible to the
-- index. The normalised name now also carries each word without its article: «الارز» -> «ارز».
-- Reversible: re-run 0008's UPDATE to put the plain folded names back.
UPDATE products SET name_search =
  replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
  replace(replace(replace(replace(replace(replace(
    lower(COALESCE(name_ar, '') || ' ' || COALESCE(name_en, '')),
  'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'),
  'ئ', 'ي'), 'ؤ', 'و'), 'ة', 'ه'), 'ـ', ''), '  ', ' '),
  ' ال', ' '), ' وال', ' '), ' بال', ' '), ' كال', ' '), ' فال', ' '), ' لل', ' ');

INSERT INTO products_fts(products_fts) VALUES('rebuild');
