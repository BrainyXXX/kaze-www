# Wspólna geometria dla Blendera i strony: stoki, wyciągi, trasy rowerowe, drzewa, domy
import json,math,numpy as np,cv2
from scipy.ndimage import map_coordinates,gaussian_filter
from scipy.spatial import cKDTree
F='/home/claude/kaze-app/tests/fixtures/'
E=np.load('E.npy').astype(float);N=E.shape[0];S=3000.;R=2720.;ZX=2.35;Z0=470.
lat0,lng0=49.6835,18.9985;kx=111320*math.cos(math.radians(lat0));ky=111195
xy=lambda a,b:((b-lng0)*kx,(a-lat0)*ky)
def ele(x,y):
    x,y=np.asarray(x,float),np.asarray(y,float);r=map_coordinates(E,[np.atleast_1d((S-y)/(2*S)*(N-1)),np.atleast_1d((x+S)/(2*S)*(N-1))],order=1,mode='nearest')
    return float(r[0]) if x.ndim==0 else r
def zz(x,y): return (ele(x,y)-Z0)*ZX
def chaikin(g,k=3):
    g=np.asarray(g,float)
    for _ in range(k):
        if len(g)<3: break
        q=.75*g[:-1]+.25*g[1:];r=.25*g[:-1]+.75*g[1:];m=np.empty((2*len(q),2));m[0::2]=q;m[1::2]=r;g=np.vstack([g[:1],m,g[-1:]])
    return g
def resample(g,step):
    g=np.asarray(g,float);s=np.r_[0,np.cumsum(np.hypot(*np.diff(g,axis=0).T))];n=max(2,int(round(s[-1]/step))+1);t=np.linspace(0,s[-1],n)
    return np.c_[np.interp(t,s,g[:,0]),np.interp(t,s,g[:,1])],s[-1]
d=json.load(open(F+'wow-szczyrk.json'))
runs=[]
for p in d['pistes']:
    g=chaikin([xy(*q) for q in p['geom']]);h,L=resample(g,12)
    wl=np.interp(np.linspace(0,1,len(h)),np.linspace(0,1,len(p['wl'])),gaussian_filter(np.array(p['wl'],float),1.2));wr=np.interp(np.linspace(0,1,len(h)),np.linspace(0,1,len(p['wr'])),gaussian_filter(np.array(p['wr'],float),1.2))
    runs.append(dict(name=p['name'],ref=p.get('ref'),dif=p['difficulty'],len=p['length_m'],top=p['profile'][0],bot=p['profile'][-1],g=h,wl=np.clip(wl*1.35,17,62),wr=np.clip(wr*1.35,17,62)))
lifts=[dict(name=l['name'],kind=l['kind'],a=np.array(xy(*l['geom'][0])),b=np.array(xy(*l['geom'][-1])),lo=l['ele_bottom'],hi=l['ele_top'],len=l['length_m']) for l in d['lifts'] if l['length_m']>150 and 'Snowtub' not in l['name']]
o=json.load(open(F+'osm-rower.json'))['szczyrk'];bikes=[]
for e in o:
    if e['type']=='relation' and e['tags']['name'] in ('Otik','Bestyja','Skrzyczne'):
        segs=[[xy(q['lat'],q['lon']) for q in m['geometry']] for m in e['members'] if m.get('geometry')]
        # sklejanie kawałków końcami
        ch=[segs.pop(0)]
        while segs:
            best=None
            for i,s in enumerate(segs):
                for c in (0,1):
                    for rev in (0,1):
                        t=s[::-1] if rev else s;D=math.dist(ch[-1][-1],t[0]) if c==0 else math.dist(t[-1],ch[-1][0])
                        if best is None or D<best[0]: best=(D,i,c,rev)
            D,i,c,rev=best;s=segs.pop(i);s=s[::-1] if rev else s
            if D>60: ch.append(s)
            elif c==0: ch[-1]=ch[-1]+s[1:]
            else: ch[-1]=s+ch[-1][1:]
        for g in ch:
            g,L=resample(g,14)
            if L<300: continue
            if ele(*g[0])<ele(*g[-1]) and e['tags']['name']!='Skrzyczne': g=g[::-1]
            bikes.append(dict(name=e['tags']['name'],col=e['tags']['colour'],g=g,len=L))
# maska stoków: 2048 px na 5800 m
T=2048;W=5800.
px=lambda g:np.c_[(g[:,0]+W/2)/W*T,(W/2-g[:,1])/W*T]
SS=2;mask=np.zeros((T*SS,T*SS),np.uint8)
def corridor(im,g,wl,wr,v,grow=0):
    t=np.gradient(g,axis=0);t/=np.maximum(np.hypot(*t.T),1e-6)[:,None];n=np.c_[-t[:,1],t[:,0]]
    l=px(g+n*(wl+grow)[:,None])*SS*16;r=px(g-n*(wr+grow)[:,None])*SS*16
    for i in range(len(g)-1): cv2.fillConvexPoly(im,np.array([l[i],l[i+1],r[i+1],r[i]]).round().astype(np.int32),int(v),cv2.LINE_AA,4)
    for e in (0,-1): cv2.circle(im,tuple((px(g[e:][:1])[0]*SS*16).round().astype(int).tolist()),int((wl[e]+wr[e]+2*grow)/2/W*T*SS*16),int(v),-1,cv2.LINE_AA,4)
