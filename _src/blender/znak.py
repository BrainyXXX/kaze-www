# Znak Kaze wycięty w śniegu, cztery ślady nart schodzą się w różowej kropce: python3 znak.py plik W H spp [tel]
import bpy,sys,math,re,numpy as np,time,cv2
from mathutils import Vector
from scena import mesh,obj,mat,sundir,tree_mesh
from scipy.ndimage import gaussian_filter,map_coordinates,distance_transform_edt
out,W,H,spp=sys.argv[1],*map(int,sys.argv[2:5]);tel=len(sys.argv)>5
src=open('/home/claude/kaze-www/_src/znak-sciezki.txt').read().split('\n')  # 1: K, dalej ślady
def flat(d,n=26):
    tk=re.findall(r'[MLCSZ]|-?\d+\.?\d*',d);out=[];cur=[];i=0;p=None;c2=None;cmd=None
    while i<len(tk):
        if tk[i] in 'MLCSZ':
            cmd=tk[i];i+=1
            if cmd=='Z': 
                if cur: out.append(cur);cur=[]
                continue
        f=lambda k:[float(v) for v in tk[i:i+k]]
        if cmd=='M':
            if cur: out.append(cur)
            p=f(2);cur=[p];i+=2;cmd='L';c2=p
        elif cmd=='L': p=f(2);cur.append(p);i+=2;c2=p
        else:
            if cmd=='C': a=f(6);i+=6;c1,cc,e=a[:2],a[2:4],a[4:]
            else: a=f(4);i+=4;c1=[2*p[0]-c2[0],2*p[1]-c2[1]];cc,e=a[:2],a[2:]
            for t in np.linspace(0,1,n)[1:]: cur.append([(1-t)**3*p[q]+3*(1-t)**2*t*c1[q]+3*(1-t)*t*t*cc[q]+t**3*e[q] for q in (0,1)])
            p,c2=e,cc
    if cur: out.append(cur)
    return out
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES'
# układ: jednostki SVG 0..600 -> 0.02 na jednostkę (znak ok. 6 na 6)
U=.02;gx,gy=1500,1300;x=np.linspace(-13,13,gx);y=np.linspace(-9,14,gy);XX,YY=np.meshgrid(x,y);SS=2
def px(q): q=np.asarray(q,float);X=(q[:,0]-300)*U;Y=(300-q[:,1])*U;return np.c_[(X+13)/26*(gx-1),(Y+9)/23*(gy-1)]
def noise(s,seed):
    g=np.random.default_rng(seed).standard_normal((400,400));return map_coordinates(g,[(YY/s+200)%396,(XX/s+200)%396],order=3)
K=np.zeros((gy,gx),np.uint8);cv2.fillPoly(K,[np.round(px(c)*16).astype(np.int32) for c in flat(src[0])],255,cv2.LINE_8,4)
cell=26/(gx-1);d=distance_transform_edt(K>0)*cell-distance_transform_edt(K==0)*cell
sink=np.clip((d+.03)/.16,0,1);sink=sink*sink*(3-2*sink)
Z=.10*noise(4.2,1)+.028*noise(1.1,2)+.006*noise(.25,3)*(1-sink)+.0022*noise(.07,4)
cor=np.sin((XX*.85+YY*.53)*2*math.pi/.17)*.011*sink
Z=Z*(1-.75*sink)-.24*sink+cor+.05*np.exp(-((d+.10)/.09)**2)
# ślady: dwie narty, lekko skręcające
for i,l in enumerate(src[1:5]):
    c=np.array(flat(l)[0]);t=np.gradient(c,axis=0);t/=np.hypot(*t.T)[:,None];n=np.c_[-t[:,1],t[:,0]]
    for s in (-1,1):
        m=np.zeros((gy,gx),np.uint8);cv2.polylines(m,[np.round(px(c+n*s*5.2)*16).astype(np.int32)],False,255,1,cv2.LINE_8,4);dd=distance_transform_edt(m==0)*cell
        Z+=(-.085*np.exp(-(dd/.055)**4)+.028*np.exp(-((dd-.115)/.045)**2))*(1-sink)
