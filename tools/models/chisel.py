"""Building statues on purpose, part by part: every part is a row of rings (`loft`), a thin plate or a painted shape laid onto the
others, so the triangles are few, even and symmetrical and the colours end exactly where the shape ends. Runs inside Blender,
which only finds out how closed in each point is. y is up, everything looks towards +z. Same file as sculpt.py."""
import base64, os, struct
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import tessellate_polygon
from sculpt import OUT, rgb

V3 = lambda v: np.array(v, float)
def curve(K, n):
    """A smooth line of n values through the rows of K."""
    K = np.array(K, float); K = K[:, None] if K.ndim == 1 else K; m = len(K)
    if m < 3 or n == m: return np.stack([np.interp(np.linspace(0, m - 1, n), np.arange(m), k) for k in K.T], 1)
    D = np.zeros_like(K); D[1:-1] = (K[2:] - K[:-2]) / 2; D[0] = K[1] - K[0]; D[-1] = K[-1] - K[-2]; a = (K[1:-1] - K[:-2]) * (K[2:] - K[1:-1]) <= 0; D[1:-1][a] *= 0.35
    t = np.linspace(0, m - 1, n); i = np.minimum(t.astype(int), m - 2); u = (t - i)[:, None]; return (2 * u ** 3 - 3 * u ** 2 + 1) * K[i] + (u ** 3 - 2 * u ** 2 + u) * D[i] + (3 * u ** 2 - 2 * u ** 3) * K[i + 1] + (u ** 3 - u ** 2) * D[i + 1]

