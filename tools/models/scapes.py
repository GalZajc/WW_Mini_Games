# Landscapes for the games: trees with real leaves, grass, rocks, cliffs, water. blender -b -P scapes.py -- OUT WIDTH SAMPLES names...
import bpy, math, sys, time
import numpy as np
from mathutils import Vector as V
import os
OUT, WIDTH, SAMPLES = sys.argv[sys.argv.index('--')+1], int(sys.argv[sys.argv.index('--')+2]), int(sys.argv[sys.argv.index('--')+3]); NAMES = sys.argv[sys.argv.index('--')+4:]
OUT = os.path.abspath(OUT); TAU = math.tau
def col(h): return tuple((int(h[i:i+2],16)/255)**2.2 for i in (1,3,5))+(1,)
def c3(h): return np.array(col(h)[:3])
# ---- noise
_T = np.random.default_rng(1).random((256,256))
def vn(x,y):
    i=np.floor(x).astype(int); j=np.floor(y).astype(int); u=x-i; v=y-j; u=u*u*(3-2*u); v=v*v*(3-2*v); a=_T[i&255,j&255]; b=_T[(i+1)&255,j&255]; c=_T[i&255,(j+1)&255]; d=_T[(i+1)&255,(j+1)&255]; return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v
def fbm(x,y,o=5,g=.5):
    s=0; a=1; t=0
    for k in range(o): s=s+a*vn(x*2**k+k*17.3,y*2**k+k*9.1); t+=a; a*=g
    return s/t
def ridged(x,y,o=6):
    s=0; a=1; t=0
    for k in range(o): n=1-np.abs(2*vn(x*2**k+k*13.7,y*2**k+k*5.3)-1); s=s+a*n*n; t+=a; a*=.5
    return s/t
