"""Cliff Bumpers for learning: the rules of renderer/games/cliff-bumpers/rules.js in compiled loops, thousands of games at once.

The same formulas in the same order as in the game (120 steps per second); verify.py compares both. Left out: what stands on some
arenas, the raised deck, saucers and the giant. Without numba the same code runs as plain Python (only for comparing).
A driver decides DECIDE times per second. Every game has its own cars, physics, outline and ground, drawn at random (reset_env).
"""
import math
import numpy as np
try:
    from numba import njit, prange
except ImportError:
    prange = range
    def njit(*a, **k): return a[0] if a and callable(a[0]) else (lambda f: f)

# rules.js: MODEL
ENGINE, BRAKE, ROLL, OVER, REVERSE, FIRM, TURN, TWIST, PIVOT, TURNSPEED = 10.0, 17.0, 1.6, 6.0, 0.65, 0.45, 3.1, 16.0, 0.65, 2.6
RUB, GRAV, STEP, HOVERUSE, SINKUSE, LIFT, CLIMB, SINK, AIRPUSH, AIRDRAG, AIRSIDE, TALL, TRAVEL = 0.18, 9.81, 1 / 120, 0.3, 0.13, 22.0, 5.0, 3.4, 9.0, 0.55, 3.5, 0.4, 0.07
DECIDE, SUB = 20, 6                       # decisions per second, steps of the physics in between

# a car, and the settings of a game
X, Z, A, VX, VZ, W, Y, VY, AIR, THR, STE, BOOST, SPENT, JET, HOVER, GLIDE, VG, FILL, ALIVE, BY, BYAT, S0, S1, S2, NF = range(25)
SIZE, TOP, FR, THRUST, TANK, REFILL, HEIGHT, BOUNCE, L, WI, COUNT, SHAPE, LIMIT, TIME, LEFT, LASTFALL, CLOSE, CLOSEAT, PUSHED, ALONE, NP = range(21)
LEARNER, PAST, RAIDER, RUNNER, HOMER, IDLE = range(6)  # who drives a car
NSELF, NOTHER, WAVES = 46, 18, 4
STEERS = np.array([-1.0, -0.4, 0.0, 0.4, 1.0])


@njit(cache=True)
def rnd(R, e):
    """Uniform in [0, 1); every game has its own generator, so a run can be repeated on any number of threads."""
    s = R[e] + np.uint64(0x9E3779B97F4A7C15); R[e] = s
    s = (s ^ (s >> np.uint64(30))) * np.uint64(0xBF58476D1CE4E5B9); s = (s ^ (s >> np.uint64(27))) * np.uint64(0x94D049BB133111EB); s = s ^ (s >> np.uint64(31))
    return float(s >> np.uint64(11)) * (1.0 / 9007199254740992.0)


@njit(cache=True)
def edge(PL, CN, sh, size, x, z):
    """Distance beyond the edge (negative inside) and the direction out over the nearest edge."""
    n = CN[sh]
    if n == 0:
        r = math.sqrt(x * x + z * z); q = r if r > 0 else 1.0
        return r - size, x / q, z / q
    d = -1e30; k = 0
    for i in range(n):
        v = PL[sh, i, 0] * x + PL[sh, i, 1] * z - PL[sh, i, 2] * size
        if v > d: d = v; k = i
    return d, PL[sh, k, 0], PL[sh, k, 1]


@njit(cache=True)
def slope(G, e, x, z, out, size):
    """Gradient of the uneven ground; level at the edge."""
    if out >= 0 or G[e, 0, 0] == 0: return 0.0, 0.0
    u = min(1.0, -out / size / 0.24); u = u * u * (3 - 2 * u); gx = 0.0; gz = 0.0
    for i in range(WAVES):
        c = G[e, i, 0] * math.cos(G[e, i, 1] * x + G[e, i, 2] * z + G[e, i, 3]) * u; gx += c * G[e, i, 1]; gz += c * G[e, i, 2]
    return gx, gz


