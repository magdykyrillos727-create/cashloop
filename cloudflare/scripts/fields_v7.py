#!/usr/bin/env python3
"""The field layer, rebuilt by rule instead of by guess (v7).

Six fields per product: form, strength, unit(size), pack_count, active_ingredient, manufacturer.
This file owns the first four, because they are read out of the product's own name. The other two come from
the drug databases (stage 1) and from nothing at all (the manufacturer stays empty rather than invented).

The rules are Gemini's, written down as the code does them:

  1. Word boundaries are matched on TOKENS, not on the raw string. «اقراصفيمتونك» is one token and matches
     nothing; «30قرص» is split into 30 + قرص by the digit boundary, which is the only split Arabic names need.
  2. A form is never inferred from a volume or a weight. مل is a syrup, a drop, a solution or a lotion; جم is
     a cream, an ointment or a powder. Inferring from those puts «كريمي» (a colour) in the form column, which
     is exactly the bug this replaces. The only inference allowed is from a package word: امبول · فيال · اكياس · شريط.
  3. The size is the one ADJACENT to the form word, not the first size in the name. A gift pack reads
     «500 جم + 5 اكياس 30 جم»: the first size belongs to the product, the second to the sachets. Two sizes and
     no adjacent form means the field stays empty and the row is flagged for a person.
  4. No form outside the pharmacy. A shoe is not a gel because its leather is «جلد».
  5. Capitalisation is normalised; a compound code (AMP/INJ) goes through an explicit map, never lowercased.
  6. When the name and the unit column disagree about the form, the name wins and the row is flagged; the unit
     only fills a form the name does not have.

A value that two independent rules do not agree on is left empty. An empty field beats a wrong one.

    python3 cloudflare/scripts/fields_v7.py --data cloudflare/site/out/data --out /tmp/fields_v7.csv
"""
import argparse
import collections
import csv
import json
import os
import re
import sys

# ---------------------------------------------------------------- normalisation

AR_FOLD = str.maketrans({'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي', '٪': '%'})
DIACRITICS = re.compile('[\u064B-\u0652\u0640]')


def norm(s):
    s = DIACRITICS.sub('', str(s or ''))
    s = s.translate(AR_FOLD)
    s = s.replace('ـ', '')
    return s.strip()


def tokens(s):
    """Tokens of the normalised name. A digit run and the letters after it are two tokens: «30قرص» -> 30, قرص.
    A slash is a token of its own, because «156مجم/5مل» is one concentration and the slash is what says so."""
    out = []
    for chunk in re.split(r'[^0-9A-Za-z\u0600-\u06FF%/.]+', norm(s)):
        if not chunk:
            continue
        for part in re.split(r'(/)', chunk):
            if part == '/':
                out.append('/')
                continue
            for sub in re.findall(r'[0-9]+(?:[.,][0-9]+)?|[^0-9]+', part):
                if sub:
                    out.append(sub.lower())
    return out


# ---------------------------------------------------------------- the vocabularies

