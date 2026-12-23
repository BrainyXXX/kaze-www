# Cztery telefony z prawdziwymi ekranami aplikacji wbite w śnieg: python3 telefony.py jezyk plik W H spp
import bpy,sys,math,numpy as np,time,os
from mathutils import Vector
from scena import mesh,obj,mat,tree_mesh,sundir
from scipy.ndimage import gaussian_filter,map_coordinates
from PIL import Image,ImageDraw
lang,out,W,H,spp=sys.argv[1],sys.argv[2],*map(int,sys.argv[3:6])
PW,PH,PT,RAD=.715,1.55,.082,.125
X=[-1.86,-.62,.62,1.86];TW=[-7,5,-4,8];TX=[4,-3,2.5,-2];LEAN=[-9,-7,-11,-8]
bpy.ops.wm.read_factory_settings(use_empty=True);sc=bpy.context.scene;sc.render.engine='CYCLES'
def noise(X_,Y_,sc_,seed):
    g=np.random.default_rng(seed).standard_normal((400,400));return map_coordinates(g,[(Y_/sc_+200)%396,(X_/sc_+200)%396],order=3)
# śnieg
nx,ny=900,740;x=np.linspace(-9,9,nx);y=np.concatenate([np.linspace(-6.4,1.6,520),np.linspace(1.62,16,220)]);XX,YY=np.meshgrid(x,y)
Z=.10*noise(XX,YY,1.9,1)+.035*noise(XX,YY,.7,2)+.010*noise(XX,YY,.22,3)+.0035*noise(XX,YY,.06,4)+np.clip(YY-2,0,None)*.10+.25*np.exp(-((YY-7)/2.6)**2)*(1+.4*noise(XX,YY,3.2,5))
for px in X:
    d=np.hypot((XX-px)/.62,(YY-.02)/.24);Z+=.040*np.exp(-(d-1.05)**2/.10)*(1+.5*noise(XX,YY,.12,6)*.4)-.03*np.exp(-d**2/.25)
base=lambda px:float(map_coordinates(Z,[[np.interp(0,y,np.arange(ny))],[np.interp(px,x,np.arange(nx))]],order=1)[0])
idx=np.arange(nx*ny).reshape(ny,nx);F=np.c_[idx[:-1,:-1].ravel(),idx[:-1,1:].ravel(),idx[1:,1:].ravel(),idx[1:,:-1].ravel()]
sn=mat('snieg',(.90,.92,.95),.55);b=sn.node_tree.nodes['Principled BSDF'];b.inputs['Subsurface Weight'].default_value=.35;b.inputs['Subsurface Radius'].default_value=(.05,.07,.10);b.inputs['Subsurface Scale'].default_value=.6;b.inputs['Specular IOR Level'].default_value=.25
g=obj('snieg',mesh('snieg',np.c_[XX.ravel(),YY.ravel(),Z.ravel()],F));g.data.materials.append(sn)
# telefon: zaokrąglona płyta z fazą
def slab(w,h,t,r,bev,n=14):
    P=[]
    for cx,cz,a0 in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(n+1): a=math.radians(a0+90*i/n);P.append((cx,cz,math.cos(a),math.sin(a)))
    m=len(P);rings=[];k=6
    prof=[(r-bev+bev*math.sin(math.pi/2*i/k),-t/2+bev-bev*math.cos(math.pi/2*i/k)) for i in range(k+1)];prof+=[(p,-q) for p,q in prof[::-1]]
    V=[];F=[]
    for rr,yy in prof: V+=[(cx+c*rr,yy,cz+s*rr) for cx,cz,c,s in P]
    for q in range(len(prof)-1):
        for i in range(m): a=q*m+i;b_=q*m+(i+1)%m;F.append((a,b_,b_+m,a+m))
    return V,F,[list(range(m)),[ (len(prof)-1)*m+i for i in range(m)][::-1]],P