@njit(cache=True)
def drive(c, p, PL, CN, G, e, h):
    fr = p[FR]; top = p[TOP]; up = c[HOVER] > 0 or (c[GLIDE] > 0 and (c[Y] > 0 or c[VY] > 0)) or (c[GLIDE] == 0 and c[Y] > TRAVEL); gx = 0.0; gz = 0.0
    if G[e, 0, 0] > 0: gx, gz = slope(G, e, c[X], c[Z], edge(PL, CN, int(p[SHAPE]), p[SIZE], c[X], c[Z])[0], p[SIZE])
    if not up: c[VX] -= GRAV * gx * h; c[VZ] -= GRAV * gz * h
    s = math.sin(c[A]); k = math.cos(c[A]); ahead = c[VX] * s - c[VZ] * k; side = c[VX] * k + c[VZ] * s; t = c[THR]; f = ahead; l = side
    push = c[BOOST] > 0
    if not push: c[SPENT] = 0
    jet = push and c[SPENT] == 0 and c[AIR] > 0; c[JET] = 1.0 if jet else 0.0; firm = min(1.0, fr / FIRM); sg = 1.0 if ahead > 0 else (-1.0 if ahead < 0 else 0.0); sl = 1.0 if side > 0 else (-1.0 if side < 0 else 0.0)
    if up:
        f += t * AIRPUSH * h; drag = math.exp(-AIRDRAG * h); f *= drag; l = l * drag - sl * min(abs(l) * drag, AIRSIDE * h); want = c[STE] * TURN
    else:
        limit = top * REVERSE if t < 0 else top; along = abs(ahead)
        if along > limit and t * ahead >= 0: f -= sg * min(along - limit, (0.0 if jet else (OVER if t != 0 else OVER + ROLL)) * firm * h)
        elif t * ahead < 0: f += t * min(BRAKE * min(2.0, fr / FIRM) * h, along + ENGINE * firm * h)
        elif t != 0: f += t * ENGINE * firm * (1 - (ahead / limit) ** 2) * h + t * ROLL * 0.2 * h
        else: f -= sg * min(along, ROLL * h)
        l = side - sl * min(abs(side), fr * GRAV * h); bite = max(-1.0, min(1.0, f / TURNSPEED))
        if t != 0 and abs(bite) < PIVOT and t * bite >= -0.02: bite = t * PIVOT
        want = c[STE] * TURN * bite
        if c[HOVER] == 0 and not jet: c[AIR] = min(1.0, c[AIR] + h * c[FILL] / p[REFILL])
    if jet:
        f += p[THRUST] * h; c[AIR] -= h / p[TANK]
        if c[AIR] <= 0: c[AIR] = 0; c[SPENT] = 1
    d = want - c[W]; c[W] += (1.0 if d > 0 else (-1.0 if d < 0 else 0.0)) * min(abs(d), TWIST * (1.0 if up else firm) * h)
    c[VX] = f * s + l * k; c[VZ] = -f * k + l * s; c[X] += c[VX] * h; c[Z] += c[VZ] * h; c[A] += c[W] * h
    vg = c[VX] * gx + c[VZ] * gz; rise = vg - c[VG]; c[VG] = vg
    if c[HOVER] > 0 or c[GLIDE] > 0:
        if c[AIR] > 0:
            c[AIR] = max(0.0, c[AIR] - (HOVERUSE if c[HOVER] > 0 else SINKUSE) * h / p[TANK]); aim = max(-SINK, min(CLIMB, (p[HEIGHT] - c[Y]) * 4)) if c[HOVER] > 0 else -max(1.0, min(SINK, 1 + c[Y] * 2.4)); c[VY] += max(-GRAV * h, min(LIFT * h, aim - c[VY]))
        else: c[HOVER] = 0; c[VY] -= GRAV * h
        c[Y] += c[VY] * h
        if c[Y] <= 0 and c[VY] <= 0 and edge(PL, CN, int(p[SHAPE]), p[SIZE], c[X], c[Z])[0] <= 0: c[Y] = 0; c[VY] = 0; c[GLIDE] = 0
    else:
        c[VY] -= GRAV * h + rise; c[Y] += c[VY] * h
        if c[Y] <= 0 and edge(PL, CN, int(p[SHAPE]), p[SIZE], c[X], c[Z])[0] <= 0: c[Y] = 0; c[VY] = 0