smooth=lambda a,b,v: (lambda u:u*u*(3-2*u))(np.clip((v-a)/(b-a),0,1))
# ---- meshes
def mesh(name, P, F, mat, C=None, flat=False, link=True):
    P=np.asarray(P,np.float32); F=np.asarray(F,np.int32); me=bpy.data.meshes.new(name); n=F.shape[1]; me.vertices.add(len(P)); me.vertices.foreach_set('co',P.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,n)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth',np.full(len(F),not flat))
    if C is not None: a=me.color_attributes.new('c','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[C,np.ones(len(C))].astype(np.float32).ravel())
    me.materials.append(mat); me.validate(); o=bpy.data.objects.new(name,me)
    if link: bpy.context.scene.collection.objects.link(o)
    return o
def unit(a): return a/(np.linalg.norm(a,axis=-1,keepdims=True)+1e-9)
def leaves(p, d, n, size, rng, wide=.5, fold=.25, curl=.25):
    """leaf-shaped cards from p along d, roughly facing n: six points, four triangles, folded along the middle"""
    N=len(p); s=unit(np.cross(d,n)); n=unit(np.cross(s,d)); L=(size*rng.uniform(.7,1.25,N))[:,None]; W=L*wide
    a=p; m=p+d*L*.45-n*L*curl*.15; t=p+d*L-n*L*curl; l=p+d*L*.42+s*W*.5+n*W*fold; r=p+d*L*.42-s*W*.5+n*W*fold
    P=np.stack([a,l,m,r,t],1).reshape(-1,3); b=np.arange(N)[:,None,None]*5; F=(np.array([(0,2,1),(0,3,2),(1,2,4),(2,3,4)])[None]+b).reshape(-1,3); return P,F
# ---- materials, all with haze by distance
HAZE=dict(c='#cfe3f2',far=400.,top=.9)
def material(rough=.6, colour=None, attr=False, translucent=0., spec=.3, build=None, metal=0., haze=True):
    m=bpy.data.materials.new('m'); m.use_nodes=True; t=m.node_tree; N=t.nodes; K=t.links; b=N['Principled BSDF']; out=N['Material Output']; b.inputs['Roughness'].default_value=rough; b.inputs['Specular IOR Level'].default_value=spec; b.inputs['Metallic'].default_value=metal
    src=None
    if colour: b.inputs['Base Color'].default_value=col(colour)
    if attr: a=N.new('ShaderNodeVertexColor'); a.layer_name='c'; src=a.outputs[0]; K.new(src,b.inputs['Base Color'])
    sh=b.outputs[0]
    if build: sh=build(N,K,b) or sh
    if translucent:
        q=N.new('ShaderNodeBsdfTranslucent'); mx=N.new('ShaderNodeMixShader'); mx.inputs[0].default_value=translucent
        if src: g=N.new('ShaderNodeMixRGB'); g.blend_type='MULTIPLY'; g.inputs[0].default_value=1; g.inputs[2].default_value=(1.5,1.45,.5,1); K.new(src,g.inputs[1]); K.new(g.outputs[0],q.inputs[0])
        K.new(sh,mx.inputs[1]); K.new(q.outputs[0],mx.inputs[2]); sh=mx.outputs[0]
    if haze:
        cd=N.new('ShaderNodeCameraData'); dv=N.new('ShaderNodeMath'); dv.operation='DIVIDE'; dv.inputs[1].default_value=-HAZE['far']; K.new(cd.outputs['View Distance'],dv.inputs[0]); ex=N.new('ShaderNodeMath'); ex.operation='EXPONENT'; K.new(dv.outputs[0],ex.inputs[0]); iv=N.new('ShaderNodeMath'); iv.operation='MULTIPLY_ADD'; iv.inputs[1].default_value=-HAZE['top']; iv.inputs[2].default_value=HAZE['top']; K.new(ex.outputs[0],iv.inputs[0]); lp=N.new('ShaderNodeLightPath'); mu=N.new('ShaderNodeMath'); mu.operation='MULTIPLY'; K.new(iv.outputs[0],mu.inputs[0]); K.new(lp.outputs['Is Camera Ray'],mu.inputs[1]); e=N.new('ShaderNodeEmission'); e.inputs[0].default_value=col(HAZE['c']); e.inputs[1].default_value=HAZE.get('light',1.); mh=N.new('ShaderNodeMixShader'); K.new(mu.outputs[0],mh.inputs[0]); K.new(sh,mh.inputs[1]); K.new(e.outputs[0],mh.inputs[2]); sh=mh.outputs[0]
    K.new(sh,out.inputs['Surface']); return m
# ---- plants. each returns a list of objects in a hidden collection that is placed by instances
def asset(name, objs):
    c=bpy.data.collections.new(name); [c.objects.link(o) for o in objs]; return c
def place(c, x, y, z, s=1., rot=0., tilt=0.):
    o=bpy.data.objects.new(c.name,None); o.instance_type='COLLECTION'; o.instance_collection=c; o.location=(x,y,z); o.scale=(s,s,s*1.0); o.rotation_euler=(tilt,0,rot); bpy.context.scene.collection.objects.link(o); return o
def sticks(paths, mat):
    """tapered tubes through points: [(points, radii)]"""
    Ps,Fs,n,b=[],[],7,0
    for P,R in paths:
        P=np.array(P); R=np.array(R); D=unit(np.gradient(P,axis=0)); up=np.where(np.abs(D[:,2:3])>.9,[[1.,0,0]],[[0,0,1.]]); S=unit(np.cross(D,up)); T=np.cross(S,D); a=np.arange(n)/n*TAU; ring=(P[:,None]+(S[:,None]*np.cos(a)[None,:,None]+T[:,None]*np.sin(a)[None,:,None])*R[:,None,None]); Ps.append(ring.reshape(-1,3)); k=len(P); i=np.arange(k-1)[:,None]*n+np.arange(n)[None]; j=np.arange(k-1)[:,None]*n+(np.arange(n)+1)[None]%n; Fs.append(np.stack([i,j,j+n,i+n],-1).reshape(-1,4)+b); b+=k*n
    return mesh('wood',np.concatenate(Ps),np.concatenate(Fs),mat,link=False)
BARK=None
def bark(c1,c2):
    def f(N,K,b):
        t=N.new('ShaderNodeTexCoord'); m=N.new('ShaderNodeMapping'); m.inputs['Scale'].default_value=(5,5,1.1); K.new(t.outputs['Object'],m.inputs[0]); n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=3; n.inputs['Detail'].default_value=8; K.new(m.outputs[0],n.inputs['Vector']); r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[0].color=col(c1); r.color_ramp.elements[1].position=.65; r.color_ramp.elements[1].color=col(c2); K.new(n.outputs[0],r.inputs[0]); K.new(r.outputs[0],b.inputs['Base Color']); u=N.new('ShaderNodeBump'); u.inputs['Strength'].default_value=.8; u.inputs['Distance'].default_value=.06; K.new(n.outputs[0],u.inputs['Height']); K.new(u.outputs[0],b.inputs['Normal'])
    return material(.85,build=f,spec=.15)
def broadleaf(name, seed, tones, height=9., spread=1., leaf=.17, count=46000, wood=('#3d2c20','#8a6b50'), crown=(.34,1.), blossom=None):
    rng=np.random.default_rng(seed); paths=[]; tips=[]; top=height*crown[1]; c0=np.array([0,0,height*(crown[0]+crown[1])/2+.2]); rad=np.array([height*.36*spread,height*.36*spread,height*(crown[1]-crown[0])/2])
    def grow(p,d,L,r,lv):
        n=6; pts=[p]; rs=[r]
        for i in range(n):
            d=unit(d+rng.normal(0,.13+.05*lv,3)+np.array([0,0,.07 if lv else .02])); p=p+d*L/n; pts.append(p); rs.append(r*(1-.75*(i+1)/n)+.006)
            if lv<3 and i>=(3 if lv==0 else 1):
                for _ in range((4,3,3)[lv] if i<n-1 else (4,3,3)[lv]):
                    a=rng.uniform(0,TAU); side=unit(np.cross(d,[math.cos(a),math.sin(a),.3])); nd=unit(d*rng.uniform(.25,.75)+side); q=(p+nd*L*.4-c0)/rad; lim=1/max(.55,np.linalg.norm(q)); grow(p,nd,L*rng.uniform(.5,.68)*min(1.15,lim),rs[-1]*.68,lv+1)
            if lv==3 or (lv==2 and i>2): tips.append((p,d))
        paths.append((pts,rs))
    grow(np.zeros(3),np.array([0,0,1.]),height*.62,height*.028,0); paths[-1][1][0]*=1.7
    T=np.array([t[0] for t in tips]); D=np.array([t[1] for t in tips]); g=(np.arange(15)+.5)/15; az=np.arange(15)*2.39996+rng.uniform(0,6); ze=1-1.45*g; heads=np.stack([np.cos(az)*np.sqrt(1-ze**2),np.sin(az)*np.sqrt(1-ze**2),ze],1)*rng.uniform(.55,.82,(15,1)); hr=rng.uniform(.3,.5,15); heads=np.r_[heads,[[0,0,0]]]; hr=np.r_[hr,.5]; q=(T-c0)/rad; near=np.array([((q-h)**2).sum(1)/hr[i]**2 for i,h in enumerate(heads)]).min(0); w=np.clip(1.35-near,.0,1)+1e-6; inside=lambda P: (((np.asarray(P)[:,None]-c0)/rad-heads[None])**2).sum(2).__truediv__(hr[None]**2).min(1)<.8; k=rng.choice(len(T),int(count*.55),p=w/w.sum()); pa=T[k]+rng.normal(0,leaf*1.35,(len(k),3)); m=count-len(k); j=rng.choice(16,m,p=hr**2/(hr**2).sum()); u=unit(rng.normal(0,1,(m,3))+[0,0,.25]); pb=c0+(heads[j]+u*(hr[j]*rng.random(m)**.3*(.72+.5*fbm(u[:,0]*3+j*3.1,u[:,1]*3+u[:,2]*2+9,3)))[:,None])*rad; p=np.r_[pa,pb]; D=np.r_[D[k],u]; k=np.arange(count); out=unit((p-c0)/rad); own=np.ones(count); own[len(pa):]=np.clip(.5+.5*u[:,2]+.25*rng.random(m),0,1); d=unit(D[k]*.4+rng.normal(0,.6,(count,3))+out*.5+[0,0,-.35]); n=unit(out*.8+rng.normal(0,.45,(count,3))+[0,0,.7]); P,F=leaves(p,d,n,leaf,rng)
    C=np.array([c3(t) for t in tones]); depth=np.clip(np.linalg.norm((p-c0)/rad,axis=1),0,1.2); u=np.clip(rng.normal(.5,.22,count)*.6+.4*smooth(-.8,.9,out[:,2]),0,.999)*(len(C)-1); i=u.astype(int); f=(u-i)[:,None]; cc=(C[i]*(1-f)+C[np.minimum(i+1,len(C)-1)]*f)*((.5+.5*smooth(.3,1.,depth))*(.62+.38*own))[:,None]; LEAF=material(.42,attr=True,translucent=.38,spec=.35)
    kept=[]
    for P_,R_ in paths: # every branch ends where it leaves the crown for the last time; the trunk always reaches it
        ok=np.flatnonzero(inside(P_)); n=int(ok[-1])+1 if len(ok) else 0
        if P_ is paths[-1][0]: n=max(n,len(P_)-1)
        if n>=2: kept.append((P_[:n],R_[:n]))
    return asset(name,[sticks(kept,bark(*wood)),mesh('leaves',P,F,LEAF,np.repeat(cc,5,0),link=False)])
def fir(name, seed, tones=('#123f2a','#1f5f38','#3f8a46'), height=13., wide=.23):
    rng=np.random.default_rng(seed); paths=[([(0,0,0),(0,0,height*.5),(0,0,height)],[height*.018,height*.011,.01])]; p=[];d=[];nn=[]; z=height*.09
    while z<height*.985:
        t=z/height; L=height*wide*(1-t)**.82*rng.uniform(.85,1.1)+.12; m=int(6+5*(1-t))
        for a in rng.uniform(0,TAU)+np.arange(m)/m*TAU+rng.normal(0,.15,m):
            l=L*rng.uniform(.75,1.12); u=np.array([math.cos(a),math.sin(a),0]); s=np.linspace(0,1,9); pts=np.array([0,0,z])+u*(s*l)[:,None]+np.array([0,0,1])*(-.42*l*s**1.4+.16*l*s**3)[:,None]; paths.append((pts[::4],[.022*(1-t)+.008]*3)); k=int(36+150*l); q=rng.random(k)**.75; c=np.array([0,0,z])+u*(q*l)[:,None]+np.array([0,0,1])*(-.42*l*q**1.4+.16*l*q**3)[:,None]; side=np.array([-u[1],u[0],0]); w=rng.choice([-1,1],k)*rng.random(k)**.7*l*.34*(1-q*.75); p.append(c+side*w[:,None]-[0,0,1]*(np.abs(w)*.3)[:,None]); d.append(unit(u*.75+side*np.sign(w)[:,None]*.65-np.array([0,0,.35])+rng.normal(0,.22,(k,3)))); nn.append(np.tile([0,0,1.],(k,1))+rng.normal(0,.25,(k,3)))
        z+=height*(.034-.014*t)
    p=np.concatenate(p); d=np.concatenate(d); nn=np.concatenate(nn); P,F=leaves(p,d,unit(nn),.3*height/13,rng,wide=.24,fold=.1,curl=.25); C=np.array([c3(t) for t in tones]); r=np.hypot(p[:,0],p[:,1])/(height*wide*(1-p[:,2]/height)**.8+.15); u=np.clip(r*.75+rng.normal(0,.2,len(p)),0,.999)*(len(C)-1); i=u.astype(int); f=(u-i)[:,None]; cc=C[i]*(1-f)+C[i+1]*f
    return asset(name,[sticks(paths,bark('#2c2019','#6e5443')),mesh('needles',P,F,material(.55,attr=True,translucent=.2,spec=.25),np.repeat(cc,5,0),link=False)])
def bush(name, seed, tones, flowers=None, count=9000, size=1., leaf=.12):
    rng=np.random.default_rng(seed); q=unit(rng.normal(0,1,(count,3))); q[:,2]=np.abs(q[:,2]); r=rng.random(count)**.25; lump=.75+.45*fbm(q[:,0]*2+5+seed,q[:,1]*2+q[:,2]*2+5,3); p=q*(r*lump)[:,None]*np.array([1,1,.8])*size; d=unit(q+rng.normal(0,.5,(count,3))+[0,0,.1]); P,F=leaves(p,d,unit(q+rng.normal(0,.4,(count,3))+[0,0,.6]),leaf*size**.3,rng); C=np.array([c3(t) for t in tones]); u=np.clip(rng.random(count)*.6+.4*q[:,2],0,.999)*(len(C)-1); i=u.astype(int); f=(u-i)[:,None]; cc=(C[i]*(1-f)+C[i+1]*f)*(.35+.65*r**3)[:,None]; o=[mesh('bush',P,F,material(.45,attr=True,translucent=.35),np.repeat(cc,5,0),link=False)]
    if flowers:
        k=int(170*size*size)+60; j=rng.choice(count,k); j=j[q[j,2]>.1]; o.append(blooms(p[j]*1.05+q[j]*.05,q[j],flowers,rng,.085*size**.4))
    return asset(name,o)
def blooms(p,n,tones,rng,size):
    """five petals and a heart at every point"""
    N=len(p); n=unit(n+rng.normal(0,.3,(N,3))+[0,0,.3]); a=unit(np.cross(n,rng.normal(0,1,(N,3)))); b=np.cross(n,a); Ps,Fs,Cs,base=[],[],[],0; C=np.array([c3(t) for t in tones])[rng.integers(0,len(tones),N)]; S=size*rng.uniform(.75,1.25,N)
    for k in range(5): w=k/5*TAU; d=unit(a*math.cos(w)+b*math.sin(w)+n*.35); P,F=leaves(p,d,n,S,rng,wide=.85,fold=-.1,curl=.15); Ps.append(P); Fs.append(F+base); base+=len(P); Cs.append(np.repeat(C*rng.uniform(.85,1.1,(N,1)),5,0))
    for w in (0,TAU/4): d=unit(a*math.cos(w)+b*math.sin(w)); P,F=leaves(p-d*S[:,None]*.2+n*S[:,None]*.14,d,n,S*.4,rng,wide=1.); Ps.append(P); Fs.append(F+base); base+=len(P); Cs.append(np.tile(c3('#ffd23f'),(len(P),1)))
    return mesh('blooms',np.concatenate(Ps),np.concatenate(Fs),material(.6,attr=True,translucent=.35,spec=.15),np.concatenate(Cs),link=False)
def fern(name, seed, tones=('#2c6b22','#5fa52f','#93c94a')):
    rng=np.random.default_rng(seed); p=[];d=[]
    for a in np.arange(13)/13*TAU+rng.normal(0,.15,13):
        l=rng.uniform(.8,1.2); u=np.array([math.cos(a),math.sin(a),0]); s=np.linspace(.1,1,34); c=u*(s*l*.95)[:,None]+np.array([0,0,1])*(l*(1.6*s-1.25*s**2.2))[:,None]; t=unit(np.gradient(c,axis=0)); side=np.array([-u[1],u[0],0])
        for g in (-1,1): p.append(c); d.append(unit(side*g+t*.45))
    p=np.concatenate(p); d=np.concatenate(d); s=np.tile(np.linspace(.1,1,34),26); N=len(p); P,F=leaves(p,d,np.tile([0,0,1.],(N,1)),.34*np.sin(np.pi*np.clip(s*.92+.06,0,1))**.7+.02,rng,wide=.26,curl=.3); C=np.array([c3(t) for t in tones]); u=np.clip(s+rng.normal(0,.15,N),0,.999)*2; i=u.astype(int); f=(u-i)[:,None]; return asset(name,[mesh('fern',P,F,material(.45,attr=True,translucent=.4),np.repeat(C[i]*(1-f)+C[i+1]*f,5,0),link=False)])
def rock_shader(c=('#4b4a48','#8d8982','#b9b3a6'), moss='#4f6f2a', mossy=.5, scale=1.):
    def f(N,K,b):
        t=N.new('ShaderNodeTexCoord'); g=N.new('ShaderNodeNewGeometry'); n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1.1*scale; n.inputs['Detail'].default_value=12; n.inputs['Roughness'].default_value=.65; K.new(g.outputs['Position'],n.inputs['Vector']); r=N.new('ShaderNodeValToRGB'); e=r.color_ramp.elements; e[0].position=.34; e[0].color=col(c[0]); e[1].position=.66; e[1].color=col(c[2]); m=e.new(.5); m.color=col(c[1]); K.new(n.outputs[0],r.inputs[0])
        s=N.new('ShaderNodeSeparateXYZ'); K.new(g.outputs['Normal'],s.inputs[0]); n2=N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=.7*scale; n2.inputs['Detail'].default_value=6; K.new(g.outputs['Position'],n2.inputs['Vector']); a=N.new('ShaderNodeMath'); a.operation='MULTIPLY_ADD'; a.inputs[1].default_value=.9; K.new(n2.outputs[0],a.inputs[0]); K.new(s.outputs[2],a.inputs[2]); q=N.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].position=1.0-.45*mossy; q.color_ramp.elements[1].position=1.15-.4*mossy; K.new(a.outputs[0],q.inputs[0]); mx=N.new('ShaderNodeMixRGB'); K.new(q.outputs[0],mx.inputs[0]); K.new(r.outputs[0],mx.inputs[1]); mx.inputs[2].default_value=col(moss); mv=N.new('ShaderNodeMixRGB'); mv.blend_type='MULTIPLY'; mv.inputs[0].default_value=.75; n3=N.new('ShaderNodeTexNoise'); n3.inputs['Scale'].default_value=9*scale; n3.inputs['Detail'].default_value=8; K.new(g.outputs['Position'],n3.inputs['Vector']); r3=N.new('ShaderNodeValToRGB'); r3.color_ramp.elements[0].position=.36; r3.color_ramp.elements[0].color=(.12,.12,.1,1); r3.color_ramp.elements[1].position=.62; K.new(n3.outputs[0],r3.inputs[0]); K.new(mx.outputs[0],mv.inputs[1]); K.new(r3.outputs[0],mv.inputs[2]); K.new(mv.outputs[0],b.inputs['Base Color'])
        u=N.new('ShaderNodeBump'); u.inputs['Strength'].default_value=.9; u.inputs['Distance'].default_value=.12/scale; K.new(n.outputs[0],u.inputs['Height']); K.new(u.outputs[0],b.inputs['Normal'])
    return material(.85,build=f,spec=.2)
