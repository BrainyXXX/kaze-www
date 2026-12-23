# Kadry z Cycles tą samą kamerą co strona: python3 kadr.py plik W H spp pora az el dist tx ty tz fov
import bpy,sys,math,numpy as np,time
from scena import *
def snowtree():
    m=bpy.data.materials.new('swierk');m.use_nodes=True;n=m.node_tree;b=n.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=.85;b.inputs['Specular IOR Level'].default_value=.05
    g=n.nodes.new('ShaderNodeNewGeometry');sx=n.nodes.new('ShaderNodeSeparateXYZ');n.links.new(g.outputs['Normal'],sx.inputs[0])
    nz=n.nodes.new('ShaderNodeTexNoise');nz.inputs['Scale'].default_value=90;oi=n.nodes.new('ShaderNodeObjectInfo')
    ad=n.nodes.new('ShaderNodeMath');ad.operation='MULTIPLY_ADD';ad.inputs[1].default_value=.55;n.links.new(nz.outputs[0],ad.inputs[0]);n.links.new(sx.outputs['Z'],ad.inputs[2])
    r=n.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.50;r.color_ramp.elements[1].position=.74;r.color_ramp.elements[0].color=(.028,.075,.085,1);r.color_ramp.elements[1].color=(.80,.83,.88,1)
    n.links.new(ad.outputs[0],r.inputs[0]);n.links.new(r.outputs[0],b.inputs['Base Color']);return m
def wallmesh(n=1500,zb=-.14):
    a=np.linspace(0,2*math.pi,n,endpoint=False);x,y=np.cos(a)*G.R,np.sin(a)*G.R;z=G.zz(x,y)/K;V=np.r_[np.c_[x/K,y/K,z],np.c_[x/K,y/K,np.full(n,zb)]]
    i=np.arange(n);j=(i+1)%n;return V,np.c_[i,i+n,j+n,j]
def wallmat():
    m=mat('sciana',(.013,.055,.62),.55);n=m.node_tree;g=n.nodes.new('ShaderNodeNewGeometry');sx=n.nodes.new('ShaderNodeSeparateXYZ');n.links.new(g.outputs['Position'],sx.inputs[0])
    q=n.nodes.new('ShaderNodeMath');q.operation='PINGPONG';q.inputs[1].default_value=.02;n.links.new(sx.outputs['Z'],q.inputs[0]);c=n.nodes.new('ShaderNodeMath');c.operation='LESS_THAN';c.inputs[1].default_value=.0016;n.links.new(q.outputs[0],c.inputs[0])
    mx=n.nodes.new('ShaderNodeMix');mx.data_type='RGBA';n.links.new(c.outputs[0],mx.inputs['Factor']);mx.inputs['A'].default_value=(.013,.055,.62,1);mx.inputs['B'].default_value=(.12,.22,.85,1);n.links.new(mx.outputs['Result'],n.nodes['Principled BSDF'].inputs['Base Color']);return m
def cam(sc,az,el,dist,tx,ty,tz,fov,W,H):
    c=bpy.data.cameras.new('k');o=bpy.data.objects.new('k',c);sc.collection.objects.link(o);t=Vector((tx,ty,tz));o.location=t+sundir(az,el)*dist;o.rotation_euler=(t-o.location).to_track_quat('-Z','Y').to_euler();c.sensor_fit='VERTICAL';c.angle=math.radians(fov);c.clip_end=60;sc.camera=o;sc.render.resolution_x=W;sc.render.resolution_y=H;return o
LOOK={'swit':dict(A=(3.6,(1.,.44,.42)),S=(.62,(.16,.27,1.))),'rano':dict(B=(2.6,(1.,.90,.80)),S=(.95,(.52,.70,1.))),'zloto':dict(D=(3.4,(1.,.50,.36)),S=(.5,(.26,.32,.9))),'noc':dict(L=(1.,(1.,.93,.84)),S=(.075,(.16,.28,1.)))}
def look(L,p):
    q=LOOK[p]
    for k,v in L.items():
        if k=='S': s,c=q['S'];v.inputs[0].default_value=(*c,1);v.inputs[1].default_value=s
        else:
            for o in v:
                o.hide_render=k not in q
                if k in q: o.data.color=q[k][1];o.data.energy*=q[k][0]
if __name__=='__main__':
    a=sys.argv;out,W,H,spp,p=a[1],int(a[2]),int(a[3]),int(a[4]),a[5];az,el,dist,tx,ty,tz,fov=map(float,a[6:13])
    sc,t,occ,D=build();L=lightsetup(sc,D);look(L,p)
    st=snowtree()
    for m in bpy.data.meshes:
        if m.name.startswith('swierk'): m.materials.clear();m.materials.append(st)
    v,f=wallmesh();w=obj('sciana',mesh('sciana',v,f));w.data.materials.append(wallmat())
    cam(sc,az,el,dist,tx,ty,tz,fov,W,H);cy=sc.cycles;cy.samples=spp;cy.use_denoising=True;cy.denoiser='OPENIMAGEDENOISE';cy.max_bounces=4;sc.render.film_transparent=True
    sc.view_settings.view_transform='AgX';sc.view_settings.look='AgX - Medium High Contrast';sc.render.image_settings.file_format='PNG';sc.render.filepath=out
    t0=time.time();bpy.ops.render.render(write_still=True);print('GOTOWE',round(time.time()-t0,1))
