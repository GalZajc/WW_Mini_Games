"""Sculpting for the 3D games: bodies from smoothly joined shapes, meshed on a grid, shaded by how closed in each point is.
Runs inside Blender, which only thins out the triangles. The result is a small JavaScript file in renderer/models (see
renderer/models/load.js). y is up, everything looks towards +z, sizes in units of the model (mostly 1 = its height)."""
import base64, os, struct
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'renderer', 'models')
rgb = lambda c: np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255.0

def noise(p, f, seed=0):
    """Smooth noise from -1 to 1 at the points p (n, 3)."""
    T = np.random.default_rng(seed).random(4096).astype(np.float32); q = p * f + 100.0; i = np.floor(q).astype(np.int64); u = q - i; u = u * u * (3 - 2 * u); v = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): v = v + T[((i[:, 0] + a) * 157 + (i[:, 1] + b) * 1013 + (i[:, 2] + c) * 2477) & 4095] * (u[:, 0] if a else 1 - u[:, 0]) * (u[:, 1] if b else 1 - u[:, 1]) * (u[:, 2] if c else 1 - u[:, 2])
    return v * 2 - 1

class Clay:
    """k is how softly the shapes flow into each other. `mirror` doubles everything at x = 0."""
    def __init__(self, k=0.02, mirror=True): self.S = []; self.k = k; self.mirror = mirror; self.rough = []; self.cuts = []
    def limb(self, a, b, r0, r1=None, c='#888888', k=None, flat=(1, 1, 1)): self.S.append(('limb', np.array(a, float), np.array(b, float), r0, r0 if r1 is None else r1, rgb(c), k or self.k, np.array(flat, float))); return self
    def path(self, P, R, c='#888888', k=None, flat=(1, 1, 1)):
        for i in range(len(P) - 1): self.limb(P[i], P[i + 1], R[i], R[i + 1], c, k, flat)
        return self
    def ball(self, p, r, c='#888888', k=None, turn=None): self.S.append(('ball', np.array(p, float), np.array(r if np.ndim(r) else (r, r, r), float), turn, None, rgb(c), k or self.k, None)); return self
    def box(self, p, r, c='#888888', k=None, turn=None, edge=0.0): self.S.append(('box', np.array(p, float), np.array(r, float), turn, edge, rgb(c), k or self.k, None)); return self
    def cut(self, p, r, turn=None, kind='ball'): self.cuts.append((kind, np.array(p, float), np.array(r if np.ndim(r) else (r, r, r), float), turn)); return self
    def grain(self, size, frequency, where=None, seed=1): self.rough.append((size, frequency, where, seed)); return self
    @staticmethod
    def _turned(q, turn):
        """turn: degrees around x, y, z."""
        if turn is None: return q
        x, y, z = np.radians(turn); X = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]]); Y = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]]); Z = np.array([[np.cos(z), -np.sin(z), 0], [np.sin(z), np.cos(z), 0], [0, 0, 1]]); return q @ (Y @ X @ Z)
    def _one(self, s, p):
        if s[0] == 'limb':
            _, a, b, r0, r1, _, _, flat = s; q = p - a; d = b - a; w = 1 / flat; t = np.clip((q * d).sum(1) / max(1e-9, (d * d).sum()), 0, 1); e = (q - t[:, None] * d) * w; return np.sqrt((e * e).sum(1)) - (r0 + (r1 - r0) * t)
        q = self._turned(p - s[1], s[3])
        if s[0] == 'ball': e = q / s[2]; l = np.sqrt((e * e).sum(1)); return (l - 1) * s[2].min() if False else l * (l - 1) / np.maximum(1e-9, np.sqrt(((q / s[2] ** 2) ** 2).sum(1)))
        e = np.abs(q) - s[2] + s[4]; return np.sqrt((np.maximum(e, 0) ** 2).sum(1)) + np.minimum(e.max(1), 0) - s[4]
    def field(self, p, colour=False):
        q = p.copy()
        if self.mirror: q[:, 0] = np.abs(q[:, 0])
        d = np.full(len(q), 1e3); C = np.zeros((len(q), 3)); W = np.zeros(len(q))
        for s in self.S:
            v = self._one(s, q); k = s[6]
            if colour: w = np.exp(-np.maximum(v, -k) / (0.35 * k)); C += w[:, None] * s[5]; W += w
            h = np.clip(0.5 + 0.5 * (d - v) / k, 0, 1); d = d + (v - d) * h - k * h * (1 - h)
        for kind, a, r, turn in self.cuts: v = self._one((kind, a, r, turn, 0.0), q); d = np.maximum(d, -v)
        for size, f, where, seed in self.rough: d = d + size * noise(p, f, seed) * (1 if where is None else where(p))
        return (d, C / np.maximum(W, 1e-12)[:, None]) if colour else d
    def main(self, p):
        """The colour of the shape that lies on top at each point, without any flowing over."""
        q = p.copy()
        if self.mirror: q[:, 0] = np.abs(q[:, 0])
        best = np.full(len(q), 1e9); C = np.zeros((len(q), 3))
        for s in self.S: v = self._one(s, q); on = v < best; best[on] = v[on]; C[on] = s[5]
        return C
    def mesh(self, lo, hi, cell):
        """Surface nets on a grid; only the blocks near the surface are worked out finely."""
        lo = np.array(lo, float); n = np.ceil((np.array(hi, float) - lo) / cell).astype(int) + 1; B = 8; D = np.full(n, 1.0, np.float32); G = [np.arange(0, m, B) for m in n]; X = np.stack(np.meshgrid(*G, indexing='ij'), -1).reshape(-1, 3); mid = lo + (X + B / 2) * cell; near = np.abs(self.field(mid)) < cell * B * 1.35 + sum(r[0] for r in self.rough); inside = self.field(mid) < 0
        for x, y, z in X[inside & ~near]: D[x:x + B, y:y + B, z:z + B] = -1
        o = np.stack(np.meshgrid(*[np.arange(B)] * 3, indexing='ij'), -1).reshape(-1, 3); K = X[near]
        for i in range(0, len(K), 400): P = (K[i:i + 400, None] + o).reshape(-1, 3); P = P[(P < n).all(1)]; D[P[:, 0], P[:, 1], P[:, 2]] = self.field(lo + P * cell)
        S = D < 0; corner = np.stack(np.meshgrid(*[np.arange(2)] * 3, indexing='ij'), -1).reshape(-1, 3); N = np.zeros(n - 1, np.int8)
        for a, b, c in corner: N += S[a:n[0] - 1 + a, b:n[1] - 1 + b, c:n[2] - 1 + c]
        cells = np.argwhere((N > 0) & (N < 8)); ids = np.full(n - 1, -1, np.int64); ids[tuple(cells.T)] = np.arange(len(cells)); V = np.zeros((len(cells), 3)); M = np.zeros(len(cells))
        for a in corner:
            for ax in range(3):
                if a[ax]: continue
                b = a.copy(); b[ax] = 1; p = cells + a; q = cells + b; u = D[tuple(p.T)]; v = D[tuple(q.T)]; on = (u < 0) != (v < 0); t = np.where(on, u / np.where(on, u - v, 1), 0); V += np.where(on[:, None], a + (b - a) * t[:, None], 0); M += on
        V = lo + (cells + V / M[:, None]) * cell; F = []
        for ax in range(3):
            u, w = (ax + 1) % 3, (ax + 2) % 3; s0 = [slice(1, -1)] * 3; s0[ax] = slice(0, -1); s1 = list(s0); s1[ax] = slice(1, None); a, b = S[tuple(s0)], S[tuple(s1)]
            for flip, on in ((False, a & ~b), (True, b & ~a)):
                e = np.argwhere(on); e += [0 if i == ax else 1 for i in range(3)]; du = np.eye(3, dtype=int)[u]; dw = np.eye(3, dtype=int)[w]; q = [ids[tuple((e - i * du - j * dw).T)] for i, j in ((0, 0), (1, 0), (1, 1), (0, 1))]; F.append(np.stack(q if not flip else q[::-1], 1))
        return V, np.concatenate(F)
    def shade(self, V, reach):
        """How open each point is, 0 to 1, and its colour."""
        e = 1e-3 * reach; g = np.stack([self.field(V + e * a) - self.field(V - e * a) for a in np.eye(3)], 1); g /= np.maximum(1e-9, np.linalg.norm(g, axis=1))[:, None]; o = 0; w = 0
        for i, s in enumerate((0.12, 0.3, 0.6, 1.0)): v = self.field(V + g * reach * s); k = 0.75 ** i; o += k * np.clip(v / (reach * s), 0, 1); w += k
        return o / w, self.field(V, True)[1]

