import json,os,sys,hashlib,base64,urllib.request,urllib.error,time,uuid
ACC='219423902723dc3f9f042ebc8a9d6516'; PROJ='cashloop'
TOKEN=open('/tmp/cf.env').read().split('=',1)[1].strip()
state='/tmp/upload_state.json'
st=json.load(open(state))
ROOT='/tmp/site'
files=[]
for dp,_,fs in os.walk(ROOT):
    for f in fs:
        full=os.path.join(dp,f); files.append(('/'+os.path.relpath(full,ROOT),full))
files.sort()
missing=[r for r,_ in files if r not in st['manifest']]
print('missing before deploy',len(missing))
man={r:st['manifest'][r] for r,_ in files if r in st['manifest']}
print('manifest entries',len(man),'of',len(files))
# multipart form-data body
boundary='----cashloop'+uuid.uuid4().hex
parts=[]
def field(name,value):
    parts.append(('--'+boundary+'\r\nContent-Disposition: form-data; name="'+name+'"\r\n\r\n'+value+'\r\n').encode())
field('manifest',json.dumps(man))
field('branch','main')
field('commit_message','static storefront with local product photos')
body=b''.join(parts)+('--'+boundary+'--\r\n').encode()
req=urllib.request.Request('https://api.cloudflare.com/client/v4/accounts/%s/pages/projects/%s/deployments'%(ACC,PROJ),
    data=body,method='POST',
    headers={'Authorization':'Bearer '+TOKEN,'Content-Type':'multipart/form-data; boundary='+boundary})
try:
    r=urllib.request.urlopen(req,timeout=120); d=json.loads(r.read().decode())
    res=d.get('result') or {}
    print('success',d.get('success'),'url',res.get('url'),'stage',(res.get('latest_stage') or {}).get('name'),(res.get('latest_stage') or {}).get('status'))
except urllib.error.HTTPError as e:
    print('ERR',e.code,e.read().decode()[:500])
