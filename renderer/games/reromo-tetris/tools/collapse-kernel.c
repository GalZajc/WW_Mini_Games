// Discrete contact kernel for the pinned Planck 1.5.0 polygon solver.
// Derived from Planck.js, copyright (c) Erin Catto, Ali Shakiba.
// MIT license in vendor/planck/LICENSE.txt. Keep double precision, contact
// order and expression grouping identical to the reference implementation.
typedef struct { double x, y; } V;
typedef struct { double c, s; } Rot;
typedef struct { V p; Rot q; } Transform;
typedef struct { V v, normal; } Vertex;
typedef struct { double body, start, count, radius; } Shape;
typedef struct { double normal, tangent; } Impulse;
typedef struct {
    V center;
    double angle;
    V velocity;
    double omega, invMass, invI;
    V local;
    double torque, awake, sleep, active;
    // Internal state follows the 14 doubles shared with the adapter.
    Transform transform;
    int first, pad;
} Body;
typedef struct {
    double fa, fb, friction, external, count, face;
    V normal, plane, clip[2];
    Impulse impulse[2];
    double disabled;
    int key[2], nextA, nextB, visited, pad;
} Pair;
typedef struct {
    V ra, rb;
    double normalMass, tangentMass;
    Impulse impulse;
} Point;
typedef struct {
    Body *a, *b;
    Pair *pair;
    int count;
    V normal;
    double k11,k12,k22,m11,m12,m22;
    Point points[2];
} Constraint;
typedef struct {
    double slop, correction, baumgarte, maxTranslation, maxRotation;
    double linearSleep2, angularSleep2, timeToSleep;
} Config;

__attribute__((const, import_module("env"), import_name("sin"))) double jsSin(double);
__attribute__((const, import_module("env"), import_name("cos"))) double jsCos(double);
extern unsigned char __heap_base;
static Config config;
static Body *bodies;
static Shape *shapes;
static Vertex *vertices;
static Pair *pairs;
static int *order, *stack, *island;
static Constraint *constraints;
static int nb;
static unsigned char *cursor;

#define EXPORT(name) __attribute__((export_name(#name)))
#define ARRAY(type, count) ((type *)(cursor += sizeof(type)*(count)) - (count))
EXPORT(layout) unsigned layout(int n, int nf, int nv, int capacity, int field) {
    cursor = &__heap_base;
    nb = n;
    bodies = ARRAY(Body,n);
    shapes = ARRAY(Shape,nf);
    vertices = ARRAY(Vertex,nv);
    stack = ARRAY(int,n);
    island = ARRAY(int,n);
    pairs = ARRAY(Pair,capacity);
    order = ARRAY(int,capacity);
    constraints = ARRAY(Constraint,capacity);
    const unsigned fields[] = { (unsigned)cursor, (unsigned)&config, (unsigned)bodies, sizeof(Body),
        (unsigned)shapes, (unsigned)vertices, (unsigned)pairs, sizeof(Pair), (unsigned)order };
    return fields[field];
}

static inline V add(V a,V b) { return (V){a.x+b.x,a.y+b.y}; }
static inline V sub(V a,V b) { return (V){a.x-b.x,a.y-b.y}; }
static inline V mul(double s,V v) { return (V){s*v.x,s*v.y}; }
static inline V neg(V v) { return (V){-v.x,-v.y}; }
static inline V perp(V v) { return (V){v.y,-v.x}; }
static inline double dot(V a,V b) { return a.x*b.x+a.y*b.y; }
static inline double cross(V a,V b) { return a.x*b.y-a.y*b.x; }
static inline V rotate(Rot q,V v) { return (V){q.c*v.x-q.s*v.y,q.s*v.x+q.c*v.y}; }
static inline V inverse(Rot q,V v) { return (V){q.c*v.x+q.s*v.y,-q.s*v.x+q.c*v.y}; }
static inline V world(Transform xf,V v) { return add(rotate(xf.q,v),xf.p); }
static inline V midpoint(V a,V b) { return add(mul(.5,a),mul(.5,b)); }
static inline void refresh(Body *body) {
    Rot q = body->angle == 0 ? (Rot){1,body->angle} : (Rot){jsCos(body->angle),jsSin(body->angle)};
    body->transform.q=q;
    body->transform.p=(body->local.x==0 && body->local.y==0) ? body->center :
        sub(body->center,rotate(q,body->local));
}

