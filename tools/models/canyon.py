# Pictures for the canyon of the 3D Flappy games: wall, plants, turf, sky. blender -b -P canyon.py -- OUT SCALE SAMPLES names...
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scapes import *
SCALE = WIDTH/100; rng = np.random.default_rng(2); G4=('#1f4f1c','#3f8426','#6fb032','#b5dd55'); PINK=('#ff3f8f','#ff7ab8','#ffffff')
def studio(size, res, top=False, sun=(-.45,-.75,.85), power=3.6, sky=1.15, clear=True):
    """flat picture of x-size × z-size (or y-size from above), without perspective"""
    w,h=size; start(('#dfeef6','#a9d2ee','#6fa8de','#c0d0dc'),dict(dir=sun,power=power,c='#fff1d8',sky=sky),(0,-200,h/2),(0,0,h/2),haze=dict(c='#ffffff',far=1e9,top=0.),clouds=0); s=bpy.context.scene; c=s.camera; c.data.type='ORTHO'; c.data.ortho_scale=max(w,h); c.data.clip_end=900
    if top: c.location=(0,0,100); c.rotation_euler=(0,0,0)
    s.render.resolution_x=round(res*SCALE); s.render.resolution_y=round(res*h/w*SCALE); s.render.film_transparent=clear; s.render.image_settings.color_mode='RGBA' if clear else 'RGB'
def wall():
    W,H,over=128.,64.,16.; studio((W+over,H),4608,clear=False,sky=1.3); rk=rock_shader(('#45423c','#837c70','#b9ae98'),'#4a7a24',.7); P,n=cliff(0,0,0,W,H*1.06,3,rk,n=(900,460),lean=.12,rough=.9,around=True); n=-n if n[...,1].mean()>0 else n
    me=bpy.context.scene.collection.objects[-1]; D=-P[...,1]; zs=P[:,0,2]; grid=np.array([[np.interp(z,zs,D[:,int(round(u/W*(P.shape[1]-1)))]) for u in range(0,128)] for z in np.linspace(0,H,65)]); np.savez(OUT+'/wall.npz',d=grid.astype(np.float32))
    made=ivy(P,n,rng,G4,curtains=300,leaf=.24,flowers=PINK,per=430,long=(5,26),around=W)+ivy(P,n,rng,('#2f6f2a','#5f9f3a','#9fd04a'),curtains=120,leaf=.3,per=260,long=(3,9),around=W)
    B=[bush('b0',1,G4,PINK,size=1.1),bush('b1',2,G4,None,size=1.3),bush('b2',3,('#27601e','#57a02c','#a8dc4a'),('#ffffff','#ffe14a'),size=.9)]; E=[fern('e0',1),fern('e1',2)]
    ok=np.argwhere(n[:-6,:-1,2]>.45); 
    for i,j in ok[rng.choice(len(ok),min(520,len(ok)),replace=False)]:
        q=P[i,j]; k=rng.integers(5); s=rng.uniform(.8,2.)
        for dx in (0,-W,W): place((B+E)[k],q[0]+dx,q[1],q[2]-.15,s,rng.uniform(0,6))
    for o in [me]+made:
        for dx in (-W,W): c=o.copy(); c.location.x+=dx; bpy.context.scene.collection.objects.link(c)
