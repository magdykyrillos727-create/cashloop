import json,os,sys,hashlib,base64,urllib.request,urllib.error,time,uuid
ACC='219423902723dc3f9f042ebc8a9d6516'; PROJ='cashloop'
TOKEN=open('/tmp/cf.env').read().split('=',1)[1].strip()

def api(path,data=None,method='POST',auth=None):
    req=urllib.request.Request('https://api.cloudflare.com/client/v4'+path,
        data=json.dumps(data).encode() if data is not None else None, method=method,
        headers={'Authorization':'Bearer '+(auth or TOKEN),'Content-Type':'application/json'})
    try: return json.loads(urllib.request.urlopen(req,timeout=120).read().decode())
    except urllib.error.HTTPError as e: return {'success':False,'status':e.code,'body':e.read().decode()[:300]}

CT={'.webp':'image/webp','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.mp4':'video/mp4',
    '.js':'application/javascript','.css':'text/css','.json':'application/json','.html':'text/html',
    '.webmanifest':'application/manifest+json'}
ROOT='/tmp/site'
files=[]
for dp,_,fs in os.walk(ROOT):
    for f in fs:
        full=os.path.join(dp,f); files.append(('/'+os.path.relpath(full,ROOT),full))
files.sort()
state='/tmp/up2.json'
st=json.load(open(state)) if os.path.exists(state) else {'manifest':{},'jwt':None,'jwt_at':0}
if not st.get('jwt') or time.time()-(st.get('jwt_at') or 0)>2400:
    r=api('/accounts/%s/pages/projects/%s/upload-token'%(ACC,PROJ),method='GET')
    st['jwt']=r['jwt'] if 'jwt' in r else (r.get('result') or {}).get('jwt'); st['jwt_at']=time.time()
    json.dump(st,open(state,'w'))
todo=[(rel,full) for rel,full in files if rel not in st['manifest']]
print('files',len(files),'todo',len(todo),flush=True)
deadline=time.time()+70
batch=[]
def flush(b):
    r=api('/pages/assets/upload',data=[{k:v for k,v in i.items() if not k.startswith('_')} for i in b],auth=st['jwt'])
    if not r.get('success'):
        print('UPLOAD ERR',str(r)[:250],flush=True); return False
    for i in b: st['manifest'][i['_rel']]=i['key']
    return True
for rel,full in todo:
    if time.time()>deadline: break
    b=open(full,'rb').read(); ext=os.path.splitext(full)[1].lower()
    h=hashlib.sha256(b).hexdigest()
    batch.append({'key':h,'value':base64.b64encode(b).decode(),'metadata':{'contentType':CT.get(ext,'application/octet-stream')},'base64':True,'_rel':rel})
    if len(batch)>=100:
        if not flush(batch): sys.exit(1)
        batch=[]; json.dump(st,open(state,'w'))
if batch:
    if not flush(batch): sys.exit(1)
json.dump(st,open(state,'w'))
print('uploaded',len(st['manifest']),'of',len(files),flush=True)
if len(st['manifest'])==len(files):
    man={r:st['manifest'][r] for r,_ in files}
    boundary='----d'+uuid.uuid4().hex
    parts=[]
    def field(n,v): parts.append(('--'+boundary+'\r\nContent-Disposition: form-data; name="'+n+'"\r\n\r\n'+v+'\r\n').encode())
    field('manifest',json.dumps(man)); field('branch','main'); field('commit_message','storefront with product photos served by Cloudflare')
    body=b''.join(parts)+('--'+boundary+'--\r\n').encode()
    req=urllib.request.Request('https://api.cloudflare.com/client/v4/accounts/%s/pages/projects/%s/deployments'%(ACC,PROJ),
        data=body,method='POST',headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'multipart/form-data; boundary='+boundary})
    try:
        d=json.loads(urllib.request.urlopen(req,timeout=120).read().decode())
        print('DEPLOYED',d.get('success'),(d.get('result') or {}).get('url'),flush=True)
    except urllib.error.HTTPError as e:
        print('DEPLOY ERR',e.code,e.read().decode()[:300],flush=True)
