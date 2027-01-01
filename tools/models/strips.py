# Backgrounds of the 2D games: seamless strips in three layers for five forests. blender -b -P strips.py -- OUT SCALE SAMPLES [season-layer ...]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scapes import *
SCALE=WIDTH/100; WIDE=3.2 # a strip is this many screens wide, measured in screen heights
VIEW=dict(near=(9.,.66,1.02),mid=(17.,.0,.92),far=(46.,.0,.9)) # metres per screen height; top and bottom of the strip in screen heights
GROUND=dict(near=.84,mid=.80,far=.74); TILT=dict(near=.13,mid=.1,far=.07); G4=('#1f4f1c','#3f8426','#74b235','#b5dd55')
S=dict(
 autumn=dict(sky=('#ffe9c8','#f8cf9c','#8fb0cc','#d6b6a0'),sun=dict(dir=(.62,-.35,.6),power=6.5,c='#ffdba6',sky=1.15),haze='#ffdcaa',turf=('#7d7a24','#b59a35','#dcb64a','#cf7a2c'),soil=('#7a4a1e','#b8772c'),petals=('#e0561c','#f09a24','#f7c63c','#b8341c'),glow='#ffb45a'),
 blossom=dict(sky=('#fdeef0','#c4def4','#6aa9e2','#d5c8dc'),sun=dict(dir=(-.5,-.45,.7),power=5.4,c='#fff0dc',sky=1.35),haze='#f3e6f4',turf=('#3f7a24','#77b23a','#b4d65a'),soil=('#55832e','#86b347'),petals=('#ff9fc8','#ffcfe4','#fff4fa'),flowers=('#ffffff','#ffd2e6','#ffe56a')),
 summer=dict(sky=('#dcecf7','#8fc3ee','#2f74c4','#a9bfd6'),sun=dict(dir=(-.5,-.45,.7),power=5.4,c='#fff0d8',sky=1.25),haze='#cfe4f4',turf=('#3c6f1f','#6da62f','#a5cc4a','#d0d870'),soil=('#4c7a26','#7fae3c'),flowers=('#ffffff','#ffd83a','#e8499a','#7a62e8','#ff6a3c')),
 winter=dict(sky=('#ffe3cf','#c4d4ef','#5c89c9','#a8b4d6'),sun=dict(dir=(-.6,-.35,.5),power=5.,c='#ffdcb8',sky=1.2),haze='#dfe5f5',turf=None,soil=('#f3f7ff','#e4ecfa')),
 jungle=dict(sky=('#d6eef0','#9fd0ec','#3f8fd6','#b4c9d6'),sun=dict(dir=(-.45,-.5,.8),power=5.6,c='#fff1d2',sky=1.3),haze='#cfeae2',turf=('#2f651c','#5f9f2b','#a2d048'),soil=('#3d4f20','#6b7d35'),flowers=('#ff3f8f','#ff7ab8','#ffffff')))
def trees(season):
    if season=='autumn': return [broadleaf('a0',11,('#a5330f','#e2601a','#f79a2c'),9.5,1.05),broadleaf('a1',12,('#c9701a','#f2a428','#ffd454'),10.,1.),broadleaf('a2',13,('#8f1f12','#cf3a1c','#f0702c'),8.5,1.1),broadleaf('a3',14,('#8a851f','#c9b02c','#f0d048'),10.5,.95),broadleaf('a4',15,('#b8501a','#f08a24','#ffc040'),9.,1.15)]
    if season=='blossom': return [broadleaf('c%d'%i,20+i,('#f07fb0','#ff9fc8','#ffcfe4','#fff4fa'),7.8+i*.6,1.25,leaf=.14,count=64000,wood=('#3b2a26','#7a5a50')) for i in range(4)]
    if season=='summer': return [broadleaf('s0',4,G4,9.),broadleaf('s1',5,('#2c5f1f','#5a9a2c','#9ac83f','#d2e06a'),10.),fir('f0',1),fir('f1',2,height=14.5),broadleaf('s2',6,G4,8.4,1.15)]
    if season=='winter': return [fir('w%d'%i,i+40,tones=('#1d4438','#4d7a68','#dfeaf5','#ffffff'),height=11+i*1.3,wide=.24) for i in range(4)]
    from canyon import palm; return [broadleaf('t0',7,G4,10.,1.15),palm('p0',3),broadleaf('t1',8,('#234f1c','#4b8a28','#86bb3a','#c4de5c'),9.6,1.1),palm('p1',5,7.6),broadleaf('t2',9,('#b23a7a','#e8609c','#ff9cc4','#ffd3e4'),8.4,1.1)]