// Planck polygon SAT. Four-vertex shapes in this world are axis-aligned
// boxes in local space. The support vertex is selected by the normal sign.
static double separation(Shape *a, Transform ta, Shape *b, Transform tb, int *edge, double radius) {
    Vertex *va = vertices+(int)a->start, *vb = vertices+(int)b->start;
    Rot q = {tb.q.c*ta.q.c+tb.q.s*ta.q.s,tb.q.c*ta.q.s-tb.q.s*ta.q.c};
    Transform xf = {inverse(tb.q,sub(ta.p,tb.p)),q};
    double best = -__builtin_inf();
    int box=b->count==4 && vb[0].v.x==vb[1].v.x && vb[0].v.y==vb[3].v.y;
    for (int i=0; i<(int)a->count; i++) {
        V n = rotate(q,va[i].normal);
        double plane = dot(n,world(xf,va[i].v));
        double gap = __builtin_inf();
        if (box) {
            V low = vb[3].v, high = vb[1].v;
            V support = {n.x<0 ? high.x:low.x, n.y<0 ? high.y:low.y};
            gap = dot(n,support)-plane;
        } else {
            for (int j=0; j<(int)b->count; j++) {
                double d = dot(n,vb[j].v)-plane;
                if (d<gap) gap=d;
            }
        }
        if (gap>radius) return gap;
        if (gap>best) { best=gap; *edge=i; }
    }
    return best;
}

typedef struct { V v; int a,b,vertex; } Clip;
static int cut(Clip *in, Clip *out, V n, double offset, int index) {
    double d0=dot(n,in[0].v)-offset, d1=dot(n,in[1].v)-offset;
    int k=0;
    if (d0<=0) out[k++]=in[0];
    if (d1<=0) out[k++]=in[1];
    if (d0*d1<0) {
        double t=d0/(d0-d1);
        out[k++]=(Clip){add(mul(1-t,in[0].v),mul(t,in[1].v)),index,in[0].b,1};
    }
    return k;
}

static __attribute__((noinline)) void collide(Pair *p, Shape *a, Shape *b, Transform ta, Transform tb) {
    int na=0, nbEdge=0, oldCount=(int)p->count;
    p->count=0;
    double radius=a->radius+b->radius;
    double sa=separation(a,ta,b,tb,&na,radius);
    if (sa>radius) return;
    double sb=separation(b,tb,a,ta,&nbEdge,radius);
    if (sb>radius) return;
    int flip=sb>sa+.1*config.slop;
    Shape *ref=flip?b:a, *inc=flip?a:b;
    Transform tr=flip?tb:ta, ti=flip?ta:tb;
    Vertex *r=vertices+(int)ref->start, *v=vertices+(int)inc->start;
    int edge=flip?nbEdge:na, next=edge+1==(int)ref->count?0:edge+1;
    V local=rotate(tr.q,inverse(ti.q,r[edge].normal));
    int first=0;
    double min=__builtin_inf();
    for (int j=0; j<(int)inc->count; j++) {
        double d=dot(local,v[j].normal);
        if (d<min) { min=d; first=j; }
    }
    int second=first+1==(int)inc->count?0:first+1;
    Clip e[2]={{world(ti,v[first].v),edge,first,0},{world(ti,v[second].v),edge,second,0}}, tmp[2];
    V u=r[edge].v,w=r[next].v,t=sub(w,u);
    t=mul(1/__builtin_sqrt(dot(t,t)),t);
    V tangent=rotate(tr.q,t), normal=perp(tangent);
    V x=world(tr,u), y=world(tr,w);
    if (cut(e,tmp,neg(tangent),-dot(tangent,x)+radius,edge)<2 ||
        cut(tmp,e,tangent,dot(tangent,y)+radius,next)<2) return;
    p->face=flip?2:1;
    p->normal=perp(t);
    p->plane=midpoint(u,w);
    Impulse old[2]={p->impulse[0],p->impulse[1]};
    int keys[2]={p->key[0],p->key[1]};
    for (int i=0; i<2; i++) {
        if (dot(normal,e[i].v)-dot(normal,x)>radius) continue;
        int k=(int)p->count++;
        p->clip[k]=inverse(ti.q,sub(e[i].v,ti.p));
        int key=(flip?e[i].b+4*e[i].a:e[i].a+4*e[i].b)+((flip^e[i].vertex)?64:16);
        p->key[k]=key;
        p->impulse[k]=(Impulse){0,0};
        for (int j=0; j<oldCount; j++) if (keys[j]==key) { p->impulse[k]=old[j]; break; }
    }
}

