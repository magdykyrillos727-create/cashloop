import json, os, re, shutil, subprocess, sys, unicodedata
# The catalogue comes from D1, through a script that lives in the repository. It used to be a scratch file in
# /tmp that somebody had to remember how to make, which meant the data had a source nobody could see. Set
# CATALOGUE_JSON to build from a saved copy instead, which is only for working offline.
_cat = os.environ.get('CATALOGUE_JSON') or '/tmp/catalogue.json'
if not os.environ.get('CATALOGUE_JSON'):
    # --prod: this is the production build, reading the live D1 on purpose. The guard in scripts/_prodguard.py
    # refuses that by default so a stray script run can never touch production; here it is the whole point.
    subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts', 'export_catalogue.py'), _cat, '--prod'], check=True)
cat = json.load(open(_cat))
# A catalogue that is not the one that is live must not be built into a storefront quietly. The counts in
# site/catalogue-expect.json are the live ones; a seed.sql older than the database produces a shorter catalogue
# (15,523 products against 18,067 on the shelf), and without this check that shorter catalogue would publish as
# if nothing were wrong. It stopped the handover package from carrying a stale snapshot, and it stops a deploy.
_EXPECT_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'catalogue-expect.json')
if os.path.exists(_EXPECT_FILE):
    _exp = json.load(open(_EXPECT_FILE))
    _shelf = sum(len(v['products']) for v in cat.values())
    _mine = {str(k): len(v['products']) for k, v in cat.items()}
    _want = {str(k): v for k, v in (_exp.get('per_store_on_shelf') or {}).items()}
    if '--write-expect' in sys.argv:
        _exp['on_shelf'] = _shelf
        _exp['merchants'] = len(cat)
        _exp['per_store_on_shelf'] = _mine
        json.dump(_exp, open(_EXPECT_FILE, 'w'), ensure_ascii=False, indent=2)
        print('catalogue-expect.json rewritten from %s: %d on the shelf' % (_cat, _shelf))
    elif _shelf != _exp.get('on_shelf') or _mine != _want:
        _off = sorted(set(_mine) | set(_want))
        _detail = ', '.join('store %s: %d here / %s expected' % (k, _mine.get(k, 0), _want.get(k, '-')) for k in _off)
        sys.exit('STOP: the catalogue in %s is not the one that is live.\n'
                 '  on the shelf: %d here, %s expected\n  %s\n'
                 'Regenerate seed.sql from the live database (scripts/export_catalogue.py), or, if the catalogue '
                 'changed on purpose, rewrite site/catalogue-expect.json with: python3 site/build.py --write-expect'
                 % (_cat, _shelf, _exp.get('on_shelf'), _detail))
# A photo belongs to a product by its stable code, never by its position in a sheet: the file named after
# its barcode, else its sku, else its row id. A product's own image_url wins when that file exists, so a
# photo that was set on the product is never overruled by the tree - and a photo that only exists as a
# file still lands on the right product after a catalogue refresh.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
from imageresolve import load_index, load_bindings, resolve as _resolve_image
_IMG_ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'img')
_IMG = load_index(os.path.join(_IMG_ROOT, 'products'))
_BIND = load_bindings(os.path.join(_IMG_ROOT, 'bindings.json'))
_img_stats = {'own': 0, 'bound': 0, 'placeholder': 0, 'none': 0, 'external': 0}
# A row with no photo this project ships gets the clean placeholder for its own sector, never a picture
# loaded from somebody else's server. The sector placeholders are the ones the shop already draws.
def _placeholder_for(_sector):
    _name = '/img/fb-%s.svg' % (_sector or '').strip()
    if os.path.exists(os.path.join(_IMG_ROOT, _name.lstrip('/'))):
        return _name
    return '/img/placeholder.svg'