def thin(V, F, count):
    import bpy
    m = bpy.data.meshes.new('m'); m.from_pydata(V.tolist(), [], F.tolist()); o = bpy.data.objects.new('m', m); bpy.context.collection.objects.link(o); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, count / (2 * len(F))); d.use_collapse_triangulate = True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = e.to_mesh(); r.calc_loop_triangles(); P = np.zeros(len(r.vertices) * 3); r.vertices.foreach_get('co', P); T = np.zeros(len(r.loop_triangles) * 3, np.int32); r.loop_triangles.foreach_get('vertices', T); e.to_mesh_clear(); bpy.data.objects.remove(o); bpy.data.meshes.remove(m); return P.reshape(-1, 3), T.reshape(-1, 3)

def onto(clay, P, reach, steps=2):
    """The points moved to the surface of the sculpture."""
    e = 2e-3 * reach
    for _ in range(steps): d = clay.field(P); g = np.stack([clay.field(P + e * a) - clay.field(P - e * a) for a in np.eye(3)], 1) / (2 * e); P = P - (np.clip(d, -reach, reach) / np.maximum(0.2, (g * g).sum(1)))[:, None] * g
    return P

def crisp(clay, P, T, reach, paint, fine):
    """Painted sculptures: cuts the triangles along the borders of the colours, so that every triangle has one colour and the borders
    are clean lines. `fine`: the shortest edge that is still halved to find narrow stripes."""
    def tone(X): X = onto(clay, X, reach); C = clay.main(X) ** 2.2; return C if paint is None else paint(X, C, np.ones(len(X)))
    same = lambda a, b: np.abs(np.maximum(a, 0) ** 0.45 - np.maximum(b, 0) ** 0.45).max(-1) < 0.05
    def edges(T): E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); u, k = np.unique(E, axis=0, return_inverse=True); return u, k.reshape(3, -1).T
    def cut(T, on, new, middle=None):
        """on: which edges are cut; new: the number of the point on them."""
        R = []; n = on.sum(1); R.append(T[n == 0])
        for q in range(3):
            a, b, c = T[:, q], T[:, (q + 1) % 3], T[:, (q + 2) % 3]; x, y, z = new[:, q], new[:, (q + 1) % 3], new[:, (q + 2) % 3]
            m = (n == 1) & on[:, q]; R += [np.stack([a, x, c], 1)[m], np.stack([x, b, c], 1)[m]]
            m = (n == 2) & ~on[:, q]; R += [np.stack([a, b, y], 1)[m], np.stack([a, y, z], 1)[m], np.stack([z, y, c], 1)[m]]
            if middle is not None: m = n == 3; R += [np.stack([a, x, middle], 1)[m], np.stack([a, middle, z], 1)[m]]
            elif q == 0: m = n == 3; R += [np.stack(v, 1)[m] for v in ([a, x, z], [x, b, y], [z, y, c], [x, y, z])]
        return np.concatenate(R)
    C = tone(P)
    for _ in range(4):
        E, k = edges(T); a, b = P[E[:, 0]], P[E[:, 1]]; long = np.linalg.norm(a - b, axis=1) > fine; last = C[E[:, 0]]; turns = np.zeros(len(E), int)
        for t in (0.2, 0.4, 0.6, 0.8, 1.0): c = tone(a + (b - a) * t) if t < 1 else C[E[:, 1]]; turns += ~same(last, c); last = c
        on = (turns > 1) & long
        if not on.any(): break
        N = onto(clay, (a[on] + b[on]) / 2, reach); new = np.full(len(E), -1); new[on] = len(P) + np.arange(on.sum()); P = np.concatenate([P, N]); C = np.concatenate([C, tone(N)]); T = cut(T, on[k], new[k])
    E, k = edges(T); on = ~same(C[E[:, 0]], C[E[:, 1]]); a, b = P[E[on, 0]], P[E[on, 1]]; ca = C[E[on, 0]]; l, h = np.zeros(on.sum()), np.ones(on.sum())
    for _ in range(7): m = (l + h) / 2; near = same(ca, tone(a + (b - a) * m[:, None])); l, h = np.where(near, m, l), np.where(near, h, m)
    new = np.full(len(E), -1); new[on] = len(P) + np.arange(on.sum()); N = a + (b - a) * np.clip((l + h) / 2, 0.03, 0.97)[:, None]; middle = len(P) + len(N) + np.arange(len(T)); P = np.concatenate([P, N, P[T].mean(1)]); T = cut(T, on[k], new[k], middle)
    A = P[T]; big = np.linalg.norm(np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]), axis=1) > 1e-5 * reach ** 2; T = T[big]; return P, T, tone(P[T].mean(1))