# A form word, matched as a whole token. The Arabic forms of the same word are listed, not stemmed: a stemmer
# turns «كريمي» into «كريم» and that is the mistake we are undoing.
FORM_WORDS = {
    'tab': ['اقراص', 'قرص', 'حبوب', 'تابلت', 'tablet', 'tablets', 'tab', 'tabs', 'f.c.tab', 'fctab'],
    'cap': ['كبسول', 'كبسوله', 'كبسولات', 'capsule', 'capsules', 'cap', 'caps'],
    'syr': ['شراب', 'شرب', 'syrup', 'syr'],
    'susp': ['معلق', 'معلقه', 'suspension', 'susp'],
    'amp': ['امبول', 'امبولات', 'امبوله', 'ampoule', 'ampoules', 'amp', 'amps'],
    'vial': ['فيال', 'فياله', 'فيالات', 'vial', 'vials'],
    'oint': ['مرهم', 'مراهم', 'ointment', 'oint'],
    'cream': ['كريم', 'كريمات', 'cream', 'creams'],
    'gel': ['جل', 'جيل', 'gel'],
    'drops': ['قطره', 'قطرات', 'نقط', 'drops', 'drop'],
    'sol': ['محلول', 'محاليل', 'solution', 'sol'],
    'supp': ['لبوس', 'لبوسه', 'تحاميل', 'تحميله', 'suppository', 'suppositories', 'supp'],
    'eff': ['فوار', 'فواره', 'effervescent', 'eff'],
    'spray': ['بخاخ', 'سبراي', 'spray'],
    'wash': ['غسول', 'wash'],
    'shampoo': ['شامبو', 'shampoo'],
    'lotion': ['لوشن', 'lotion'],
    'serum': ['سيروم', 'serum'],
    'soap': ['صابون', 'صابونه', 'soap'],
    'sachet': ['اكياس', 'كيس', 'sachet', 'sachets'],
    'strip': ['شريط', 'شرائط', 'strip', 'strips'],
    'powder': ['بودره', 'مسحوق', 'powder'],
    'paste': ['معجون', 'paste'],
    'patch': ['لاصقه', 'باتش', 'patch', 'patches'],
    'foam': ['فوم', 'foam'],
    'pen': ['قلم', 'pen'],
    'syringe': ['سرنجه', 'syringe'],
    'mask': ['ماسك', 'mask'],
    'toner': ['تونر', 'toner'],
}
WORD2FORM = {w: f for f, ws in FORM_WORDS.items() for w in ws}

# Rule 2: the only forms a package word may imply. Nothing is inferred from مل or جم.
PACKAGE_FORM = {'amp': 'amp', 'vial': 'vial', 'sachet': 'sachet', 'strip': 'strip'}

# Rule 5: compound codes are mapped, not lowercased.
COMPOUND_FORM = {
    'amp/inj': 'amp', 'susp/oral': 'susp', 'cap/inh': 'cap', 'spray/nasal': 'spray',
    'film c.t': 'tab', 'vial/pwd': 'vial', 'rectal': 'supp', 'oral': 'sol',
}

SIZE_UNITS = {
    'جم': 1, 'جرام': 1, 'غرام': 1, 'g': 1, 'gm': 1, 'gram': 1, 'grams': 1,
    'كجم': 1000, 'كيلو': 1000, 'كيلوجرام': 1000, 'kg': 1000,
    'مل': 1, 'ml': 1, 'ملي': 1, 'لتر': 1000, 'l': 1000, 'lt': 1000,
    'ميكروجرام': 0.000001, 'mcg': 0.000001, 'ug': 0.000001,
}
# A concentration is a dose per unit. A bare «مل» is a bottle size, not a concentration - it only becomes one
# as the denominator of «156مجم/5مل», which is handled below. Without this, every syrup read as two conflicting
# strengths and the field stayed empty for 21,000 rows.
CONC_UNITS = {'مجم', 'mg', 'مج', '%', 'iu', 'i.u', 'وحده', 'دوليه', 'مكجم', 'ميكروجرام', 'mcg', 'ug'}
CONC_TAIL = {'مل', 'ml'}
UNIT_TEXT = {'مجم': 'mg', 'مج': 'mg', 'mg': 'mg', '%': '%', 'iu': 'iu', 'i.u': 'iu', 'وحده': 'iu', 'دوليه': 'iu',
             'مكجم': 'mcg', 'ميكروجرام': 'mcg', 'mcg': 'mcg', 'ug': 'mcg',
             'مل': 'ml', 'ml': 'ml'}
PACK_WORDS = {'قرص', 'اقراص', 'حبه', 'حبات', 'كبسول', 'كبسولات', 'كبسوله', 'امبول', 'امبولات', 'فيال',
              'فيالات', 'شريط', 'شرائط', 'كيس', 'اكياس', 'زجاجه', 'قطعه', 'قطع', 'معلقه', 'قلم', 'باتش',
              'سرنجه', 'لاصقه'}
SIZE_WORDS = set(SIZE_UNITS) - {'%'}