def strip(season, layer):
    q=S[season]; m,y0,y1=VIEW[layer]; W=WIDE*m; hz=dict(near=.002,mid=.035,far=.16)[layer]; D=dict(near=200.,mid=42.,far=150.)[layer]
    start(q['sky'],q['sun'],(0,-D,0),(0,0,0),haze=dict(c=q['haze'],far=-D/math.log(1-hz),top=1.,light=1.1),clouds=0,exposure=.35); s=bpy.context.scene; cam=s.camera; cam.data.type='ORTHO'; cam.data.clip_end=2000; h=(y1-y0)*m; cam.data.ortho_scale=max(W,h); a=TILT[layer]; cam.rotation_euler=(math.pi/2-a,0,0); zc=(GROUND[layer]-(y0+y1)/2)*m; cam.location=(0,-D*math.cos(a),D*math.sin(a)+zc/math.cos(a))
    px=1080*SCALE; s.render.resolution_x=round(WIDE*px); s.render.resolution_y=round((y1-y0)*px); s.render.film_transparent=True; s.render.image_settings.color_mode='RGBA'; rng=np.random.default_rng(len(season)*7+len(layer)); link=bpy.context.scene.collection.objects
    wave=lambda x,k,p: np.sin(x/W*TAU*k+p); col_=link
    def around(f):
        """puts a thing at x and its copies one strip to the left and right"""
        for dx in (-W,0,W): f(dx)
    def copies(o):
        for dx in (-W,W): c=o.copy(); c.location.x+=dx; link.link(c)
    T=trees(season); flat=lambda H,y,n,mat: copies(ground(H,(-W/2-.02,W/2+.02,y[0],y[1]),n,mat)); winter=season=='winter'; soilm=material(.55,'#f3f7ff',spec=.35) if winter else soil(*q['soil']); R=[rock('r%d'%i,i+2,rock_shader(moss='#f4f8ff' if winter else '#7a7a2c' if season=='autumn' else '#4f7a2a',mossy=1. if winter else .6)) for i in range(3)]
    if layer=='near':
        H=lambda x,y:.28*wave(x,1,.3)+.16*wave(x,2,1.9)+.07*wave(x,5,.4)+(.05*np.sin(y*1.7+x/W*TAU*3) if not winter else .1*np.sin(y*.5+wave(x,3,1.))+.05*wave(x,7,y*.4))-.03*(y+1); flat(H,(-24,7),360,soilm)
        if q['turf']: copies(grass(H,(-W/2,W/2,-22,6.5),460000,q['turf'],rng,tall=.36,even=1,wide=1.5))
        if q.get('flowers'):
            n=1500 if season=='summer' else 800; x=rng.uniform(-W/2,W/2,n); y=rng.uniform(-20,6,n); z=H(x,y); o=blooms(np.stack([x,y,z+rng.uniform(.28,.5,n)],1),np.tile([0,-.8,.6],(n,1)),q['flowers'],rng,.085); link.link(o); copies(o)
        if q.get('petals'): n=15000; x=rng.uniform(-W/2,W/2,n); y=rng.uniform(-21,6.5,n); P,F=leaves(np.stack([x,y,H(x,y)+rng.uniform(.05,.3,n)],1),unit(rng.normal(0,1,(n,3))*[1,1,.3]),unit(rng.normal(0,.5,(n,3))+[0,-.5,1]),.12 if season=='autumn' else .07,rng,wide=.75); o=mesh('fallen',P,F,material(.6,attr=True,translucent=.3),np.repeat(np.array([c3(t) for t in q['petals']])[rng.integers(0,len(q['petals']),n)],5,0)); copies(o)
        B=[bush('b0',1,G4,q.get('flowers'),size=1.25),fern('e0',1,tones=('#8a5a1c','#c98a2c','#e6b84a') if season=='autumn' else ('#2c6b22','#5fa52f','#93c94a')),bush('b1',2,('#a5401a','#d8702a','#f0a83a') if season=='autumn' else G4,None,size=1.1)]
        for i in range(0 if winter else 15 if season=='jungle' else 8): x=rng.uniform(-W/2,W/2); y=rng.uniform(1.5,6); k=1 if season=='autumn' and i%3==0 else int(rng.integers(3)); k=2 if season=='autumn' and k==0 else k; sz=rng.uniform(.6,1.)*(.95 if k==1 else 1); around(lambda dx: place(B[k],x+dx,y,float(H(x,y))-.05,sz,1.))
        for i in range(16 if winter else 0): x=rng.uniform(-W/2,W/2); y=rng.uniform(0,6.5); sz=rng.uniform(.06,.17); k=int(rng.integers(len(T))); around(lambda dx: place(T[k],x+dx,y,float(H(x,y))-.05,sz,i*1.))
        for i in range(11): x=rng.uniform(-W/2,W/2); y=rng.uniform(-9,5); sz=rng.uniform(.18,.5); k=int(rng.integers(3)); around(lambda dx: place(R[k],x+dx,y,float(H(x,y))+.05*sz,sz,i*1.))
    elif layer=='mid':
        H=lambda x,y:.8*wave(x,1,.9)+.45*wave(x,2,.2)+.2*wave(x,5,2.)+.012*(y+4)*(1+wave(x,2,2.)); flat(H,(-34,75),340,soilm)
        if q['turf']: copies(grass(H,(-W/2,W/2,-32,62),330000,q['turf'],rng,tall=.5,even=1,wide=3.))
        xs=[]; n=dict(autumn=17,blossom=14,summer=18,winter=22,jungle=24)[season]
        for i in range(n):
            x=(i+rng.uniform(.1,.9))/n*W-W/2; y=rng.choice([2.,9.,18.,30.])+rng.uniform(-2,3); k=int(rng.integers(len(T))); sz=rng.uniform(.8,1.12); ro=rng.uniform(0,6); around(lambda dx: place(T[k],x+dx,y,float(H(x,y))-.15,sz,ro))
        B=[bush('b0',1,G4 if season!='autumn' else ('#a5401a','#d8702a','#f0a83a'),None if season=='autumn' else q.get('flowers'),size=2.3)]
        for i in range(0 if winter else 20): x=rng.uniform(-W/2,W/2); y=rng.uniform(-3,20); sz=rng.uniform(.5,1.1); around(lambda dx: place(B[0],x+dx,y,float(H(x,y))-.1,sz,i*1.))
    else:
        H=lambda x,y:3.2*wave(x,1,2.2)+1.6*wave(x,3,.6)+.05*(y+10)*(1+.8*wave(x,2,1.1)); flat(H,(-130,120),300,soilm)
        if season=='jungle':
            rk=rock_shader(('#45423c','#837c70','#b9ae98'),'#4a7a24',.5); P,n=cliff(0,70,0,W,31,3,rk,n=(700,300),around=True,rough=1.2); n=-n if n[...,1].mean()>0 else n; me=link[-1]; me.location.z=4; P=P+[0,0,4]; made=ivy(P,n,rng,G4,curtains=210,leaf=.45,flowers=q['flowers'],per=300,long=(5,16),around=W); [copies(o) for o in [me]+made]; fs=fall_shader()
            for u,w in ((.2,3.2),(.52,2.),(.81,4.2)): j=int(u*700); x,y,z=P[-1,j]; front=P[:,j-16:j+17,1].min(); around(lambda dx: waterfall([(x+dx,y+2,z+.3),(x+dx,min(y-1,front+1),z-.8),(x+dx,front-1,z*.5),(x+dx,front-1.5,2.)],w,fs))
            for i in range(46): x=rng.uniform(-W/2,W/2); k=int(rng.integers(len(T))); z=P[-1,int((x/W+.5)*698)]; sz=rng.uniform(.6,1.1); around(lambda dx: place(T[k],x+dx,z[1]+rng.uniform(.5,5),z[2]-.5,sz,i*1.))
        n=dict(autumn=170,blossom=120,summer=170,winter=210,jungle=70)[season]
        for i in range(n): x=rng.uniform(-W/2,W/2); y=rng.uniform(-8,66 if season=='jungle' else 105); k=int(rng.integers(len(T))); sz=rng.uniform(.75,1.15); ro=rng.uniform(0,6); around(lambda dx: place(T[k],x+dx,y,float(H(x,y))-.2,sz,ro))
