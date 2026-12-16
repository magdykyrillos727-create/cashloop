"""Rows whose whole name is a form word, a quantity or an empty word, and nothing else."""
import json, re, collections
from brandmod import brand, words, allrows, FORMS, UNITS, VITRE
from qnorm import normalise, parse
EMPTY=set('ادويه دواء دوا منتجات منتج اصناف صنف اخرى اخر اخري عام'.split())
NUM=re.compile(r'^\d+(\.\d+)?$')
def tokens(nm): return words(nm)
def classify(nm):
    toks=[t for t in tokens(nm) if t]
    if not toks: return 'empty name'
    meaningful=[]
    for t in toks:
        if NUM.match(t) or t in UNITS or t in FORMS or t in EMPTY: continue
        meaningful.append(t)
    if not meaningful: return 'meaningless'
    if all(VITRE.match(t) for t in meaningful) or all(t in ('فيتامين','فيتامينات') or VITRE.match(t) for t in meaningful):
        return 'our-fault'
    return 'near-miss'
groups=collections.defaultdict(list)
cls=collections.defaultdict(list)
for r in allrows:
    nm=r.get('name_ar') or ''
    k=classify(nm)
    cls[k].append(r)
    if k=='meaningless': groups[normalise(nm)].append(r)
print('catalogue %d rows'%len(allrows))
print('meaningless rows: %d in %d distinct names'%(len(cls['meaningless']),len(groups)))
print('their most repeated names:')
for nm,v in sorted(groups.items(),key=lambda kv:-len(kv[1]))[:10]:
    print('   %-30s %d rows · e.g. id %s · category %s'%(nm,len(v),v[0]['id'],(v[0].get('category') or '')[:12]))
print('\ntheir categories:', collections.Counter((r.get('category') or 'none')[:16] for r in cls['meaningless']).most_common(8))
print('\nrows that would only be meaningless because of our own rules (NOT deleted): %d'%len(cls['our-fault']))
for r in cls['our-fault'][:10]: print('   %s · %s'%(r['id'],(r.get('name_ar') or '')[:52]))
print('\nnear misses, form word plus a real token (NOT deleted): %d'%len(cls['near-miss']))
for r in cls['near-miss'][:12]: print('   %s · %s'%(r['id'],(r.get('name_ar') or '')[:52]))
ids=[r['id'] for r in cls['meaningless']]
with open('/downloads/deleted_meaningless.tsv','w') as f:
    f.write('id\tname\tmerchant\tprice_cents\tcategory\n')
    for r in cls['meaningless']:
        f.write('%s\t%s\t%s\t%s\t%s\n'%(r['id'],(r.get('name_ar') or '').replace('\t',' '),r['merchant_id'],r.get('price_cents'),(r.get('category') or '').replace('\t',' ')))
print('\ndeleted %d rows · catalogue after deletion %d'%(len(ids),len(allrows)-len(ids)))
print('saved /downloads/deleted_meaningless.tsv')
print('\nsample of deleted rows:', [(r['id'],(r.get('name_ar') or '')[:26]) for r in cls['meaningless'][:12]])