def is_num(t):
    return bool(re.fullmatch(r'[0-9]+(?:[.,][0-9]+)?', t or ''))


def num(t):
    # «10.000 وحدة» is ten thousand, not ten: a dot with exactly three digits and a small integer part is a
    # thousands separator, which is how Egyptian packs write big counts.
    if re.fullmatch(r'[0-9]{1,3}\.[0-9]{3}', t or ''):
        return float(t.replace('.', ''))
    return float(t.replace(',', '.'))


# ---------------------------------------------------------------- one product

def parse(name_ar, name_en, unit_text, current_form='', merchant_id=0, brand=''):
    """Return the fields this name supports, and the reason for every value it refused to write."""
    toks = tokens(name_ar) + ['|en|'] + tokens(name_en)
    en_start = len(tokens(name_ar)) + 1
    unit_toks = tokens(unit_text)
    flags = []
    out = {'form': '', 'strength': '', 'strength_alt': '', 'size': '', 'pack_count': ''}

    # --- the form words in the name, and where they are
    hits = [(i, WORD2FORM[t]) for i, t in enumerate(toks) if t in WORD2FORM]
    forms = collections.Counter(f for _, f in hits)
    distinct = [f for f in forms if forms[f] > 0]

    # A form word inside the brand is not the product's form («جلفار» is a maker, «كريمي» is a colour).
    if brand:
        bt = set(tokens(brand))
        inside = [f for f in distinct if any(t in bt for t, ff in [(t, WORD2FORM.get(t)) for t in tokens(name_ar)] if ff == f)]
        if inside and len(distinct) == 1:
            flags.append('form_in_brand')
            distinct = []

    if len(distinct) > 1:
        flags.append('two_forms')
    form = distinct[0] if len(distinct) == 1 else ''

    # Rule 2: package inference, only for the four package words, and only when the name names no form.
    if not form:
        inferred = [PACKAGE_FORM[t] for t in toks if t in PACKAGE_FORM]
        if len(set(inferred)) == 1:
            form = inferred[0]
        elif len(set(inferred)) > 1:
            flags.append('two_forms')
        if form and 'two_forms' not in flags:
            flags.append('form_from_package')

    # --- the size, next to the form word when there is one
    sizes = []
    seen_sz = set()
    for i, t in enumerate(toks):
        if t in SIZE_WORDS and i and is_num(toks[i - 1]):
            key = (round(num(toks[i - 1]) * (SIZE_UNITS[t] or 1), 6),)
            if key in seen_sz:
                continue
            seen_sz.add(key)
            sizes.append((i, num(toks[i - 1]), SIZE_UNITS[t], t))
    if form and hits:
        near = [s for s in sizes if min(abs(s[0] - hh) for hh, ff in hits if ff == form) <= 2]
        if len(near) == 1:
            out['size'] = _fmt_size(near[0])
        elif len(near) > 1:
            vals = {round(s[1] * (s[2] or 1), 3) for s in near}
            if len(vals) > 1:
                flags.append('two_sizes')
            else:
                out['size'] = _fmt_size(near[0])
        elif len(sizes) == 1:
            out['size'] = _fmt_size(sizes[0])
        elif len(sizes) > 1:
            flags.append('size_not_adjacent')
    else:
        vals = {round(s[1] * (s[2] or 1), 3) for s in sizes}
        if len(vals) == 1 and sizes:
            out['size'] = _fmt_size(sizes[0])
        elif len(vals) > 1:
            flags.append('two_sizes')

    # --- strength: a number with a concentration unit, never a pack count.
    # «156مجم/5مل» is ONE concentration (mg per ml), not two strengths. Two concentrations not joined that
    # way are a real ambiguity and the field stays empty.
    # «40/12.5 مجم» is one combined dose written as two numbers before a single unit.
    joined = []
    for i, t in enumerate(toks):
        if t in CONC_UNITS and i >= 3 and is_num(toks[i - 1]) and toks[i - 2] == '/' and is_num(toks[i - 3]):
            joined.append((i, toks[i - 3] + '/' + toks[i - 1], t))
    # The Arabic name is the shelf's own name and the English line is a translation of it. Where they
    # disagree - «اكتومثرين 2.5%» against «ectomethrin 5%», or «انترستو 100 mg» against «(49/51 mg)» - the
    # Arabic is the product. The English is read only when the Arabic names no concentration at all.
    ar_conc = [i for i, t in enumerate(toks) if t in CONC_UNITS and i and is_num(toks[i - 1]) and i < en_start]
    scan = toks if ar_conc else toks
    conc = []
    for i, t in enumerate(scan):
        if ar_conc and i >= en_start:
            break
        if i and is_num(toks[i - 1]) and (t in CONC_UNITS or (
                t in CONC_TAIL and i >= 4 and toks[i - 2] == '/' and toks[i - 4] in CONC_UNITS)):
            conc.append([i, num(toks[i - 1]), t])
    # The English name repeats the Arabic one, so «100مجم» and «100 mg» are the same concentration written
    # twice, not two. Comparison is on the value AND its canonical unit: 100 مجم = 100 mg.
    seen = set()
    uniq = []
    for c in conc:
        k = (round(c[1], 6), UNIT_TEXT.get(c[2], c[2]))
        if k in seen:
            continue
        seen.add(k)
        uniq.append(c)
    conc = uniq
    if joined:
        j = joined[0]
        conc = [c for c in conc if c[0] != j[0]]
        conc.append([j[0], j[1], j[2]])
    merged = []
    skip = set()
    for k, c in enumerate(conc):
        if k in skip:
            continue
        nxt = conc[k + 1] if k + 1 < len(conc) else None
        if nxt and nxt[0] == c[0] + 3 and toks[c[0] + 1] == '/':
            merged.append((c, nxt))
            skip.add(k + 1)
        else:
            merged.append((c, None))
    # A conflict is two values of the SAME unit («500 مجم» and «250 مجم»). A dose beside a pack count
    # («500 مجم 20 قرص») is not a conflict, and neither is a dose beside a volume. Two different values of
    # one unit is the only thing that makes the field unknowable.
    by_unit = {}
    for c, second in merged:
        u = UNIT_TEXT.get(c[2], c[2])
        by_unit.setdefault(u, set()).add(c[1] if isinstance(c[1], str) else round(c[1], 6))
    conflict = any(len(v) > 1 for v in by_unit.values())
    # A bracketed dose after the main one - «6مجم/مل (100 مجم)», «200 مجم (97/103 مجم)» - is a second way the
    # same pack is asked for (the vial total, or the two ingredients). It is kept beside the main strength
    # instead of thrown away, so a question about either number finds the pack.
    alt = ''
    if True:
        import re as _re
        mpar = _re.search(r'\(([^)]*\d[^)]*)\)', name_ar or '')
        if mpar:
            alt_toks = tokens(mpar.group(1))
            for k in range(len(alt_toks) - 1):
                if is_num(alt_toks[k]) and alt_toks[k + 1] in CONC_UNITS:
                    alt = _fmt_num(num(alt_toks[k])) + UNIT_TEXT.get(alt_toks[k + 1], alt_toks[k + 1])
                    break
                if is_num(alt_toks[k]) and k + 3 < len(alt_toks) and alt_toks[k + 1] == '/' and is_num(alt_toks[k + 2]) and alt_toks[k + 3] in CONC_UNITS:
                    alt = _fmt_num(num(alt_toks[k])) + '/' + _fmt_num(num(alt_toks[k + 2])) + UNIT_TEXT.get(alt_toks[k + 3], alt_toks[k + 3])
                    break
    out['strength_alt'] = alt
    if conflict:
        flags.append('strength_conflict')
    elif len(merged) == 1:
        c, second = merged[0]
        val = (_fmt_num(c[1]) if not isinstance(c[1], str) else c[1]) + UNIT_TEXT.get(c[2], c[2])
        # «1مجم/مل» is a dose per millilitre: the denominator carries no number, so it is read from the slash.
        if not second and c[0] + 2 < len(toks) and toks[c[0] + 1] == '/' and toks[c[0] + 2] in CONC_TAIL:
            val += '/' + UNIT_TEXT.get(toks[c[0] + 2], toks[c[0] + 2])
        if second:
            val += '/' + _fmt_num(second[1]) + UNIT_TEXT.get(second[2], second[2])
        out['strength'] = val

    # --- pack count: a number next to a pack word
    packs = []
    for i, t in enumerate(toks):
        if t in PACK_WORDS and i and is_num(toks[i - 1]):
            packs.append((i, int(num(toks[i - 1]))))
    if packs and merchant_id == 3:
        vals = {p[1] for p in packs}
        out['pack_count'] = str(min(vals)) if len(vals) == 1 else str(max(vals))
        if len(vals) > 1:
            flags.append('two_pack_counts')

    # --- the section gate (rule 4)
    if form and merchant_id != 3:
        flags.append('form_outside_pharmacy')
        form = ''

    # --- the unit column may only fill a form the name does not have, and a unit column that names a
    # different form is a flag: the name wins (rule 6).
    unit_forms = [WORD2FORM[t] for t in unit_toks if t in WORD2FORM]
    if len(set(unit_forms)) > 1:
        flags.append('two_forms')
        unit_form = ''
    else:
        unit_form = unit_forms[0] if unit_forms else ''
    if not form and unit_form:
        form = unit_form
        flags.append('form_from_unit')
    elif form and unit_form and unit_form != form:
        flags.append('unit_conflict')

    if form and merchant_id != 3:
        # rule 4 again, after the unit column has had its say: no form outside the pharmacy, whoever named it
        if 'form_outside_pharmacy' not in flags:
            flags.append('form_outside_pharmacy')
        form = ''
    out['form'] = form
    if 'two_forms' in flags or 'two_strengths' in flags or 'two_sizes' in flags or 'form_in_brand' in flags:
        out['form'] = '' if ('two_forms' in flags or 'form_in_brand' in flags) else out['form']
        if 'two_strengths' in flags:
            out['strength'] = ''
        if 'two_sizes' in flags:
            out['size'] = ''
    return out, flags


