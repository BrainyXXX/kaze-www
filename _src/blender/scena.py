# Blender (bpy): scena makiety. Użycie: python3 scena.py swiatlo [T] [spp]
import bpy,sys,math,numpy as np,time,os
sys.argv=sys.argv if len(sys.argv)>1 else ['x','swiatlo']
import dane as G
from mathutils import Vector,Matrix
K=1000.
def disc(NR,R):
    # koncentryczny dysk: pierścień i ma 6i punktów, trójkąty podobnej wielkości
    V=[(0.,0.)];off=[0]
    for i in range(1,NR+1):
        off.append(len(V));a=np.arange(6*i)*2*math.pi/(6*i);V+=list(zip(np.cos(a)*R*i/NR,np.sin(a)*R*i/NR))
    V=np.array(V);F=[]
    for i in range(1,NR+1):
        n,m=6*i,6*(i-1);o,q=off[i],off[i-1]
        for s in range(6):
            for j in range(i):
                a=o+(s*i+j)%n;b=o+(s*i+j+1)%n;c=q+((s*(i-1)+j)%m if m else 0);F.append((a,b,c))
                if j<i-1: d=q+(s*(i-1)+j+1)%m;F.append((c,b,d))
    return V,np.array(F)
def mesh(name,v,f,smooth=True):
    m=bpy.data.meshes.new(name);v=np.asarray(v,np.float32);f=np.asarray(f,np.int32)
    m.vertices.add(len(v));m.vertices.foreach_set('co',v.ravel());n=f.shape[1]
    m.loops.add(f.size);m.loops.foreach_set('vertex_index',f.ravel());m.polygons.add(len(f));m.polygons.foreach_set('loop_start',np.arange(0,f.size,n,dtype=np.int32))
    if smooth: m.polygons.foreach_set('use_smooth',np.ones(len(f),bool))
    m.update(calc_edges=True);return m
def obj(name,m,col=None):
    o=bpy.data.objects.new(name,m);(col or bpy.context.scene.collection).objects.link(o);return o
def mat(name,c,rough=.9,em=0):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=rough;b.inputs['Specular IOR Level'].default_value=0
    if em: b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=em
    return m
def tree_mesh(seg=7,seed=1,cones=3):
    r=np.random.default_rng(seed);V,F=[],[]
    prof=[(0.10,.30,.52),(.33,.235,.76),(.58,.15,1.0)] if cones==3 else [(.1,.3,.62),(.42,.19,1.0)]
    for z0,rad,z1 in prof:
        o=len(V);ph=r.uniform(0,1)
        for i in range(seg):
            a=(i+ph)*2*math.pi/seg;q=rad*r.uniform(.84,1.14);V.append((math.cos(a)*q,math.sin(a)*q,z0-r.uniform(0,.05)))
        V.append((0,0,z1));V.append((0,0,z0+.05));t,b=o+seg,o+seg+1
        for i in range(seg): F.append((o+i,o+(i+1)%seg,t));F.append((o+(i+1)%seg,o+i,b))
    return np.array(V),np.array(F)
def house_mesh():
    V=np.array([(-.5,-.35,0),(.5,-.35,0),(.5,.35,0),(-.5,.35,0),(-.5,-.35,.38),(.5,-.35,.38),(.5,.35,.38),(-.5,.35,.38),(-.5,0,.78),(.5,0,.78),
                (-.58,-.45,.32),(.58,-.45,.32),(.58,0,.84),(-.58,0,.84),(-.58,.45,.32),(.58,.45,.32)],float)
    F=[(0,1,5),(0,5,4),(2,3,7),(2,7,6),(1,2,6),(1,6,5),(5,6,9),(3,0,4),(3,4,7),(4,8,7),(10,11,12),(10,12,13),(14,13,12),(14,12,15)]
    return V,np.array(F)