@njit(cache=True)
def contact(p, q, l, w):
    """Two rectangles: depth (0: apart), normal from p to q and the point of contact."""
    dx = q[X] - p[X]; dz = q[Z] - p[Z]
    if dx * dx + dz * dz > 4 * (l * l + w * w): return 0.0, 0.0, 0.0, 0.0, 0.0
    ps = math.sin(p[A]); pk = math.cos(p[A]); qs = math.sin(q[A]); qk = math.cos(q[A]); best = 1e30; axis = 0; sign = 1.0; bx = 0.0; bz = 0.0
    for i in range(4):
        if i == 0: x = ps; z = -pk
        elif i == 1: x = pk; z = ps
        elif i == 2: x = qs; z = -qk
        else: x = qk; z = qs
        d = dx * x + dz * z; depth = l * abs(ps * x - pk * z) + w * abs(pk * x + ps * z) + l * abs(qs * x - qk * z) + w * abs(qk * x + qs * z) - abs(d)
        if depth <= 0: return 0.0, 0.0, 0.0, 0.0, 0.0
        if depth < best - 1e-6: best = depth; axis = i; sign = -1.0 if d < 0 else 1.0; bx = x; bz = z
    nx = bx * sign; nz = bz * sign
    if axis < 2: fx = p[X]; fz = p[Z]; ox = q[X]; oz = q[Z]; os = qs; ok = qk; inward = 1.0
    else: fx = q[X]; fz = q[Z]; ox = p[X]; oz = p[Z]; os = ps; ok = pk; inward = -1.0
    mx = nx * inward; mz = nz * inward; flat = axis % 2 == 0; tx = -mz; tz = mx; half = w if flat else l; front = l if flat else w; lo = 1e30; hi = -1e30; n = 0; deepest = 1e30; dt = 0.0
    for i in range(4):
        a = l if i & 1 else -l; b = w if i & 2 else -w; x = ox + a * os + b * ok - fx; z = oz - a * ok + b * os - fz; d = x * mx + z * mz - front; t = x * tx + z * tz
        if d < deepest: deepest = d; dt = t
        if d < 0.04: lo = min(lo, t); hi = max(hi, t); n += 1
    t = (max(-half, min(half, lo)) + max(-half, min(half, hi))) / 2 if n > 1 else max(-half, min(half, dt))
    return best, nx, nz, fx + mx * front + tx * t, fz + mz * front + tz * t


@njit(cache=True)
def meet(p, q, S):
    """Two cars push each other, one bounces off the roof of the other, or they pass. Returns how hard."""
    l = S[L]; w = S[WI]; dy = q[Y] - p[Y]; gap = abs(dy); tall = l * 2 * TALL
    if gap >= tall: return 0.0
    depth, nx, nz, cx, cz = contact(p, q, l, w)
    if depth <= 0: return 0.0
    if gap >= tall * 0.6:
        up, low = (p, q) if dy < 0 else (q, p); speed = low[VY] - up[VY]
        if speed <= 0: return 0.0
        up[VY] = low[VY] + max(2.4, speed * 0.4); kick = 1.6 + 0.2 * speed; p[VX] -= nx * kick; p[VZ] -= nz * kick; q[VX] += nx * kick; q[VZ] += nz * kick; return speed + 1
    inertia = (l * l + w * w) / 3; move = depth * 0.5; p[X] -= nx * move; p[Z] -= nz * move; q[X] += nx * move; q[Z] += nz * move
    ax = cx - p[X]; az = cz - p[Z]; bx = cx - q[X]; bz = cz - q[Z]; vn = (q[VX] - q[W] * bz - p[VX] + p[W] * az) * nx + (q[VZ] + q[W] * bx - p[VZ] - p[W] * ax) * nz
    if vn >= 0: return 0.0
    an = ax * nz - az * nx; bn = bx * nz - bz * nx; j = -(1 + S[BOUNCE]) * vn / (2 + (an * an + bn * bn) / inertia); ix = nx * j; iz = nz * j
    p[VX] -= ix; p[VZ] -= iz; p[W] -= (ax * iz - az * ix) / inertia; q[VX] += ix; q[VZ] += iz; q[W] += (bx * iz - bz * ix) / inertia
    tx = -nz; tz = nx; at = ax * tz - az * tx; bt = bx * tz - bz * tx; vt = (q[VX] - q[W] * bz - p[VX] + p[W] * az) * tx + (q[VZ] + q[W] * bx - p[VZ] - p[W] * ax) * tz
    f = max(-RUB * j, min(RUB * j, -vt / (2 + (at * at + bt * bt) / inertia))); ix = tx * f; iz = tz * f
    p[VX] -= ix; p[VZ] -= iz; p[W] -= (ax * iz - az * ix) / inertia; q[VX] += ix; q[VZ] += iz; q[W] += (bx * iz - bz * ix) / inertia
    return j


@njit(cache=True)
def fly(c, want):
    """The space bar: up, or down again."""
    if want and c[HOVER] == 0 and c[AIR] > 0: c[HOVER] = 1; c[GLIDE] = 1
    elif not want and c[HOVER] > 0: c[HOVER] = 0


