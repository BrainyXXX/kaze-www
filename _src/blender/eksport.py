# Dane i tekstury dla strony -> ../kaze-www/gora/
import json,gzip,struct,math,os,sys,numpy as np,cv2,exr
import dane as G
from PIL import Image
from scipy.ndimage import gaussian_filter,distance_transform_edt
O='/home/claude/kaze-www/gora/';os.makedirs(O,exist_ok=True)
D=np.load('sadzonki.npz');K=1000.
# wysokości: siatka 401x401 na 5800 m, uint16 w decymetrach (już z przewyższeniem)
N=401;q=np.linspace(-2900,2900,N);X,Y=np.meshgrid(q,q[::-1]);H=np.round(G.zz(X.ravel(),Y.ravel()).reshape(N,N)*10).astype(np.int32)
d=H.copy();d[:,1:]-=H[:,:-1];d[1:,0]-=H[:-1,0]
def planes(a): a=(a&0xffff).astype(np.uint16).ravel();return (a&255).astype(np.uint8).tobytes()+(a>>8).astype(np.uint8).tobytes()
hb=planes(d)
v=np.load('drzewa.npz')['o'];p=D['p']
mort=np.array([sum((((int(a)>>b)&1)<<(2*b))|(((int(c)>>b)&1)<<(2*b+1)) for b in range(10)) for a,c in ((p+2900)/5800*1023)]);o=np.argsort(mort);p=p[o];v=v[o];sc=D['sc'][o];ro=D['rot'][o]
u=np.round((p+2900)/5800*65535).astype(np.uint16)
bits=np.zeros(len(p),np.uint16)
for i in range(8): bits|=(np.round(v[:,i]*3).astype(np.uint16)<<(2*i))
du=np.diff(np.r_[np.zeros((1,2),int),u.astype(int)],axis=0)
tb=planes(du[:,0])+planes(du[:,1])+np.round(sc*150).astype(np.uint8).tobytes()+np.round(ro*255).astype(np.uint8).tobytes()+planes(bits)+np.round(v[:,8]*255).astype(np.uint8).tobytes()+np.round(v[:,9]*255).astype(np.uint8).tobytes()
def pl(g,st):
    g,_=G.resample(g,st);return [int(round(a)) for q in g for a in q]
runs=[dict(n=r['name'],r=r['ref'],d=r['dif'],l=r['len'],t=round(r['top']),b=round(r['bot']),g=pl(r['g'],26)) for r in G.runs]
lifts=[dict(n=l['name'],k=l['kind'],l=l['len'],lo=l['lo'],hi=l['hi'],g=[int(round(a)) for q in (l['a'],l['b']) for a in q]) for l in G.lifts]
bikes=[]
for b in G.bikes:
    g=G.resample(b['g'],24)[0];ins=np.hypot(*g.T)<G.R-15
    # fragmenty w obrębie makiety
    i=0
    while i<len(g):
        if not ins[i]: i+=1;continue
        j=i
        while j<len(g) and ins[j]: j+=1
        if j-i>8: bikes.append(dict(n=b['name'],c=b['col'],l=round(b['len']),g=[int(round(a)) for q in g[i:j] for a in q]))
        i=j
J=dict(N=N,W=5800,R=G.R,ZX=G.ZX,Z0=G.Z0,trees=len(p),hb=len(hb),tb=len(tb),runs=runs,lifts=lifts,bikes=bikes,
 houses=[[round(float(a),2 if i>1 else 0) for i,a in enumerate(h)] for h in D['h']],lamps=[[round(float(a)) for a in l] for l in D['lamp']])
j=json.dumps(J,ensure_ascii=False,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
raw=struct.pack('<I',len(j))+j+hb+tb;z=gzip.compress(raw,9);open(O+'gora.bin','wb').write(z);print('gora.bin',len(raw),len(z))
# światło: gamma 2.2, szarość
def dil(a,al):
    m=al<.98;i=distance_transform_edt(m,return_distances=False,return_indices=True);return a[tuple(i)]
S={}
for k in 'ABCDSL':
    a=exr.read(f'lm_{k}.exr');g=a[...,:3].mean(2)/.85;al=a[...,3];g=np.where(al>.01,g/np.maximum(al,.01),0);g=dil(g,al);mx=float(np.percentile(g[al>.5],99.97));S[k]=round(mx,4)
    im=(np.clip(g/mx,0,1)**(1/2.2)*255+.5).astype(np.uint8)
    for T,s,qu in ((2048,'',62),(1024,'-m',66)):
        q=im if T==2048 else cv2.resize(im,(T,T),interpolation=cv2.INTER_AREA);Image.fromarray(q).convert('RGB').save(f'{O}s-{k.lower()}{s}.webp',quality=qu,method=6)
print('skale',S)
# stoki: maska, odległość od osi (sztruks), gęstość lasu
Image.fromarray(G.mask).convert('RGB').save(O+'stok.webp',quality=70,method=6);Image.fromarray(cv2.resize(G.mask,(1024,1024),interpolation=cv2.INTER_AREA)).convert('RGB').save(O+'stok-m.webp',quality=74,method=6)
T=1024;off=np.full((T,T),0.,np.float32);best=np.full((T,T),1e9,np.float32);yy,xx=np.mgrid[0:T,0:T];mx=(xx+.5)/T*G.W-G.W/2;my=G.W/2-(yy+.5)/T*G.W
from scipy.spatial import cKDTree
gs=np.vstack([r['g'] for r in G.runs]);ts=np.vstack([np.gradient(r['g'],axis=0) for r in G.runs]);ts/=np.hypot(*ts.T)[:,None]
dd,ii=cKDTree(gs).query(np.c_[mx.ravel(),my.ravel()]);r=np.c_[mx.ravel(),my.ravel()]-gs[ii];side=(-ts[ii,1]*r[:,0]+ts[ii,0]*r[:,1]);off=np.clip(side/160+.5,0,1).reshape(T,T)
Image.fromarray((off*255).astype(np.uint8)).convert('RGB').save(O+'os.webp',quality=88,method=6)
F=np.zeros((512,512),np.float32);k=np.floor((np.c_[p[:,0]+2900,2900-p[:,1]])/5800*512).astype(int);np.add.at(F,(k[:,1],k[:,0]),1);F=gaussian_filter(F,3.2);F=np.clip(F/np.percentile(F,80),0,1)
Image.fromarray((F*255).astype(np.uint8)).convert('RGB').save(O+'las.webp',quality=60,method=6)
json.dump(S,open('skale.json','w'))
print(sorted((os.path.getsize(O+f)//1024,f) for f in os.listdir(O)))