// Velocity constraints in the order selected by Planck's depth-first
// island traversal. Restitution and conveyor velocity are zero in Tetris.
static inline double effective(Body *a,Body *b,double x,double y) {
    return a->invMass+b->invMass+a->invI*x*x+b->invI*y*y;
}
static __attribute__((noinline)) void prepare(Constraint *q,Pair *p,Body *a,Body *b,double ratio) {
    int flip=p->face==2;
    Transform ref=flip?b->transform:a->transform, other=flip?a->transform:b->transform;
    V n=rotate(ref.q,p->normal), plane=world(ref,p->plane);
    q->normal=flip?neg(n):n;
    q->a=a; q->b=b; q->pair=p; q->count=(int)p->count;
    V tangent=perp(q->normal);
    double ra=shapes[(int)p->fa].radius, rb=shapes[(int)p->fb].radius;
    for (int j=0; j<q->count; j++) {
        Point *v=&q->points[j];
        V clip=world(other,p->clip[j]);
        V near=add(clip,mul((flip?rb:ra)-dot(sub(clip,plane),n),n));
        V far=add(clip,mul(flip?-ra:-rb,n));
        V center=midpoint(near,far);
        v->ra=sub(center,a->center);
        v->rb=sub(center,b->center);
        double kn=effective(a,b,cross(v->ra,q->normal),cross(v->rb,q->normal));
        double kt=p->friction==0?0:effective(a,b,cross(v->ra,tangent),cross(v->rb,tangent));
        v->normalMass=kn>0?1/kn:0;
        v->tangentMass=kt>0?1/kt:0;
        v->impulse=(Impulse){ratio*p->impulse[j].normal,ratio*p->impulse[j].tangent};
    }
    if (q->count==2) {
        double a1=cross(q->points[0].ra,q->normal), a2=cross(q->points[1].ra,q->normal);
        double b1=cross(q->points[0].rb,q->normal), b2=cross(q->points[1].rb,q->normal);
        q->k11=effective(a,b,a1,b1);
        q->k22=effective(a,b,a2,b2);
        q->k12=a->invMass+b->invMass+a->invI*a1*a2+b->invI*b1*b2;
        double det=q->k11*q->k22-q->k12*q->k12;
        if (q->k11*q->k11<1e3*det) {
            double inv=1/det;
            q->m11=inv*q->k22; q->m12=-inv*q->k12; q->m22=inv*q->k11;
        } else q->count=1;
    }
}