def creased(P, T, angle):
    """A normal for every corner; edges sharper than the angle stay sharp."""
    A = P[T]; n = np.cross(A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]); u = n / np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]; _, w = np.unique(np.round(P / (1e-5 * np.ptp(P))).astype(np.int64), axis=0, return_inverse=True); W = w.reshape(-1)[T]; at = [[] for _ in range(W.max() + 1)]; least = np.cos(np.radians(angle)); N = np.zeros((len(T), 3, 3))
    for f, t in enumerate(W.tolist()):
        for v in t: at[v].append(f)
    for f, t in enumerate(W.tolist()):
        for q, v in enumerate(t): L = at[v]; m = n[L][u[L] @ u[f] > least].sum(0) + 1e-12 * u[f]; N[f, q] = m / np.linalg.norm(m)
    return N

def weld(Q, K, N, T, bend=0.74, tone=12):
    """Joins corners at the same place whose normals and colours are nearly the same: Q places, K colours 0..255, N normals * 127, T triangles."""
    U, at = np.unique(Q.astype(np.int64), axis=0, return_inverse=True); at = at.reshape(-1); order = np.argsort(at, kind='stable'); start = np.searchsorted(at[order], np.arange(len(U) + 1)); M = N / np.maximum(np.linalg.norm(N, axis=1), 1e-6)[:, None]; C = K.astype(float)
    new = np.zeros(len(Q), int); P2, K2, N2 = [], [], []
    for i in range(len(U)):
        G = []
        for j in order[start[i]:start[i + 1]]:
            for h in G:
                if h[0] @ M[j] > bend * np.linalg.norm(h[0]) and np.abs(h[1] / h[2] - C[j]).max() < tone: h[0] = h[0] + M[j]; h[1] = h[1] + C[j]; h[2] += 1; new[j] = h[3]; break
            else: G.append([M[j].copy(), C[j].copy(), 1, len(P2)]); new[j] = len(P2); P2.append(U[i]); K2.append(None); N2.append(None)
        for h in G: K2[h[3]] = h[1] / h[2]; N2[h[3]] = h[0] / np.linalg.norm(h[0]) * 127
    return np.array(P2).astype('<u2'), np.round(np.array(K2)).astype('u1'), np.round(np.array(N2)).astype('i1'), new[T]