@njit(cache=True)
def physics(C, P, PL, CN, G, e, fell, hit):
    """One step of 1/120 s of one game. fell: 1 for cars that fall in it; hit: how much harder a car ran into others than they into it."""
    p = P[e]; n = int(p[COUNT]); p[TIME] += STEP
    if p[CLOSE] > 0 and p[TIME] > p[CLOSEAT]: p[SIZE] = max(0.1, p[SIZE] - p[CLOSE] * STEP)  # only for learning: the arena gets smaller, so that hiding does not pay
    for i in range(n):
        if C[e, i, ALIVE] > 0: drive(C[e, i], p, PL, CN, G, e, STEP)
    for i in range(n):
        if C[e, i, ALIVE] == 0: continue
        for j in range(i + 1, n):
            if C[e, j, ALIVE] == 0: continue
            a = C[e, i]; b = C[e, j]; dx = b[X] - a[X]; dz = b[Z] - a[Z]
            if dx * dx + dz * dz > 4.1 * (p[L] ** 2 + p[WI] ** 2): continue
            d = math.sqrt(dx * dx + dz * dz) + 1e-9; more = ((a[VX] + b[VX]) * dx + (a[VZ] + b[VZ]) * dz) / d; power = meet(a, b, p)
            if power > 0.4: v = max(-1.0, min(1.0, more / 10)) * min(1.0, power / 4); hit[i] += v; hit[j] -= v; C[e, i, BY] = j; C[e, j, BY] = i; C[e, i, BYAT] = p[TIME]; C[e, j, BYAT] = p[TIME]
    for i in range(n):
        c = C[e, i]
        if c[ALIVE] > 0 and c[Y] <= 0 and edge(PL, CN, int(p[SHAPE]), p[SIZE], c[X], c[Z])[0] > 0: c[ALIVE] = 0; fell[i] = 1


@njit(cache=True)
def danger(c, p, PL, CN):
    """0: safe, 1: over the edge even with full brakes. While it can still fly it is safer."""
    out, nx, nz = edge(PL, CN, int(p[SHAPE]), p[SIZE], c[X], c[Z]); v = c[VX] * nx + c[VZ] * nz; room = -out
    if v > 0: q = math.hypot(c[VX], c[VZ]); k = (c[VX] * math.sin(c[A]) - c[VZ] * math.cos(c[A])) / q; a = p[FR] * GRAV; b = BRAKE * min(2.0, p[FR] / FIRM); room -= v * v / (2 * (a + (b - a) * k * k))
    return (1.0 - 0.8 * min(1.0, c[AIR] * p[TANK] / 0.6)) / (1 + math.exp(max(-30.0, min(30.0, (room - p[L]) / (0.6 * p[L]))))) if c[Y] > 0.3 or c[HOVER] > 0 else 1.0 / (1 + math.exp(max(-30.0, min(30.0, (room - p[L]) / (0.6 * p[L])))))


@njit(cache=True)
def wrap(a): return math.atan2(math.sin(a), math.cos(a))


@njit(cache=True)
def between(R, e, lo, hi): return lo + (hi - lo) * rnd(R, e)


@njit(cache=True)
def around(R, e, mid, factor): return mid * factor ** (2 * rnd(R, e) - 1)


