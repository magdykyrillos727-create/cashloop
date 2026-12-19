"""A price that cannot be true, found by comparing like with like.

The owner found «مياه ايفيان 500 مل» at 2,500 EGP on a shelf where a bottle of water costs 25. A shelf-wide
median cannot see that: the same shelf holds a 6-pack and a dishwasher, and the pharmacy's median is 90 EGP
while a course of niraparib really costs 160,000. So this looks at one narrow, comparable family at a time -
single-serve drinks, and the staples (rice, sugar, oil) - and asks whether one row costs more than twenty
times its own kind.

    python3 scripts/price_sanity.py                 # scan the catalogue in D1
    python3 scripts/price_sanity.py --strict        # exit 1 when anything is flagged
"""
import argparse
from _prodguard import require_prod
import json
import os
import re
import statistics
import subprocess
import sys


DRINK_WORDS = ('مياه', 'ميه', 'مياة', 'عصير', 'مشروب', 'كولا', 'بيبسي', 'شويبس', 'فانتا', 'سبرايت', 'سفن',
               'لبن', 'حليب', 'شاي', 'قهوه', 'قهوة', 'نسكافيه', 'ريد بُل', 'ريدفول')
STAPLE_WORDS = ('ارز', 'أرز', 'سكر', 'ملح', 'دقيق', 'مكرونه', 'مكرونة', 'زيت', 'سمن', 'عسل')
# A word that says the thing is not something you drink: a scented oil that mentions white tea is not a drink,
# and neither is a shampoo that mentions milk. Comparing it with a bottle of water would flag a real price.
NOT_DRINK = ('معطر', 'عطر', 'زيت', 'شامبو', 'صابون', 'مناديل', 'غسول', 'منظف', 'كريم', 'برفان', 'برفيوم', 'بلسم',
             'سيرم', 'ماسك', 'كولاجين', 'للشعر', 'شعر', 'فروة', 'حمام كريم', 'ملمع', 'مرطب', 'مزيل', 'فوم', 'تفتيح')
SIZE_RE = re.compile(r'(\d+(?:[.,]\d+)?)\s*(كجم|كيلو|كيلوجرام|جم|جرام|لتر|مل|ملي)\b')
# A machine is not a drink and not a staple, however many millilitres its name mentions. On 19 Dec the classifier
# compared «اوكا ارزوم ماكينة قهوة تركي 950 مل» with bottles of water and called a real 15,000 EGP coffee maker a
# 272x error - nineteen false alarms in one build, which is the same as no alarm at all.
DURABLE_WORDS = ('جهاز', 'ماكينه', 'ماكينة', 'مكنه', 'مكنة', 'خلاط', 'بلندر', 'محضر', 'مكواه', 'مكواة', 'مروحه',
                 'مروحة', 'تلفزيون', 'تليفزيون', 'سخان', 'غلايه', 'غلاية', 'ميكروويف', 'فرن', 'بوتاجاز', 'ثلاجه',
                 'ثلاجة', 'ديب فريزر', 'مكنسه', 'مكنسة', 'كاتيل', 'توستر', 'مفرمه', 'مفرمة', 'عصاره', 'عصارة',
                 'مضرب', 'صانعه', 'صانعة', 'محمصه', 'محمصة', 'ميزان', 'سماعه', 'سماعة', 'شاحن', 'لمبه', 'لمبة',
                 'بطاريه', 'بطارية', 'قلايه', 'قلاية', 'ايرفراير', 'كيتشن ماشين', 'غسالة', 'مكيف', 'تكييف')
# A premium line inside an ordinary family: manuka honey is honey, and 9,544 EGP for 500 g of it is the real price
# of the thing, not a misprint. It is compared with other premium jars, not with a jar of ordinary honey.
PREMIUM_WORDS = ('مانوكا', 'سدر', 'كشميري', 'يمني', 'نيوزيلندي', 'يوزيلندي', 'امتنان', 'عضوي', 'جبل')
# A pack of 24 bottles is one price for twenty-four things: comparing it with one bottle is arithmetic, not a check.
MULTIPACK_RE = re.compile(r'(عبوه|عبوة|باكو|باكيت)\s*(من)?\s*(\d+)|(\d+)\s*(قطعه|قطعة|قزازه|قزازة)|pack\s*of\s*(\d+)', re.I)