def rock(name, seed, mat):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=6,radius=1); o=bpy.context.object; me=o.data; n=len(me.vertices); P=np.empty(n*3,np.float32); me.vertices.foreach_get('co',P); P=P.reshape(-1,3).astype(float); rng=np.random.default_rng(seed); q=P.copy()
    for _ in range(16): d=unit(rng.normal(0,1,3)); h=rng.uniform(.62,.95); e=P@d-h; P-=np.where(e>0,e,0)[:,None]*d*.92
    P*=(1+.16*(fbm(q[:,0]*2+q[:,2]+seed,q[:,1]*2+q[:,2]*.7+seed,6)-.5))[:,None]; P*=np.array([1.15,.95,.72]); me.vertices.foreach_set('co',P.astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),bool)); me.materials.append(mat); bpy.context.scene.collection.objects.unlink(o); return asset(name,[o])
def grass(H, area, count, tones, rng, tall=.32, mask=None, even=0., wide=1.):
    """blades over the ground H(x, y); the nearer to the camera at y=0 the denser"""
    x0,x1,y0,y1=area; y=y0+(y1-y0)*rng.random(count)**2.2; w=np.clip((y-y0)/(y1-y0),0,1); x=(x0+(x1-x0)*rng.random(count))*(.3+.7*w**.6); 
    if even: x=rng.uniform(x0,x1,count); y=rng.uniform(y0,y1,count); w=0*x+.6
    z=H(x,y); keep=np.ones(count,bool) if mask is None else mask(x,y,z)>rng.random(count); x,y,z=x[keep],y[keep],z[keep]; n=len(x); clump=fbm(x*.9+40,y*.9+40,3); L=tall*rng.uniform(.5,1.2,n)*(.4+1.2*clump)*(1+.9*w[keep]); a=rng.uniform(0,TAU,n); d=np.stack([np.cos(a),np.sin(a),0*a],1); s=np.stack([-np.sin(a),np.cos(a),0*a],1); W=(.011*(1+y/9) if not even else .011*wide)*rng.uniform(.7,1.3,n); p=np.stack([x,y,z-.02],1); lean=rng.uniform(.1,.65,n); up=np.array([0,0,1.]); Ps=[]
    for t,k in ((0,1.),(.55,.75)): c=p+up*(L*t)[:,None]+d*(L*lean*t*t)[:,None]; Ps+= [c-s*(W*k)[:,None],c+s*(W*k)[:,None]]
    Ps.append(p+up*(L*(1-.25*lean))[:,None]+d*(L*lean)[:,None]); P=np.stack(Ps,1).reshape(-1,3); F=(np.array([(0,1,3),(0,3,2),(2,3,4)])[None]+np.arange(n)[:,None,None]*5).reshape(-1,3); C=np.array([c3(t) for t in tones]); u=np.clip(fbm(x*.35+9,y*.35+9,4)*1.1-.1+rng.normal(0,.16,n),0,.999)*(len(C)-1); i=u.astype(int); f=(u-i)[:,None]; cc=C[i]*(1-f)+C[i+1]*f; k=np.array([.45,.45,.85,.85,1.15]); return mesh('grass',P,F,material(.5,attr=True,translucent=.35,spec=.25),(cc[:,None]*k[None,:,None]).reshape(-1,3))