@njit(cache=True)
def reset_env(C, P, PL, CN, LONG, G, KIND, R, e, cars, mine, past, uneven):
    """A new game with random physics, outline, ground, number of cars and drivers. mine, past: share of games among current drivers only and against earlier ones; uneven: share of games on uneven ground."""
    p = P[e]; near = rnd(R, e) < 0.45; f = 1.0 if near else 2.2  # nearly half of the games are close to the usual settings
    for tries in range(50):
        n = 2 + int(rnd(R, e) * (cars - 1)); n = 2 if rnd(R, e) < 0.12 else n
        p[COUNT] = n; p[SIZE] = around(R, e, 18.0, 1.6 if near else 2.6); p[L] = around(R, e, 1.2, 1.15 if near else 1.6); p[WI] = p[L] * between(R, e, 0.55, 0.75 if near else 1.0)
        size = 2 * math.hypot(p[L], p[WI])
        if size < 0.5 * p[SIZE] and 6.283 * 0.56 * p[SIZE] > n * size * 1.15: break
    p[TOP] = around(R, e, 11.5, 1.45 if near else 2.0); p[FR] = around(R, e, 0.8, 1.6 if near else 4.0); p[THRUST] = around(R, e, 32.0, 1.2 if near else 2.6); p[TANK] = around(R, e, 1.2, 1.3 if near else 4.0); p[REFILL] = around(R, e, 7.0, 1.3 if near else 3.0)
    p[HEIGHT] = around(R, e, 2.4, 1.15 if near else 1.8); p[BOUNCE] = between(R, e, 0.7, 0.95) if near else between(R, e, 0.2, 1.0); p[SHAPE] = 0 if rnd(R, e) < 0.3 else int(rnd(R, e) * len(CN)); p[LIMIT] = between(R, e, 35.0, 70.0); p[TIME] = 0; p[LEFT] = n; p[CLOSE] = p[SIZE] / between(R, e, 20.0, 50.0) if rnd(R, e) < 0.5 else 0.0; p[CLOSEAT] = between(R, e, 4.0, 25.0); p[LASTFALL] = 0; p[PUSHED] = 0; p[ALONE] = 0
    bump = around(R, e, 0.3, 2.0) if rnd(R, e) < uneven else 0.0
    for i in range(WAVES):
        a = rnd(R, e) * 6.28319; k = 6.28319 / (2 * p[L] * around(R, e, 4.5, 1.6)); G[e, i, 0] = bump * 0.45; G[e, i, 1] = k * math.cos(a); G[e, i, 2] = k * math.sin(a); G[e, i, 3] = rnd(R, e) * 6.28319
    sh = int(p[SHAPE]); long = math.sqrt(LONG[sh]); order = rnd(R, e) < 0.6; first = rnd(R, e); game = rnd(R, e); fill = 1 + (rnd(R, e) if rnd(R, e) < 0.3 else 0.0)
    for i in range(C.shape[1]):
        c = C[e, i]
        for k in range(NF): c[k] = 0
        c[BY] = -1; c[BYAT] = -9
        if i >= n: continue
        c[ALIVE] = 1; c[AIR] = 1; c[FILL] = fill
        if order:
            t = 6.28319 * (i / n + first); r = p[SIZE] * 0.56; c[X] = r * math.cos(t) / long; c[Z] = r * math.sin(t) * long; c[A] = math.atan2(-c[X], c[Z])
        else:
            for tries in range(60):
                t = 6.28319 * rnd(R, e); r = p[SIZE] * 1.25 * math.sqrt(rnd(R, e)); c[X] = r * math.cos(t) / long; c[Z] = r * math.sin(t) * long; ok = edge(PL, CN, sh, p[SIZE], c[X], c[Z])[0] < -0.9 * p[L]
                for j in range(i): ok = ok and math.hypot(C[e, j, X] - c[X], C[e, j, Z] - c[Z]) > 2.1 * p[L]
                if ok: break
            c[A] = 6.28319 * rnd(R, e); v = 0.6 * p[TOP] * rnd(R, e); c[VX] = v * math.sin(c[A]); c[VZ] = -v * math.cos(c[A]); c[AIR] = rnd(R, e)
        # who drives: all of them learn; some are earlier drivers; or some are simple ones
        kind = LEARNER
        if game > mine:
            if game < mine + past: kind = PAST if (i > 0 and rnd(R, e) < 0.7) else LEARNER
            elif i > 0 and rnd(R, e) < 0.75: q = rnd(R, e); kind = RAIDER if q < 0.7 else (RUNNER if q < 0.82 else (HOMER if q < 0.95 else IDLE))
        KIND[e, i] = kind; c[S0] = rnd(R, e); c[S1] = rnd(R, e); c[S2] = rnd(R, e)