for _v in cat.values():
    _sector = ((_v.get('meta') or {}).get('sector') or '')
    for _p in _v['products']:
        if (_p.get('image_url') or '').strip().lower().startswith(('http://', 'https://')):
            _img_stats['external'] += 1
        _url, _how = _resolve_image(_p, _IMG, _BIND)
        if not _url:
            _url, _how = _placeholder_for(_sector), 'placeholder'
        _img_stats['own' if _how == 'own' else 'bound' if _how.startswith('bound:') else _how] += 1
        if _url != (_p.get('image_url') or ''):
            _p['image_url'] = _url
# A price that cannot be true is printed on every build, next to the image counts, so it is seen before the
# publish rather than by a customer. It is a report, not a gate: a wrong price is fixed in the data.
try:
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'scripts'))
    from price_sanity import flags as _price_flags
    _all = []
    for _v in cat.values():
        for _p in _v['products']:
            _all.append({'id': _p.get('id'), 'merchant_id': _p.get('merchant_id'), 'name_ar': _p.get('name_ar'),
                         'unit': _p.get('unit'), 'price_cents': _p.get('price'), 'hidden': _p.get('hidden'),
                         'price_on_request': _p.get('price_on_request')})
    _bad = _price_flags(_all)
    print('price sanity: %d prices, %d impossible-looking%s' % (len(_all), len(_bad),
          ''.join('\n   #%s %s (%s) = %sx the median %s of %s' % (b['id'], b['price'], b['unit'], b['times'], b['median'], b['family']) for b in _bad)))
except Exception as _e:
    print('price sanity: skipped (%s)' % _e)
print('images: %d from the product, %d bound by code, %d placeholder, %d none (%d rows carried an external URL, all served from the project now)'
      % (_img_stats['own'], _img_stats['bound'], _img_stats['placeholder'], _img_stats['none'], _img_stats['external']))
# Spellings we wrote down ourselves for a product: a different transliteration, a split or joined word.
# They are indexed as name words, so they rank like the name, and they are also the only list the
# "did you mean" hint is allowed to look in. Search never guesses a medicine name from nothing.
_aliases={}
_alias_rows=[]
_al_path=_cat.replace('.json','.aliases.json')
# A product is indexed under at most this many written spellings. The measurement found the gain flat after
# ten, and a spelling no query ever matched only makes the index bigger and the phone read more of it. The
# generation is not touched: this only refuses to carry more than ten of what it produced.
ALIAS_CAP=10
if os.path.exists(_al_path):
    for _r in json.load(open(_al_path)):
        _p=int(_r['product_id'])
        if len(_aliases.get(_p,[])) < ALIAS_CAP:
            _aliases.setdefault(_p,[]).append(_r['alias'])
site='/tmp/site'
# Every photo ships in this project (about 11k small webp files, well under the 20k-file limit), so image URLs stay
# site-relative. The hyper photos used to be pointed at a second Pages project; that project does not carry them.

# الشركة المصنعة: من الاسم المطبوع لو موجود، وإلا من داتاسيت eg-drugs، وتختفي لو الاتنين فاضيين
_mfg_path=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','data','pharmacy-manufacturers.json')
if os.path.exists(_mfg_path):
    _mfg=json.load(open(_mfg_path))
    for _v in cat.values():
        for _p in _v['products']:
            _r=_mfg.get(str(_p.get('sku')))
            if _r:
                if _r.get('manufacturer'): _p['manufacturer']=_r['manufacturer']
                if _r.get('manufacturer_dataset'): _p['manufacturer_dataset']=_r['manufacturer_dataset']

sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','scripts'))
from clean_units import clean as clean_unit, is_dirty as is_dirty_unit  # noqa: E402
# The word cut lives in one file with one version, so the build and the bundle can be compared instead of
# trusted. Its digest goes into manifest.json, and scripts/check_tokenizer.py stops the build when the two
# disagree or when a name stops cutting to itself.
from tokenizer import norm, digest as tokenizer_digest  # noqa: E402
LATIN_ONLY = '\u0623\u0633\u0645\u0627\u0621 \u0644\u0627\u062a\u064a\u0646\u064a\u0629 \u0641\u0642\u0637'