def meadow_flowers(H, area, count, tones, rng, size=.07, tall=.34, mask=None):
    x0,x1,y0,y1=area; y=y0+(y1-y0)*rng.random(count)**1.7; x=(x0+(x1-x0)*rng.random(count))*(.35+.65*((y-y0)/(y1-y0))**.6); k=fbm(x*.5+70,y*.5+70,3)>.47; x,y=x[k],y[k]; z=H(x,y)
    if mask is not None: k=mask(x,y,z)>.5; x,y,z=x[k],y[k],z[k]
    n=len(x); h=tall*rng.uniform(.7,1.3,n); p=np.stack([x,y,z+h],1); S=size*(1+y/22); o=blooms(p,np.tile([0,-.5,.8],(n,1)),tones,rng,S); bpy.context.scene.collection.objects.link(o)
    a=np.array([1.,0,0]); W=.006*(1+y/12); q=np.stack([x,y,z],1); P=np.stack([q-a*W[:,None],q+a*W[:,None],p],1).reshape(-1,3); mesh('stems',P,np.arange(n*3).reshape(-1,3),material(.6,'#4f7f2c'))
def ground(H, area, n, mat, C=None):
    x=np.linspace(area[0],area[1],n); y=area[2]+(area[3]-area[2])*np.linspace(0,1,n)**1.8; X,Y=np.meshgrid(x,y); Z=H(X,Y); i=np.arange(n*n).reshape(n,n); F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); return mesh('ground',np.stack([X,Y,Z],-1).reshape(-1,3),F,mat,None if C is None else C(X,Y,Z).reshape(-1,3))
def mountains(y0, depth, width, height, seed, mat, n=520, base=-8.):
    X,Y=np.meshgrid(np.linspace(-width,width,n),np.linspace(y0,y0+depth,n//2)); u=X/height*.75+seed*7.7; v=Y/height*.75+seed; e=smooth(0,.5,(Y-y0)/depth)*(1-.35*smooth(.7,1,(Y-y0)/depth)); Z=base+height*e*(ridged(u,v,8)**1.35*1.15*(.45+.9*fbm(u*.45+3,v*.45,2))+.05); m=n//2; i=np.arange(n*m).reshape(m,n); F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); return mesh('mountains',np.stack([X,Y,Z],-1).reshape(-1,3),F,mat)
def mountain_shader(rock_c, snow, line, forest=None, spread=20.):
    def f(N,K,b):
        g=N.new('ShaderNodeNewGeometry'); s=N.new('ShaderNodeSeparateXYZ'); K.new(g.outputs['Position'],s.inputs[0]); q=N.new('ShaderNodeSeparateXYZ'); K.new(g.outputs['Normal'],q.inputs[0]); n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=.045; n.inputs['Detail'].default_value=10; K.new(g.outputs['Position'],n.inputs['Vector'])
        def M(op,a,b_=None,c=None):
            o=N.new('ShaderNodeMath'); o.operation=op
            for i,v in enumerate((a,b_,c)):
                if v is None: continue
                if isinstance(v,(int,float)): o.inputs[i].default_value=v
                else: K.new(v,o.inputs[i])
            return o.outputs[0]
        r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[0].color=col(rock_c[0]); r.color_ramp.elements[1].position=.65; r.color_ramp.elements[1].color=col(rock_c[1]); K.new(n.outputs[0],r.inputs[0]); cur=r.outputs[0]; hz=M('MULTIPLY_ADD',n.outputs[0],spread*1.6,M('SUBTRACT',s.outputs[2],spread*.8))
        def over(colour,w): m=N.new('ShaderNodeMixRGB'); K.new(w,m.inputs[0]); K.new(cur,m.inputs[1]); m.inputs[2].default_value=col(colour); return m.outputs[0]
        if forest: w=M('MULTIPLY',M('SMOOTH_MIN',M('MAXIMUM',M('DIVIDE',M('SUBTRACT',line*.62,hz),spread*.5),0.),1.,.1),M('GREATER_THAN',q.outputs[2],.42)); cur=over(forest,w)
        w=M('MULTIPLY',M('MINIMUM',M('MAXIMUM',M('DIVIDE',M('SUBTRACT',hz,line),spread*.35),0.),1.),M('MINIMUM',M('MAXIMUM',M('MULTIPLY',M('SUBTRACT',q.outputs[2],.42),5.),0.),1.)); cur=over(snow,w); K.new(cur,b.inputs['Base Color'])
    return material(.8,build=f,spec=.15)
def water(z, area, deep, shallow, ripple=.12, scale=1.6, H=None):
    def f(N,K,b):
        t=N.new('ShaderNodeNewGeometry'); n=N.new('ShaderNodeTexNoise'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,2.2,1); K.new(t.outputs['Position'],mp.inputs[0]); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=5; K.new(mp.outputs[0],n.inputs['Vector']); u=N.new('ShaderNodeBump'); u.inputs['Strength'].default_value=ripple; u.inputs['Distance'].default_value=.25; K.new(n.outputs[0],u.inputs['Height']); K.new(u.outputs[0],b.inputs['Normal'])
    x=np.linspace(area[0],area[1],300); y=np.linspace(area[2],area[3],300); X,Y=np.meshgrid(x,y); d=np.clip((z-H(X,Y))/2.2,0,1) if H else np.ones_like(X); C=c3(shallow)*(1-d[...,None])+c3(deep)*d[...,None]; edge=np.clip(1-(z-H(X,Y))/.16,0,1)*(z>H(X,Y)) if H else 0*X; C=C+(1-C)*(edge*.6)[...,None]; i=np.arange(300*300).reshape(300,300); F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); m=material(.06,attr=True,spec=.9,build=f); return mesh('water',np.stack([X,Y,0*X+z],-1).reshape(-1,3),F,m,C.reshape(-1,3))
def waterfall(path, width, mat):
    """a falling sheet along the points, widest at its foot"""
    P=np.array(path,float); t=np.linspace(0,1,80); s=np.linspace(0,1,len(P)); c=np.stack([np.interp(t,s,P[:,k]) for k in range(3)],1); u=np.linspace(-1,1,60); w=width*(.8+.35*t); X=c[:,None,0]+u[None]*w[:,None]; Y=c[:,None,1]-.55*np.cos(u[None]*1.4)*(.4+t[:,None])+.25*fbm(u[None]*6+0*t[:,None],t[:,None]*1.5,3); Z=np.repeat(c[:,None,2],60,1); i=np.arange(80*60).reshape(80,60); F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); o=mesh('fall',np.stack([X,Y,Z],-1).reshape(-1,3),F,mat); uv=o.data.uv_layers.new(name='u'); UV=np.stack([np.broadcast_to((u+1)/2,(80,60)),np.broadcast_to(t[:,None],(80,60))],-1).reshape(-1,2); uv.data.foreach_set('uv',UV[F.ravel()].astype(np.float32).ravel()); return o