@njit(cache=True)
def simple(C, P, PL, CN, R, e, i, KIND):
    """The simple drivers: one that attacks like a person, one that drives round, one that stays in the middle, one that does nothing."""
    c = C[e, i]; p = P[e]; kind = KIND[e, i]; c[BOOST] = 0; sh = int(p[SHAPE]); out, nx, nz = edge(PL, CN, sh, p[SIZE], c[X], c[Z]); v = math.hypot(c[VX], c[VZ]); vn = c[VX] * nx + c[VZ] * nz; ahead = c[VX] * math.sin(c[A]) - c[VZ] * math.cos(c[A])
    if kind == IDLE: c[THR] = 0; c[STE] = 0; return
    if out > -0.6 and vn > 1 and c[S2] < 0.4 and c[HOVER] == 0: fly(c, True)
    if c[HOVER] > 0:
        d = wrap(math.atan2(-nx, nz) - c[A]); c[THR] = 1; c[STE] = max(-1.0, min(1.0, 3 * d))
        if out < -2.5 * p[L]: fly(c, False)
        return
    if vn > 0 and -out < c[S0] * 1.3 * (vn * vn / (2 * BRAKE * min(2.0, p[FR] / FIRM)) + 0.15 * vn + p[L]): c[THR] = -1 if ahead > 0 else 1; c[STE] = 0; return
    if kind == RUNNER: d = wrap(math.atan2(-nz, -nx) - 0.8 * max(-1.0, min(1.0, (out + 0.25 * p[SIZE]) / (0.2 * p[SIZE]))) - c[A]); c[THR] = 1; c[STE] = max(-1.0, min(1.0, 2 * d)); return
    best = 1e30; k = -1
    for j in range(int(p[COUNT])):
        if j == i or C[e, j, ALIVE] == 0 or C[e, j, Y] > 0.6: continue
        d = math.hypot(C[e, j, X] - c[X], C[e, j, Z] - c[Z]) * (1.6 if j == int(c[S1] * 97) % 3 else 1.0)
        if d < best: best = d; k = j
    if kind == HOMER and best > 3.2 * p[L] or k < 0:
        r = math.hypot(c[X], c[Z]); d = wrap(math.atan2(-c[X], c[Z]) - c[A]); c[THR] = 1 if r > 3 and v < 5 else 0; c[STE] = max(-1.0, min(1.0, 2 * d)); return
    o = C[e, k]; dx = o[X] - c[X]; dz = o[Z] - c[Z]; d = math.hypot(dx, dz); lead = c[S1] * min(0.7, d / max(5.0, v)); err = wrap(math.atan2(dx + lead * o[VX], -(dz + lead * o[VZ])) - c[A]); c[THR] = 0 if abs(err) > 1 and v > 0.55 * p[TOP] else 1; c[STE] = max(-1.0, min(1.0, 4 * err))
    if abs(err) < 0.2 and d > 2.5 * p[L] and d < 11 * p[L] and (c[AIR] > 0.45 or c[S2] > 0.6 and c[AIR] > 0.1): c[BOOST] = 1


@njit(cache=True)
def clip(v, lo, hi): return lo if v < lo else (hi if v > hi else v)


@njit(cache=True)
def observe(C, P, PL, CN, G, e, i, me, others):
    """What car i sees, from its own point of view (others: one row for each other car that is still there); brain.js makes exactly the same numbers."""
    c = C[e, i]; p = P[e]; s = math.sin(c[A]); k = math.cos(c[A]); sh = int(p[SHAPE]); size = p[SIZE]; out, nx, nz = edge(PL, CN, sh, size, c[X], c[Z]); gx, gz = slope(G, e, c[X], c[Z], out, size); f = c[VX] * s - c[VZ] * k; l = c[VX] * k + c[VZ] * s
    me[0] = f / 10; me[1] = l / 10; me[2] = c[W] / 3; me[3] = c[Y] / 3; me[4] = c[VY] / 5; me[5] = c[AIR]; me[6] = min(3.0, c[AIR] * p[TANK]); me[7] = c[JET]; me[8] = c[HOVER]; me[9] = c[GLIDE]; me[10] = c[SPENT]
    me[11] = math.log(p[TOP] / 10); me[12] = math.log(p[FR] / 0.7); me[13] = math.log(p[THRUST] / 32); me[14] = math.log(p[TANK] / 1.2); me[15] = math.log(p[REFILL] / 7); me[16] = math.log(p[HEIGHT] / 2.4); me[17] = p[BOUNCE]; me[18] = p[L] / 1.2; me[19] = p[WI] / 0.75; me[20] = math.log(size / 14); me[21] = c[FILL] - 1
    me[22] = clip(3 * (gx * s - gz * k), -1.0, 1.0); me[23] = clip(3 * (gx * k + gz * s), -1.0, 1.0); me[24] = clip(out / 10, -3.0, 1.0); me[25] = nx * s - nz * k; me[26] = nx * k + nz * s; me[27] = (c[VX] * nx + c[VZ] * nz) / 10
    for j in range(8):
        a = c[A] + j * 0.7853981633974483; x = math.sin(a); z = -math.cos(a); me[28 + j] = clip(edge(PL, CN, sh, size, c[X] + 4 * x, c[Z] + 4 * z)[0] / 10, -2.0, 1.0); me[36 + j] = clip(edge(PL, CN, sh, size, c[X] + 10 * x, c[Z] + 10 * z)[0] / 10, -2.0, 1.5)
    me[44] = (p[LEFT] - 1) / 8; me[45] = 1.0 if out > 0 else 0.0; m = 0
    for j in range(int(p[COUNT])):
        if j == i or C[e, j, ALIVE] == 0: continue
        o = C[e, j]; q = others[m]; dx = o[X] - c[X]; dz = o[Z] - c[Z]; ux = o[VX] - c[VX]; uz = o[VZ] - c[VZ]; os = math.sin(o[A]); ok = math.cos(o[A]); oo, mx, mz = edge(PL, CN, sh, size, o[X], o[Z])
        q[0] = clip((dx * s - dz * k) / 10, -4.0, 4.0); q[1] = clip((dx * k + dz * s) / 10, -4.0, 4.0); q[2] = min(4.0, math.hypot(dx, dz) / 10); q[3] = (ux * s - uz * k) / 10; q[4] = (ux * k + uz * s) / 10; q[5] = os * s + ok * k; q[6] = os * k - ok * s; q[7] = o[W] / 3; q[8] = o[Y] / 3; q[9] = o[VY] / 5; q[10] = o[AIR]; q[11] = o[JET]; q[12] = 1.0 if o[HOVER] > 0 or o[GLIDE] > 0 else 0.0
        q[13] = clip(oo / 10, -3.0, 1.0); q[14] = mx * s - mz * k; q[15] = mx * k + mz * s; q[16] = (o[VX] * mx + o[VZ] * mz) / 10; q[17] = (o[VX] * os - o[VZ] * ok) / 10; m += 1
    return m