static inline double speed(Body *a,Body *b,Point *p,V n) {
    V dv={b->velocity.x-b->omega*p->rb.y-a->velocity.x+a->omega*p->ra.y,
          b->velocity.y+b->omega*p->rb.x-a->velocity.y-a->omega*p->ra.x};
    return dot(dv,n);
}
static inline void apply(Body *a,Body *b,Point *p,V delta) {
    a->velocity=sub(a->velocity,mul(a->invMass,delta));
    a->omega-=a->invI*cross(p->ra,delta);
    b->velocity=add(b->velocity,mul(b->invMass,delta));
    b->omega+=b->invI*cross(p->rb,delta);
}
static __attribute__((noinline)) void solveVelocity(Constraint *restrict q) {
    // A contact always joins distinct bodies. Keep both velocities in
    // registers across the two tangent impulses and the normal block.
    Body *restrict a=q->a;
    Body *restrict b=q->b;
    V normal=q->normal,tangent=perp(normal);
    double friction=q->pair->friction;
    // Pair friction is constant. A frictionless contact can never
    // accumulate a tangent impulse, including during warm starting.
    if (friction!=0) for (int j=0; j<q->count; j++) {
        Point *p=&q->points[j];
        double limit=friction*p->impulse.normal;
        if (limit==0 && p->impulse.tangent==0) continue;
        double t=p->impulse.tangent-p->tangentMass*speed(a,b,p,tangent);
        t=t < -limit ? -limit : t > limit ? limit : t;
        double delta=t-p->impulse.tangent;
        p->impulse.tangent=t;
        if (delta!=0) apply(a,b,p,mul(delta,tangent));
    }
    Point *p=&q->points[0],*r=&q->points[1];
    if (q->count==1) {
        double next=p->impulse.normal-p->normalMass*speed(a,b,p,normal);
        if (next<0) next=0;
        double delta=next-p->impulse.normal;
        if (delta!=0) apply(a,b,p,mul(delta,normal));
        p->impulse.normal=next;
        return;
    }
    double u=speed(a,b,p,normal), v=speed(a,b,r,normal);
    // Zero warm impulse and both points separating already satisfy
    // complementarity. There is no impulse to subtract or apply.
    if (p->impulse.normal==0 && r->impulse.normal==0) {
        if (u>=0 && v>=0) return;
    } else {
        u-=q->k11*p->impulse.normal+q->k12*r->impulse.normal;
        v-=q->k12*p->impulse.normal+q->k22*r->impulse.normal;
    }
    double x=-(q->m11*u+q->m12*v), y=-(q->m12*u+q->m22*v);
    if (x<0 || y<0) {
        x=-p->normalMass*u; y=0;
        if (x<0 || q->k12*x+v<0) {
            x=0; y=-r->normalMass*v;
            if (y<0 || q->k12*y+u<0) {
                if (u<0 || v<0) return;
                y=0;
            }
        }
    }
    if (x==p->impulse.normal && y==r->impulse.normal) return;
    V d1=mul(x-p->impulse.normal,normal),d2=mul(y-r->impulse.normal,normal);
    a->velocity=add(add(mul(-a->invMass,d1),mul(-a->invMass,d2)),a->velocity);
    a->omega-=a->invI*(cross(p->ra,d1)+cross(r->ra,d2));
    b->velocity=add(add(mul(b->invMass,d1),mul(b->invMass,d2)),b->velocity);
    b->omega+=b->invI*(cross(p->rb,d1)+cross(r->rb,d2));
    p->impulse.normal=x; r->impulse.normal=y;
}

static __attribute__((noinline)) double solvePosition(Constraint *q) {
    Body *a=q->a,*b=q->b;
    Pair *p=q->pair;
    int flip=p->face==2;
    Body *ref=flip?b:a, *other=flip?a:b;
    double ra=shapes[(int)p->fa].radius, rb=shapes[(int)p->fb].radius;
    double minimum=0;
    V n=rotate(ref->transform.q,p->normal);
    double plane=dot(world(ref->transform,p->plane),n);
    for (int j=0; j<(int)p->count; j++) {
        V clip=world(other->transform,p->clip[j]);
        double gap=dot(clip,n)-plane-ra-rb;
        if (gap<minimum) minimum=gap;
        if (gap>=-config.slop) continue;
        V dir=flip?neg(n):n;
        V x=sub(clip,a->center), y=sub(clip,b->center);
        double k=effective(a,b,cross(x,dir),cross(y,dir));
        if (k<=0) continue;
        double correction=config.baumgarte*(gap+config.slop);
        if (correction < -config.correction) correction=-config.correction;
        V d=mul(-correction/k,dir);
        if (a->invMass) {
            a->center=sub(a->center,mul(a->invMass,d));
            a->angle-=a->invI*cross(x,d);
            refresh(a);
        }
        if (b->invMass) {
            b->center=add(b->center,mul(b->invMass,d));
            b->angle+=b->invI*cross(y,d);
            refresh(b);
        }
        // Recompute the reference plane for the second point only if the
        // first one moved either body. Include the second point even if
        // conditioning reduced the velocity block to one.
        if (j+1<(int)p->count) {
            n=rotate(ref->transform.q,p->normal);
            plane=dot(world(ref->transform,p->plane),n);
        }
    }
    return minimum;
}