def ngon(name,V,Fq,caps):
    m=bpy.data.meshes.new(name);m.from_pydata(V,[],[list(f) for f in Fq]+caps);m.update();return m
V,Fq,caps,P=slab(PW,PH,PT,RAD,.022);body=ngon('korpus',V,Fq,caps)
for p in body.polygons: p.use_smooth=len(p.vertices)==4
al=mat('rama',(.045,.075,.27),.32);al.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value=.85;body.materials.append(al)
SW,SH,SR=PW-.052,PH-.052,RAD-.026
def rr(w,h,r,yy,n=16):
    V=[]
    for cx,cz,a0 in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(n+1): a=math.radians(a0+90*i/n);V.append((cx+math.cos(a)*r,yy,cz+math.sin(a)*r))
    return V
def flat(name,w,h,r,yy,uv=None):
    v=rr(w,h,r,yy);m=bpy.data.meshes.new(name);m.from_pydata(v,[],[list(range(len(v)))]);u=m.uv_layers.new()
    for i,l in enumerate(m.loops): q=v[l.vertex_index];u.data[i].uv=(q[0]/w+.5,q[2]/h+.5)
    m.update();return m
def screen(name):
    im=Image.open(f'/home/claude/shots/a-{name}-{lang}.png').convert('RGB');w=780;h=round(w*SH/SW);bar=88;S=Image.new('RGB',(w,h),im.getpixel((390,3)))
    if name=='trasa': S.paste((157,163,178),(0,0,w,bar+4))
    S.paste(im.crop((0,2 if name!='trasa' else 0,780,min(1600,h-bar))),(0,bar));d=ImageDraw.Draw(S)
    from PIL import ImageFont
    f=ImageFont.truetype('/home/claude/kaze-app/assets/Kaze-SemiBold.ttf',32);col=(17,50,133);d.text((58,30),'9:41',font=f,fill=col)
    d.rounded_rectangle((w/2-118,22,w/2+118,88),33,fill=(5,6,10));d.rounded_rectangle((652,34,712,62),8,outline=col,width=3);d.rounded_rectangle((657,39,700,57),4,fill=col);d.rounded_rectangle((715,43,719,53),2,fill=col)
    p=f'/tmp/e-{name}-{lang}.png';S.save(p);return p
for i,n in enumerate(['ekipa','trasa','plan','liga']):
    e=bpy.data.objects.new('os',None);sc.collection.objects.link(e);z=base(X[i]);e.location=(X[i],0,z+PH/2-.115);e.rotation_euler=(math.radians(LEAN[i]),math.radians(TX[i]),math.radians(TW[i]))
    o=obj('korpus',body);o.parent=e
    gl=obj('szyba',flat('szyba',PW-.022,PH-.022,RAD-.011,-PT/2-.0006));gl.parent=e;m=mat('szyba',(.004,.005,.008),.08);gl.data.materials.append(m)
    s=obj('ekran',flat('ekran',SW,SH,SR,-PT/2-.0016));s.parent=e;m=bpy.data.materials.new('ekran');m.use_nodes=True;nt=m.node_tree;bs=nt.nodes['Principled BSDF'];t=nt.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(screen(n));t.interpolation='Cubic'
    bs.inputs['Base Color'].default_value=(0,0,0,1);bs.inputs['Roughness'].default_value=.12;bs.inputs['Specular IOR Level'].default_value=.12;nt.links.new(t.outputs['Color'],bs.inputs['Emission Color']);bs.inputs['Emission Strength'].default_value=1.2;s.data.materials.append(m)
# świerki w tle
from kadr import snowtree
st=snowtree();r=np.random.default_rng(8);tm=[]
for q in range(4):
    v,f=tree_mesh(16,q+3);m=mesh('sw',v,f,False);m.materials.append(st);tm.append(m)