for r in runs: corridor(mask,r['g'],r['wl'],r['wr'],255)
mask=cv2.GaussianBlur(cv2.resize(mask,(T,T),interpolation=cv2.INTER_AREA),(0,0),1.1)
if __name__=='__main__':
    for b in bikes: print(b['name'],b['col'],round(b['len']),[round(float(v)) for v in (*b['g'][0],*b['g'][-1])],round(float(ele(*b['g'][0]))),round(float(ele(*b['g'][-1]))))
    rng=np.random.default_rng(11)
    allr=np.vstack([r['g'] for r in runs]);wid=np.concatenate([np.maximum(r['wl'],r['wr']) for r in runs]);kr=cKDTree(allr)
    lp=np.vstack([l['a']+(l['b']-l['a'])*np.linspace(0,1,160)[:,None] for l in lifts]);kl=cKDTree(lp)
    road=chaikin([(-2650,-1350),(-1950,-700),(-1880,60),(-1500,650),(-900,1200),(-300,1720),(400,2100),(1100,2480),(1500,2900)],3);road,_=resample(road,20);kd=cKDTree(road)
    bk=cKDTree(np.vstack([b['g'] for b in bikes]))
    def noise(sc,seed):
        q=np.random.default_rng(seed);n=int(2*S/sc)+5;g=q.standard_normal((n,n));return lambda x,y:map_coordinates(g,[(np.asarray(y)+S)/sc+1,(np.asarray(x)+S)/sc+1],order=3)
    n1,n2=noise(520,3),noise(180,4)
    sp=37.;q=np.arange(-R,R,sp);gx,gy=np.meshgrid(q,q*.8660254*1.0);gx=gx+((np.arange(gx.shape[0])%2)*sp/2)[:,None]
    p=np.c_[gx.ravel(),gy.ravel()];yy=np.arange(-R,R,sp*.866);gx,gy=np.meshgrid(q,yy);gx=gx+((np.arange(len(yy))%2)*sp/2)[:,None];p=np.c_[gx.ravel(),gy.ravel()];p+=rng.uniform(-.36,.36,p.shape)*sp
    r=np.hypot(*p.T);p=p[r<R-26]
    dr,ir=kr.query(p);ok=dr>wid[ir]+15
    ok&=kl.query(p)[0]>27
    h=ele(*p.T);dv=kd.query(p)[0];nn=n1(*p.T)*.7+n2(*p.T)*.5
    ok&=(dv>150+170*np.clip(nn+.6,0,2))           # dolina: łąki i domy
    ok&=~((nn>1.05)&(h<980))                       # polany
    ok&=~((h>1205)&(rng.random(len(p))<np.clip((h-1205)/55,0,.93)))
    ok&=bk.query(p)[0]>15
    p=p[ok];h=h[ok];sc=rng.uniform(.8,1.28,len(p))*np.clip(1.12-(h-900)/900,.7,1.1);rot=rng.random(len(p))
    print('drzewa',len(p))
    # domy
    hs=[]
    for i in range(6000):
        k=rng.integers(len(road));c=road[k]+rng.normal(0,1,2)*np.array([95,95])
        if np.hypot(*c)>R-60 or kr.query(c)[0]<75 or kl.query(c)[0]<45 or kd.query(c)[0]<24: continue
        if hs and min(math.dist(c,z[:2]) for z in hs)<46: continue
        if ele(*c)>720: continue
        t=road[min(k+1,len(road)-1)]-road[max(k-1,0)];a=math.atan2(t[1],t[0])+rng.choice([0,math.pi/2])+rng.normal(0,.12);hs.append((c[0],c[1],a,rng.uniform(.8,1.25)))
        if len(hs)>=150: break
    hs=np.array(hs);print('domy',len(hs))
    # lampy przy oświetlonych stokach
    lm=[]
    for r in runs:
        if r['ref'] in ('11','4','5','1','3','8') or (r['ref'] or '').startswith('3,'):
            g=r['g'];t=np.gradient(g,axis=0);t/=np.hypot(*t.T)[:,None];nrm=np.c_[-t[:,1],t[:,0]]
            for i in range(4,len(g)-2,11):
                c=g[i]+nrm[i]*(r['wl'][i]+6)
                if not lm or min(math.dist(c,z) for z in lm)>95: lm.append(tuple(c))
    lm=np.array(lm);print('lampy',len(lm))
    np.savez('sadzonki.npz',p=p,sc=sc,rot=rot,h=hs,lamp=lm,road=road)
    dbg=cv2.cvtColor(cv2.resize(mask,(1000,1000)),cv2.COLOR_GRAY2BGR);k=1000/T
    for a in p: cv2.circle(dbg,tuple(int(v*k) for v in px(a[None])[0]),1,(60,120,40),-1)
    for a in hs: cv2.circle(dbg,tuple(int(v*k) for v in px(a[None,:2])[0]),3,(60,60,230),-1)
    for a in lm: cv2.circle(dbg,tuple(int(v*k) for v in px(a[None])[0]),2,(0,220,255),-1)
    for l in lifts: cv2.line(dbg,*[tuple(int(v*k) for v in px(l[c][None])[0]) for c in 'ab'],(255,160,0),1)
    for b in bikes: cv2.polylines(dbg,[(px(b['g'])*k).astype(np.int32)],False,(200,80,220),2)
    cv2.circle(dbg,(500,500),int(R/W*1000),(200,200,200),1);cv2.imwrite('plan.png',dbg)
