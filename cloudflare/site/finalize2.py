import json,os,urllib.request,urllib.error,uuid
ACC='219423902723dc3f9f042ebc8a9d6516'; PROJ='cashloop'
TOKEN=open('/tmp/cf.env').read().split('=',1)[1].strip()
def post(path,data,jwt=None):
    req=urllib.request.Request('https://api.cloudflare.com/client/v4'+path,data=json.dumps(data).encode(),method='POST',
        headers={'Authorization':'Bearer '+(jwt or TOKEN),'Content-Type':'application/json'})
    try: return json.loads(urllib.request.urlopen(req,timeout=90).read().decode())
    except urllib.error.HTTPError as e: return {'success':False,'ERR':e.code,'body':e.read().decode()[:300]}
r=urllib.request.Request('https://api.cloudflare.com/client/v4/accounts/%s/pages/projects/%s/upload-token'%(ACC,PROJ),headers={'Authorization':'Bearer '+TOKEN})
jwt=json.loads(urllib.request.urlopen(r,timeout=30).read().decode())['result']['jwt']
st=json.load(open('/tmp/up2.json'))
ROOT='/tmp/site'
files=[]
for dp,_,fs in os.walk(ROOT):
    for f in fs:
        full=os.path.join(dp,f); files.append(('/'+os.path.relpath(full,ROOT),full))
files.sort()
man={rel: st['manifest'][rel]+os.path.splitext(rel)[1].lower() for rel,_ in files}
hashes=sorted(set(man.values()))
print('upserting',len(hashes),'hash+ext keys')
u=post('/pages/assets/upsert-hashes',{'hashes':hashes},jwt); print('upsert',u.get('success'))
print('missing sample',str(post('/pages/assets/check-missing',{'hashes':hashes[:3]},jwt))[:160])
boundary='----d'+uuid.uuid4().hex
parts=[]
def field(n,v): parts.append(('--'+boundary+'\r\nContent-Disposition: form-data; name="'+n+'"\r\n\r\n'+v+'\r\n').encode())
field('manifest',json.dumps(man)); field('branch','main'); field('commit_message','storefront with product photos served by Cloudflare')
body=b''.join(parts)+('--'+boundary+'--\r\n').encode()
req=urllib.request.Request('https://api.cloudflare.com/client/v4/accounts/%s/pages/projects/%s/deployments'%(ACC,PROJ),
    data=body,method='POST',headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'multipart/form-data; boundary='+boundary})
try:
    d=json.loads(urllib.request.urlopen(req,timeout=120).read().decode())
    print('DEPLOYED',d.get('success'),(d.get('result') or {}).get('url'))
except urllib.error.HTTPError as e:
    print('DEPLOY ERR',e.code,e.read().decode()[:300])