def sky(season):
    """the still background: sky, clouds and mountains far away"""
    q=S[season]; start(q['sky'],q['sun'],(0,0,10),(0,100,23),lens=30,haze=dict(c=q['haze'],far=700.,top=.88,light=1.8),clouds=dict(autumn=.5,blossom=.55,summer=.6,winter=.5,jungle=.62)[season],glow=q.get('glow'),exposure=.45); s=bpy.context.scene; s.render.resolution_x=round(1920*SCALE); s.render.resolution_y=round(1080*SCALE); c=S[season]
    if season in ('summer','winter','blossom'): mountains(260,560,760,300,dict(summer=2,winter=4,blossom=9)[season],mountain_shader(('#565c70','#9a9fb0'),'#ffffff',dict(summer=105.,winter=50.,blossom=110.)[season],None if season=='winter' else '#4a7a50',40.))
    else: mountains(330,600,900,170,6,mountain_shader(('#7a5a3c','#b08a5c') if season=='autumn' else ('#56604c','#8b8f78'),'#b5702c' if season=='autumn' else '#5f8f48',900.,'#b0642a' if season=='autumn' else '#3f7436',50.))
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True)
    for n in NAMES or [f'{a}-{b}' for a in S for b in ('sky','far','mid','near')]:
        t0=time.time(); a,b=n.split('-'); sky(a) if b=='sky' else strip(a,b); finish(n); print('DONE',n,'%.0f s'%(time.time()-t0),flush=True)
