import collections, re
from brandmod import brand, words, allrows, FORMS, UNITS
EMPTY=set('ادويه دواء دوا منتجات منتج اصناف صنف اخرى اخر اخري عام'.split())
NUM=re.compile(r'^\d+(\.\d+)?$')
out=[]
for r in allrows:
    nm=r.get('name_ar') or ''
    if brand(nm): continue
    toks=[t for t in words(nm) if t]
    real=[t for t in toks if not (NUM.match(t) or t in UNITS or t in FORMS or t in EMPTY)]
    out.append((r['id'],nm,real))
print('rows with no brand token at all: %d'%len(out))
print('  meaningless (nothing but forms, units, numbers): %d'%sum(1 for i,n,rl in out if not rl))
print('  form words plus descriptors: %d'%sum(1 for i,n,rl in out if rl))
for i,nm,rl in out:
    if rl: print('   %s · %-44s · %s'%(i,nm[:42],', '.join(rl)[:40]))
