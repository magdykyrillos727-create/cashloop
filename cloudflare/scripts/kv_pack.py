#!/usr/bin/env python3
"""يحوّل بنك الأسماء (bank/v5) لملفات مفاتيح KV، واحد لكل شارد.

المفاتيح اللي بتطلع:
  bank/manifest        — manifest.json زي ما هو
  bank/bloom           — bloom.bin بـ base64 (نص، لأن KV بيخزن نص أو bytes ومش بنعتمد على الترميز)
  bank/hot             — hot.bin بـ base64
  bank/dict            — dict_v3_slim.json (قاموس التطبيع)
  bank/sNNN            — كل شارد من shards/NNN.json

الاستخدام:
  python3 scripts/kv_pack.py --out /tmp/kvkeys
  python3 scripts/kv_pack.py --out /tmp/kvkeys --upload --namespace <id>   # عبر kv_upload.py
"""
import argparse, base64, json, os, sys, tarfile, tempfile, shutil

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAR = os.path.join(ROOT, 'bank', 'v5', 'bank_v5.tar.gz')
DICT = os.path.join(ROOT, 'bank', 'v5', 'dict_v3_slim.json')


def unpack(tmp):
    if not os.path.exists(TAR):
        sys.exit('missing %s' % TAR)
    with tarfile.open(TAR, 'r:gz') as t:
        t.extractall(tmp)
    return tmp


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default='/tmp/kvkeys')
    ap.add_argument('--limit', type=int, default=0, help='أول N شارد بس (للتجربة)')
    a = ap.parse_args()

    os.makedirs(a.out, exist_ok=True)
    tmp = tempfile.mkdtemp(prefix='bank5-')
    try:
        unpack(tmp)
        man = json.load(open(os.path.join(tmp, 'manifest.json'), encoding='utf8'))
        keys = []
        def put(name, data):
            p = os.path.join(a.out, name.replace('/', '__'))
            open(p, 'w', encoding='utf8').write(data)
            keys.append({'key': name, 'bytes': len(data.encode('utf8'))})

        put('bank/manifest', json.dumps(man, ensure_ascii=False, separators=(',', ':')))
        for name, fn in (('bank/bloom', 'bloom.bin'), ('bank/hot', 'hot.bin')):
            raw = open(os.path.join(tmp, fn), 'rb').read()
            put(name, base64.b64encode(raw).decode('ascii'))
        if os.path.exists(DICT):
            put('bank/dict', open(DICT, encoding='utf8').read())
        shards = sorted(os.listdir(os.path.join(tmp, 'shards')))
        if a.limit:
            shards = shards[:a.limit]
        for s in shards:
            raw = open(os.path.join(tmp, 'shards', s), encoding='utf8').read()
            put('bank/s' + s.split('.')[0], raw)
        meta = {'count': len(keys), 'total_bytes': sum(k['bytes'] for k in keys),
                'shards': len(shards), 'manifest_shards': man.get('shards')}
        json.dump(meta, open(os.path.join(a.out, '_meta.json'), 'w'), ensure_ascii=False)
        print(json.dumps(meta, ensure_ascii=False))
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == '__main__':
    main()
