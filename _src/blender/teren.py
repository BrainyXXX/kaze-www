# Teren ośrodka Szczyrk: prawdziwe wysokości wzdłuż tras i wyciągów (dane apki, OSM/OpenSkiMap) + wymodelowana reszta
import json,math,subprocess,numpy as np
from scipy.interpolate import RBFInterpolator
from scipy.ndimage import gaussian_filter,map_coordinates
F='/home/claude/kaze-app/tests/fixtures/'
d=json.load(open(F+'wow-szczyrk.json'));lat0,lng0=49.6835,18.9985
kx=111320*math.cos(math.radians(lat0));ky=111195
def xy(a,b): return ((b-lng0)*kx,(a-lat0)*ky)
P=[]
for p in d['pistes']:
    g=np.array([xy(*q) for q in p['geom']]);s=np.r_[0,np.cumsum(np.hypot(*np.diff(g,axis=0).T))]
    t=np.linspace(0,s[-1],len(p['profile']))
    P+=list(zip(np.interp(t,s,g[:,0]),np.interp(t,s,g[:,1]),p['profile']))
for l in d['lifts']:
    if l['length_m']<300: continue
    a,b=xy(*l['geom'][0]),xy(*l['geom'][-1]);P+=[(*a,l['ele_bottom']),(*b,l['ele_top'])]
P=np.array(P,float);keep=[]
for i,p in enumerate(P):
    if all(math.hypot(*(p[:2]-P[j][:2]))>55 for j in keep): keep.append(i)
R=P[keep];print('punkty',len(P),len(R))
C=np.array([ # orientacyjna rzeźba poza ośrodkiem: grzbiet, dolina Żylicy, stoki naprzeciwko
 (2313,110,1257),(2750,150,1130),(3000,900,900),(2750,1700,760),(2000,1500,900),(1500,900,960),(2900,-900,1010),(2300,-1200,1060),(3000,-2000,820),
 (1000,-1500,1165),(900,-2300,1130),(700,-3000,1100),(1900,-2300,900),(0,-1900,960),(-200,-2700,930),(-1000,-2200,790),(-1000,-3000,860),(-1900,-2100,740),(-2300,-3000,800),
 (-2700,-1500,680),(-1950,-700,648),(-1900,100,640),(-1500,650,622),(-900,1200,602),(-300,1750,580),(400,2100,556),(1100,2500,530),(1700,3000,505),
 (-2700,-400,790),(-3000,500,900),(-2600,1300,900),(-2000,1900,830),(-1200,2400,790),(-400,2900,740),(300,3000,640),(-3000,2600,950),(-2000,3000,900),
 (800,1500,720),(1300,1900,660),(2200,2500,600),(3000,2900,560),(3000,-3000,700)],float)
Q=np.vstack([R,C]);sm=np.r_[np.full(len(R),1e-3),np.full(len(C),.4)]
S=3000;N=600;ax=np.linspace(-S,S,N);X,Y=np.meshgrid(ax,ax[::-1])
rb=RBFInterpolator(Q[:,:2]/1000,Q[:,2],kernel='thin_plate_spline',smoothing=sm,neighbors=90)
H=rb(np.c_[X.ravel(),Y.ravel()]/1000).reshape(N,N);H=gaussian_filter(H,3)
rng=np.random.default_rng(5)
def noise(sc):
    n=int(2*S/sc)+4;g=rng.standard_normal((n,n));q=np.linspace(0,n-3.001,N);a,b=np.meshgrid(q,q,indexing='ij');return map_coordinates(g,[a+1,b+1],order=3)
D=np.zeros((N,N))
for sc,am in ((1250,46),(620,21),(300,6),(130,1.6)): D+=am*(1-2*np.abs(np.tanh(noise(sc)*.8)))*(1 if sc>500 else .8)
D=gaussian_filter(D,5)
from scipy.spatial import cKDTree
dist=cKDTree(P[:,:2]).query(np.c_[X.ravel(),Y.ravel()])[0].reshape(N,N);far=1-np.exp(-(dist/330)**2)
H=H+D*(.18+.82*far)
H.astype(np.float32).tofile('h.f32');subprocess.run(['./erode','h.f32',str(N),'160000',str(2*S/(N-1))],check=True)
E=np.fromfile('h.f32',np.float32).reshape(N,N).astype(float);E=gaussian_filter(E,1.8);print('erozja',np.abs(E-H).mean(),np.abs(E-H).max())
def at(M,x,y): return map_coordinates(M,[(S-np.asarray(y))/(2*S)*(N-1),(np.asarray(x)+S)/(2*S)*(N-1)],order=1)
# dociągnięcie do prawdziwych wysokości na trasach
for _ in range(3):
    r=R[:,2]-at(E,R[:,0],R[:,1]);Z=np.vstack([np.c_[R[:,:2],r],np.c_[C[:,:2],np.zeros(len(C))]])
    E+=RBFInterpolator(Z[:,:2]/1000,Z[:,2],kernel='linear',smoothing=.02,neighbors=40)(np.c_[X.ravel(),Y.ravel()]/1000).reshape(N,N)
    E=E*.5+gaussian_filter(E,1.1)*.5
near=np.exp(-(dist/85)**2);E=E*(1-near)+gaussian_filter(E,3.2)*near   # wyrównane stoki
r=P[:,2]-at(E,P[:,0],P[:,1]);print('błąd na trasach m: śr',np.abs(r).mean(),'p95',np.percentile(np.abs(r),95),'zakres',E.min(),E.max())
np.save('E.npy',E.astype(np.float32))
from PIL import Image
gy,gx=np.gradient(E,2*S/(N-1));L=np.clip(.55+(-gx*.8+gy*.8)*1.3,0,1)
im=(L*255).astype(np.uint8);Image.fromarray(im).resize((900,900)).save('podglad.png')
