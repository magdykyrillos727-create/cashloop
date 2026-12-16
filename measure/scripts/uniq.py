import json,collections,random,re
out=json.load(open('/tmp/cl/pilot/fields.json'))
random.seed(7)
print('=== sanity: 12 non-drug rows')
for x in random.sample([y for y in out if not y['drug']],12):
    print('%-58s | B=%-22s S=%-9s C=%-4s F=%-8s T=%-8s'%(x['name'][:58],x['brand'][:22],x['size'],x['count'],x['form'],x['flav']))
print('\n=== sanity: 10 drug rows')
for x in random.sample([y for y in out if y['drug']],10):
    print('%-58s | B=%-18s S=%-9s C=%-4s F=%-8s ST=%-8s'%(x['name'][:58],x['brand'][:18],x['size'],x['count'],x['form'],x['strength']))
print('\n=== rows where size empty but name has digits (sample 8)')
c=[y for y in out if not y['size'] and re.search(r'\d',y['name'])]
print('count',len(c))
for x in c[:8]: print('%-60s unit=%s'%(x['name'][:60],x['unit']))
print('\n=== rows where brand came from fallback and looks odd (sample 8)')
odd=[y for y in out if not y['drug'] and len(y['brand'].split())>2]
for x in odd[:8]: print('%-55s -> %s'%(x['name'][:55],x['brand']))
def uniq(keyf,sub):
    cnt=collections.Counter(keyf(x) for x in sub)
    u=sum(1 for x in sub if cnt[keyf(x)]==1)
    return u,len(sub),100*u/len(sub)
D=[x for x in out if x['drug']]; A=out
keys=[('brand',lambda x:(x['brand'],)),
      ('brand+size',lambda x:(x['brand'],x['size'])),
      ('brand+count',lambda x:(x['brand'],x['count'])),
      ('brand+size+form',lambda x:(x['brand'],x['size'],x['form'])),
      ('brand+size+count+form',lambda x:(x['brand'],x['size'],x['count'],x['form'])),
      ('brand+size+count+form+flav',lambda x:(x['brand'],x['size'],x['count'],x['form'],x['flav'])),
      ('brand+strength',lambda x:(x['brand'],x['strength'])),
      ('brand+strength+count',lambda x:(x['brand'],x['strength'],x['count'])),
      ('brand+strength+count+form',lambda x:(x['brand'],x['strength'],x['count'],x['form'])),
      ('name(full)',lambda x:(x['name'],))]
print('\n%-30s %-18s %-18s'%('key','drugs unique','all unique'))
for nm,f in keys:
    u1,n1,p1=uniq(f,D); u2,n2,p2=uniq(f,A)
    print('%-30s %6d/%6d %5.1f%%  %6d/%6d %5.1f%%'%(nm,u1,n1,p1,u2,n2,p2))
print('\n=== products per brand (all)')
bc=collections.Counter(x['brand'] for x in out)
dist=collections.Counter()
for b,c in bc.items():
    dist['1' if c==1 else '2-5' if c<=5 else '6-20' if c<=20 else '21-50' if c<=50 else '50+']+=1
print('brands total',len(bc),' distribution of brands by product count:',dict(dist))
rows_in=collections.Counter()
for b,c in bc.items(): rows_in['1' if c==1 else '2-5' if c<=5 else '6-20' if c<=20 else '21-50' if c<=50 else '50+']+=c
print('rows sitting in those brand buckets:',dict(rows_in))
print('\n=== empty-field rows that need outside source')
print('brand empty',sum(1 for x in out if not x['brand']))
print('size empty & name has digit',len(c))
print('size empty & no digit at all',sum(1 for x in out if not x['size'] and not re.search(r'\d',x['name'])))
print('count empty',sum(1 for x in out if not x['count']))
print('drug & count empty',sum(1 for x in out if x['drug'] and not x['count']))
print('drug & strength empty',sum(1 for x in out if x['drug'] and not x['strength']))
print('rows with all six empty',sum(1 for x in out if not any([x['brand'],x['size'],x['count'],x['form'],x['flav'],x['strength']])))