def save(name, clay, lo, hi, cell, count, dark=0.55, reach=None, paint=None, far=0, grid=None, edge=34):
    """`far`: also a copy with so many triangles for the distance, name-far.js. `edge`: clean borders between the
    colours and sharp edges where the surface bends by more than so many degrees; 0: colours that flow (rocks with grown-over patches)."""
    grid = grid or clay.mesh(lo, hi, cell); V, F = grid; P, T = thin(V, F, count); reach = reach or 0.12 * max(np.ptp(P, axis=0)); N = None
    if edge:
        
        for less, fine in ((1, 1.6), (0.75, 2.2), (0.55, 3.2), (0.4, 5)):
            if less < 1: P, T = thin(V, F, int(count * less))
            P, T, C = crisp(clay, P, T, reach, paint, fine * cell)
            if len(T) < 1.75 * count: break
        open_ = clay.shade(P, reach)[0]; N = creased(P, T, edge).reshape(-1, 3); C = np.repeat(C, 3, 0) * (dark + (1 - dark) * open_[T.reshape(-1)] ** 0.9)[:, None]; P = P[T.reshape(-1)]
    else:
        open_, C = clay.shade(P, reach); C = C ** 2.2 * (dark + (1 - dark) * open_ ** 0.9)[:, None]
        if paint is not None: C = paint(P, C, open_)
    low = P.min(0); size = np.ptp(P, axis=0).max(); Q = np.clip((P - low) / size * 65535, 0, 65535).astype('<u2'); K = np.clip(np.clip(C, 0, 1) ** (1 / 2.2) * 255, 0, 255).astype('u1')
    if edge: all_, k = np.unique(np.concatenate([Q.astype(int), K.astype(int), np.round(N * 127).astype(int)], 1), axis=0, return_inverse=True); Q, K, N, T = all_[:, :3].astype('<u2'), all_[:, 3:6].astype('u1'), all_[:, 6:].astype('i1'), k.reshape(-1, 3); Q, K, N, T = weld(Q, K, N, T)
    wide = len(Q) > 65535; head = struct.pack('<3I4f', len(Q), len(T), (4 if wide else 2) + (8 if edge else 0), *low, size); data = head + Q.tobytes() + K.tobytes() + (N.tobytes() if edge else b''); data += b'\0' * (-len(data) % 4) + T.astype('<u4' if wide else '<u2').tobytes()
    os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, name + '.js'), 'w', newline='').write('/** Made by tools/models/build.py. */\nexport default \'' + base64.b64encode(data).decode() + '\';\n'); print('MODEL', name, len(Q), 'points', len(T), 'triangles', len(data) // 1024, 'KB', flush=True)
    if far: save(name + '-far', clay, lo, hi, cell, far, dark, reach, paint, 0, grid, edge)
