import base64, json, subprocess, sys, urllib.request, urllib.error, pathlib
URL = 'https://cashloop-api.cashloop.workers.dev/api/tts'
def gen(text, style, voice, out_stem, timeout=90):
    body = json.dumps({'text': text, 'style': style, 'voice': voice}).encode()
    req = urllib.request.Request(URL, data=body, method='POST', headers={
        'content-type': 'application/json',
        'origin': 'https://cashloop.pages.dev',
        'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            j = json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        return {'status': e.code, 'error': e.read().decode()[:300]}
    except Exception as e:
        return {'status': 0, 'error': repr(e)[:200]}
    raw = base64.b64decode(j['audio'])
    wav = pathlib.Path(out_stem + '.wav'); wav.write_bytes(raw)
    mp3 = pathlib.Path(out_stem + '.mp3')
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(wav),'-codec:a','libmp3lame','-b:a','128k',str(mp3)], check=True)
    dur = subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',str(mp3)], capture_output=True, text=True).stdout.strip()
    return {'status': 200, 'mime': j.get('mime'), 'model': j.get('model'), 'chars': j.get('chars'),
            'wav_bytes': len(raw), 'mp3_bytes': mp3.stat().st_size, 'mp3_seconds': dur, 'mp3': str(mp3)}
if __name__ == '__main__':
    text, style, voice, stem = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
    print(json.dumps(gen(text, style, voice, stem), ensure_ascii=False))