for i in range(150):
    xx,yy=r.uniform(-9,9),r.uniform(6.5,15.5);h=r.uniform(1.5,3.0);zz=float(map_coordinates(Z,[[np.interp(yy,y,np.arange(ny))],[np.interp(xx,x,np.arange(nx))]],order=1)[0])
    o=obj('sw',tm[i%4]);o.location=(xx,yy,zz-.05);o.scale=(h*.95,h*.95,h);o.rotation_euler=(0,0,r.uniform(0,6))
# światło: niskie poranne słońce z lewej, różowe; niebo błękitne
l=bpy.data.lights.new('s','SUN');l.energy=5.2;l.angle=math.radians(1.6);l.color=(1.,.56,.50);o=bpy.data.objects.new('s',l);sc.collection.objects.link(o);o.rotation_euler=(-sundir(246,13)).to_track_quat('-Z','Y').to_euler()
w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;n=w.node_tree;tc=n.nodes.new('ShaderNodeTexCoord');sx=n.nodes.new('ShaderNodeSeparateXYZ');n.links.new(tc.outputs['Generated'],sx.inputs[0]);rp=n.nodes.new('ShaderNodeValToRGB');rp.color_ramp.elements[0].position=.0;rp.color_ramp.elements[0].color=(.95,.66,.68,1);rp.color_ramp.elements[1].position=.42;rp.color_ramp.elements[1].color=(.10,.24,.86,1);e_=rp.color_ramp.elements.new(.12);e_.color=(.50,.62,.98,1);n.links.new(sx.outputs['Z'],rp.inputs[0]);n.links.new(rp.outputs[0],n.nodes['Background'].inputs[0]);n.nodes['Background'].inputs[1].default_value=.95
c=bpy.data.cameras.new('k');co=bpy.data.objects.new('k',c);sc.collection.objects.link(co);co.location=(0,-7.6,1.02);t=Vector((0,0,.70));co.rotation_euler=(t-co.location).to_track_quat('-Z','Y').to_euler();c.lens=50;c.sensor_width=36;c.dof.use_dof=True;c.dof.focus_distance=7.6;c.dof.aperture_fstop=.55;sc.camera=co
sc.render.resolution_x=W;sc.render.resolution_y=H;cy=sc.cycles;cy.samples=spp;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE';cy.max_bounces=5;sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.render.image_settings.file_format='PNG';sc.render.filepath=out
from bpy_extras.object_utils import world_to_camera_view as wc
import json
bpy.context.view_layer.update();R=[]
for o in bpy.data.objects:
    if o.name.startswith('ekran'):
        o.pass_index=int(1);q=[wc(sc,co,o.matrix_world@Vector((a*SW/2,-PT/2-.0016,b*SH/2))) for a,b in ((-1,1),(1,1),(1,-1),(-1,-1))];R.append([[v.x,1-v.y] for v in q])
R.sort(key=lambda q:q[0][0]);json.dump(R,open(out+'.json','w'))
if len(sys.argv)>6:
    # maska: ekrany białe, reszta czarna
    em=bpy.data.materials.new('b');em.use_nodes=True;em.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(0,0,0,1);em.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=0
    wh=bpy.data.materials.new('w');wh.use_nodes=True;p=wh.node_tree.nodes['Principled BSDF'];p.inputs['Emission Color'].default_value=(1,1,1,1);p.inputs['Emission Strength'].default_value=1;p.inputs['Base Color'].default_value=(0,0,0,1)
    for o in bpy.data.objects:
        if o.type=='MESH': o.data.materials.clear();o.data.materials.append(wh if o.name.startswith('ekran') else em)
        if o.type=='LIGHT': o.hide_render=True
    n.nodes['Background'].inputs[1].default_value=0;cy.max_bounces=0;cy.samples=32;cy.use_denoising=False;sc.view_settings.view_transform='Raw';sc.view_settings.look='None'
t0=time.time();bpy.ops.render.render(write_still=True);print('GOTOWE',round(time.time()-t0,1))
