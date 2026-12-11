"""A unit line the customer can read: an Arabic unit and a count, never the shelf's own note.

The pharmacy's supplier sheet carries the whole shelf listing in its unit column:

    1 Pack/ 14 Tablet ; 589.00 1 Box/ 2 Blister/ 14 Tablet ; 1174.00 1 Box/ 3 Blister/ 14 Tablet

Shown as it is, that is a stock list with prices in it, and the prices inside it can disagree with the
price the app charges. The rule the owner set: a unit line is a clean Arabic unit and a count - «شريط · 10
أقراص», «علبة · 30 كبسولة» - and when the unit cannot be read, the line is left empty rather than filled
with the raw text. A decimal size (2.5 كجم) keeps its unit word and drops the number, because a decimal on
the line is what a price looks like.

    python3 scripts/clean_units.py "1 Strip/ 10 Tablet"     -> شريط · 10 أقراص
"""
import re
import sys

# The forms the supplier writes, and the Arabic word for each. The shelf says Pack and Box for the same
# thing a customer calls علبة, and Jar/برطمان is on the shelf of a syrup.
FORM = {
    'strip': 'شريط', 'blister': 'بليستر', 'pack': 'علبة', 'box': 'علبة', 'bottle': 'زجاجة',
    'vial': 'فيال', 'jar': 'برطمان', 'sachet': 'كيس', 'tube': 'أنبوب', 'ampoule': 'أمبولة',
    'ampul': 'أمبولة', 'carton': 'كرتونة', 'packet': 'كيس', 'can': 'علبة', 'tin': 'علبة',
    'container': 'عبوة', 'suppositor': 'لبوس', 'syringe': 'سرنجة', 'pen': 'قلم', 'dropper': 'قطارة',
    'bag': 'كيس', 'sachets': 'كيس', 'tablets': 'علبة', 'capsules': 'علبة', 'pcs': 'قطعة',
    'piece': 'قطعة', 'bottle/': 'زجاجة',
}
# What is counted inside the pack. A count is shown with its noun: 10 أقراص, 30 كبسولة.
COUNT_NOUN = {
    'tablet': 'أقراص', 'tablets': 'أقراص', 'tab': 'أقراص', 'tabs': 'أقراص', 'f.c.tab': 'أقراص',
    'capsule': 'كبسولة', 'capsules': 'كبسولة', 'cap': 'كبسولة', 'caps': 'كبسولة',
    'strip': 'شريط', 'strips': 'شريط', 'blister': 'بليستر', 'blisters': 'بليستر',
    'ml': 'مل', 'milliliter': 'مل', 'millilitre': 'مل', 'cc': 'مل',
    'gm': 'جم', 'g': 'جم', 'gram': 'جم', 'grams': 'جم', 'mg': 'مجم',
    'sachet': 'كيس', 'sachets': 'كيس', 'ampoule': 'أمبولة', 'ampoules': 'أمبولة',
    'vial': 'فيال', 'vials': 'فيال', 'suppositor': 'لبوس', 'suppositories': 'لبوس',
    'pcs': 'قطعة', 'piece': 'قطعة', 'pieces': 'قطعة', 'lozenge': 'قرص', 'lozenges': 'قرص',
    'puff': 'بخة', 'puffs': 'بخة', 'dose': 'جرعة', 'doses': 'جرعة', 'test': 'اختبار',
}
# A decimal is only allowed on this line when it is a size glued to one of these: the owner's rule is that
# "2.5 كجم" and "1.5 لتر" may stay, because the number is the pack size and the word after it says so. Any
# other decimal is what a price looks like and stays forbidden.
MEASURE = ('كجم', 'كيلو', 'كيلوجرام', 'جم', 'جرام', 'لتر', 'مل', 'ملي', 'مجم', 'مليجرام', 'ملجم')

# Arabic units that may stand alone, with or without a size in front of them.
AR_UNIT = ('كجم', 'كيلو', 'كيلوجرام', 'جم', 'جرام', 'لتر', 'مل', 'ملي', 'قطعة', 'عبوة', 'علبة',
           'شريط', 'كيس', 'أكياس', 'زجاجة', 'برطمان', 'أنبوب', 'كرتونة', 'فيال', 'أمبولة', 'قرص',
           'أقراص', 'كبسولة', 'كبسولات', 'باكت', 'طبق', 'باكيت', 'لفة', 'رول', 'مسحة')


def arabic_only(text):
    """True for a phrase of Arabic letters and spaces only: a unit word in any spelling."""
    return bool(re.fullmatch(r'[\u0621-\u064A\s\u0640]+', str(text or '').strip()))