def fall_shader(scale=(15,2.2)):
    m=bpy.data.materials.new('fall'); m.use_nodes=True; N=m.node_tree.nodes; K=m.node_tree.links; b=N['Principled BSDF']; uv=N.new('ShaderNodeUVMap'); uv.uv_map='u'; mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(*scale,1); K.new(uv.outputs[0],mp.inputs[0]); n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1; n.inputs['Detail'].default_value=7; n.inputs['Distortion'].default_value=1.1; K.new(mp.outputs[0],n.inputs['Vector']); s=N.new('ShaderNodeSeparateXYZ'); K.new(uv.outputs[0],s.inputs[0]); r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.36; r.color_ramp.elements[0].color=(0,0,0,1); r.color_ramp.elements[1].position=.62; K.new(n.outputs[0],r.inputs[0]); e=N.new('ShaderNodeValToRGB'); el=e.color_ramp.elements; el[0].color=(0,0,0,1); el[1].color=(0,0,0,1); a=el.new(.3); a.color=(1,1,1,1); a=el.new(.7); a.color=(1,1,1,1); K.new(s.outputs[0],e.inputs[0]); mu=N.new('ShaderNodeMath'); mu.operation='MULTIPLY'; K.new(r.outputs[0],mu.inputs[0]); K.new(e.outputs[0],mu.inputs[1]); K.new(mu.outputs[0],b.inputs['Alpha']); b.inputs['Base Color'].default_value=(.92,.97,1,1); b.inputs['Roughness'].default_value=.35; b.inputs['Emission Color'].default_value=(.8,.92,1,1); b.inputs['Emission Strength'].default_value=.22; return m
def mist(x,y,z,w,h,strength=.8,c='#f4fbff'):
    """a soft cloud of spray on a card that faces the camera"""
    m=bpy.data.materials.new('mist'); m.use_nodes=True; N=m.node_tree.nodes; K=m.node_tree.links; N.remove(N['Principled BSDF']); t=N.new('ShaderNodeTexCoord'); mp=N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value=(-1,-1,0); mp.inputs['Scale'].default_value=(2,2,1); K.new(t.outputs['Generated'],mp.inputs[0]); g=N.new('ShaderNodeTexGradient'); g.gradient_type='QUADRATIC_SPHERE'; K.new(mp.outputs[0],g.inputs[0]); n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=.45; n.inputs['Detail'].default_value=6; ge=N.new('ShaderNodeNewGeometry'); K.new(ge.outputs['Position'],n.inputs['Vector']); r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.25; r.color_ramp.elements[1].position=.75; K.new(n.outputs[0],r.inputs[0]); mu=N.new('ShaderNodeMath'); mu.operation='MULTIPLY'; K.new(g.outputs[1],mu.inputs[0]); K.new(r.outputs[0],mu.inputs[1]); ms=N.new('ShaderNodeMath'); ms.operation='MULTIPLY'; ms.use_clamp=True; ms.inputs[1].default_value=strength*2.2; K.new(mu.outputs[0],ms.inputs[0]); e=N.new('ShaderNodeEmission'); e.inputs[0].default_value=col(c); e.inputs[1].default_value=.95; tr=N.new('ShaderNodeBsdfTransparent'); mx=N.new('ShaderNodeMixShader'); K.new(ms.outputs[0],mx.inputs[0]); K.new(tr.outputs[0],mx.inputs[1]); K.new(e.outputs[0],mx.inputs[2]); K.new(mx.outputs[0],N['Material Output'].inputs[0]); o=mesh('mist',[(-w,0,-h),(w,0,-h),(w,0,h),(-w,0,h)],[(0,1,2,3)],m); o.location=(x,y,z); o.visible_shadow=False; o.visible_diffuse=False
    o.rotation_euler=(0,0,0); [v for v in ()]; N2=mp.inputs; mp.vector_type='POINT'; mp.inputs['Rotation'].default_value=(math.pi/2,0,0); mp.inputs['Scale'].default_value=(2,2,2); mp.inputs['Location'].default_value=(-1,1,0); return o
def cliff(x, y, facing, width, height, seed, mat, n=(230,200), lean=.18, rough=1., around=False):
    """a rock wall with ledges; returns points on it and their normals for plants"""
    U,Vv=np.meshgrid(np.linspace(-width/2,width/2,n[0]),np.linspace(-.05,1,n[1])); z=Vv*height; s=seed*11.3
    def shape(U):
      big=(fbm(U*.11+s,z*.07+s,3)-.5)*height*.34; strata=z/5.2+2.6*fbm(U*.07+s,z*.09+s,4); st=strata%1; ledge=(smooth(0,.3,st)-st)*(1.9*fbm(U*.13+s+5,z*.1,2)); col_=(ridged(U*.16+s,z*.035+s,4)-.5)*2.4; small=(ridged(U*.4+s,z*.28+s,6)-.5)*1.7; return (big+ledge*1.2+col_+small)*rough-lean*z
    D=shape(U)
    if around: w=smooth(width/2-22,width/2,U); D=D*(1-w)+shape(U-width)*w
    c,sn=math.cos(facing),math.sin(facing); X=x+U*c-D*sn*1; Y=y+U*sn+D*c*1; 
    X=x+U*c+D*sn; Y=y+U*sn-D*c; Z=z if around else z+.35*(fbm(U*.4+s,z*.4,3)-.5)
    P=np.stack([X,Y,Z],-1); i=np.arange(n[0]*n[1]).reshape(n[1],n[0]); F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); mesh('cliff',P.reshape(-1,3),F,mat); a=np.gradient(P,axis=1); b=np.gradient(P,axis=0); nr=unit(np.cross(a,b)); return P,nr