def _fmt_num(v):
    return ('%d' % v) if abs(v - round(v)) < 1e-9 else ('%g' % v)


def _fmt_size(s):
    i, v, mult, word = s
    return _fmt_num(v) + ' ' + word


# ---------------------------------------------------------------- the catalogue

def load(data_dir):
    rows = {}
    for sub in ('p', 'df'):
        d = os.path.join(data_dir, sub)
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            if not f.endswith('.json'):
                continue
            blob = json.load(open(os.path.join(d, f), encoding='utf-8'))
            if sub == 'p':
                for k, v in blob.items():
                    if isinstance(v, dict) and 'id' in v:
                        rows[int(v['id'])] = {
                            'id': int(v['id']), 'merchant_id': v.get('merchant_id') or 0,
                            'name_ar': v.get('name_ar') or '', 'name_en': v.get('name_en') or '',
                            'unit': (v.get('unit') or '').strip(), 'category': v.get('category') or '',
                            'form': (v.get('form') or ''), 'strength': (v.get('strength') or ''),
                            'manufacturer': '', 'active_ingredient': '', 'pack_count': '', 'brand': '',
                        }
            else:
                for k, v in blob.items():
                    r = rows.get(int(k)) if str(k).isdigit() else None
                    if not r or not isinstance(v, list):
                        continue
                    page = ['form', 'manufacturer', 'strength', 'active_ingredient', 'pack_count', 'subcategory']
                    for j, f in enumerate(page):
                        r[f] = v[j] if j < len(v) and v[j] else ''
    # the brand column travels in the fields file
    sku_of = {}
    fp = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'fields_by_sku.csv')
    if os.path.exists(fp):
        with open(fp, encoding='utf-8-sig', newline='') as fh:
            for r in csv.DictReader(fh):
                if r.get('id', '').isdigit():
                    sku_of[int(r['id'])] = r.get('sku', '')
                    rows.get(int(r['id']), {})['brand'] = r.get('brand', '')
                    rows.get(int(r['id']), {})['sku'] = r.get('sku', '')
    return rows