def palm(name, seed, height=9.):
    r=np.random.default_rng(seed); t=np.linspace(0,1,12); lean=r.uniform(.8,1.8); path=np.stack([lean*t**1.8,0*t,height*t],1); R=.24-.11*t+.03*(np.arange(12)%2); top=path[-1]; p=[];d=[];nn=[];L=[]; paths=[(path,R)]
    for k in range(19):
        a=k/19*TAU+r.normal(0,.12); up=r.uniform(-.1,1.05); l=r.uniform(4.2,5.4); u=np.array([math.cos(a),math.sin(a),0]); s=np.linspace(0,1,74); c=top+u*(s*l*(.9-.2*up*.3))[:,None]+np.array([0,0,1])*(l*(up*s*.75-(.55+.45*up)*s**2.1))[:,None]; T=unit(np.gradient(c,axis=0)); side=np.array([-u[1],u[0],0]); paths.append((c[::9],np.linspace(.045,.01,len(c[::9]))))
        for g in (-1,1): p.append(c); d.append(unit(side*g*.9+T*.55-np.array([0,0,.35])+r.normal(0,.05,(74,3)))); nn.append(np.tile(np.cross(side*g,T).mean(0)*0+[0,0,1.],(74,1))); L.append(1.25*np.sin(np.pi*np.clip(s*.86+.1,0,1))**.6)
    p=np.concatenate(p); P,F=leaves(p,np.concatenate(d),np.concatenate(nn),np.concatenate(L),r,wide=.085,fold=.05,curl=.3); C=np.array([c3(x) for x in ('#2e6b22','#5c9f2c','#9ac63f')]); u=np.clip(r.random(len(p))*.8+.1,0,.999)*2; i=u.astype(int); f=(u-i)[:,None]; return asset(name,[sticks(paths,bark('#5a4630','#a58b67')),mesh('palm',P,F,material(.4,attr=True,translucent=.35),np.repeat(C[i]*(1-f)+C[i+1]*f,5,0),link=False)])
def curtain(name, seed, w, h, flowers):
    """ivy that hangs freely, from z = h down"""
    r=np.random.default_rng(seed); n=(40,60); U,Z=np.meshgrid(np.linspace(-w/2,w/2,n[0]),np.linspace(0,h,n[1])); P=np.stack([U,0*U,Z],-1); nr=np.zeros_like(P); nr[...,1]=-1; return ivy(P,nr,r,G4,curtains=17,leaf=.22,flowers=flowers,top=.999,least=.97,per=330,long=(h*.3,h*.95))
CARDS=dict(
 tree0=((11,11),900,lambda: place(broadleaf('t',7,G4,10.,1.2,count=60000),0,0,0)), tree1=((11,11),900,lambda: place(broadleaf('t',8,('#234f1c','#4b8a28','#86bb3a','#c4de5c'),10.2,1.15,count=60000),0,0,0)), tree2=((11,11),900,lambda: place(broadleaf('t',9,('#b23a7a','#e8609c','#ff9cc4','#ffd3e4'),9.8,1.2,count=56000),0,0,0)),
 palm0=((11,12.5),900,lambda: place(palm('p',3),0,0,0)), palm1=((11,12.5),900,lambda: place(palm('p',5,7.6),0,0,0,1,2.6)),
 bush0=((3.2,2.2),640,lambda: place(bush('b',1,G4,PINK,size=1.25,count=12000),0,0,0)), bush1=((3.2,2.2),640,lambda: place(bush('b',2,('#27601e','#57a02c','#a8dc4a'),('#ffffff','#ffe14a'),size=1.25,count=12000),0,0,0)), bush2=((3.2,2.2),640,lambda: place(bush('b',3,G4,None,size=1.3,count=12000),0,0,0)),
 fern0=((2.6,1.5),640,lambda: place(fern('f',1),0,0,0,1.15)), ivy0=((5,11),560,lambda: curtain('i',1,4,10.7,PINK)), ivy1=((5,11),560,lambda: curtain('i',2,4,10.7,None)),
 rock0=((2.6,1.7),560,lambda: place(rock('r',5,rock_shader(moss='#4a7a24',mossy=.8)),0,0,.55)), tuft0=((1.6,1.0),480,lambda: tuft()))
def tuft():
    n=420; x=rng.normal(0,.27,n); y=rng.normal(0,.2,n); L=rng.uniform(.45,.95,n); a=np.arctan2(y,x)+rng.normal(0,.5,n); d=np.stack([np.cos(a),np.sin(a),0*a],1); P,F=leaves(np.stack([x,y,0*x],1),unit(d*rng.uniform(.1,.75,n)[:,None]+[0,0,1]),unit(rng.normal(0,.4,(n,3))+d+[0,-.6,.4]),L,rng,wide=.035,fold=.0,curl=.35); C=np.array([c3(t) for t in ('#3c7a1f','#6da62f','#a5cc4a')])[rng.integers(0,3,n)]; mesh('tuft',P,F,material(.5,attr=True,translucent=.35),np.repeat(C,5,0))
