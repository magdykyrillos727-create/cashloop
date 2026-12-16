import json, sys, urllib.request, time
HOST = 'http://127.0.0.1:8108'
KEY = 'xyz'

def req(path, method='GET', body=None, ctype='application/json'):
    data = body.encode() if isinstance(body, str) else (json.dumps(body).encode() if body is not None else None)
    r = urllib.request.Request(HOST + path, data=data, method=method,
                               headers={'X-TYPESENSE-API-KEY': KEY, 'Content-Type': ctype})
    with urllib.request.urlopen(r, timeout=30) as resp:
        return json.loads(resp.read().decode())

def drop(coll):
    try: req('/collections/' + coll, 'DELETE')
    except Exception: pass

def create(coll, schema):
    drop(coll)
    return req('/collections', 'POST', schema)

def import_rows(coll, rows):
    body = '\n'.join(json.dumps(r, ensure_ascii=False) for r in rows)
    r = urllib.request.Request(HOST + '/collections/%s/documents/import?action=create' % coll,
                               data=body.encode(), method='POST',
                               headers={'X-TYPESENSE-API-KEY': KEY, 'Content-Type': 'text/plain'})
    with urllib.request.urlopen(r, timeout=60) as resp:
        lines = [json.loads(l) for l in resp.read().decode().strip().split('\n') if l.strip()]
    ok = sum(1 for line in lines if line.get('success'))
    return ok, [l for l in lines if not l.get('success')][:3]

def synonyms(name, pairs):
    try: req('/synonym_sets/' + name, 'DELETE')
    except Exception: pass
    req('/synonym_sets/' + name, 'PUT', {'items': []})
    n = 0
    for i, syn in enumerate(pairs):
        try:
            req('/synonym_sets/%s/items/s%d' % (name, i), 'PUT', syn); n += 1
        except Exception as e:
            print('syn fail', syn, e)
    return n

def drop_syn(coll):
    try:
        lst = req('/collections/%s/synonyms' % coll)
        for s in lst.get('synonyms', []): req('/collections/%s/synonyms/%s' % (coll, s['id']), 'DELETE')
    except Exception: pass

def measure(coll, query_by, outfile, extra=''):
    Q = json.load(open('/tmp/cl/questions.json'))
    res = []
    for q in Q:
        qs = urllib.parse.quote(q['q'])
        t0 = time.time()
        r = req('/collections/%s/documents/search?q=%s&query_by=%s&per_page=20&prefix=false%s'
                % (coll, qs, query_by.replace(' ', '%20'), extra))
        ms = round((time.time() - t0) * 1000)
        hits = r.get('hits', [])
        ids = [h['document']['id'] for h in hits]
        exp = str(q['exp_id']) if q.get('exp_id') else None
        rank = (ids.index(exp) + 1) if (exp and exp in ids) else None
        res.append(dict(q=q['q'], exp_id=exp, exp_name=q.get('exp_name'), gap=q.get('gap'),
                        n=len(ids), total=r.get('found'), rank=rank, ms=ms, took=r.get('search_time_ms'),
                        top=[h['document'].get('name_ar') for h in hits[:5]]))
    json.dump(res, open(outfile, 'w'), ensure_ascii=False, indent=1)
    ok = sum(1 for x in res if x['rank'])
    print(outfile, 'found-in-top20:', ok, '/100', 'mean ms', round(sum(x['ms'] for x in res)/len(res)),
          'mean took', round(sum(x['took'] for x in res)/len(res), 2))

import urllib.parse
if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'setup':
        raw = json.load(open('/tmp/cl/pilot/rows_raw.json'))
        enr = json.load(open('/tmp/cl/pilot/rows_enriched.json'))
        create('pilot_raw', {'name': 'pilot_raw', 'fields': [
            {'name': 'name_ar', 'type': 'string'}, {'name': 'name_en', 'type': 'string'},
            {'name': 'unit', 'type': 'string'}, {'name': 'category', 'type': 'string'},
            {'name': 'subcategory', 'type': 'string'}, {'name': 'barcode', 'type': 'string'},
            {'name': 'merchant_id', 'type': 'int32'}, {'name': 'in_stock', 'type': 'int32'},
            {'name': 'price', 'type': 'int32'}]})
        print('raw import', import_rows('pilot_raw', raw))
        from lexicon import MARKET
        print('synonyms loaded', synonyms('market', [{'synonyms': [p] + w} for p, w, s2 in MARKET]))
        create('pilot_enriched', {'name': 'pilot_enriched', 'synonym_sets': ['market'], 'fields': [
            {'name': 'name_ar', 'type': 'string'}, {'name': 'name_en', 'type': 'string'},
            {'name': 'unit', 'type': 'string'}, {'name': 'category', 'type': 'string'},
            {'name': 'subcategory', 'type': 'string'}, {'name': 'barcode', 'type': 'string'},
            {'name': 'merchant_id', 'type': 'int32'}, {'name': 'in_stock', 'type': 'int32'},
            {'name': 'price', 'type': 'int32'},
            {'name': 'market_words', 'type': 'string[]', 'facet': False},
            {'name': 'tokens', 'type': 'string'}, {'name': 'type_words', 'type': 'string'},
            {'name': 'ingredient', 'type': 'string'}, {'name': 'brand', 'type': 'string'},
            {'name': 'norm_ar', 'type': 'string'}, {'name': 'loose_ar', 'type': 'string'},
            {'name': 'form', 'type': 'string'}, {'name': 'strength', 'type': 'string'}]})
        print('enriched import', import_rows('pilot_enriched', enr))

    elif cmd == 'measure':
        measure('pilot_raw', 'name_ar,name_en,unit,category,subcategory', '/tmp/cl/pilot/ts_raw.json')
        measure('pilot_enriched', 'name_ar,name_en,market_words,type_words,ingredient,brand,tokens',
                '/tmp/cl/pilot/ts_enriched.json')