def build(NR=420,web_tree=True):
    bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.device='CPU'
    snow=mat('snieg',(.85,.85,.85));dark=mat('las',(.05,.09,.085));wall=mat('dom',(.35,.24,.17))
    V,F=disc(NR,G.R);z=G.zz(V[:,0],V[:,1]);t=obj('teren',mesh('teren',np.c_[V,z]/K,F));t.data.materials.append(snow)
    D=np.load('sadzonki.npz');occ=[]
    tv,tf=tree_mesh();tms=[]
    for s in (1,2,3):
        v,f=tree_mesh(7,s);m=mesh(f'swierk{s}',v,f,False);m.materials.append(dark);tms.append(m)
    zt=G.zz(*D['p'].T)
    for i,(p,s,r) in enumerate(zip(D['p'],D['sc'],D['rot'])):
        o=obj('t',tms[i%3]);h=60*s/K;o.location=(p[0]/K,p[1]/K,zt[i]/K-.002);o.scale=(h,h,h);o.rotation_euler=(0,0,r*6.283);occ.append(o)
    hv,hf=house_mesh();hm=mesh('dom',hv,hf,False);hm.materials.append(wall)
    for x,y,a,s in D['h']:
        o=obj('d',hm);o.location=(x/K,y/K,float(G.zz(x,y))/K-.004);o.scale=(.046*s,)*3;o.rotation_euler=(0,0,a);occ.append(o)
    return sc,t,occ,D
SUNS={'A':(62,13),'B':(42,31),'C':(262,50),'D':(243,14)}  # azymut, wysokość: świt, rano, południe, popołudnie
def sundir(az,alt):
    a,h=math.radians(az),math.radians(alt);return Vector((math.sin(a)*math.cos(h),math.cos(a)*math.cos(h),math.sin(h)))
def lightsetup(sc,D):
    L={}
    for k,(az,alt) in SUNS.items():
        l=bpy.data.lights.new(k,'SUN');l.energy=math.pi;l.angle=math.radians(2.4);o=bpy.data.objects.new(k,l);sc.collection.objects.link(o);o.rotation_euler=(-sundir(az,alt)).to_track_quat('-Z','Y').to_euler();L[k]=[o]
    L['L']=[]
    for x,y in D['lamp']:
        l=bpy.data.lights.new('lampa','SPOT');l.energy=.055;l.spot_size=math.radians(140);l.spot_blend=.9;l.shadow_soft_size=.008;o=bpy.data.objects.new('lampa',l);sc.collection.objects.link(o)
        o.location=(x/K,y/K,float(G.zz(x,y))/K+.075);o.rotation_euler=(0,0,0);L['L'].append(o)
    w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;L['S']=w.node_tree.nodes['Background']
    return L
def only(L,k):
    for q,v in L.items():
        if q=='S': v.inputs[0].default_value=(1,1,1,1);v.inputs[1].default_value=1. if k=='S' else 0.
        else:
            for o in v: o.hide_render=(q!=k)
if __name__=='__main__' and sys.argv[1]=='swiatlo':
    T=int(sys.argv[2]) if len(sys.argv)>2 else 512;spp=int(sys.argv[3]) if len(sys.argv)>3 else 16
    sc,t,occ,D=build();L=lightsetup(sc,D)
    for o in occ: o.visible_camera=False
    c=bpy.data.cameras.new('c');c.type='ORTHO';c.ortho_scale=G.W/K;co=bpy.data.objects.new('c',c);sc.collection.objects.link(co);co.location=(0,0,10);c.clip_end=50;sc.camera=co
    sc.render.resolution_x=sc.render.resolution_y=T;sc.render.film_transparent=True;cy=sc.cycles;cy.samples=spp;cy.use_adaptive_sampling=False;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE';cy.max_bounces=3;cy.diffuse_bounces=3;cy.use_light_tree=True;sc.render.use_persistent_data=True
    sc.view_settings.view_transform='Raw';sc.render.image_settings.file_format='OPEN_EXR';sc.render.image_settings.color_mode='RGBA';sc.render.image_settings.color_depth='16'
    for k in (sys.argv[4] if len(sys.argv)>4 else 'ABCDSL'):
        only(L,k);t0=time.time();sc.render.filepath=f'/home/claude/gora/lm_{k}.exr';bpy.ops.render.render(write_still=True);print('GOTOWE',k,round(time.time()-t0,1),flush=True)