class Statue:
    """q: how finely the round parts are divided (1 = normal, 0.6 = for the distance)."""
    def __init__(self, q=1.0): self.q = q; self.parts = []; self.pair = False; self.move = None; self.out = 3 # out: from how far away `paint` looks
    def n(self, k, least=4): return max(least, int(round(k * self.q / 2)) * 2)
    def add(self, P, F, C, fold=40):
        """P: points; F: faces (tuples); C: one colour or one for every face."""
        P = V3(P); C = [C] * len(F) if isinstance(C, str) else C; T, K = [], []
        for f, c in zip(F, C):
            for i in range(1, len(f) - 1): T.append((f[0], f[i], f[i + 1])); K.append(rgb(c) ** 2.2)
        T = np.array(T); K = np.array(K)
        for k in ((1, -1) if self.pair else (1,)):
            Q = P * [k, 1, 1]; Q = Q if self.move is None else self.move(Q); self.parts.append((Q, T if k > 0 else T[:, ::-1], K, fold))
        return self
    def loft(self, P, A, B=None, c='#888888', n=16, e=2.0, side=(1, 0, 0), rings=None, caps=True, fold=40, turn=0.5, pleat=0):
        """Rings along the line P with the half widths A (along `side`) and B (across; a pair: (front, back)). e: 2 round, more: squarer.
        `rings`: so many rings on a smooth line through the given ones. c: colour, one for every piece, or f(piece, angle, middle). pleat: every second point
        this much further in, growing along the line."""
        P = V3(P); m = len(P); full = lambda x: np.full(m, float(x)) if np.ndim(x) == 0 else V3(x); A = full(A); b = (A, A) if B is None else (full(B[0]), full(B[1])) if isinstance(B, tuple) else (full(B),) * 2; E = full(e)
        if rings: r = max(3, int(round(rings * max(0.42, self.q)))); X = curve(np.column_stack([P, A, b[0], b[1], E]), r); P, A, b, E, m = X[:, :3], X[:, 3], (X[:, 4], X[:, 5]), X[:, 6], r
        t = np.gradient(P, axis=0) if m > 2 else np.repeat((P[1] - P[0])[None], 2, 0); same = np.linalg.norm(t, axis=1) < 1e-9
        for i in np.where(same)[0]: t[i] = P[-1] - P[0]
        t /= np.linalg.norm(t, axis=1)[:, None]; s = V3(side); x = s - (t @ s)[:, None] * t; x /= np.linalg.norm(x, axis=1)[:, None]; f = np.cross(x, t); a = (np.arange(n) + turn) / n * 2 * np.pi; ca, sa = np.cos(a), np.sin(a)
        R = [P[i] + (np.sign(ca) * np.abs(ca) ** (2 / E[i]) * A[i])[:, None] * x[i] + (np.sign(sa) * np.abs(sa) ** (2 / E[i]) * np.where(sa > 0, b[0][i], b[1][i]))[:, None] * f[i] for i in range(m)]
        if pleat: R = [P[i] + (q - P[i]) * np.where(np.arange(n) % 2, 1, 1 - pleat * i / (m - 1))[:, None] for i, q in enumerate(R)]
        Q = np.concatenate(R); F, C = [], []
        pick = lambda i, j, M: c if isinstance(c, str) else c(i, ((j + 0.5 + turn) / n * 2 * np.pi) % (2 * np.pi), M) if callable(c) else c[min(i, len(c) - 1)]
        for i in range(m - 1):
            for j in range(n): k = (j + 1) % n; f4 = (i * n + j, (i + 1) * n + j, (i + 1) * n + k, i * n + k); F.append(f4); C.append(pick(i, j, Q[list(f4)].mean(0)))
        if caps:
            for i, o in ((0, 1), (m - 1, -1)):
                if caps is True or i in caps or i - m in caps: F.append(tuple(i * n + j for j in range(n))[::o]); C.append(pick(min(i, m - 2), 0, P[i]))
        return self.add(Q, F, C, fold)
    def tube(self, P, r, c, n=8, rings=None, **o): return self.loft(P, r, None, c, self.n(n), rings=rings, **o)
    def ball(self, p, r, c, n=14, m=9, fold=60, side=(1, 0, 0)):
        r = V3(r if np.ndim(r) else (r,) * 3); m = max(5, int(round(m * max(0.55, self.q)))); a = np.linspace(-np.pi / 2 * 0.93, np.pi / 2 * 0.93, m); p = V3(p); return self.loft(np.column_stack([np.full(m, p[0]), p[1] + r[1] * np.sin(a), np.full(m, p[2])]), r[0] * np.cos(a), r[2] * np.cos(a), c, self.n(n, 8), fold=fold)
    def block(self, p, r, c, top=1.0, edge=0.0, turn=(0, 0, 0), fold=20):
        """A block with half sizes r; `top`: how wide the top is compared to the bottom; `edge`: how much the edges are cut off."""
        x, y, z = r; k = top; L = [(-y, 1.0)] if not edge else [(-y, 1 - edge / x), (-y + edge, 1.0)]; L += [(y, k)] if not edge else [(y - edge, k), (y, k - edge / x)]; P = []; X, Y, Z = np.radians(turn)
        for h, w in L: d = z * k - (x * k - x * w) if False else z * w; P += [(-x * w, h, -d), (x * w, h, -d), (x * w, h, d), (-x * w, h, d)]
        P = V3(P); M = np.array([[1, 0, 0], [0, np.cos(X), -np.sin(X)], [0, np.sin(X), np.cos(X)]]) @ np.array([[np.cos(Y), 0, np.sin(Y)], [0, 1, 0], [-np.sin(Y), 0, np.cos(Y)]]) @ np.array([[np.cos(Z), -np.sin(Z), 0], [np.sin(Z), np.cos(Z), 0], [0, 0, 1]]); P = P @ M.T + V3(p); F = [(0, 1, 2, 3)]
        for i in range(len(L) - 1):
            for j in range(4): q = (j + 1) % 4; F.append((i * 4 + j, (i + 1) * 4 + j, (i + 1) * 4 + q, i * 4 + q))
        t = (len(L) - 1) * 4; F.append((t + 3, t + 2, t + 1, t)); return self.add(P, F, c, fold)
    def sheet(self, f, nu, nv, c, thick=0.006, fold=50, rim=None):
        """A cloth f(u, v) -> point, u from -1 to 1, v from 0 to 1, with a front (towards +z for u to the right and v downwards), a back and edges."""
        nu, nv = self.n(nu), max(3, int(nv * max(0.6, self.q))); U, V = np.linspace(-1, 1, nu + 1), np.linspace(0, 1, nv + 1); P = V3([f(u, v) for v in V for u in U]); q = nu + 1; G = P.reshape(nv + 1, q, 3); N = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)); N /= np.maximum(1e-12, np.linalg.norm(N, axis=2))[:, :, None]; B = (G - N * thick).reshape(-1, 3); n = len(P); F, C = [], []
        for i in range(nv):
            for j in range(nu): a = i * q + j; k = c if isinstance(c, str) else c((U[j] + U[j + 1]) / 2, (V[i] + V[i + 1]) / 2); F += [(a, a + q, a + q + 1, a + 1), (n + a, n + a + 1, n + a + q + 1, n + a + q)]; C += [k, k]
        edge = [(j, j + 1) for j in range(nu)] + [(nv * q + j + 1, nv * q + j) for j in range(nu)] + [((i + 1) * q, i * q) for i in range(nv)] + [(i * q + nu, (i + 1) * q + nu) for i in range(nv)]
        for a, b in edge: F.append((a, b, n + b, n + a)); C.append(rim or (c if isinstance(c, str) else c(0, 1)))
        return self.add(np.concatenate([P, B]), F, C, fold)
    def plate(self, O, d, c, side=None, fold=20):
        """The outline O (points in space, seen counter-clockwise from the front) as a plate of the thickness d away from the front."""
        O = V3(O); n = len(O); w = sum(np.cross(O[i] - O[0], O[(i + 1) % n] - O[0]) for i in range(1, n - 1)); w /= np.linalg.norm(w); T = tessellate_polygon([[Vector(v) for v in O]]); P = np.concatenate([O, O - w * d]); F, C = [], []
        for t in T: a, b, e = t; up = np.dot(np.cross(O[b] - O[a], O[e] - O[a]), w) > 0; F += [t if up else t[::-1], tuple(v + n for v in (t[::-1] if up else t))]; C += [c, c]
        for i in range(n): j = (i + 1) % n; F.append((i, i + n, j + n, j)); C.append(side or c)
        return self.add(P, F, C, fold)
    def tree(self): self._tree = BVHTree.FromPolygons([Vector(v) for P, *_ in self.parts for v in P], [tuple(int(v) + o for v in t) for o, (P, T, *_) in zip(np.cumsum([0] + [len(p[0]) for p in self.parts[:-1]]), self.parts) for t in T]); return self
    def paint(self, O, c, look=(0, 0, 1), lift=0.002, fine=1, flat=None):
        """The outline O laid onto everything built so far, as seen from the direction `look`. O: points (x, y) across the look; call tree() before."""
        d = V3(look) / np.linalg.norm(look); up = V3((0, 1, 0)) if abs(d[1]) < 0.9 else V3((0, 0, 1)); x = np.cross(up, d); x /= np.linalg.norm(x); y = np.cross(d, x); O = [Vector((a, b, 0)) for a, b in O]; T = [tuple(t) for t in tessellate_polygon([O])]; O = [np.array(v[:2]) for v in O]
        for _ in range(fine):
            mid, R = {}, []
            def half(a, b):
                k = (min(a, b), max(a, b))
                if k not in mid: O.append((O[a] + O[b]) / 2); mid[k] = len(O) - 1
                return mid[k]
            for a, b, e in T: p, q, r = half(a, b), half(b, e), half(e, a); R += [(a, p, r), (p, b, q), (r, q, e), (p, q, r)]
            T = R
        P = []
        for a, b in O:
            o = x * a + y * b + d * self.out; o = o if self.move is None else self.move(o[None])[0]; hit = self._tree.ray_cast(Vector(o), Vector(-d)); v = np.array(hit[0]) if hit[0] is not None else None; P.append(v)
        if any(v is None for v in P): return self
        P = V3(P) + d * lift * (1 if self.move is None else np.linalg.norm(self.move(d[None]) - self.move(0 * d[None]))); F = [t if np.dot(np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]), d) > 0 else t[::-1] for t in T]; old, self.move = self.move, None; self.add(P, F, c, 80); self.move = old; return self
    def scale(self, S, u, v0, v1, w, c, lift, rise=0.0, rim=None, tip=0.3, under=0.004, k=5):
        """One feather or scale on the surface S(u, v) -> (point, normal), from v0 to v1, w wide on each side, with a round tip."""
        a = np.linspace(-1, 1, k); O = [(-1, 0.0)] + [(x, 1 - tip * (1 - np.sqrt(max(0, 1 - x * x)))) for x in a] + [(1, 0.0)]; P = []; at = lambda x, t, h: (lambda s: s[0] + s[1] * h)(S(u + x * w, v0 + (v1 - v0) * t))
        for x, t in O: P.append(at(x, t, lift + rise * t))
        P.append(at(0, 0.0, lift + 1.3 * under)); P.append(at(0, 0.62, lift + rise * 0.62 + 1.3 * under)); n = len(O); F = []; C = []; mid = n + 1
        for i in range(n - 1): F.append((mid, i, i + 1)); C.append(c)
        F += [(n, 0, mid), (n - 1, n, mid)]; C += [c, c]; m = len(P)
        for x, t in O: P.append(at(x, t, lift + rise * t - 2.2 * under))
        for i in range(n - 1): F.append((i, m + i, m + i + 1, i + 1)); C.append(rim or c)
        P = V3(P); w0 = sum(np.cross(P[f[1]] - P[f[0]], P[f[2]] - P[f[0]]) for f in F[:n - 1]); N = S(u, (v0 + v1) / 2)[1]
        if np.dot(w0, N) < 0: F = [f[::-1] for f in F]
        return self.add(P, F, C, 25)
    def save(self, name, dark=0.45, reach=0.14, rays=26):
        """dark: how dark closed in places get; reach: how far away something still shades (in heights of the statue)."""
        size = np.ptp(np.concatenate([p[0] for p in self.parts]), axis=0).max(); bvh = self.tree()._tree; g = np.random.default_rng(1); D = g.normal(size=(rays, 3)); i = np.arange(rays) + 0.5; h = 1 - 2 * i / rays; a = i * 2.399963; D = np.column_stack([np.sqrt(1 - h * h) * np.cos(a), h, np.sqrt(1 - h * h) * np.sin(a)]); far = reach * size; PP, NN, CC = [], [], []
        for P, T, K, fold in self.parts:
            A = P[T]; w = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); l = np.linalg.norm(w, axis=1); ok = l > 1e-9 * size * size; T, K, w, l = T[ok], K[ok], w[ok], l[ok]; u = w / l[:, None]; _, W = np.unique(np.round(P / (2e-5 * size)).astype(np.int64), axis=0, return_inverse=True); W = W.reshape(-1)[T]; at = {}
            for f, t in enumerate(W.tolist()):
                for v in t: at.setdefault(v, []).append(f)
            least = np.cos(np.radians(fold)); N = np.zeros((len(T), 3, 3))
            for f, t in enumerate(W.tolist()):
                for q, v in enumerate(t): L = at[v]; s = w[L][u[L] @ u[f] > least].sum(0) + 1e-12 * u[f]; N[f, q] = s / np.linalg.norm(s)
            N = N.reshape(-1, 3); Q = P[T.reshape(-1)]; known = {}; O = np.zeros(len(Q)); mid = np.repeat(P[T].mean(1), 3, 0); Z = Q * 0.94 + mid * 0.06
            for j in range(len(Q)):
                key = (*np.round(Q[j] / size * 4000).astype(int), *np.round(N[j] * 6).astype(int))
                if key not in known:
                    s = 0; m = 0; o = Vector(Z[j] + N[j] * 0.004 * size)
                    for d in D[D @ N[j] > 0.12]: r = bvh.ray_cast(o, Vector(d), far); k = float(d @ N[j]); m += k; s += k * (1 if r[0] is None else min(1, r[3] / far) ** 0.8)
                    known[key] = s / m
                O[j] = known[key]
            PP.append(Q); NN.append(N); CC.append(np.repeat(K, 3, 0) * (dark + (1 - dark) * O)[:, None])
        P, N, C = map(np.concatenate, (PP, NN, CC)); low = P.min(0); Q = np.clip(np.round((P - low) / size * 65535), 0, 65535).astype(int); K = np.clip(np.clip(C, 0, 1) ** (1 / 2.2) * 255, 0, 255).astype(int); U, k = np.unique(np.concatenate([Q, K, np.round(N * 127).astype(int)], 1), axis=0, return_inverse=True); T = k.reshape(-1, 3); wide = len(U) > 65535
        data = struct.pack('<3I4f', len(U), len(T), (4 if wide else 2) + 8, *low, size) + U[:, :3].astype('<u2').tobytes() + U[:, 3:6].astype('u1').tobytes() + U[:, 6:].astype('i1').tobytes(); data += b'\0' * (-len(data) % 4) + T.astype('<u4' if wide else '<u2').tobytes()
        os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, name + '.js'), 'w', newline='').write('/** Made by tools/models/statues.py. */\nexport default \'' + base64.b64encode(data).decode() + '\';\n'); print('MODEL', name, len(U), 'points', len(T), 'triangles', len(data) // 1024, 'KB', flush=True)