os.makedirs(site+'/data',exist_ok=True)

# Every folder this build writes is emptied before it writes. It used to write into whatever was already there,
# so a chunk from an older build stayed on the shelf next to the new ones: a product removed from the catalogue
# was still served, an old price was still shown, and nothing on screen said so. The hypermarket carried 24,884
# distinct ids in its chunks against 19,782 in the catalogue - 5,102 rows of an old demo catalogue, still live.
# Clearing first is the general rule, not a fix for one store.
import datetime as _dt
_BUILT_DIRS = ['m', 'p', 'idx', 'detail', 'pp', 'forms']
for _d in _BUILT_DIRS:
    shutil.rmtree(os.path.join(site, 'data', _d), ignore_errors=True)
_BUILD_STAMP = {'built_at': _dt.datetime.now().strftime('%Y-%m-%dT%H:%M:%S'), 'dirs': _BUILT_DIRS}

# norm() now comes from scripts/tokenizer.py - one definition, one version, shared with the check that
# compares the two sides. It used to be a copy here and another copy in the bundle, and the two drifted.

merchants=[]; allprod={}
CH=40
for mid,v in cat.items():
    m=dict(v['meta'])
    # A hidden row is off the shelf: it was a confirmed duplicate, or a product the merchant retired. The export
    # from D1 filters hidden, and the build never did - so a row hidden in the database stayed in the storefront,
    # in the search index and in the shelf. One flag, honoured in the one place every file is written from.
    prods=[p for p in v['products'] if not p.get('hidden')]
    # chunk shelf
    d=f'{site}/data/m/{mid}'; os.makedirs(d,exist_ok=True)
    KEEP=('id','name','name_ar','name_en','category','unit','price','image_url','emoji','description','in_stock','rx','subcategory','merchant_id','manufacturer','manufacturer_dataset','variants','strength_alt')
    for i in range(0,len(prods),CH):
        rows=[]
        for p in prods[i:i+CH]:
            r={k:p[k] for k in KEEP if p.get(k) not in (None,'')}
            # in_stock arrives from two importers: one writes 1/0, the other writes 'True'/'False'. A row
            # carrying 'True' is truthy in JavaScript but never equal to '1', so every comparison written as
            # === '1' read it as out of stock. Normalised once here so the shipped file has one shape only.
            if 'in_stock' in r:
                r['in_stock'] = 1 if str(r['in_stock']).strip().lower() in ('1','true','yes') else 0
            # A unit line is an Arabic unit and a count, never the shelf's own note: the supplier sheet
            # puts the whole listing, prices included, in that column. Cleaned here as well as in the
            # database, so a future import cannot put the shelf note back on the page.
            # «أسماء لاتينية فقط» is what the supplier sheet says about a row that has no Arabic name yet.
            # Once the name is Arabic the label is a lie, so it is dropped here as well as in the database.
            if r.get('category') == LATIN_ONLY and re.search(r'[\u0621-\u064A]', r.get('name_ar') or ''):
                r.pop('category', None)
            if r.get('unit'):
                _u=clean_unit(r['unit'])
                if is_dirty_unit(_u):
                    raise SystemExit('dirty unit line for %s: %r' % (p.get('sku'), _u))
                if _u: r['unit']=_u
                else: r.pop('unit',None)
            if not r.get('image_url') and p.get('image_fallback'): r['image_fallback']=p['image_fallback']
            # A photo made by an image model travels with the row and says so, so it can always be told
            # apart from a photograph of the real pack.
            if p.get('photo_generated'): r['gen']=1
            rows.append(r)
        json.dump(rows,open(f'{d}/{i//CH}.json','w'),ensure_ascii=False,separators=(',',':'))
    # search index per merchant per first char
    # A key holds two lists: ids whose NAME carries the word, then ids that only carry it
    # from their category. Search cuts the candidate list before it can read names, so
    # without this a milk frother (category "لبن") sits above a carton of milk.
    idx={}
    for p in prods:
        allprod[p['id']]=p
        name_toks=set(); other_toks=set()
        for f in ('name_ar','name_en'):
            for t in norm(p.get(f) or '').split():
                if len(t)>=2: name_toks.add(t)
        for a in _aliases.get(p['id'],[]):
            for t in norm(a).split():
                if len(t)>=2: name_toks.add(t)
            _alias_rows.append({'p':p['id'],'a':a,'n':p.get('name_ar') or p.get('name_en') or ''})
        # A size or a colour said out loud is part of the product's name for search. "دابل" was on the
        # burger's chip and nowhere in the index, so the word the customer says found nothing; the typed
        # search and the assistant both read this index, so indexing it fixes both at once.
        for _v in (p.get('variants') or []):
            for _f in ('size','unit_label','colour'):
                for t in norm(_v.get(_f) or '').split():
                    if len(t)>=2: name_toks.add(t)
        for f in ('category','subcategory'):
            for t in norm(p.get(f) or '').split():
                if len(t)>=2 and t not in name_toks: other_toks.add(t)
        for t in name_toks:
            e=idx.setdefault(t[0],{}).setdefault(t,{'n':set(),'c':set()}); e['n'].add(p['id'])
        for t in other_toks:
            e=idx.setdefault(t[0],{}).setdefault(t,{'n':set(),'c':set()}); e['c'].add(p['id'])
    d=f'{site}/data/idx/{mid}'; os.makedirs(d,exist_ok=True)
    for c,mp in idx.items():
        fn=f'{d}/{ord(c):x}.json'
        json.dump({k:(sorted(v['n'])+sorted(v['c']-v['n'])) for k,v in mp.items()},
                  open(fn,'w'),ensure_ascii=False,separators=(',',':'))
    m['chunks']=max(1,(len(prods)+CH-1)//CH); m['chunkSize']=CH
    # How many rows the shop really has. The shelf pages through them, and a "see more" button can only
    # know when to disappear - and a count can only be honest - if the total is written down here.
    m['total']=len(prods)
    m['idxChars']=sorted(ord(c).__format__('x') for c in idx)
    merchants.append(m)
    print(mid,m['name'],len(prods),'chunks',m['chunks'],'chars',len(idx))

# product buckets for search results
NB=24
buck={}
for pid,p in allprod.items(): buck.setdefault(pid%NB,{})[str(pid)]=p
os.makedirs(f'{site}/data/p',exist_ok=True)
for b,mp in buck.items(): json.dump(mp,open(f'{site}/data/p/{b}.json','w'),ensure_ascii=False,separators=(',',':'))

# An empty alias file is not written at all. The bundle asked for it on every page open and got three bytes
# back: a request that costs a round trip and answers nothing. The manifest says whether it exists, and the
# bundle can skip the fetch when it does not.
if _alias_rows:
    json.dump(_alias_rows,open(f'{site}/data/aliases.json','w'),ensure_ascii=False,separators=(',',':'))
elif os.path.exists(f'{site}/data/aliases.json'):
    os.remove(f'{site}/data/aliases.json')

settings={"pack_price":3000,"pack_deliveries":15,"fallback_delivery_fee":2000,"instapay_handle":"","vodafone_cash_number":"","symptom_basket":"children"}
# The version the page asks its data with. A date is not enough: two builds on the same day would carry the same
# version, the browser would keep yesterday's shards under today's bundle, and the answers would be wrong with
# nothing on screen to say why. A digest of the catalogue changes whenever a single row does.
import hashlib as _hl
_h = _hl.sha256()
for _k in sorted(allprod.keys()):
    _p = allprod[_k]
    _h.update((str(_k) + "|" + str(_p.get("name_ar") or "") + "|" + str(_p.get("price_cents") or "") + "|"
               + str(_p.get("in_stock")) + ";").encode("utf-8"))
_generated = _h.hexdigest()[:16]
json.dump({"merchants":merchants,"settings":settings,"total":len(allprod),"buckets":NB,"generated":_generated,
           "has_aliases":bool(_alias_rows),"tokenizer":tokenizer_digest()},
          open(f'{site}/data/manifest.json','w'),ensure_ascii=False,separators=(',',':'))

print('products',len(allprod))

# The per-store price shards the invoice reads, built here from the same catalogue so they can never lag the
# data they price. They were a step somebody ran by hand, and the deploy shipped a shard from an older file:
# the basket then priced a meal by the wrong unit and fell back to the single price.
import importlib.util as _ilu
# STOPPED: these shards (data/pp, 5.2 MB) are built on every run and read by nobody. The invoice prices a
# basket from D1 (quoteCart in src/index.js), not from a file. They are kept out of the build until something
# reads them; the script stays in the repository so the step is one line away if that changes.
# import importlib.util as _ilu
# _spec = _ilu.spec_from_file_location('build_price_shards', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build_price_shards.py'))
# _bps = _ilu.module_from_spec(_spec); _spec.loader.exec_module(_bps); _bps.main(_cat, site)

# Every data file ends with a newline. JSON parsers do not care, and Pages stores an asset by its content
# hash: the shards uploaded in one bulk deploy ended up with entries that answer HTTP 500, and a shard that
# will not load is a search that says "something went wrong". A file ending in a newline is a different
# asset, so it is stored fresh instead of reusing the broken entry.
import glob as _glob
for _f in _glob.glob(f'{site}/data/**/*.json', recursive=True):
    _b = open(_f, 'rb').read().rstrip()
    open(_f, 'wb').write(_b + b'\n')

# --- The version covers every data file, not only the catalogue rows ------------------------------
# The rows digest above says nothing about intent.json, purpose.json, synonyms, head, head_cat, families,
# brands, aliases2, pk_v or meta. A fix in any of them shipped under an unchanged ?v=, and every browser that
# had already loaded the old file kept it: the fix was deployed and nobody saw it. So the version is the rows
# digest plus a digest of every data file's bytes, written last, after every file exists.
import hashlib as _hl2, glob as _glob2, os as _os2
_h2 = _hl2.sha256()
_h2.update(_generated.encode("utf-8"))
for _f in sorted(_glob2.glob(f"{site}/data/**/*.json", recursive=True)):
    _rel = _os2.path.relpath(_f, f"{site}/data").replace(_os2.sep, "/")
    if _rel == "manifest.json":
        continue
    _h2.update(_rel.encode("utf-8") + b"\x00" + _hl2.sha256(open(_f, "rb").read()).digest())
_generated = _h2.hexdigest()[:16]
json.dump({"merchants":merchants,"settings":settings,"total":len(allprod),"buckets":NB,"generated":_generated,
           "has_aliases":bool(_alias_rows),"tokenizer":tokenizer_digest()},
          open(f"{site}/data/manifest.json","w"),ensure_ascii=False,separators=(",",":"))
print("generated", _generated, "(rows + every data file)")

# Every built folder carries its own stamp, so a stale one is visible without counting rows against the catalogue.
# A reader that finds no stamp, or a stamp older than the manifest, is looking at a folder this build did not write.
_BUILD_STAMP['generated'] = _generated
_BUILD_STAMP['products'] = len(allprod)
for _d in _BUILT_DIRS:
    _p = os.path.join(site, 'data', _d)
    if os.path.isdir(_p):
        json.dump(_BUILD_STAMP, open(os.path.join(_p, '_build.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(_BUILD_STAMP, open(os.path.join(site, 'data', 'BUILD.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print("build stamp", _BUILD_STAMP['built_at'], "in", ', '.join(_BUILT_DIRS))