@njit(cache=True, parallel=True)
def step(C, P, PL, CN, LONG, G, KIND, R, ACT, REW, DONE, STAT, push, living, draw, risk, bump, gamma, calm, cars, mine, past, uneven):
    """One decision of everybody (ACT: throttle, steering, turbo, flying as numbers of the choices). STAT[game]: ended, winner's kind, time, strongest kind of the others, falls after a push and without one."""
    for e in prange(C.shape[0]):
        p = P[e]; n = int(p[COUNT]); fell = np.zeros(C.shape[1]); was = np.zeros(C.shape[1]); hit = np.zeros(C.shape[1]); D0 = np.zeros(C.shape[1]); D1 = np.zeros(C.shape[1]); n0 = 0.0; n1 = 0.0
        for i in range(n):
            c = C[e, i]; was[i] = c[ALIVE]; REW[e, i] = 0; DONE[e, i] = 0
            if c[ALIVE] == 0: continue
            D0[i] = danger(c, p, PL, CN); n0 += D0[i]
            if KIND[e, i] <= PAST:
                c[THR] = ACT[e, i, 0] - 1; want = STEERS[ACT[e, i, 1]]; REW[e, i] -= calm * abs(want - c[STE]); c[STE] = want; c[BOOST] = ACT[e, i, 2]; fly(c, ACT[e, i, 3] > 0)
            else: simple(C, P, PL, CN, R, e, i, KIND)
        for s in range(SUB):
            for i in range(n): fell[i] = 0
            physics(C, P, PL, CN, G, e, fell, hit)
            for i in range(n):
                if fell[i] == 0: continue
                p[LEFT] -= 1; p[LASTFALL] = p[TIME]; REW[e, i] -= 1; DONE[e, i] = 1; by = int(C[e, i, BY])
                for j in range(n):
                    if C[e, j, ALIVE] > 0: REW[e, j] += 1.0 / (n - 1)
                pushed = by >= 0 and p[TIME] - C[e, i, BYAT] < 4; p[PUSHED if pushed else ALONE] += 1
                if pushed and C[e, by, ALIVE] > 0: REW[e, by] += push
        for i in range(n):
            if C[e, i, ALIVE] > 0: D1[i] = danger(C[e, i], p, PL, CN); n1 += D1[i]
        for i in range(n):
            if was[i] == 0: continue
            REW[e, i] += bump * hit[i] - risk * ((n0 - D0[i]) / (n - 1) - D0[i])  # what others risk is good, what it risks itself is bad: as a difference, which leaves the best way to play as it is
            if C[e, i, ALIVE] > 0: REW[e, i] += gamma * risk * ((n1 - D1[i]) / (n - 1) - D1[i]) - living
        late = p[TIME] > p[LIMIT]; STAT[e, 0] = 0
        if p[LEFT] <= 1 or late:
            STAT[e, 0] = 1; STAT[e, 1] = -1; STAT[e, 2] = p[TIME]; STAT[e, 3] = 0; STAT[e, 4] = p[PUSHED]; STAT[e, 5] = p[ALONE]
            for i in range(n):
                if KIND[e, i] >= PAST: STAT[e, 3] = max(STAT[e, 3], min(2.0, float(KIND[e, i])))
                if C[e, i, ALIVE] > 0:
                    DONE[e, i] = 1
                    if late and p[LEFT] > 1: REW[e, i] -= draw
                    else: STAT[e, 1] = KIND[e, i]
            reset_env(C, P, PL, CN, LONG, G, KIND, R, e, cars, mine, past, uneven)