def size_of(row):
    """(litres or kilos) for a single pack, read from the unit column first and the name after it."""
    for text in (row.get('unit') or '', row.get('name_ar') or ''):
        m = SIZE_RE.search(str(text))
        if not m:
            continue
        n = float(m.group(1).replace(',', '.'))
        u = m.group(2)
        if u in ('لتر',):
            return 'l', n
        if u in ('مل', 'ملي'):
            return 'l', n / 1000.0
        if u in ('كجم', 'كيلو', 'كيلوجرام'):
            return 'kg', n
        if u in ('جم', 'جرام'):
            return 'kg', n / 1000.0
    return None


def family_of(row):
    """The narrow family a row is priced against, or None when it is not comparable this way."""
    name = str(row.get('name_ar') or '')
    size = size_of(row)
    if not size:
        return None
    kind, amount = size
    # A device is compared with devices, a premium jar with premium jars, and a pack of twenty-four with packs.
    # Each of those families is small, so it has no median to be judged against - which is the honest answer:
    # this check cannot say anything useful about a coffee machine.
    for w in DURABLE_WORDS:
        if w in name:
            return 'device: ' + w
    for w in PREMIUM_WORDS:
        if w in name:
            return 'premium: ' + w
    if MULTIPACK_RE.search(name):
        return 'multipack'
    if any(w in name for w in DRINK_WORDS) and not any(w in name for w in NOT_DRINK) and kind == 'l' and amount <= 1.5:
        return 'single-serve drink'
    if any(w in name for w in STAPLE_WORDS) and kind == 'kg' and amount <= 5:
        return 'staple pack'
    return None


def flags(rows, factor=20.0):
    """Rows that cost more than `factor` times the median of their own family."""
    groups = {}
    for r in rows:
        if r.get('price_on_request') or int(r.get('hidden') or 0) or (r.get('price_cents') or 0) < 100:
            continue
        if int(r.get('merchant_id') or 0) == 3:      # a pharmacy is priced by the course, not the kilo
            continue
        fam = family_of(r)
        if fam:
            groups.setdefault((r.get('merchant_id'), fam), []).append(r)
    out = []
    for key, rs in groups.items():
        if len(rs) < 8:
            continue
        med = statistics.median([x['price_cents'] for x in rs])
        if med <= 0:
            continue
        for x in rs:
            if x['price_cents'] / med > factor:
                out.append({'id': x['id'], 'price': x['price_cents'], 'median': int(med),
                            'times': round(x['price_cents'] / med, 1), 'family': key[1],
                            'name': x.get('name_ar'), 'unit': x.get('unit')})
    return sorted(out, key=lambda f: -f['times'])


def load_from_d1():
    env = dict(os.environ)
    token = os.path.expanduser('~/.vault/cloudflare-api-token-cashloop-pages-deploy-b3a01f/password')
    if os.path.exists(token):
        env['CLOUDFLARE_API_TOKEN'] = open(token).read().strip()
    env.setdefault('CLOUDFLARE_ACCOUNT_ID', '219423902723dc3f9f042ebc8a9d6516')
    sql = ("SELECT id, merchant_id, name_ar, unit, price_cents, price_on_request, in_stock, hidden, category "
           "FROM products")
    p = subprocess.run(['npx', '--yes', 'wrangler@3.114.0', 'd1', 'execute', 'cashloop', '--remote', '--json',
                        '--command=' + sql], cwd=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                       env=env, capture_output=True, text=True)
    i = p.stdout.find('[')
    if i < 0:
        raise SystemExit('could not read the catalogue: ' + (p.stderr or p.stdout)[:300])
    obj, _ = json.JSONDecoder().raw_decode(p.stdout[i:])
    return obj[0]['results']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--strict', action='store_true')
    ap.add_argument('--json-file', default=None, help='read rows from a saved export instead of D1')
    args = ap.parse_args()
    rows = json.load(open(args.json_file, encoding='utf-8')) if args.json_file else load_from_d1()
    bad = flags(rows)
    print('prices checked:', len(rows), '| impossible-looking:', len(bad))
    for f in bad:
        print('  #%s %s %s (%s) = %.1fx the median %s of %s'
              % (f['id'], f['price'], 'قرش', f['unit'], f['times'], f['median'], f['family']))
        print('     ', f['name'])
    if args.strict and bad:
        return 1
    return 0


if __name__ == '__main__':
    require_prod(sys.argv, 'price_sanity.py')
    sys.exit(main())