def turf():
    T=12.; studio((T,T),1024,top=True,clear=False,sun=(-.5,-.4,.8)); n=150000; x=rng.uniform(-T/2,T/2,n); y=rng.uniform(-T/2,T/2,n); a=rng.uniform(0,TAU,n); d=np.stack([np.cos(a),np.sin(a),.9+0*a],1); pr=lambda k: .5+.25*(np.sin(x/T*TAU*k+1.3*k)+np.sin(y/T*TAU*k+2.1*k)*1.); P,F=leaves(np.stack([x,y,0*x],1),unit(d),np.tile([0,0,1.],(n,1)),.2,rng,wide=.12,curl=.5); C=np.array([c3(t) for t in ('#33691d','#5c9a2a','#8fc03f','#b9d659')]); u=np.clip(.5*pr(1)+.3*pr(2)+rng.normal(0,.17,n),0,.999)*3; i=u.astype(int); f=(u-i)[:,None]; o=[mesh('turf',P,F,material(.5,attr=True,translucent=.3),np.repeat(C[i]*(1-f)+C[i+1]*f,5,0))]
    k=rng.choice(n,260); b=blooms(np.stack([x[k],y[k],.24+0*x[k]],1),np.tile([0,0,1.],(260,1)),('#ffffff','#ffd83a','#ff7ab8','#b184ff'),rng,.075); bpy.context.scene.collection.objects.link(b); o.append(b); ground(lambda x,y:0*x,(-30,30,-30,30),3,soil('#35551c','#55762a'))
    for q in o:
        for dx in (-T,0,T):
            for dy in (-T,0,T):
                if dx or dy: c=q.copy(); c.location=(dx,dy,0); bpy.context.scene.collection.objects.link(c)
def sky():
    start(('#d5ebf1','#8cc6ec','#2a6fc4','#b4c9dc'),dict(dir=(-.45,-.6,.7),power=4.6,c='#fff0d4',sky=1.),(0,0,30),(0,10,30),haze=dict(c='#cfe6ee',far=620.,top=.93),clouds=.62); s=bpy.context.scene; c=s.camera; c.data.type='PANO'; c.data.panorama_type='EQUIRECTANGULAR'; c.rotation_euler=(math.pi/2,0,0); s.render.resolution_x=round(4096*SCALE); s.render.resolution_y=round(2048*SCALE)
    m=mountain_shader(('#56604c','#8b8f78'),'#6f9a4c',500.,'#3f7436',60.); n=700
    for R0,R1,h,sd in ((420,760,230,3.),(900,1500,430,8.)):
        A,Q=np.meshgrid(np.linspace(0,TAU,n),np.linspace(0,1,150)); R=R0+(R1-R0)*Q; X,Y=R*np.cos(A),R*np.sin(A); e=np.sin(np.pi*np.clip(Q*1.05,0,1))**.8; Z=-60+h*e*(ridged(X/h*.6+sd,Y/h*.6+sd,7)**1.2*(.35+1.1*fbm(X/h*.3+sd,Y/h*.3,2))+.12); i=np.arange(n*150).reshape(150,n); F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); mesh('ring',np.stack([X,Y,Z],-1).reshape(-1,3),F,m)
JOBS=dict(wall=wall,turf=turf,sky=sky)
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    for n in NAMES or [*JOBS,*CARDS]:
        t0=time.time()
        if n in JOBS: JOBS[n]()
        else: size,res,make=CARDS[n]; studio(size,res,sky=1.35); make()
        finish(n); print('DONE',n,'%.0f s'%(time.time()-t0),flush=True)