r=np.hypot(XX-(250-300)*U,YY);Z=np.where(r<.95,Z*(1-np.clip((.95-r)/.12,0,1))-.36*np.clip((.95-r)/.12,0,1),Z)
idx=np.arange(gx*gy).reshape(gy,gx);F=np.c_[idx[:-1,:-1].ravel(),idx[:-1,1:].ravel(),idx[1:,1:].ravel(),idx[1:,:-1].ravel()]
sn=mat('snieg',(.88,.91,.96),.6);b=sn.node_tree.nodes['Principled BSDF'];b.inputs['Subsurface Weight'].default_value=.25;b.inputs['Subsurface Radius'].default_value=(.06,.08,.12);b.inputs['Subsurface Scale'].default_value=.5;b.inputs['Specular IOR Level'].default_value=.2
g=obj('snieg',mesh('snieg',np.c_[XX.ravel(),YY.ravel(),Z.ravel()],F));g.data.materials.append(sn)
# kropka: miejsce zbiórki, świecąca
bpy.ops.mesh.primitive_uv_sphere_add(segments=96,ring_count=48,radius=.80,location=((250-300)*U,0,-.12));o=bpy.context.object;o.scale=(1,1,.62);bpy.ops.object.shade_smooth()
m=bpy.data.materials.new('kropka');m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(.95,.22,.38,1);b.inputs['Roughness'].default_value=.28;b.inputs['Emission Color'].default_value=(1.,.17,.33,1);b.inputs['Emission Strength'].default_value=.62;o.data.materials.append(m)
l=bpy.data.lights.new('p','POINT');l.energy=70;l.color=(1.,.34,.48);l.shadow_soft_size=.7;q=bpy.data.objects.new('p',l);sc.collection.objects.link(q);q.location=((250-300)*U,0,1.25)
l=bpy.data.lights.new('k','SUN');l.energy=1.5;l.angle=math.radians(1.2);l.color=(.50,.66,1.);q=bpy.data.objects.new('k',l);sc.collection.objects.link(q);q.rotation_euler=(-sundir(302,17)).to_track_quat('-Z','Y').to_euler()
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.045,.13,.62,1);w.node_tree.nodes['Background'].inputs[1].default_value=.42
from kadr import snowtree
st=snowtree();rg=np.random.default_rng(5);v,f=tree_mesh(14,4);tm=mesh('sw',v,f,False);tm.materials.append(st)
for i in range(130):
    X_,Y_=rg.uniform(-13,13),rg.uniform(6.6,13.8)
    h=rg.uniform(1.6,2.9);o=obj('sw',tm);o.location=(X_,Y_,-.1);o.scale=(h,h,h);o.rotation_euler=(0,0,rg.uniform(0,6))
c=bpy.data.cameras.new('k');co=bpy.data.objects.new('k',c);sc.collection.objects.link(co)
if tel: co.location=(.45,-5.8,15.4);t=Vector((.5,.1,0));c.lens=50
else: co.location=(-2.3,-6.6,17.6);t=Vector((-2.15,.30,0));c.lens=41
co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler();c.sensor_width=36;c.dof.use_dof=True;c.dof.focus_distance=(Vector((-1,0,0))-co.location).length;c.dof.aperture_fstop=1.2;sc.camera=co
sc.render.resolution_x=W;sc.render.resolution_y=H;cy=sc.cycles;cy.samples=spp;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE';cy.max_bounces=4;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.view_settings.exposure=-.05;sc.render.image_settings.file_format='PNG';sc.render.filepath=out
t0=time.time();bpy.ops.render.render(write_still=True);print('GOTOWE',round(time.time()-t0,1))
