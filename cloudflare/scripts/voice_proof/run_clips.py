#!/usr/bin/env python3
"""Run the Egyptian voice clips against production and keep every number the server returned.

Each clip is a real recording posted to /api/assistant/voice with x-debug, so the answer carries the
transcript it heard, the tools the model asked for, the model and its token usage. Nothing is written by
hand: results.json is what the server said.
"""
import base64, json, os, sys, time, urllib.request, urllib.error

BASE = os.environ.get('CL_BASE', 'https://cashloop-api.cashloop.workers.dev')
DEVICE = os.environ.get('CL_DEVICE', 'proof-voice-2026-12-11')
UA = ('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) '
      'Chrome/120 Mobile Safari/537.36')
HERE = os.path.dirname(os.path.abspath(__file__))


def post(path, body, device):
    req = urllib.request.Request(BASE + path, data=json.dumps(body).encode(), headers={
        'content-type': 'application/json', 'user-agent': UA, 'origin': 'https://cashloop.pages.dev',
        'x-device-id': device, 'x-debug': '1'})
    t = time.time()
    try:
        r = urllib.request.urlopen(req, timeout=180)
        raw, code = r.read().decode(), r.status
    except urllib.error.HTTPError as e:
        raw, code = e.read().decode(), e.code
    secs = round(time.time() - t, 2)
    try:
        return code, json.loads(raw), secs
    except Exception:
        return code, {'raw': raw[:400]}, secs


def main():
    clips = json.load(open(os.path.join(HERE, 'clips.json'), encoding='utf-8'))
    only = [int(x) for x in sys.argv[1:]] or [c['n'] for c in clips]
    out = []
    for c in clips:
        if c['n'] not in only:
            continue
        path = os.path.join(HERE, 'audio', f"{c['n']}.mp3")
        audio = base64.b64encode(open(path, 'rb').read()).decode()
        code, body, secs = post('/api/assistant/voice', {'audio': audio, 'mime': 'audio/mpeg'}, DEVICE)
        calls = body.get('tool_calls') if isinstance(body, dict) else None
        rec = {
            'n': c['n'], 'goal': c['goal'], 'said': c['text'], 'status': code, 'secs': secs,
            'transcript': body.get('transcript') if isinstance(body, dict) else None,
            'answer': body.get('answer') if isinstance(body, dict) else None,
            'model': body.get('note') if isinstance(body, dict) else None,
            'tokens': body.get('model_tokens') if isinstance(body, dict) else None,
            'tool_calls': calls, 'items': body.get('items') if isinstance(body, dict) else None,
            'held': body.get('held') if isinstance(body, dict) else None,
            'missing': body.get('missing') if isinstance(body, dict) else None,
            'options': body.get('options') if isinstance(body, dict) else None,
            'total': body.get('total') if isinstance(body, dict) else None,
            'cash_to_pay': body.get('cash_to_pay') if isinstance(body, dict) else None,
            'error': body.get('error') if isinstance(body, dict) else None,
        }
        out.append(rec)
        print(f"[{c['n']}] {code} {secs}s calls={None if calls is None else [t.get('name') for t in calls]}")
        print('   said:', c['text'])
        print('   heard:', rec['transcript'])
        print('   answer:', str(rec['answer'])[:220])
        if rec['error']:
            print('   error:', rec['error'])
    json.dump(out, open(os.path.join(HERE, 'results.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('wrote', os.path.join(HERE, 'results.json'))


if __name__ == '__main__':
    main()