static void integrate(int count,int nc,double dt,int vi,int pi) {
    for (int i=0; i<nc; i++) {
        Constraint *q=&constraints[i];
        for (int j=0; j<q->count; j++) {
            Point *p=&q->points[j];
            apply(q->a,q->b,p,add(mul(p->impulse.normal,q->normal),mul(p->impulse.tangent,perp(q->normal))));
        }
    }
    for (int i=0; i<vi; i++) for (int j=0; j<nc; j++) solveVelocity(&constraints[j]);
    for (int i=0; i<nc; i++) {
        Constraint *q=&constraints[i];
        for (int j=0; j<q->count; j++) q->pair->impulse[j]=q->points[j].impulse;
    }
    for (int i=0; i<count; i++) {
        Body *b=&bodies[island[i]];
        V displacement=mul(dt,b->velocity);
        double dist2=dot(displacement,displacement), rotation=dt*b->omega;
        if (dist2>config.maxTranslation*config.maxTranslation)
            b->velocity=mul(config.maxTranslation/__builtin_sqrt(dist2),b->velocity);
        if (rotation*rotation>config.maxRotation*config.maxRotation)
            b->omega*=config.maxRotation/__builtin_fabs(rotation);
        b->center=add(b->center,mul(dt,b->velocity));
        b->angle+=dt*b->omega;
        refresh(b);
    }
    int solved=0;
    for (int i=0; i<pi; i++) {
        double minimum=0;
        for (int j=0; j<nc; j++) {
            double gap=solvePosition(&constraints[j]);
            if (gap<minimum) minimum=gap;
        }
        if (minimum>=-3*config.slop) { solved=1; break; }
    }
    double quiet=__builtin_inf();
    for (int i=0; i<count; i++) {
        Body *b=&bodies[island[i]];
        if (b->omega*b->omega>config.angularSleep2 || dot(b->velocity,b->velocity)>config.linearSleep2) b->sleep=0;
        else b->sleep+=dt;
        if (b->sleep<quiet) quiet=b->sleep;
    }
    if (solved && quiet>=config.timeToSleep) for (int i=0; i<count; i++) {
        Body *b=&bodies[island[i]];
        b->awake=0; b->sleep=0; b->velocity=(V){0,0}; b->omega=0;
    }
}

// Both contact lists are newest-first. Build body adjacency in reverse
// so LIFO island discovery and all sequential impulses match Planck.
EXPORT(solve) void solve(int count,double dt,double ratio,double gravity,int vi,int pi) {
    for (int i=0; i<nb; i++) {
        Body *b=&bodies[i];
        refresh(b);
        b->first=-1;
        b->active=0;
    }
    for (int i=0; i<count; i++) {
        Pair *p=&pairs[order[i]];
        p->visited=0;
        if (p->external) continue;
        Shape *sa=&shapes[(int)p->fa],*sb=&shapes[(int)p->fb];
        Body *a=&bodies[(int)sa->body],*b=&bodies[(int)sb->body];
        if (!(a->awake || b->awake)) continue;
        int touching=p->count>0;
        collide(p,sa,sb,a->transform,b->transform);
        if (touching!=(p->count>0)) {
            if (a->invMass) { a->awake=1; a->sleep=0; }
            if (b->invMass) { b->awake=1; b->sleep=0; }
        }
    }
    for (int i=count-1; i>=0; i--) {
        int id=order[i];
        Pair *p=&pairs[id];
        if (!p->count || p->disabled) continue;
        Body *a=&bodies[(int)shapes[(int)p->fa].body], *b=&bodies[(int)shapes[(int)p->fb].body];
        p->nextA=a->first; a->first=id;
        p->nextB=b->first; b->first=id;
    }
    for (int seed=0; seed<nb; seed++) {
        if (!bodies[seed].awake || bodies[seed].active || !bodies[seed].invMass) continue;
        int top=0,n=0,nc=0;
        stack[top++]=seed;
        bodies[seed].active=1;
        while (top) {
            int id=stack[--top];
            Body *current=&bodies[id];
            island[n++]=id;
            current->awake=1;
            current->velocity.y+=dt*gravity;
            current->omega+=dt*current->invI*current->torque;
            int edge=current->first;
            while (edge!=-1) {
                Pair *p=&pairs[edge];
                int ia=(int)shapes[(int)p->fa].body, ib=(int)shapes[(int)p->fb].body;
                edge=ia==id?p->nextA:p->nextB;
                if (p->visited) continue;
                p->visited=1;
                prepare(&constraints[nc++],p,&bodies[ia],&bodies[ib],ratio);
                int other=ia==id?ib:ia;
                if (!bodies[other].active && bodies[other].invMass) {
                    bodies[other].active=1;
                    stack[top++]=other;
                }
            }
        }
        integrate(n,nc,dt,vi,pi);
    }
}