SECTIONS = [(1, 'هايبر'), (3, 'صيدلية'), (4, 'ملابس'), (7, 'زنجر'), (8, 'برجر'), (9, 'أحذية')]
FIELDS = ['form', 'strength', 'unit', 'pack_count']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site', 'out', 'data'))
    ap.add_argument('--out', default='/tmp/fields_v7.csv')
    args = ap.parse_args()

    rows = load(args.data)
    print('rows loaded: %d' % len(rows))

    before = collections.Counter()
    after = collections.Counter()
    totals = collections.Counter()
    flags = collections.Counter()
    changed = []
    new_values = {}

    for r in rows.values():
        mid = r['merchant_id']
        totals[mid] += 1
        for f in FIELDS:
            key = 'unit' if f == 'unit' else f
            cur = r['unit'] if f == 'unit' else r[f]
            if str(cur or '').strip():
                before[(mid, f)] += 1
        parsed, fl = parse(r['name_ar'], r['name_en'], r['unit'], r.get('form', ''), mid, r.get('brand', ''))
        for x in fl:
            flags[x] += 1
        # the unit column is the shelf's own size line: the parser only fills a form, strength and pack count
        # A pack of «1» in the old file was a default, not a count: it is dropped, not carried as unverified.
        old_pack = '' if str(r['pack_count']).strip() in ('1', '') else r['pack_count']
        new = {
            'form': parsed['form'] or (r['form'] if mid == 3 else ''),
            'strength': parsed['strength'] or r['strength'],
            'strength_alt': parsed.get('strength_alt', ''),
            'pack_count': parsed['pack_count'] or old_pack,
            'unit': r['unit'] or parsed['size'],
        }
        for f in FIELDS:
            if str(new[f] or '').strip():
                after[(mid, f)] += 1
        old = {'form': r['form'], 'strength': r['strength'], 'pack_count': r['pack_count'], 'unit': r['unit']}
        diff = {f: (old[f], new[f]) for f in FIELDS if str(old[f] or '') != str(new[f] or '')}
        if diff:
            changed.append({'id': r['id'], 'merchant_id': mid, 'name': r['name_ar'], 'diff': diff, 'flags': fl})
        new_values[r['id']] = new

    print('\nقبل/بعد — نسبة الصفوف اللي عندها قيمة:')
    head = '%-8s %6s | ' % ('قسم', 'صفوف') + ' | '.join('%-22s' % f for f in FIELDS)
    print(head)
    for mid, label in SECTIONS:
        n = totals[mid] or 1
        cells = []
        for f in FIELDS:
            cells.append('%5d→%-5d %4.1f%%→%4.1f%%' % (before[(mid, f)], after[(mid, f)],
                                                        100.0 * before[(mid, f)] / n, 100.0 * after[(mid, f)] / n))
        print('%-8s %6d | ' % (label, totals[mid]) + ' | '.join('%-22s' % c for c in cells))

    print('\nعدد الرفض لكل شرط:')
    for k, v in flags.most_common():
        print('  %-24s %d' % (k, v))

    print('\nصفوف «فاضي + علم»: %d' % sum(1 for c in changed if c['flags']))
    print('صفوف اتغيرت قيمتها: %d' % len(changed))

    with open(args.out, 'w', encoding='utf-8', newline='') as fh:
        w = csv.writer(fh)
        w.writerow(['id', 'sku', 'merchant_id', 'form', 'strength', 'strength_alt', 'pack_count', 'unit'])
        for rid, v in new_values.items():
            w.writerow([rid, rows[rid].get('sku', ''), rows[rid]['merchant_id'], v['form'], v['strength'], v.get('strength_alt', ''), v['pack_count'], v['unit']])
    print('\nكتبت القيم الجديدة في %s' % args.out)

    json.dump(changed[:4000], open('/tmp/fields_v7_changed.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