@njit(cache=True, parallel=True)
def gather(C, P, PL, CN, G, KIND, SLOT, NUM, ME, OTHERS):
    """What every car with a network sees, one after another without gaps: SLOT game * cars + car, NUM how many others it sees. Returns the numbers of rows."""
    E, N = KIND.shape; A0 = np.zeros(E + 1, np.int64); B0 = np.zeros(E + 1, np.int64)
    for e in range(E):
        n = 0; k = 0
        for i in range(int(P[e, COUNT])):
            if C[e, i, ALIVE] > 0:
                n += 1
                if KIND[e, i] <= PAST: k += 1
        A0[e + 1] = A0[e] + k; B0[e + 1] = B0[e] + k * (n - 1)
    for e in prange(E):
        a = A0[e]; b = B0[e]
        for i in range(int(P[e, COUNT])):
            if C[e, i, ALIVE] > 0 and KIND[e, i] <= PAST: SLOT[a] = e * N + i; m = observe(C, P, PL, CN, G, e, i, ME[a], OTHERS[b:]); NUM[a] = m; a += 1; b += m
    return A0[E], B0[E]


@njit(cache=True, parallel=True)
def begin(C, P, PL, CN, LONG, G, KIND, R, cars, mine, past, uneven):
    for e in prange(C.shape[0]): reset_env(C, P, PL, CN, LONG, G, KIND, R, e, cars, mine, past, uneven)


class Games:
    """Many games at once; act [game, car, 4]. gather() fills slot, num, me and others for all cars with a network."""
    def __init__(self, games, cars, shapes, seed, mine, past, push, living, draw, risk, bump, gamma, calm, uneven):
        self.pay = [push, living, draw, risk, bump, gamma, calm]
        self.PL, self.CN, self.LONG = shapes; self.args = (cars, mine, past, uneven); self.R = (np.arange(games, dtype=np.uint64) + np.uint64(1)) * np.uint64(0x2545F4914F6CDD1D) + np.uint64(seed) * np.uint64(0x9E3779B97F4A7C15)
        self.C = np.zeros((games, cars, NF)); self.P = np.zeros((games, NP)); self.G = np.zeros((games, WAVES, 4)); self.kind = np.zeros((games, cars), np.int8); self.slot = np.zeros(games * cars, np.int64); self.num = np.zeros(games * cars, np.int64); self.me = np.zeros((games * cars, NSELF), np.float32); self.others = np.zeros((games * cars * (cars - 1), NOTHER), np.float32); self.act = np.zeros((games, cars, 4), np.int64); self.reward = np.zeros((games, cars), np.float32); self.done = np.zeros((games, cars), np.float32); self.stat = np.zeros((games, 6)); self.begin()
    def begin(self): begin(self.C, self.P, self.PL, self.CN, self.LONG, self.G, self.kind, self.R, *self.args)
    def gather(self): return gather(self.C, self.P, self.PL, self.CN, self.G, self.kind, self.slot, self.num, self.me, self.others)
    @property
    def alive(self): return self.C[:, :, ALIVE] > 0
    def step(self): step(self.C, self.P, self.PL, self.CN, self.LONG, self.G, self.kind, self.R, self.act, self.reward, self.done, self.stat, *self.pay, *self.args)


def load_shapes(path):
    import json
    S = json.load(open(path, encoding='utf-8')); m = max(1, max(len(s['planes']) for s in S)); PL = np.zeros((len(S), m, 3)); CN = np.zeros(len(S), np.int64); LONG = np.ones(len(S))
    for i, s in enumerate(S):
        CN[i] = len(s['planes']); LONG[i] = s['long']
        for j, q in enumerate(s['planes']): PL[i, j] = q
    return PL, CN, LONG
