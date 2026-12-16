"""Truncation variants of the bge-m3 vectors: information loss, and the tuned-set retrieval check."""
import json, time, random, collections
import numpy as np

t0=time.time()
raw=json.load(open('/tmp/cl/pilot/embeddings.json'))
print('product vectors: %d in %.1f s'%(len(raw),time.time()-t0))
allrows=json.load(open('/tmp/cl/pilot/full18067.json'))
removed=set()
for line in open('/downloads/dedup_removed.tsv').read().strip().split('\n')[1:]:
    removed.add(line.split('\t')[0])
for line in open('/downloads/deleted_meaningless.tsv').read().strip().split('\n')[1:]:
    removed.add(line.split('\t')[0])
served=[r for r in allrows if str(r['id']) not in removed]
ids=[str(r['id']) for r in served]
ids=[i for i in ids if i in raw]
print('served rows with a vector: %d'%len(ids))
M=np.array([raw[i] for i in ids],dtype=np.float32)
print('matrix', M.shape, '%.1f MB'%(M.nbytes/1e6))
def norm(X):
    n=np.linalg.norm(X,axis=1,keepdims=True); n[n==0]=1; return X/n
M=norm(M)
idx={i:k for k,i in enumerate(ids)}

V={'1024 full':M}
V['256 truncate']=norm(M[:,:256].copy())
# PCA fitted on the same vectors
mu=M.mean(axis=0,keepdims=True)
X=M-mu
C=(X.T@X)/len(X)
w,Vc=np.linalg.eigh(C)
order=np.argsort(w)[::-1][:256]
P=Vc[:,order]
V['256 pca']=norm((X@P).astype(np.float32))
print('variance kept by 256 pca components: %.1f%%'%(100*w[order].sum()/w.sum()))

# 1. information loss without any query: do the nearest neighbours survive?
random.seed(5)
sample=random.sample(range(len(ids)),400)
def topn(mat,k,rows):
    out={}
    for r in rows:
        s=mat@mat[r]
        out[r]=set(np.argsort(-s)[1:k+1].tolist())
    return out
base=topn(M,10,sample)
print('\nneighbour agreement against the 1024-dim space, top 10 over 400 sampled products:')
for name,mat in V.items():
    if name=='1024 full': continue
    t=topn(mat,10,sample)
    agree=sum(len(base[r]&t[r]) for r in sample)/(10*len(sample))
    print('   %-14s keeps %.1f%% of the neighbours'%(name,100*agree))

# 2. the tuned set, the only queries we hold vectors for
Q=json.load(open('/tmp/cl/pilot/qvecs.json'))
qs=[x for x in json.load(open('/tmp/cl/questions.json')) if x.get('exp_id')]
pairs=[]
for x in qs:
    v=Q.get(x['q'])
    if not v: continue
    e=str(x['exp_id'])
    if e not in idx: continue
    pairs.append((x['q'],np.array(v,dtype=np.float32),e))
print('\ntuned questions with a query vector and a served expected product: %d'%len(pairs))
print('\nvector-only retrieval on the tuned set (a relative comparison, not a headline):')
for name,mat in V.items():
    if name=='1024 full': pass
    t1=t10=0
    for q,v,e in pairs:
        v=v.astype(np.float32)
        if name=='256 truncate': v=norm(v[:256].reshape(1,-1))[0]
        elif name=='256 pca': v=norm(((v-mu[0])@P).reshape(1,-1))[0]
        else: v=norm(v.reshape(1,-1))[0]
        s=mat@v
        order=np.argsort(-s)[:10]
        if ids[order[0]]==e: t1+=1
        if e in [ids[o] for o in order]: t10+=1
    print('   %-14s top1 %2d/%d (%.1f%%) · top10 %2d/%d (%.1f%%)'%(name,t1,len(pairs),100*t1/len(pairs),t10,len(pairs),100*t10/len(pairs)))
print('\ntotal %.1f s'%(time.time()-t0))