def ivy(P, nr, rng, tones, curtains=60, leaf=.17, flowers=None, top=.97, per=260, long=(3,9), around=0., least=.25):
    """leafy strands that hang down a wall"""
    h,w=P.shape[:2]; ps=[];ds=[];ns=[];hs=[]
    for _ in range(curtains):
        i=int(rng.uniform(least,top)*(h-1)); j=int(rng.uniform(.02,.98)*(w-1)); L=rng.uniform(*long); m=int(per*L/5); t=rng.random(m)**.85; spread=rng.uniform(.35,1.1)*(1-.5*t); jj=(j+rng.normal(0,spread*3.2,m)*(1-.55*t)).astype(int); off=(jj//(w-1))*around; jj=jj%(w-1) if around else np.clip(jj,0,w-1); dz=(P[1:,j,2]-P[:-1,j,2]).mean()+1e-6; ii=np.clip(i-t*L/dz,0,h-1).astype(int); q=P[ii,jj]+np.stack([off,0*off,0*off],-1); nn=nr[ii,jj]; out=(.12+.5*rng.random(m)**2+.35*t)[:,None]; ps.append(q+nn*out+rng.normal(0,.07,(m,3))); ds.append(unit(nn*.5+rng.normal(0,.45,(m,3))+[0,0,-.9])); ns.append(unit(nn+rng.normal(0,.4,(m,3))+[0,0,.5])); hs.append(out[:,0])
    p=np.concatenate(ps); d=np.concatenate(ds); n=np.concatenate(ns); o=np.concatenate(hs); N=len(p); Q,F=leaves(p,d,n,leaf,rng,wide=.7); C=np.array([c3(t) for t in tones]); u=np.clip(rng.random(N)*.7+o*.5-.05,0,.999)*(len(C)-1); i=u.astype(int); f=(u-i)[:,None]; mesh('ivy',Q,F,material(.42,attr=True,translucent=.35,spec=.35),np.repeat((C[i]*(1-f)+C[i+1]*f)*(.5+np.clip(o,0,.5)[:,None]),5,0))
    made=[bpy.context.scene.collection.objects[-1]]
    if flowers: k=rng.choice(N,N//26); k=k[vn(p[k,0]*.25+p[k,1]*.2,p[k,2]*.25)>.5]; made.append(blooms(p[k]+n[k]*.1,n[k],flowers,rng,.13)); bpy.context.scene.collection.objects.link(made[-1])
    return made
# ---- picture
def start(sky, sun, cam, look, lens=32, haze=None, exposure=0., clouds=.5, glow=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); HAZE.update(haze or {}); s=bpy.context.scene; r=s.render; r.engine='CYCLES'; c=s.cycles; c.samples=SAMPLES; c.use_denoising=True; c.max_bounces=6; c.transparent_max_bounces=24; c.diffuse_bounces=3; c.glossy_bounces=3; c.caustics_reflective=c.caustics_refractive=False; c.sample_clamp_indirect=4
    p=bpy.context.preferences.addons['cycles'].preferences; dev='CPU'
    for k in ('OPTIX','CUDA'):
        try:
            p.compute_device_type=k; p.get_devices(); g=[d for d in p.devices if d.type==k]
            if g: [setattr(d,'use',d.type==k) for d in p.devices]; dev=k; break
        except Exception: pass
    c.device='GPU' if dev!='CPU' else 'CPU'; print('DEVICE',dev); r.resolution_x=WIDTH; r.resolution_y=round(WIDTH*9/16); s.view_settings.view_transform='AgX'; s.view_settings.look='AgX - Punchy'; s.view_settings.exposure=exposure
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; N=w.node_tree.nodes; K=w.node_tree.links; bg=N['Background']; t=N.new('ShaderNodeTexCoord'); sp=N.new('ShaderNodeSeparateXYZ'); K.new(t.outputs['Generated'],sp.inputs[0]); rp=N.new('ShaderNodeValToRGB'); e=rp.color_ramp.elements; e[0].position=.0; e[0].color=col(sky[0]); e[1].position=.6; e[1].color=col(sky[2]); m=e.new(.16); m.color=col(sky[1]); K.new(sp.outputs[2],rp.inputs[0]); cur=rp.outputs[0]
    sd=unit(np.array(sun['dir'],float))
    if glow: dt=N.new('ShaderNodeVectorMath'); dt.operation='DOT_PRODUCT'; K.new(t.outputs['Generated'],dt.inputs[0]); dt.inputs[1].default_value=tuple(sd); pw=N.new('ShaderNodeMath'); pw.operation='POWER'; mxx=N.new('ShaderNodeMath'); mxx.operation='MAXIMUM'; K.new(dt.outputs['Value'],mxx.inputs[0]); mxx.inputs[1].default_value=0; K.new(mxx.outputs[0],pw.inputs[0]); pw.inputs[1].default_value=14; ad=N.new('ShaderNodeMixRGB'); ad.blend_type='ADD'; K.new(pw.outputs[0],ad.inputs[0]); K.new(cur,ad.inputs[1]); ad.inputs[2].default_value=col(glow); cur=ad.outputs[0]
    if clouds:
        dz=N.new('ShaderNodeMath'); dz.operation='ADD'; K.new(sp.outputs[2],dz.inputs[0]); dz.inputs[1].default_value=.16; cb=N.new('ShaderNodeCombineXYZ')
        for i in (0,1): q=N.new('ShaderNodeMath'); q.operation='DIVIDE'; K.new(sp.outputs[i],q.inputs[0]); K.new(dz.outputs[0],q.inputs[1]); K.new(q.outputs[0],cb.inputs[i])
        def noise(off):
            v=N.new('ShaderNodeVectorMath'); v.operation='ADD'; K.new(cb.outputs[0],v.inputs[0]); v.inputs[1].default_value=off; n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=1.25; n.inputs['Detail'].default_value=9; n.inputs['Roughness'].default_value=.55; K.new(v.outputs[0],n.inputs['Vector']); return n.outputs[0]
        a=noise((3.1,1.7,0)); b=noise((3.1+sd[0]*.13,1.7+sd[1]*.13,0)); al=N.new('ShaderNodeMapRange'); al.interpolation_type='SMOOTHSTEP'; al.inputs['From Min'].default_value=.62-.2*clouds; al.inputs['From Max'].default_value=.74-.2*clouds; K.new(a,al.inputs[0]); df=N.new('ShaderNodeMath'); df.operation='SUBTRACT'; K.new(a,df.inputs[0]); K.new(b,df.inputs[1]); sh=N.new('ShaderNodeMapRange'); sh.inputs['From Min'].default_value=-.07; sh.inputs['From Max'].default_value=.07; K.new(df.outputs[0],sh.inputs[0]); cc=N.new('ShaderNodeMixRGB'); K.new(sh.outputs[0],cc.inputs[0]); cc.inputs[1].default_value=col(sky[3]); cc.inputs[2].default_value=(1.25,1.2,1.12,1); hf=N.new('ShaderNodeMapRange'); hf.inputs['From Min'].default_value=.02; hf.inputs['From Max'].default_value=.14; K.new(sp.outputs[2],hf.inputs[0]); am=N.new('ShaderNodeMath'); am.operation='MULTIPLY'; K.new(al.outputs[0],am.inputs[0]); K.new(hf.outputs[0],am.inputs[1]); mx=N.new('ShaderNodeMixRGB'); K.new(am.outputs[0],mx.inputs[0]); K.new(cur,mx.inputs[1]); K.new(cc.outputs[0],mx.inputs[2]); cur=mx.outputs[0]
    K.new(cur,bg.inputs[0]); bg.inputs[1].default_value=sun.get('sky',1.)
    l=bpy.data.lights.new('sun','SUN'); l.energy=sun['power']; l.color=col(sun['c'])[:3]; l.angle=.018; o=bpy.data.objects.new('sun',l); s.collection.objects.link(o); o.rotation_euler=V(tuple(-sd)).to_track_quat('-Z','Y').to_euler()
    k=bpy.data.cameras.new('c'); k.lens=lens; k.clip_end=6000; o=bpy.data.objects.new('c',k); s.collection.objects.link(o); o.location=cam; o.rotation_euler=(V(look)-V(cam)).to_track_quat('-Z','Y').to_euler(); s.camera=o
def finish(name): bpy.context.scene.render.filepath=f'{OUT}/{name}.png'; bpy.ops.render.render(write_still=True)
def soil(c1,c2): 
    def f(N,K,b): g=N.new('ShaderNodeNewGeometry'); n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=.5; n.inputs['Detail'].default_value=8; K.new(g.outputs['Position'],n.inputs['Vector']); r=N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[0].color=col(c1); r.color_ramp.elements[1].position=.65; r.color_ramp.elements[1].color=col(c2); K.new(n.outputs[0],r.inputs[0]); K.new(r.outputs[0],b.inputs['Base Color'])
    return material(.9,build=f,spec=.1)
SCENES={}
def scene(f): SCENES[f.__name__]=f; return f
GREEN=('#1f4f1c','#3f8426','#74b235','#a9d24c')
@scene
def alps():
    start(('#dcecf7','#8fc3ee','#2f74c4','#a9bfd6'),dict(dir=(-.55,-.35,.62),power=4.6,c='#fff0d8',sky=.95),(0,-3,2.3),(0,20,3.9),lens=30,haze=dict(c='#b9d4ec',far=900.,top=.85),clouds=.55); rng=np.random.default_rng(3)
    H=lambda x,y:1.6*(fbm(x*.045+5,y*.045+5,4)-.5)+.05*np.abs(x)**1.15*smooth(4,40,y)*.6-3.2*smooth(16,44,y)*np.exp(-(np.abs(x+4)/30)**4)+.0
    W=-2.05; M=lambda x,y,z:(z>W+.15).astype(float)
    ground(H,(-170,170,-6,260),420,soil('#4c7a26','#7fae3c')); grass(H,(-34,34,-2.2,42),420000,('#3c6f1f','#6da62f','#a5cc4a','#d0d870'),rng,mask=M); meadow_flowers(H,(-22,22,-1.2,26),5200,('#ffffff','#ffd83a','#e8499a','#7a62e8','#ff6a3c'),rng,mask=M)
    water(W,(-60,60,10,110),'#12687f','#4fc0bd',ripple=.05,scale=.8,H=H); ms=mountain_shader(('#4d5160','#8d8f9c'),'#f6faff',58.,'#2f5a35',26.); mountains(190,420,620,190,2,ms); mountains(420,500,900,330,5,mountain_shader(('#565c70','#9a9fb0'),'#ffffff',95.,None,40.))
    F=[fir('f%d'%i,i,height=12+i*1.5) for i in range(3)]; T=broadleaf('t',4,GREEN,8.5)
    for x,y,s in ((-11.5,15,1.),(-15,20,1.15),(-19,17,.9),(-9.5,22,.8),(13,16,1.1),(17,21,1.25),(11,24,.85),(21,18,1.),(25,26,1.2),(-26,26,1.2)): place(F[int(rng.integers(3))],x,y,float(H(np.array(x),np.array(y)))-.1,s*.85,rng.uniform(0,6))
    for _ in range(420):
        x=rng.uniform(-150,150); y=rng.uniform(48,190); z=float(H(np.array(x),np.array(y)))
        if z>W+.5 and vn(np.array(x*.05),np.array(y*.05))>.35: place(F[int(rng.integers(3))],x,y,z-.2,rng.uniform(.6,1.25),rng.uniform(0,6))
    place(T,-7.4,10.5,float(H(np.array(-7.4),np.array(10.5)))-.1,.62,1.); R=[rock('r%d'%i,i,rock_shader(mossy=.35)) for i in range(3)]
    for x,y,s in ((4.6,5.5,.55),(5.7,6.1,.3),(-3.6,7.4,.4),(8.,10.5,.8),(-9.,8.,.6),(1.8,12.,.35)): place(R[int(rng.integers(3))],x,y,float(H(np.array(x),np.array(y)))+.05*s,s,rng.uniform(0,6))
@scene
def waterfalls():
    start(('#d6eef0','#9fd0ec','#3f8fd6','#b4c9d6'),dict(dir=(.25,-.45,.85),power=6.2,c='#fff1d2',sky=1.05),(0,-4,3.4),(0,20,5.2),lens=26,haze=dict(c='#cfe8ee',far=330.,top=.85),clouds=.6,exposure=.3); rng=np.random.default_rng(5)
    tops=[]; bank=lambda x,y:np.abs(x-3.2*np.sin(y*.07)); H=lambda x,y:-1.5+3.3*smooth(4.6,10.5,bank(x,y)+1.6*(fbm(x*.2+3,y*.2,3)-.5))+.9*(fbm(x*.3,y*.3,4)-.5); M=lambda x,y,z:(z>.25).astype(float)
    ground(H,(-60,60,-8,110),420,soil('#3d4f20','#6b7d35')); water(0,(-22,22,-8,110),'#0f7f8f','#62d2c4',ripple=.22,scale=1.5,H=H); rk=rock_shader(('#3a3835','#76716a','#aaa294'),'#4a7a24',.85); g=(GREEN[0],GREEN[1],GREEN[2],'#b5dd55'); fl=('#ff3f8f','#ff7ab8','#ffffff')
    fs=fall_shader(); W=[]
    for x,y,f,w,h,sd in ((-16.5,15,1.2,42,19,1),(18,14,-1.15,44,22,2),(-20,48,.95,48,26,3),(22,50,-.9,48,29,4),(0,88,0,90,34,6)):
        P,n=cliff(x,y,f,w,h,sd,rk); W.append((P,n)); ivy(P,n,rng,g,curtains=int(w*3.4),flowers=fl,leaf=.21,per=340,long=(3,h*.5))
        for _ in range(int(w*.5)): q=P[-1,int(rng.integers(0,P.shape[1]))]; tops.append((q[0]-n[-6,0,0]*0+rng.normal(0,.6),q[1]+rng.normal(0,.6)+1.5,q[2]-.6))
    def fall(k,u,w,out=1.0,low=0.):
        P,n=W[k]; j=int(u*(P.shape[1]-1)); d=n[:,j-6:j+7].mean((0,1)); d[2]=0; d=unit(d); q=P[:,j-8:j+9].reshape(P.shape[0],-1,3); reach=((q@d).max(1)); top=reach[-1]; c=P[-1,j]; path=[c-d*1.2+[0,0,.1]]; far=top-(c@d)
        for t in np.linspace(.97,0,14): far=max(far,reach[int(t*(len(P)-1))]-(c@d)); path.append(np.array([c[0]+d[0]*(far+out*(1-t)**.5),c[1]+d[1]*(far+out*(1-t)**.5),low+(c[2]-low)*t]))
        waterfall(path,w,fs); e=path[-1]; mist(e[0]+d[0]*.8,e[1]-1.8,1.5,w*2.1,3.,.75)
    fall(0,.66,2.5); fall(1,.3,1.7); fall(3,.45,2.4); fall(4,.5,4.6); fall(2,.5,1.6)
    B=[bush('b0',1,g,fl,size=1.1),bush('b1',2,g,None,size=1.3),bush('b2',3,('#27601e','#57a02c','#a8dc4a'),('#ffffff','#ffe14a'),size=.9)]; E=[fern('e0',1),fern('e1',2)]; T=[broadleaf('t0',7,g,10.,1.15),broadleaf('t1',8,g,9.,1.)]; R=[rock('r%d'%i,i+4,rk) for i in range(3)]
    for _ in range(260):
        x=rng.uniform(-15,15); y=rng.uniform(.5,60); z=float(H(np.array(x),np.array(y)))
        if z>.5: place(B[int(rng.integers(3))] if rng.random()<.5 else E[int(rng.integers(2))],x,y,z-.1,rng.uniform(.6,1.25),rng.uniform(0,6))
        elif z>-.5: place(R[int(rng.integers(3))],x,y,z+.1,rng.uniform(.25,.8),rng.uniform(0,6))
    for x,y,s in ((-9.5,7.5,.72),(10.5,9.5,.8),(-10.5,33,1.),(11,28,.9)): place(T[int(rng.integers(2))],x,y,float(H(np.array(x),np.array(y)))-.2,s,rng.uniform(0,6))
    for q in tops: place(T[int(rng.integers(2))] if rng.random()<.4 else B[int(rng.integers(3))],*q,rng.uniform(.5,.9),rng.uniform(0,6))
    grass(H,(-22,22,-3,34),160000,('#2f651c','#5f9f2b','#a2d048'),rng,mask=M)
@scene
def autumn():
    start(('#ffe9c8','#f6c894','#7fa9cf','#d6b6a0'),dict(dir=(.62,.5,.5),power=7.5,c='#ffdba6',sky=1.05),(0,-3,2.),(0,20,4.4),lens=30,haze=dict(c='#ffd9a0',far=260.,top=.85),clouds=.45,glow='#ffb45a',exposure=.45); rng=np.random.default_rng(8)
    H=lambda x,y:1.3*(fbm(x*.06+2,y*.06+8,4)-.5)+.012*x*x*smooth(3,30,y)*.3-.9*np.exp(-((x-1.5-2.5*np.sin(y*.12))/2.6)**2); W=-.62; M=lambda x,y,z:(z>W+.1)*.55
    ground(H,(-90,90,-6,150),400,soil('#7a4a1e','#b8772c')); water(W,(-16,18,-6,80),'#274a4c','#6f8f78',ripple=.08,scale=1.4,H=H); grass(H,(-28,28,-2.2,36),230000,('#7d7a24','#b59a35','#d8b24a','#c8742c'),rng,tall=.26,mask=M)
    n=70000; y=-2+46*rng.random(n)**1.8; x=rng.uniform(-30,30,n)*(.3+.7*(y+2)/46); z=np.maximum(H(x,y),W+.012)+.02; P,F=leaves(np.stack([x,y,z],1),unit(np.stack([rng.normal(0,1,n),rng.normal(0,1,n),rng.normal(0,.2,n)],1)),unit(np.stack([rng.normal(0,.35,n),rng.normal(0,.35,n),np.ones(n)],1)),.13,rng,wide=.75); mesh('fallen',P,F,material(.6,attr=True,translucent=.3),np.repeat(np.array([c3(t) for t in ('#e0561c','#f09a24','#f7c63c','#b8341c','#8f4a1c')])[rng.integers(0,5,n)],5,0))
    T=[broadleaf('a0',11,('#a5330f','#e2601a','#f79a2c'),9.5,1.05),broadleaf('a1',12,('#c9701a','#f2a428','#ffd454'),10.,1.),broadleaf('a2',13,('#8f1f12','#cf3a1c','#f0702c'),8.5,1.1),broadleaf('a3',14,('#6f7a1f','#b5a52c','#e8c944'),10.5,.95)]
    for x,y,s in ((-6.8,8.5,.8),(8.2,9.5,.88),(-11,14,1.),(12.5,15,1.05),(-7.5,20,.95),(8.5,22,1.)): place(T[int(rng.integers(4))],x,y,float(H(np.array(x),np.array(y)))-.1,s,rng.uniform(0,6))
    for _ in range(190):
        x=rng.uniform(-70,70); y=rng.uniform(24,125)
        if abs(x-1.5)>5+y*.03: place(T[int(rng.integers(4))],x,y,float(H(np.array(x),np.array(y)))-.1,rng.uniform(.8,1.3),rng.uniform(0,6))
    R=[rock('r%d'%i,i+8,rock_shader(mossy=.55,moss='#7a7a2c')) for i in range(3)]
    for _ in range(46):
        y=rng.uniform(.5,34); x=1.5+2.5*math.sin(y*.12)+rng.choice([-1,1])*rng.uniform(1.4,3.6); place(R[int(rng.integers(3))],x,y,float(H(np.array(x),np.array(y)))+.05,rng.uniform(.2,.65),rng.uniform(0,6))
@scene
def blossom():
    start(('#fdeef0','#c4def4','#6aa9e2','#d5c8dc'),dict(dir=(-.6,-.3,.6),power=5.4,c='#fff0dc',sky=1.45),(0,-3,2.2),(0,20,4.1),lens=30,haze=dict(c='#dfe2f4',far=700.,top=.85),clouds=.5); rng=np.random.default_rng(13)
    H=lambda x,y:1.5*(fbm(x*.05+12,y*.05+1,4)-.5)+.02*np.abs(x)*smooth(5,30,y)-2.6*smooth(13,26,y)*np.exp(-(np.abs(x-3)/17)**4); W=-1.25; M=lambda x,y,z:(z>W+.12).astype(float)
    ground(H,(-140,140,-6,230),420,soil('#55832e','#86b347')); water(W,(-40,46,8,90),'#2d7f93','#8fd6cf',ripple=.05,scale=.9,H=H); grass(H,(-32,32,-2.2,40),360000,('#3f7a24','#77b23a','#b4d65a'),rng,tall=.27,mask=M); meadow_flowers(H,(-20,20,-1.2,24),2600,('#ffffff','#ffd2e6','#ffe56a'),rng,size=.055,tall=.27,mask=M)
    pk=('#f07fb0','#ff9fc8','#ffcfe4','#fff4fa'); T=[broadleaf('c%d'%i,20+i,pk,7.5+i*.6,1.3,leaf=.13,count=70000,wood=('#2b1d1c','#6a4a44')) for i in range(3)]; G=broadleaf('g',31,GREEN,9.); F=fir('f',3)
    for x,y,s in ((-7.2,8.5,.92),(8.8,9.8,1.),(-12.5,14,1.1),(13.5,17,1.15),(-9,22,1.),(17,26,1.2),(-19,24,1.2)): place(T[int(rng.integers(3))],x,y,float(H(np.array(x),np.array(y)))-.1,s,rng.uniform(0,6))
    for _ in range(260):
        x=rng.uniform(-125,125); y=rng.uniform(42,170); z=float(H(np.array(x),np.array(y)))
        if z>W+.4: q=rng.random(); place(T[int(rng.integers(3))] if q<.45 else G if q<.75 else F,x,y,z-.1,rng.uniform(.8,1.3),rng.uniform(0,6))
    n=16000; y=-2+40*rng.random(n)**1.6; x=rng.uniform(-26,26,n)*(.3+.7*(y+2)/42); z=np.maximum(H(x,y),W+.01)+np.where((rng.random(n)<.06)&(y>7),rng.uniform(0,6,n),.05); P,Fc=leaves(np.stack([x,y,z],1),unit(rng.normal(0,1,(n,3))*[1,1,.4]),unit(rng.normal(0,.5,(n,3))+[0,0,1]),.075,rng,wide=.85); mesh('petals',P,Fc,material(.6,attr=True,translucent=.4),np.repeat(np.array([c3(t) for t in pk[1:]])[rng.integers(0,3,n)],5,0))
    mountains(210,460,760,210,9,mountain_shader(('#5d6a86','#a0a9c0'),'#ffffff',86.,'#56806a',36.)); R=[rock('r%d'%i,i+2,rock_shader(mossy=.5)) for i in range(3)]
    for x,y,s in ((4.4,6,.5),(5.3,6.6,.28),(-3.5,8.,.38),(7.4,11.,.7),(-5.,11.5,.55)): place(R[int(rng.integers(3))],x,y,float(H(np.array(x),np.array(y)))+.05*s,s,rng.uniform(0,6))
@scene
def winter():
    start(('#ffe3cf','#b9cdee','#4f7fc4','#a8b4d6'),dict(dir=(-.7,.1,.32),power=5.,c='#ffd2a4',sky=.9),(0,-3,2.1),(0,20,4.2),lens=30,haze=dict(c='#d9dcf0',far=520.,top=.85),clouds=.5,glow='#ff9a5a',exposure=.1); rng=np.random.default_rng(21)
    H=lambda x,y:1.7*(fbm(x*.05+22,y*.05+4,4)-.5)+.02*np.abs(x)*smooth(5,30,y)-2.4*smooth(12,24,y)*np.exp(-(np.abs(x+2)/16)**4); W=-1.15; snow=material(.55,'#f3f7ff',spec=.35)
    ground(H,(-150,150,-6,240),500,snow); water(W,(-44,40,8,90),'#5f8fb4','#b9dcec',ripple=.02,scale=.5,H=H); F=[fir('w%d'%i,i+40,tones=('#16382f','#3d6a58','#dfeaf5','#ffffff'),height=12+i*1.6,wide=.24) for i in range(3)]; R=[rock('r%d'%i,i+2,rock_shader(moss='#f4f8ff',mossy=1.)) for i in range(3)]
    for x,y,s in ((-7.8,10,.82),(-11.5,13,1.05),(-15,18,1.2),(8.4,10.5,.9),(12.4,14,1.1),(10.5,20,.9),(17,20,1.25),(-20,24,1.2)): place(F[int(rng.integers(3))],x,y,float(H(np.array(x),np.array(y)))-.1,s,rng.uniform(0,6))
    for _ in range(520):
        x=rng.uniform(-135,135); y=rng.uniform(40,190); z=float(H(np.array(x),np.array(y)))
        if z>W+.4 and vn(np.array(x*.05),np.array(y*.05))>.3: place(F[int(rng.integers(3))],x,y,z-.2,rng.uniform(.6,1.3),rng.uniform(0,6))
    for x,y,s in ((4.4,6,.5),(5.4,6.7,.28),(-3.6,8.,.4),(7.4,11.,.7)): place(R[int(rng.integers(3))],x,y,float(H(np.array(x),np.array(y)))+.05*s,s,rng.uniform(0,6))
    mountains(200,460,740,230,4,mountain_shader(('#55627e','#98a2bc'),'#ffffff',42.,None,40.)); n=2600; y=2+30*rng.random(n); x=rng.uniform(-1,1,n)*(3+y*.75); z=rng.uniform(-1,12,n); P,Fc=leaves(np.stack([x,y,z],1),unit(rng.normal(0,1,(n,3))),unit(rng.normal(0,1,(n,3))),.03,rng,wide=1.); mesh('flakes',P,Fc,material(.5,'#ffffff',haze=False))
if __name__=='__main__':
    for n in NAMES or list(SCENES): t0=time.time(); SCENES[n](); t1=time.time(); finish(n); print('DONE',n,'build %.0f s, render %.0f s'%(t1-t0,time.time()-t1),flush=True)