def clean(raw):
    """The clean unit line for a shelf note, or '' when it cannot be read."""
    s = str(raw or '').strip()
    if not s:
        return ''
    # The shelf lists every pack size with its price, separated by ; - only the first is this row's unit.
    had_semi = ';' in s
    s = s.split(';')[0].strip()
    if not s:
        return ''
    # "غير متوفر ; 12.50" - the first part is a note about the shelf, not a unit.
    if had_semi and not re.search(r'\d', s) and s not in AR_UNIT:
        return ''
    low = s.lower()

    # "1 Strip/ 10 Tablet", "1 Pack/ 2 Strip/ 10 Tablet", "1 Ampoule/ 2 ml", "1 Jar/ 14 Capsules"
    segs = [x.strip() for x in low.split('/') if x.strip()]
    m = re.match(r'^(\d+)\s*([a-z][a-z .]*?)$', segs[0]) if segs else None
    if m:
        unit = FORM.get(m.group(2).strip()) or ''
        if unit:
            # Walk the chain: the first segment that holds more than one thing is what the pack is, and
            # "1 Box/ 1 Strip/ 10 Tablet" is a box of ten tablets, so the deepest count is the honest one
            # when nothing before it multiplies.
            pairs = []
            for seg in segs[1:]:
                n = re.match(r'^(\d+)\s*([a-z][a-z .]*?)$', seg)
                if n:
                    pairs.append((int(n.group(1)), n.group(2).strip()))
            first_multi = next((x for x in pairs if x[0] > 1), None)
            pick = first_multi or (pairs[-1] if pairs else None)
            if pick:
                count, noun = pick
                word = COUNT_NOUN.get(noun) or COUNT_NOUN.get(noun.split()[0]) or ''
                if word and count > 1:
                    return '%s · %d %s' % (unit, count, word)
            return unit

    # "2.5 كجم", "1.5 لتر", "18.5 جم": a size, not a price. The unit word stays and the decimal goes.
    # Only a real decimal takes this path - "250 جم" keeps its 250, because a whole number on the line is
    # a count a customer reads, and dropping it turned a 250 gram pack into «جم».
    m = re.match(r'^(\d+\.\d+)\s*(.+)$', s)
    if m:
        tail = m.group(2).strip()
        # A size: the number is the pack, the word after it is a measure - keep the whole line.
        if tail in MEASURE:
            return s
        if tail in AR_UNIT or arabic_only(tail):
            return tail
        return ''
    # "250 جم", "1 كجم", "30 قرص": already a whole number and a unit word.
    m = re.match(r'^(\d+)\s*(.+)$', s)
    if m:
        tail = m.group(2).strip()
        if tail in AR_UNIT or arabic_only(tail):
            return s
        # "1 Tablet", "1 Sachet", "2 Syringe": the same line written in English. One item is the word
        # alone; more than one keeps its count.
        _t = tail.lower()
        word = ''
        for _w in [_t] + _t.replace('/', ' ').split():
            word = COUNT_NOUN.get(_w) or FORM.get(_w) or ''
            if word:
                break
        if word:
            return '%s · %d %s' % (word, int(m.group(1)), word) if int(m.group(1)) > 1 else word
        return ''
    # A bare Arabic unit word is already what we want, in any spelling.
    if s in AR_UNIT or arabic_only(s):
        return s
    # A size letter on a garment (M, L, 42) is what that shelf calls its unit; it is not a note.
    if re.fullmatch(r'[0-9]{0,3}\s*[XSML]{1,3}', s):
        return s
    # Anything else - a stock note, an English phrase, a shelf comment - is left out rather than shown.
    if re.search(r'[A-Za-z]', s) or re.search(r'[;/]', s) or re.search(r'\d\.\d', s):
        return ''
    # A phrase that came off a priced listing ("غير متوفر ; 12.50") is a note, not a unit: blank it.
    # A unit already on the shelf that is not a note ("عادي", "M") is left exactly as it is.
    if had_semi and not re.search(r'\d', s):
        return ''
    return s


def is_dirty(line):
    """True when a unit line still carries what the rule forbids.

    A decimal is allowed only as a size glued to a measure («2.5 كجم»), never on its own: anywhere else on
    this line a decimal is what a price looks like.
    """
    s = str(line or '')
    if re.search(r'[;]', s) or re.search(r'/', s):
        return True
    if re.search(r'\d\.\d', s):
        return not re.fullmatch(r'\d+\.\d+\s*(%s)' % '|'.join(MEASURE), s.strip())
    return False


# What the page must never show again, and what it should show instead. These are the shapes the supplier
# sheets actually carried, kept as the standing test: `python3 scripts/clean_units.py --selftest`.
CASES = [
    ('1 Strip/ 10 Tablet', 'شريط · 10 أقراص'),
    ('1 Pack/ 14 Tablet', 'علبة · 14 أقراص'),
    ('1 Box/ 2 Blister/ 14 Tablet', 'علبة · 2 بليستر'),
    ('1 Box/ 3 Blister/ 14 Tablet', 'علبة · 3 بليستر'),
    ('1 Ampoule/ 2 ml', 'أمبولة · 2 مل'),
    ('1 Jar/ 14 Capsules', 'برطمان · 14 كبسولة'),
    ('1 Pack/ 2 Strip/ 10 Tablet ; 589.00 1 Box/ 3 Blister/ 14 Tablet ; 1174.00', 'علبة · 2 شريط'),
    ('2.5 كجم', '2.5 كجم'),
    ('1.5 لتر', '1.5 لتر'),
    ('4.54 كجم', '4.54 كجم'),
    ('0.5 لتر', '0.5 لتر'),
    ('2.5 عبوة', 'عبوة'),
    ('12.50', ''),
    ('250 جم', '250 جم'),
    ('1 كجم', '1 كجم'),
    ('30 قرص', '30 قرص'),
    ('شريط', 'شريط'),
    ('1 Strip', 'شريط'),
    ('', ''),
    ('غير متوفر ; 12.50', ''),
]


def selftest():
    bad = 0
    for raw, want in CASES:
        got = clean(raw)
        if got != want or is_dirty(got):
            bad += 1
            print('FAIL %r -> %r (wanted %r)' % (raw, got, want))
        else:
            print('PASS %r -> %r' % (raw, got))
    print('\n%d/%d passed' % (len(CASES) - bad, len(CASES)))
    return 1 if bad else 0


if __name__ == '__main__':
    if '--selftest' in sys.argv:
        sys.exit(selftest())
    for arg in sys.argv[1:]:
        print('%-45s -> %s' % (arg[:45], clean(arg)))
