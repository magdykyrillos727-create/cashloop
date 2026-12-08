import hashlib, os, re, sys

out = sys.argv[1] if len(sys.argv) > 1 else 'out'
p = os.path.join(out, 'index.html')
html = open(p, encoding='utf-8').read()


def repl(m):
    quote, path = m.group('q'), m.group('p')
    f = os.path.join(out, path.lstrip('/'))
    if not os.path.exists(f):
        return m.group(0)
    h = hashlib.md5(open(f, 'rb').read()).hexdigest()[:8]
    return f'{quote}{path}?v={h}{quote}'


html2, n = re.subn(r'(?P<q>["\'])(?P<p>/(?:[A-Za-z0-9_.-]+\.(?:js|css)))\?v=[^"\']*(?P=q)', repl, html)
open(p, 'w', encoding='utf-8').write(html2)
print(f'stamped {n} asset links with their own content hash')
