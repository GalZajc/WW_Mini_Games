"""The great statues, own designs: Egypt, the stadium in the volcano, the jungle. Run from the folder of the app:
   "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P tools/models/statues.py -- [names]"""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mathutils import Vector
from chisel import Statue, curve
STONE, SHADE, GOLD, BLUE, TEAL, RED, WHITE, INK, NIGHT = '#dcb683', '#c69a62', '#e6b040', '#24589c', '#2b9a92', '#b93a2a', '#f3ead4', '#141826', '#1b2c4c'
M = {}
def model(f): M[{'colossus': 'face'}.get(f.__name__, f.__name__)] = f; return f
arc = lambda a, b, n: np.linspace(np.radians(a), np.radians(b), n)

def disc(S, p, r, d, c=RED, rim=GOLD):
    """A sun: a thin lens in a golden ring, facing forward."""
    x, y, z = p; n = S.n(28, 12); S.loft([(x, y, z - d), (x, y, z - 0.6 * d), (x, y, z + 0.6 * d), (x, y, z + d)], [0.55 * r, 0.9 * r, 0.9 * r, 0.55 * r], None, c, n, fold=50); a = np.linspace(0, 2 * np.pi, n + 1); k = 0.13 * r
    P = np.concatenate([np.column_stack([x + q * np.cos(a), y + q * np.sin(a), np.full(n + 1, z + h)]) for q, h in ((r, d), (r, -d), (r - k, -d), (r - k, d))]); m = n + 1; S.add(P, [(i * m + j, i * m + j + 1, ((i + 1) % 4) * m + j + 1, ((i + 1) % 4) * m + j) for i in range(4) for j in range(n)], rim, 40)

def collar(S, p, r0, r1, drop, rows, deep=0.72, n=26, span=360, beads=None):
    """A broad collar: rings that widen from the neck over the shoulders, every second bead darker."""
    n = S.n(n, 12); a = np.linspace(-np.radians(span) / 2, np.radians(span) / 2, n + 1); P, F, C = [], [], []; m = len(rows)
    for i in range(m + 1): t = i / m; r = r0 + (r1 - r0) * t; P += [(p[0] + r * np.sin(v), p[1] - drop * (t ** 1.35) * (0.55 + 0.45 * max(0, np.cos(v)) ** 0.8), p[2] + r * deep * np.cos(v) + 0.004 * r) for v in a]
    P += [(p[0] + r1 * 0.985 * np.sin(v), P[m * (n + 1) + j][1] - 0.09 * r1, p[2] + r1 * 0.985 * deep * np.cos(v)) for j, v in enumerate(a)]
    for i in range(m + 1):
        for j in range(n): F.append((i * (n + 1) + j, (i + 1) * (n + 1) + j, (i + 1) * (n + 1) + j + 1, i * (n + 1) + j + 1)); k = rows[min(i, m - 1)]; C.append(k if isinstance(k, str) else k[j % len(k)])
    S.add(P, F, C, 35)

def cloth(S, c0=BLUE, c1=GOLD, flaps=True, cap=True, low=-0.86):
    """The striped headcloth around a head whose face is 1 high (chin at -0.5) and looks to +z."""
    def bands(K, count, step=0.982):
        """Rings (y, z, width, front, back) as stripes that stand out a little by turns."""
        X = curve(K, count + 1); R, C = [], []
        for i in range(count):
            k = 1.0 if i % 2 else step
            for x in (X[i], X[i + 1]): R.append((x[0], x[1], x[2] * k, x[3] * k, x[4] * k))
            C += [c1 if i % 2 else c0, c0]
        return np.array(R), C[:-1]
    m = 1 if S.q > 0.8 else 0
    X, C = bands([(low, -0.16, 0.7, 0.2, 0.3), (-0.6, -0.14, 0.78, 0.2, 0.36), (-0.25, -0.1, 0.7, 0.16, 0.44), (0.1, -0.08, 0.6, 0.12, 0.47), (0.4, -0.08, 0.535, 0.12, 0.47)], 13 if m else 9 if S.q > 0.5 else 6); S.loft(np.column_stack([0 * X[:, 0], X[:, 0], X[:, 1]]), X[:, 2], (X[:, 3], X[:, 4]), C, S.n(26, 14), 2.6, fold=30)
    if cap: X, C = bands([(0.4, -0.02, 0.53, 0.47, 0.52), (0.58, -0.04, 0.47, 0.42, 0.47), (0.72, -0.07, 0.33, 0.3, 0.34), (0.8, -0.1, 0.12, 0.11, 0.13)], 5 if m else 3); S.loft(np.column_stack([0 * X[:, 0], X[:, 0], X[:, 1]]), X[:, 2], (X[:, 3], X[:, 4]), C, S.n(26, 14), 2.2, fold=30)
    if flaps: S.pair = True; X, C = bands([(-1.42, 0.3, 0.15, 0.05, 0.05), (-1.1, 0.27, 0.16, 0.055, 0.055), (-0.8, 0.17, 0.175, 0.06, 0.06), (-0.5, 0.03, 0.17, 0.06, 0.06)], 10 if m else 7 if S.q > 0.5 else 4, 0.94); S.loft(np.column_stack([0.41 + 0 * X[:, 0], X[:, 0], X[:, 1]]), X[:, 2], (X[:, 3], X[:, 4]), C, 8, 5.0, fold=30); S.pair = False

def face(S, skin=STONE, eyes=True):
    """A calm face, 1 high; the axis of the head is x = z = 0."""
    K = [(-0.52, 0.12, 0.27), (-0.47, 0.2, 0.355), (-0.39, 0.265, 0.385), (-0.28, 0.325, 0.385), (-0.14, 0.375, 0.375), (0.0, 0.402, 0.38), (0.14, 0.412, 0.385), (0.28, 0.41, 0.405), (0.42, 0.395, 0.4)]; X = np.array(K); S.loft(np.column_stack([0 * X[:, 0], X[:, 0], 0 * X[:, 0]]), X[:, 1], (X[:, 2], 0.3 + 0 * X[:, 0]), skin, S.n(26, 14), 2.25, rings=13, fold=70)
    # nose: bridge, tip and wings; mouth: two lips; ears
    n = [(0.0, 0.2, 0.402), (0.048, 0.17, 0.375), (0.052, 0.02, 0.36), (0.085, -0.085, 0.36), (0.066, -0.13, 0.36), (0.0, -0.135, 0.36), (0.0, 0.06, 0.445), (0.0, -0.075, 0.515), (0.045, -0.09, 0.475), (0.0, -0.13, 0.475)]
    S.pair = True; S.add(n, [(6, 2, 1, 0), (7, 8, 3, 2, 6), (8, 4, 3), (9, 5, 4, 8), (9, 8, 7)], skin, 32)
    S.loft([(0.405, 0.14, -0.02), (0.435, 0.1, 0.0), (0.44, -0.02, 0.0), (0.42, -0.15, 0.02)], [0.02, 0.04, 0.035, 0.02], [0.05, 0.1, 0.085, 0.045], skin, S.n(10, 8), fold=60); S.pair = False
    for y, h, w, z in ((-0.232, 0.028, 0.135, 0.378), (-0.285, 0.032, 0.115, 0.375)): x = np.linspace(-1, 1, 7); S.loft(np.column_stack([x * w, y + 0.012 * x * x, z - 0.055 * x * x]), h * np.sqrt(1.02 - x * x), 0.036 * np.sqrt(1.02 - x * x), '#a9573c', 6, side=(0, 1, 0), fold=50)
    if eyes:
        S.tree(); t = np.linspace(0, 1, 9); up = lambda t, h: h * np.sin(np.pi * t) ** 0.8; x0, x1, y = 0.075, 0.285, 0.075
        def both(O, c, lift, fine=None): fine = (1 if S.q > 0.5 else 0) if fine is None else fine; S.paint(O, c, lift=lift, fine=fine); S.paint([(-a, b) for a, b in O[::-1]], c, lift=lift, fine=fine)
        X = lambda a, b: a + (b - a) * t
        both([(a, y + up(s, 0.075)) for a, s in zip(X(x0 - 0.022, x1 + 0.03), t)] + [(0.4, y + 0.03), (0.4, y - 0.012)] + [(a, y - up(s, 0.062)) for a, s in zip(X(x0 - 0.022, x1 + 0.03)[::-1], t[::-1])], INK, 0.006)
        both([(a, y + up(s, 0.05)) for a, s in zip(X(x0, x1), t)] + [(a, y - up(s, 0.04)) for a, s in zip(X(x0, x1)[::-1][1:-1], t[::-1][1:-1])], '#fbf5e4', 0.011, 0); a = np.linspace(0, 2 * np.pi, 11)[:-1]; both([(0.178 + 0.042 * np.cos(v), y + 0.004 + 0.044 * np.sin(v)) for v in a], INK, 0.016, 0)
        x = np.linspace(0.06, 0.385, 8); u = np.linspace(0, 1, 8); h = 0.165 + 0.055 * np.sin(np.pi * u ** 0.85) - 0.02 * u; w = 0.021 * (1 - 0.45 * u); both(list(zip(x, h + w)) + list(zip(x[::-1], (h - w)[::-1])), INK, 0.007)

def head(S, at, s, crown=None, beard=True, skin=STONE):
    """A royal head; `at`: the middle of the face, s: its height."""
    old = S.move; S.move = lambda P: P * s + np.array(at) if old is None else old(P * s + np.array(at)); face(S, skin); cloth(S, cap=crown is None); S.loft([(0, 0.35, -0.02), (0, 0.365, -0.02), (0, 0.44, -0.02), (0, 0.455, -0.02)], [0.535, 0.55, 0.55, 0.535], ([0.44, 0.455, 0.455, 0.44], [0.5, 0.515, 0.515, 0.5]), GOLD, S.n(26, 14), 2.25, fold=30)
    # the rearing snake on the brow
    S.loft([(0, 0.4, 0.43), (0, 0.5, 0.5), (0, 0.6, 0.53), (0, 0.7, 0.5), (0, 0.77, 0.52), (0, 0.8, 0.59)], [0.04, 0.075, 0.1, 0.075, 0.045, 0.02], [0.035, 0.035, 0.03, 0.03, 0.035, 0.018], GOLD, 8, rings=8, fold=50)
    if beard:
        X = curve([(-0.47, 0.3, 0.07), (-0.8, 0.36, 0.085), (-1.12, 0.42, 0.1), (-1.22, 0.47, 0.07)], 8); S.loft(np.column_stack([0 * X[:, 0], X[:, 0], X[:, 1]]), X[:, 2], None, [NIGHT, BLUE] * 4, 8, fold=30)
    if crown:
        S.loft([(0, 0.44, -0.04), (0, 0.6, -0.05), (0, 0.8, -0.06), (0, 0.92, -0.07), (0, 0.925, -0.07)], [0.5, 0.52, 0.57, 0.61, 0.55], ([0.43, 0.45, 0.5, 0.54, 0.48], [0.47, 0.5, 0.55, 0.59, 0.53]), RED, S.n(26, 14), fold=35); S.loft([(0, 0.85, -0.55), (0, 1.3, -0.6), (0, 1.7, -0.62)], [0.12, 0.09, 0.06], [0.05, 0.045, 0.035], RED, 8, 4, fold=35)
        S.loft([(0, 0.8, -0.06), (0, 1.0, -0.07), (0, 1.3, -0.09), (0, 1.6, -0.11), (0, 1.78, -0.12), (0, 1.88, -0.125), (0, 1.99, -0.13), (0, 2.06, -0.13), (0, 2.1, -0.13)], [0.47, 0.455, 0.385, 0.27, 0.17, 0.15, 0.165, 0.12, 0.03], None, WHITE, S.n(22, 12), rings=14, fold=50)
        a = np.linspace(0, 1.55 * np.pi * 1.35, 12); S.tube([(0, 0.95, 0.32), (0, 1.2, 0.5)] + [(0, 1.38 + 0.15 * (1 - v / 9) * np.sin(v - 0.5), 0.62 - 0.15 * (1 - v / 9) * np.cos(v - 0.5)) for v in a], 0.024, GOLD, 6, fold=70)
    S.move = old

def hand(S, p, way, s, c, k=1):
    """A flat hand lying on something: the palm, four fingers and the thumb; `way`: unit (x, z)."""
    p = np.array(p, float); d = np.array([way[0], 0, way[1]]); q = np.array([d[2], 0, -d[0]]); S.loft([p, p + d * 0.4 * s, p + d * 0.95 * s], [0.26 * s, 0.4 * s, 0.42 * s], [0.17 * s, 0.16 * s, 0.13 * s], c, 8, 4, side=q, fold=50)
    if S.q < 0.8: S.loft([p + d * 0.9 * s, p + d * 1.7 * s + [0, -0.06 * s, 0]], [0.42 * s, 0.34 * s], [0.12 * s, 0.05 * s], c, 6, 4, side=q, fold=50); return
    for i in range(4): o = p + q * (0.315 - 0.21 * i) * s + d * 0.9 * s; l = (0.72, 0.86, 0.82, 0.62)[i] * s; S.loft([o, o + d * l * 0.6 + [0, -0.02 * s, 0], o + d * l + [0, -0.08 * s, 0]], [0.1 * s, 0.095 * s, 0.06 * s], [0.11 * s, 0.1 * s, 0.05 * s], c, 6, 3, side=q, fold=50)
    o = p + q * 0.36 * s + d * 0.25 * s; S.loft([o, o + (d * 0.4 + q * 0.2) * s, o + (d * 0.75 + q * 0.2) * s + [0, -0.05 * s, 0]], [0.1 * s, 0.1 * s, 0.06 * s], [0.11 * s, 0.1 * s, 0.05 * s], c, 6, 3, side=q, fold=50)
def foot(S, x, y, z, s, c):
    S.loft([(x, y + 0.3 * s, z - 0.35 * s), (x, y + 0.27 * s, z), (x, y + 0.21 * s, z + 0.55 * s), (x, y + 0.13 * s, z + 1.05 * s)], [0.24 * s, 0.3 * s, 0.38 * s, 0.4 * s], ([0.3 * s, 0.27 * s, 0.21 * s, 0.13 * s], [0.25 * s, 0.33 * s, 0.17 * s, 0.09 * s]), c, 10, 3, fold=50)
    if S.q < 0.8: S.loft([(x, y + 0.12 * s, z + 1.0 * s), (x, y + 0.08 * s, z + 1.3 * s)], [0.39 * s, 0.3 * s], [0.11 * s, 0.05 * s], c, 6, 4, fold=50); return
    for i in range(5): o = x + (-0.3 + 0.15 * i) * s; r = (0.105, 0.085, 0.082, 0.075, 0.068)[i] * s; l = (0.36, 0.33, 0.28, 0.22, 0.15)[i] * s; S.loft([(o, y + 0.12 * s, z + 0.98 * s), (o, y + 0.11 * s, z + 1.02 * s + l * 0.7), (o, y + 0.07 * s, z + 1.02 * s + l)], [r, r, 0.6 * r], [0.1 * s, 0.1 * s, 0.05 * s], c, 6, 3, fold=50)

def torso(S, y, w, skin, neck, belt=GOLD):
    """From the hips at y up to the shoulders; w: the half width of the shoulders; returns the height of the shoulders."""
    h = 1.55 * w; K = [(0.0, 0.6, 0.44), (0.2, 0.555, 0.4), (0.42, 0.62, 0.42), (0.66, 0.79, 0.49), (0.85, 0.9, 0.48), (0.96, 0.86, 0.4), (1.03, 0.6, 0.33), (1.08, 0.33, 0.29)]; X = np.array(K); S.loft(np.column_stack([0 * X[:, 0], y + X[:, 0] * h, -0.02 * w * X[:, 0]]), X[:, 1] * w, (X[:, 2] * w, X[:, 2] * w * 0.92), skin, S.n(24, 14), 2.5, rings=13, fold=70)
    S.loft([(0, y + h, -0.02 * w), (0, y + 1.42 * h, 0.05 * w)], [0.33 * w, 0.3 * w], None, skin, S.n(14, 8), fold=60)
    if belt: S.loft([(0, y - 0.03 * h, 0), (0, y + 0.1 * h, 0)], [0.64 * w, 0.605 * w], [0.48 * w, 0.445 * w], belt, S.n(24, 14), 2.5, fold=30)
    return y + h

@model
def king(S):
    """Sits on a throne with the hands on the knees and wears the double crown; 1 high."""
    # the throne: a plinth, a seat with painted panels, a low back
    S.block((0, 0.022, 0.03), (0.2, 0.022, 0.285), SHADE, edge=0.004); S.block((0, 0.185, -0.1), (0.158, 0.141, 0.142), STONE); S.block((0, 0.44, -0.222), (0.158, 0.118, 0.02), STONE, edge=0.005)
    for y, h, c in ((0.052, 0.008, BLUE), (0.072, 0.008, GOLD), (0.3, 0.008, GOLD), (0.318, 0.01, BLUE)): S.block((0, y, -0.1), (0.161, h, 0.145), c)
    S.pair = True
    for i in range(6): S.block((0.158, 0.186, -0.213 + 0.0452 * i), (0.004, 0.088, 0.0165), (RED, TEAL, BLUE)[i % 3]); S.block((0.1595, 0.186, -0.213 + 0.0452 * i), (0.004, 0.05, 0.007), GOLD)
    # shins and feet, thighs under a pleated kilt
    X = np.array([(0.055, 0.03, 0.034), (0.09, 0.029, 0.034), (0.17, 0.04, 0.046), (0.24, 0.044, 0.05), (0.3, 0.042, 0.046), (0.345, 0.044, 0.046), (0.372, 0.03, 0.03)]); S.loft(np.column_stack([0 * X[:, 0] + 0.066, X[:, 0], 0.17 - 0.01 * (X[:, 0] - 0.05) / 0.3]), X[:, 1], (X[:, 2] * 0.92, X[:, 2]), STONE, S.n(16, 10), rings=11, fold=70); foot(S, 0.066, 0.044, 0.178, 0.083, STONE); S.pair = False
    n = 14 if S.q > 0.8 else 10; Z = np.linspace(-0.09, 0.172, n); S.loft(np.column_stack([0 * Z, 0.352 - 0.01 * (Z + 0.09) / 0.26, Z]), 0.118 - 0.016 * np.linspace(0, 1, n), 0.05, [WHITE, '#dccfae'] * n, S.n(20, 12), 4.5, fold=30)
    S.plate([(-0.02, 0.35, 0.222), (-0.034, 0.16, 0.226), (0.034, 0.16, 0.226), (0.02, 0.35, 0.222)], 0.012, GOLD); S.plate([(-0.02, 0.392, 0.05), (-0.02, 0.392, 0.21), (0.02, 0.392, 0.21), (0.02, 0.392, 0.05)], 0.02, GOLD)
    for i in range(5): S.plate([(-0.019 - 0.0021 * i, 0.327 - 0.03 * i, 0.2258), (-0.0203 - 0.0021 * i, 0.31 - 0.03 * i, 0.2262), (0.0203 + 0.0021 * i, 0.31 - 0.03 * i, 0.2262), (0.019 + 0.0021 * i, 0.327 - 0.03 * i, 0.2258)], 0.004, (BLUE, RED, TEAL)[i % 3])
    old = S.move; S.move = lambda P: P + [0, 0, -0.085]; top = torso(S, 0.395, 0.142, STONE, 0.04); collar(S, (0, top + 0.024, 0.0), 0.05, 0.125, 0.062, [GOLD, (BLUE, TEAL), GOLD, (RED, NIGHT), GOLD, (TEAL, BLUE)] if S.q > 0.8 else [GOLD, BLUE, GOLD, RED, TEAL]); S.move = old
    # arms: round shoulders, bands of gold, hands flat on the knees
    S.pair = True; A = [(0.108, 0.6, -0.085), (0.138, 0.592, -0.085), (0.153, 0.56, -0.084), (0.157, 0.515, -0.082), (0.155, 0.46, -0.076), (0.148, 0.428, -0.05), (0.122, 0.417, 0.03), (0.1, 0.412, 0.095)]; S.loft(A, [0.02, 0.034, 0.038, 0.035, 0.031, 0.031, 0.027, 0.02], None, STONE, S.n(14, 8), rings=14, side=(0, 0, 1), fold=70)
    S.loft([(0.157, 0.52, -0.0822), (0.1558, 0.49, -0.0795)], [0.0375, 0.0355], None, GOLD, S.n(14, 8), side=(0, 0, 1), fold=30); S.loft([(0.1125, 0.4147, 0.057), (0.1045, 0.4132, 0.082)], [0.0285, 0.0255], None, GOLD, S.n(14, 8), side=(0, 0, 1), fold=30); hand(S, (0.099, 0.41, 0.094), (-0.2, 0.98), 0.056, STONE); S.pair = False
    head(S, (0, 0.735, -0.062), 0.122, crown=True)

@model
def sphinx(S):
    """A resting lion with the head of a king, about 1 high and 2.2 long."""
    P = np.array([(-1.04, 0.24, 0.1, 0.12), (-0.98, 0.28, 0.2, 0.2), (-0.78, 0.33, 0.255, 0.25), (-0.45, 0.33, 0.235, 0.235), (-0.1, 0.345, 0.225, 0.24), (0.12, 0.37, 0.225, 0.27), (0.24, 0.37, 0.2, 0.25), (0.3, 0.35, 0.12, 0.16)]); S.loft(np.column_stack([0 * P[:, 0], P[:, 1], P[:, 0]]), P[:, 2], ([0.23] + [0.33] * 6 + [0.2], P[:, 3]), STONE, S.n(26, 14), 2.5, rings=16, fold=70)
    S.pair = True; X = np.array([(0.16, 0.24, -0.98, 0.1), (0.16, 0.25, -0.86, 0.24), (0.16, 0.26, -0.7, 0.28), (0.16, 0.23, -0.54, 0.23), (0.17, 0.18, -0.42, 0.12)]); S.loft(X[:, :3], [0.05, 0.13, 0.155, 0.13, 0.05], X[:, 3], STONE, S.n(18, 12), rings=11, fold=70)
    def paw(x, z0, z1, w, h): S.loft([(x, h, z0), (x, h, z0 + 0.05), (x, h * 0.95, z1 - 0.2), (x, h * 0.98, z1 - 0.12), (x, h * 0.95, z1)], [w * 0.6, w, w * 0.96, w * 1.12, w * 1.15], ([h] * 3 + [h * 1.0, h * 0.95], [h * 0.6, h * 0.98, h * 0.9, h * 1.02, h * 0.92]), STONE, S.n(12, 10), 3.6, fold=45); S.q > 0.5 and [S.loft([(x + (i - 1.5) * w * 0.56, h * 0.62, z1 - 0.06), (x + (i - 1.5) * w * 0.56, h * 0.62, z1 + 0.05), (x + (i - 1.5) * w * 0.56, h * 0.5, z1 + 0.1)], [w * 0.27, w * 0.27, w * 0.17], [h * 0.62, h * 0.62, h * 0.35], STONE, 8, 3, fold=50) for i in range(4)]
    paw(0.205, 0.05, 1.06, 0.088, 0.085); paw(0.3, -0.86, -0.3, 0.075, 0.07); S.loft([(0.17, 0.5, 0.13), (0.185, 0.4, 0.16), (0.2, 0.26, 0.2), (0.205, 0.12, 0.25), (0.205, 0.02, 0.27)], [0.03, 0.075, 0.09, 0.087, 0.086], [0.08, 0.15, 0.16, 0.13, 0.12], STONE, S.n(16, 10), rings=9, fold=70); S.pair = False
    S.loft([(0, 0.02, 0.3), (0, 0.2, 0.31), (0, 0.4, 0.29), (0, 0.54, 0.24), (0, 0.62, 0.22)], [0.13, 0.17, 0.215, 0.2, 0.15], [0.09, 0.13, 0.16, 0.16, 0.13], STONE, S.n(22, 12), 2.3, rings=9, fold=70)
    S.tube([(0.02, 0.2, -1.03), (0.18, 0.06, -1.12), (0.36, 0.045, -0.98), (0.42, 0.045, -0.7), (0.41, 0.045, -0.42)], [0.045, 0.042, 0.038, 0.036, 0.04], STONE, 10, rings=14, side=(0, 1, 0), fold=70); S.ball((0.41, 0.055, -0.36), (0.055, 0.055, 0.09), SHADE, 10, 7)
    S.loft([(0, 0.56, 0.18), (0, 0.72, 0.22)], [0.165, 0.13], None, STONE, S.n(16, 10), fold=60); collar(S, (0, 0.735, 0.225), 0.13, 0.27, 0.19, [GOLD, (BLUE, TEAL), GOLD, (RED, NIGHT), GOLD, (TEAL, BLUE), GOLD] if S.q > 0.8 else [GOLD, BLUE, GOLD, RED, TEAL] if S.q > 0.5 else [BLUE, GOLD, RED], 0.98); head(S, (0, 0.845, 0.285), 0.29)

@model
def falcon(S):
    """An upright falcon with folded wings of single feathers, a spotted breast and the sun on its head; 1.16 high."""
    fine = S.q > 0.8; S.block((0, 0.022, -0.02), (0.165, 0.022, 0.225), SHADE, edge=0.005); S.block((0, 0.05, -0.02), (0.15, 0.007, 0.21), GOLD); PALE = '#f1dfb8'
    K = np.array([(0.2, -0.075, 0.05, 0.05), (0.28, -0.05, 0.1, 0.09), (0.4, -0.02, 0.135, 0.125), (0.54, 0.004, 0.15, 0.145), (0.66, 0.012, 0.14, 0.135), (0.75, 0.012, 0.108, 0.108), (0.82, 0.016, 0.086, 0.092), (0.86, 0.02, 0.083, 0.092)]); S.loft(np.column_stack([0 * K[:, 0], K[:, 0], K[:, 1]]), K[:, 2], K[:, 3], lambda i, a, M: PALE if M[2] > K[0, 1] + 0.03 + 0.06 * (M[1] < 0.4) or M[1] > 0.76 else BLUE, S.n(24, 14), 2.1, rings=17, fold=70)
    # the head: flat on top, a dark cap, a hooked beak; the painted eye with its two marks
    H = np.array([(-0.075, 0.875, 0.03, 0.035), (-0.055, 0.88, 0.066, 0.058), (0.0, 0.887, 0.086, 0.07), (0.05, 0.887, 0.08, 0.066), (0.095, 0.88, 0.058, 0.05), (0.122, 0.873, 0.036, 0.034)]); S.loft(np.column_stack([0 * H[:, 0], H[:, 1], H[:, 0] + 0.02]), H[:, 2], (H[:, 3], H[:, 3] * 0.92), lambda i, a, M: '#27426f' if np.sin(a) < -0.25 else PALE, S.n(22, 14), 2.4, rings=11, fold=70)
    S.loft([(0, 0.876, 0.128), (0, 0.876, 0.15)], [0.036, 0.033], ([0.03, 0.028], [0.032, 0.03]), GOLD, S.n(12, 8), 2.3, fold=40); S.loft([(0, 0.876, 0.148), (0, 0.872, 0.178), (0, 0.852, 0.2), (0, 0.822, 0.204), (0, 0.8, 0.197)], [0.031, 0.027, 0.019, 0.01, 0.002], [0.029, 0.029, 0.022, 0.012, 0.002], INK, S.n(12, 8), rings=7, fold=60)
    S.tree()
    for k in (1, -1):
        def eye(O, c, l, f=1): S.paint([(k * a, b) for a, b in O][::k], c, (k, 0.0, 0.42), l, f)
        t = np.linspace(0, 1, 9); L = lambda x0, x1, y, hu, hd: [(x0 + (x1 - x0) * s, y + hu * np.sin(np.pi * s)) for s in t] + [(x0 + (x1 - x0) * s, y - hd * np.sin(np.pi * s)) for s in t[::-1][1:-1]]
        eye(L(-0.09, 0.012, 0.882, 0.034, 0.032), INK, 0.003); eye([(-0.066, 0.862), (-0.054, 0.815), (-0.044, 0.79), (-0.034, 0.816), (-0.028, 0.862)], NIGHT, 0.0025); eye([(-0.026, 0.866), (0.004, 0.846), (0.03, 0.836), (0.022, 0.856), (0.0, 0.874)], NIGHT, 0.0025); a = arc(0, 360, 13)[:-1]; eye([(-0.042 + 0.022 * np.cos(v), 0.883 + 0.023 * np.sin(v)) for v in a], '#f6c23c', 0.006, 0); eye([(-0.045 + 0.012 * np.cos(v), 0.883 + 0.013 * np.sin(v)) for v in a], INK, 0.009, 0)
    collar(S, (0, 0.812, 0.014), 0.088, 0.146, 0.1, [GOLD, (BLUE, TEAL), GOLD, (RED, NIGHT), GOLD] if fine else [GOLD, TEAL, RED, GOLD], 1.02)
    # spots on the breast in staggered rows
    S.tree()
    for i in range(8 if fine else 6):
        y = 0.665 - (0.047 if fine else 0.062) * i; n = 5 if i % 2 else 6
        for j in range(n): x = (j - (n - 1) / 2) * 0.033; w = 0.0085; S.paint([(x - w, y + 0.008), (x, y - 0.018), (x + w, y + 0.008), (x, y + 0.003)], '#9c5a34', lift=0.0025, fine=0)
    # wings: a surface that wraps the body from the shoulder down to the crossed tips, covered with rows of feathers
    def wing(u, v):
        def at(u, v): v = min(max(v, -0.1), 1.05); a = np.radians(np.interp(v, [0, 0.35, 0.7, 1.05], [2, -14, -38, -66]) + u * np.interp(v, [0, 0.3, 0.7, 1.05], [62, 58, 42, 20])); w = np.interp(v, [0, 0.15, 0.4, 0.7, 1.05], [0.13, 0.166, 0.172, 0.135, 0.075]); d = np.interp(v, [0, 0.15, 0.4, 0.7, 1.05], [0.125, 0.15, 0.158, 0.15, 0.13]); return np.array([w * np.cos(a), 0.775 - 0.6 * v, 0.012 - 0.075 * v ** 1.5 + d * np.sin(a)])
        p = at(u, v); a, b = at(u + 0.02, v) - at(u - 0.02, v), at(u, v + 0.02) - at(u, v - 0.02); n = np.cross(a, b); n /= np.linalg.norm(n); return p, n if n[0] > 0 or v > 0.8 and n[2] < 0 else -n
    S.pair = True; U = np.linspace(-1, 1, 9 if fine else 7); V = np.linspace(0, 1, 9 if fine else 7); G = np.array([wing(u, v)[0] for v in V for u in U]); q = len(U); S.add(G, [(i * q + j, i * q + j + 1, (i + 1) * q + j + 1, (i + 1) * q + j) for i in range(len(V) - 1) for j in range(q - 1)], NIGHT, 70)
    R = [(0.4, 1.0, 7, (BLUE, NIGHT), 0.004), (0.3, 0.62, 7, (TEAL, TEAL), 0.009), (0.19, 0.45, 6, (GOLD, GOLD), 0.014), (0.09, 0.31, 6, (RED, RED), 0.019), (-0.02, 0.19, 5, (BLUE, BLUE), 0.024)] if fine else [(0.4, 1.0, 5, (BLUE, NIGHT), 0.004), (0.25, 0.6, 5, (TEAL, TEAL), 0.01), (0.1, 0.4, 5, (GOLD, GOLD), 0.016), (-0.02, 0.23, 4, (BLUE, BLUE), 0.022)]
    for v0, v1, n, c, h in R:
        for j in range(n): u = (j - (n - 1) / 2) * 2 / n; S.scale(wing, u, v0, v1 - (0.1 * abs(u) if v1 > 0.9 else 0), 1.0 / n, c[j % 2], h, 0.004, rim=GOLD if c[0] != GOLD else SHADE, tip=0.16 if v1 > 0.9 else 0.32, under=0.0022, k=5 if fine else 3)
    # tail, trousers and feet
    S.pair = False
    for i in range(5): x = (i - 2) * 0.026; S.loft([(x * 0.6, 0.33, -0.13), (x, 0.2, -0.165), (x * 1.15, 0.075, -0.19)], [0.014, 0.0145, 0.015], [0.006, 0.006, 0.005], (BLUE, GOLD, RED, GOLD, BLUE)[i], 6, 4, fold=40)
    S.pair = True; S.loft([(0.055, 0.36, 0.02), (0.062, 0.27, 0.035), (0.064, 0.2, 0.038), (0.064, 0.155, 0.036)], [0.062, 0.058, 0.043, 0.027], [0.07, 0.062, 0.046, 0.028], PALE, S.n(14, 8), rings=7, fold=60); S.loft([(0.064, 0.17, 0.036), (0.064, 0.06, 0.036)], [0.0185, 0.0175], None, GOLD, 8, fold=50)
    for x, z in ((-0.036, 0.052), (0, 0.066), (0.036, 0.052)): S.loft([(0.064 + 0.35 * x, 0.076, 0.045), (0.064 + x, 0.074, 0.045 + z), (0.064 + 1.1 * x, 0.068, 0.062 + z)], [0.015, 0.0135, 0.011], [0.014, 0.013, 0.01], GOLD, 6, fold=50); S.loft([(0.064 + 1.1 * x, 0.07, 0.06 + z), (0.064 + 1.2 * x, 0.068, 0.076 + z), (0.064 + 1.25 * x, 0.057, 0.086 + z)], [0.0085, 0.006, 0.001], None, INK, 5, fold=60)
    S.pair = False; S.block((0, 0.96, 0.015), (0.045, 0.008, 0.035), GOLD); disc(S, (0, 1.056, 0.015), 0.092, 0.02, '#e0562c')

@model
def cat(S):
    """A sitting cat of dark stone with a broad collar, gold in the ears and the tail around its feet; 1 high."""
    k, g, e = '#2a3142', GOLD, '#ffd23a'; S.block((0, -0.035, 0.0), (0.2, 0.035, 0.32), GOLD, edge=0.006); S.block((0, -0.037, 0.0), (0.203, 0.012, 0.323), BLUE)
    B = np.array([(0.0, -0.1, 0.13, 0.17), (0.08, -0.1, 0.155, 0.2), (0.2, -0.085, 0.15, 0.185), (0.34, -0.04, 0.128, 0.15), (0.48, 0.015, 0.112, 0.122), (0.58, 0.045, 0.1, 0.1), (0.66, 0.06, 0.078, 0.08), (0.73, 0.068, 0.064, 0.068), (0.79, 0.075, 0.062, 0.066)]); S.loft(np.column_stack([0 * B[:, 0], B[:, 0], B[:, 1]]), B[:, 2], B[:, 3], k, S.n(24, 14), 2.15, rings=17, fold=70)
    S.pair = True; S.loft([(0.045, 0.52, 0.09), (0.05, 0.38, 0.13), (0.053, 0.2, 0.155), (0.054, 0.07, 0.165), (0.054, 0.02, 0.167)], [0.045, 0.05, 0.036, 0.033, 0.036], [0.055, 0.055, 0.04, 0.036, 0.04], k, S.n(14, 8), rings=10, fold=70); S.loft([(0.055, 0.03, 0.15), (0.056, 0.032, 0.2), (0.056, 0.026, 0.245)], [0.036, 0.042, 0.03], [0.03, 0.032, 0.022], k, S.n(12, 8), 2.6, rings=6, fold=60)
    S.loft([(0.09, 0.02, -0.1), (0.108, 0.1, -0.08), (0.11, 0.18, -0.055), (0.1, 0.27, -0.03)], [0.055, 0.062, 0.055, 0.02], [0.13, 0.155, 0.13, 0.05], k, S.n(18, 10), rings=9, fold=70); S.loft([(0.125, 0.028, -0.1), (0.13, 0.03, 0.03), (0.125, 0.03, 0.1), (0.12, 0.024, 0.14)], [0.03, 0.038, 0.042, 0.028], [0.028, 0.03, 0.03, 0.02], k, S.n(12, 8), 2.6, rings=8, fold=60); S.pair = False
    S.tube([(-0.06, 0.035, -0.29), (-0.15, 0.03, -0.24), (-0.186, 0.028, -0.1), (-0.182, 0.028, 0.06), (-0.14, 0.028, 0.2), (-0.1, 0.028, 0.25)], [0.028, 0.03, 0.028, 0.027, 0.025, 0.016], k, 10, rings=16, side=(0, 1, 0), fold=70)
    H = np.array([(-0.02, 0.838, 0.03, 0.03), (0.0, 0.838, 0.07, 0.066), (0.05, 0.84, 0.095, 0.084), (0.1, 0.838, 0.098, 0.083), (0.145, 0.825, 0.078, 0.068), (0.175, 0.808, 0.052, 0.046), (0.205, 0.8, 0.043, 0.035), (0.222, 0.798, 0.025, 0.02)]); S.loft(np.column_stack([0 * H[:, 0], H[:, 1], H[:, 0]]), H[:, 2], H[:, 3], k, S.n(22, 14), 2.2, rings=14, fold=70)
    S.pair = True; b = [(0.026, 0.9, 0.105), (0.093, 0.866, 0.1), (0.1, 0.868, 0.05), (0.036, 0.905, 0.045)]; t = (0.086, 1.0, 0.07); S.add(b + [t], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], k, 60); S.add([(0.04, 0.902, 0.1085), (0.083, 0.88, 0.1055), (0.083, 0.975, 0.0805)], [(0, 1, 2)], '#b8785a'); a = arc(0, 360, 11); S.tube([(0.103 + 0.0 * v, 0.873 + 0.022 * np.sin(v), 0.075 + 0.022 * np.cos(v)) for v in a], 0.0055, g, 5, fold=70); S.pair = False
    S.tree(); t = np.linspace(0, 1, 8)
    for q in (1, -1):
        def eye(O, c, l, f=1): S.paint([(q * a, b) for a, b in O][::q], c, (0.34 * q, 0.12, 1), l, f)
        L = lambda m, h, u: [(m - h + 2 * h * s, 0.852 + 0.018 * s + u * np.sin(np.pi * s)) for s in t] + [(m - h + 2 * h * s, 0.852 + 0.018 * s - 0.9 * u * np.sin(np.pi * s)) for s in t[::-1][1:-1]]
        eye(L(-0.002 + 0.0, 0.031, 0.0185), g, 0.002); eye(L(-0.002, 0.023, 0.0125), e, 0.004, 0); eye([(-0.007, 0.861), (-0.002, 0.846), (0.003, 0.861), (-0.002, 0.875)], INK, 0.006, 0)
    S.paint([(-0.013, 0.813), (0, 0.8), (0.013, 0.813)], '#c8785a', lift=0.003, fine=0); collar(S, (0, 0.7, 0.066), 0.074, 0.142, 0.135, [g, (BLUE, TEAL), g, (RED, '#e8d8b0'), g, (TEAL, BLUE), g] if S.q > 0.8 else [g, BLUE, g, RED, TEAL], 1.0); S.ball((0, 0.545, 0.2), (0.021, 0.021, 0.01), RED, 10, 7)

@model
def cobra(S):
    """A rearing cobra on its coils with a painted hood and the sun between two horns; 4.6 high."""
    k, b, d = '#d09a34', '#f4e2ae', '#9a6a1e'; fine = S.q > 0.8; a = np.linspace(0.2, 2 * np.pi * 1.86, 44 if fine else 28); t = np.linspace(0, 1, len(a)); r = 1.42 - 0.42 * t; Y = 0.36 + 0.62 * np.clip(t * 1.5 - 0.42, 0, 1); taper = np.clip(t * 5, 0.12, 1); S.loft(np.column_stack([r * np.sin(a + 2.2), Y, r * np.cos(a + 2.2) - 0.15]), 0.4 * taper, None, lambda i, v, M: d if i % 4 == 0 and np.sin(v) > -0.3 else k, S.n(12, 8), side=(0, 1, 0), fold=60)
    P = np.array([(0.75, -0.72, 0.4, 0.38), (1.15, -0.62, 0.42, 0.36), (1.55, -0.42, 0.72, 0.27), (2.0, -0.2, 1.08, 0.2), (2.45, -0.02, 1.14, 0.19), (2.85, 0.12, 0.92, 0.2), (3.2, 0.24, 0.52, 0.24), (3.45, 0.34, 0.34, 0.26)]); n = S.n(28, 16)
    def tone(i, v, M):
        s, x = np.sin(v), abs(np.cos(v))
        if s > 0 and x < 0.5: return b if i % 2 else '#b9772f'
        if s > 0 and 1.35 < M[1] < 3.15: return BLUE if i % 4 < 2 else (GOLD if x < 0.93 else TEAL)
        return BLUE if s < 0 and 1.5 < M[1] < 3.05 and i % 4 < 2 else k
    S.loft(np.column_stack([0 * P[:, 0], P[:, 0], P[:, 1]]), P[:, 2], (P[:, 3], P[:, 3] * 0.8), tone, n, 2.2, rings=22, fold=50)
    H = np.array([(0.05, 3.5, 0.2, 0.2), (0.3, 3.62, 0.36, 0.27), (0.6, 3.64, 0.42, 0.26), (0.9, 3.56, 0.36, 0.21), (1.15, 3.46, 0.24, 0.15), (1.27, 3.42, 0.12, 0.08)]); S.loft(np.column_stack([0 * H[:, 0], H[:, 1], H[:, 0]]), H[:, 2], (H[:, 3], H[:, 3]), lambda i, v, M: b if np.sin(v) > 0.45 else k, S.n(18, 12), 2.5, rings=11, fold=60)
    S.pair = True; S.ball((0.335, 3.7, 0.72), (0.07, 0.1, 0.13), INK, 10, 7); S.ball((0.355, 3.71, 0.74), (0.065, 0.066, 0.08), '#ff5a2a', 10, 7); S.loft([(0.02, 3.36, 1.2), (0.03, 3.3, 1.5), (0.12, 3.26, 1.72)], [0.03, 0.025, 0.008], [0.015, 0.012, 0.006], '#d02a3a', 5); X = [(0.12, 3.85, 0.45), (0.5, 3.98, 0.42), (0.66, 4.35, 0.42), (0.5, 4.75, 0.42)]; S.tube(X, [0.07, 0.085, 0.07, 0.015], b, 8, rings=10, side=(0, 0, 1), fold=70); S.pair = False
    disc(S, (0, 4.33, 0.42), 0.44, 0.1, '#e0562c')

@model
def jackal(S):
    """A guardian with the head of a jackal, one foot ahead, a spear in the left hand; 2.75 high with the ears, 3.2 with the spear."""
    k, w = '#23222c', WHITE
    for q, z in ((1, 0.17), (-1, -0.12)): S.loft([(0.17 * q, 1.12, 0.0), (0.175 * q, 0.9, 0.3 * z), (0.18 * q, 0.62, 0.75 * z), (0.18 * q, 0.53, 0.85 * z), (0.18 * q, 0.38, 0.92 * z - 0.02), (0.18 * q, 0.14, z - 0.02), (0.18 * q, 0.08, z - 0.02)], [0.1, 0.115, 0.1, 0.092, 0.095, 0.058, 0.06], None, k, S.n(16, 10), rings=13, fold=70); foot(S, 0.18 * q, 0.0, z, 0.2, k); S.loft([(0.18 * q, 0.17, z - 0.02), (0.18 * q, 0.125, z - 0.02)], [0.066, 0.067], None, GOLD, S.n(14, 8), fold=30)
    # kilt with a stiff front, belt, sash
    n = 22 if S.q > 0.8 else 14; S.loft([(0, 1.24, 0), (0, 1.0, 0.01), (0, 0.7, 0.03)], [0.235, 0.29, 0.335], ([0.18, 0.245, 0.31], [0.165, 0.2, 0.25]), lambda i, a, M: w if int(a / (2 * np.pi) * n) % 2 else '#dccfae', n, 2.4, rings=4, fold=30); S.loft([(0, 0.73, 0.028), (0, 0.69, 0.031)], [0.333, 0.341], ([0.308, 0.316], [0.248, 0.255]), GOLD, n, 2.4, fold=30)
    S.plate([(-0.045, 1.2, 0.2), (-0.075, 0.66, 0.345), (0.075, 0.66, 0.345), (0.045, 1.2, 0.2)], 0.02, GOLD); [S.plate([(-0.046 - 0.0055 * i, 1.13 - 0.094 * i, 0.2215 + 0.0252 * i), (-0.049 - 0.0055 * i, 1.08 - 0.094 * i, 0.235 + 0.0252 * i), (0.049 + 0.0055 * i, 1.08 - 0.094 * i, 0.235 + 0.0252 * i), (0.046 + 0.0055 * i, 1.13 - 0.094 * i, 0.2215 + 0.0252 * i)], 0.008, (BLUE, RED, TEAL)[i % 3]) for i in range(5)]
    top = torso(S, 1.2, 0.345, k, 0.1); collar(S, (0, top + 0.06, -0.01), 0.11, 0.31, 0.16, [GOLD, (BLUE, TEAL), GOLD, (RED, w), GOLD, (TEAL, BLUE), GOLD] if S.q > 0.8 else [GOLD, BLUE, GOLD, RED, TEAL])
    for q in (1, -1):
        A = [(0.27, top - 0.02, 0), (0.35, top - 0.05, 0), (0.39, top - 0.15, 0), (0.41, 1.42, 0.0), (0.42, 1.3, 0.03), (0.43, 1.2, 0.16), (0.43, 1.15, 0.31)] if q > 0 else [(0.27, top - 0.02, 0), (0.35, top - 0.05, 0), (0.385, top - 0.15, 0), (0.41, 1.42, -0.01), (0.42, 1.28, -0.01), (0.415, 1.1, 0.02), (0.41, 0.95, 0.05)]
        A = np.array(A) * [q, 1, 1]; S.loft(A, [0.05, 0.092, 0.1, 0.085, 0.078, 0.066, 0.05], None, k, S.n(14, 8), rings=14, side=(0, 0, 1), fold=70); S.loft([A[2] + [0.004 * q, -0.03, 0], A[2] + [0.009 * q, -0.09, 0]], [0.106, 0.102], None, GOLD, S.n(14, 8), side=(0, 0, 1), fold=30); u = A[6] - A[5]; u /= np.linalg.norm(u); S.loft([A[6] - 0.09 * u, A[6] - 0.01 * u], [0.066, 0.058], None, GOLD, S.n(14, 8), side=(1, 0, 0), fold=30)
        S.ball(A[6] + 0.05 * u, (0.062, 0.062, 0.066) if q > 0 else (0.045, 0.075, 0.062), k, 10, 7)
    # the head: a long muzzle, tall ears with gold inside, the striped cloth
    old = S.move; S.move = lambda P: P * 0.36 + np.array([0, 2.03, -0.01]); cloth(S, BLUE, GOLD, True, True, -0.7); S.loft([(0, 0.32, -0.02), (0, 0.42, -0.02)], [0.56, 0.56], ([0.47, 0.47], [0.52, 0.52]), GOLD, S.n(26, 14), 2.25, fold=30)
    H = np.array([(-0.1, 0.05, 0.36, 0.42), (0.2, 0.07, 0.4, 0.42), (0.42, 0.06, 0.36, 0.36), (0.6, 0.0, 0.25, 0.25), (0.8, -0.06, 0.185, 0.18), (1.05, -0.11, 0.15, 0.14), (1.24, -0.14, 0.12, 0.11), (1.31, -0.15, 0.06, 0.06)]); S.loft(np.column_stack([0 * H[:, 0], H[:, 1], H[:, 0]]), H[:, 2], H[:, 3], k, S.n(20, 12), 2.3, rings=14, fold=70); S.ball((0, -0.07, 1.27), (0.085, 0.065, 0.07), '#0c0c12', 10, 7); S.pair = True
    b = np.array([(0.12, 0.5, 0.16), (0.44, 0.38, 0.12), (0.46, 0.38, -0.12), (0.14, 0.5, -0.1)]); m = np.array([(0.15, 0.95, 0.12), (0.45, 0.88, 0.09), (0.43, 0.9, -0.06), (0.18, 0.97, -0.05)]); t = np.array([(0.34, 1.55, 0.0)]); S.add(np.concatenate([b, m, t]), [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)], k, 50); S.add([(0.18, 0.52, 0.166), (0.39, 0.44, 0.146), (0.4, 0.88, 0.116), (0.34, 1.38, 0.04), (0.2, 0.94, 0.138)], [(0, 1, 2, 4), (4, 2, 3)], GOLD, 40); S.pair = False
    S.tree(); t = np.linspace(0, 1, 8)
    for q in (1, -1):
        def eye(O, c, l, f=1): S.paint([(q * a, b) for a, b in O][::q], c, (q, 0.25, 0.75), l, f)
        L = lambda x0, x1, y0, y1, h: [(x0 + (x1 - x0) * s, y0 + (y1 - y0) * s + h * np.sin(np.pi * s)) for s in t] + [(x0 + (x1 - x0) * s, y0 + (y1 - y0) * s - 0.8 * h * np.sin(np.pi * s)) for s in t[::-1][1:-1]]
        eye(L(-0.26, 0.12, 0.1, 0.12, 0.1), GOLD, 0.012); eye(L(-0.16, 0.03, 0.105, 0.112, 0.055), '#fff4d8', 0.022, 0); eye([(-0.066 + 0.036 * np.cos(v), 0.112 + 0.044 * np.sin(v)) for v in arc(0, 360, 10)[:-1]], INK, 0.03, 0)
    S.move = old
    # the spear
    x, z = 0.43, 0.36; S.loft([(x, 0.0, z), (x, 2.72, z)], [0.032, 0.03], None, '#7a4a24', 8, fold=50); S.loft([(x, 2.6, z), (x, 2.66, z), (x, 2.72, z), (x, 2.76, z)], [0.034, 0.06, 0.06, 0.04], None, GOLD, 10, fold=30); S.loft([(x, 2.74, z), (x, 2.86, z), (x, 3.18, z)], [0.03, 0.085, 0.002], [0.02, 0.026, 0.002], '#e8d8a0', 4, turn=0, fold=20); [S.loft([(x, y, z), (x, y + 0.05, z)], 0.037, None, c, 8, fold=30) for y, c in ((2.4, BLUE), (2.48, RED), (0.9, GOLD), (1.4, GOLD))]

@model
def scarab(S):
    """A scarab of blue glaze with its forelegs raised to carry a sun of radius 0.72 at (0, 1.82, 1.5); 1 = about 1 m."""
    k, g = '#2465ae', GOLD; fine = S.q > 0.8
    def shell(z0, z1, w, h, c, base=0.42, n=S.n(18, 10), rows=8 if fine else 6, power=0.5):
        t = np.linspace(0, 1, rows); r = np.maximum(0.12, (1 - np.abs(2 * t - 1) ** 2.4) ** power); return np.column_stack([0 * t, base + 0 * t, z0 + (z1 - z0) * t]), r * w, (0.35 * h * r, h * r), c, n, 2.2
    P, A, B, c, n, e = shell(-1.5, 0.42, 0.98, 0.78, k); S.pair = True
    # wing cases with ribs of gold, a seam between them
    q = 11 if fine else 7; t = np.linspace(0, 1, 11 if fine else 8); Q, F, C = [], [], []
    for s in t:
        z = 0.42 - 1.95 * s; r = max(0.0, 1 - abs(2 * (s * 0.94 + 0.06) - 1) ** 2.6) ** 0.5
        for j in range(q): a = np.pi / 2 * (1 - j / (q - 1)) * 1.06 + -0.09; Q.append((0.018 + 1.0 * r * np.cos(a), 0.4 + 0.8 * r * np.sin(a), z))
    for i in range(len(t) - 1):
        for j in range(q - 1): F.append((i * q + j, i * q + j + 1, (i + 1) * q + j + 1, (i + 1) * q + j)); C.append(g if j in ((0, 3, 6, 9) if fine else (0, 3)) else k)
    S.add(Q, F, C, 60); S.pair = False; S.loft([(0, 0.36, 0.45), (0, 0.36, 0.2), (0, 0.36, -0.6), (0, 0.36, -1.45)], [0.8, 0.96, 0.96, 0.3], [0.2, 0.24, 0.24, 0.12], NIGHT, S.n(18, 10), fold=60)
    S.loft([(0, 0.44, 0.4), (0, 0.46, 0.47), (0, 0.48, 0.72), (0, 0.47, 0.95), (0, 0.45, 1.02)], [0.8, 0.93, 0.9, 0.66, 0.5], ([0.18, 0.2, 0.2, 0.16, 0.1], [0.42, 0.52, 0.48, 0.34, 0.24]), [g, TEAL, TEAL, g], S.n(22, 12), 2.2, fold=50); S.loft([(0, 0.45, 0.98), (0, 0.45, 1.15), (0, 0.43, 1.32), (0, 0.41, 1.42)], [0.42, 0.48, 0.42, 0.24], ([0.12, 0.13, 0.1, 0.05], [0.24, 0.24, 0.17, 0.07]), k, S.n(16, 10), 2.4, fold=50); [S.plate([(x - 0.075, 0.42, 1.4 - abs(x) * 0.35), (x, 0.42, 1.56 - abs(x) * 0.5), (x + 0.075, 0.42, 1.4 - abs(x) * 0.35)][::-1], 0.05, g) for x in (-0.3, -0.15, 0, 0.15, 0.3)]
    S.pair = True; S.ball((0.36, 0.56, 1.12), (0.08, 0.08, 0.1), INK, 8, 7); L = lambda K, r: S.loft(K, r, None, g, 8, fold=45, side=(0, 1, 0))
    L([(0.6, 0.45, 0.8), (1.02, 0.72, 1.08), (1.08, 0.95, 1.25)], [0.13, 0.15, 0.12]); L([(1.08, 0.9, 1.2), (0.95, 1.35, 1.5), (0.7, 1.62, 1.62)], [0.12, 0.1, 0.06]); L([(0.85, 0.4, 0.1), (1.32, 0.55, 0.2), (1.42, 0.5, 0.25)], [0.12, 0.13, 0.1]); L([(1.38, 0.55, 0.22), (1.6, 0.28, 0.42), (1.72, 0.02, 0.6)], [0.1, 0.08, 0.04]); L([(0.8, 0.4, -0.7), (1.26, 0.55, -0.95), (1.36, 0.5, -1.02)], [0.12, 0.13, 0.1]); L([(1.32, 0.55, -1.0), (1.48, 0.28, -1.3), (1.6, 0.02, -1.55)], [0.1, 0.08, 0.04]); S.pair = False

PALEST, STONES, DARK, BRASS = '#d6cabb', '#bfb2a4', '#857a72', '#d6a04c'
def ray(S, a, r0, r1, w, at, c, d=0.012, z=0.0):
    """A blade that stands out from the middle `at` at the angle a (0 = up), pointed."""
    q = lambda r, t: (at[0] + r * np.sin(a) + t * np.cos(a), at[1] + r * np.cos(a) - t * np.sin(a), at[2] + z); S.plate([q(r0, -w * 0.6), q(r0 + 0.62 * (r1 - r0), -w), q(r1, 0), q(r0 + 0.62 * (r1 - r0), w), q(r0, w * 0.6)][::-1], d, c)

@model
def warrior(S):
    """A champion in plate with a long pleated coat, a closed helmet with a fan of blades and the great sword set before the feet; 1 high."""
    s, d, g, p = STONES, DARK, BRASS, PALEST; fine = S.q > 0.8; S.block((0, 0.02, 0.0), (0.24, 0.02, 0.2), d, edge=0.005)
    # boots, the coat in pleats with a border, a tabard in front
    S.pair = True; S.loft([(0.075, 0.04, 0.05), (0.075, 0.06, 0.1), (0.075, 0.055, 0.2)], [0.04, 0.043, 0.034], [0.03, 0.036, 0.018], d, S.n(10, 8), 3, rings=5, fold=45); S.pair = False; n = 40 if fine else 24
    S.loft([(0, 0.52, 0), (0, 0.42, 0), (0, 0.25, 0), (0, 0.105, 0.0), (0, 0.072, 0.0)], [0.092, 0.114, 0.155, 0.19, 0.196], [0.074, 0.094, 0.13, 0.162, 0.168], [s, s, s, g], n, 2.1, fold=24, pleat=0.13)
    S.plate([(-0.036, 0.51, 0.082), (-0.054, 0.1, 0.182), (0.0, 0.066, 0.19), (0.054, 0.1, 0.182), (0.036, 0.51, 0.082)], 0.012, p, g); S.plate([(-0.025, 0.47, 0.0945), (-0.036, 0.4, 0.112), (0.036, 0.4, 0.112), (0.025, 0.47, 0.0945)], 0.004, g)
    # belt, hip plates, breastplate, gorget
    top = torso(S, 0.505, 0.15, s, 0.04, belt=None); S.loft([(0, 0.495, 0), (0, 0.53, 0)], [0.104, 0.1], [0.085, 0.082], g, S.n(24, 14), 2.4, fold=30); S.block((0, 0.512, 0.088), (0.026, 0.024, 0.008), p, edge=0.006)
    S.pair = True
    for j in range(3): S.loft([(0.075 + 0.01 * j, 0.5 - 0.045 * j, 0.0), (0.09 + 0.012 * j, 0.452 - 0.045 * j, 0.0)], [0.045, 0.052], [0.085 + 0.008 * j, 0.095 + 0.01 * j], d if j % 2 else p, S.n(14, 8), 2.6, fold=30)
    S.pair = False; w = 0.15; S.loft([(0, 0.6, 0.0), (0, 0.66, 0.002), (0, 0.72, 0.0), (0, 0.742, -0.002)], [0.102, 0.124, 0.136, 0.118], ([0.076, 0.088, 0.082, 0.062], [0.066, 0.076, 0.072, 0.056]), p, S.n(24, 14), 2.7, fold=60); S.loft([(0, 0.592, 0), (0, 0.606, 0)], [0.1045, 0.1065], [0.078, 0.079], g, S.n(24, 14), 2.7, fold=30)
    S.plate([(-0.007, 0.732, 0.079), (-0.007, 0.61, 0.084), (0.007, 0.61, 0.084), (0.007, 0.732, 0.079)], 0.01, g); disc(S, (0, 0.675, 0.09), 0.027, 0.008, '#ffb050', g); [ray(S, a, 0.03, 0.052 if i % 2 else 0.062, 0.006, (0, 0.675, 0.092), g, 0.006) for i, a in enumerate(arc(0, 360, 9)[:-1])]
    S.loft([(0, 0.735, 0), (0, 0.775, 0.004), (0, 0.79, 0.006)], [0.082, 0.056, 0.058], [0.062, 0.05, 0.052], g, S.n(18, 10), 2.2, fold=30)
    # shoulder plates in three layers with blades, arms that rest on the hilt
    S.pair = True
    for j in range(3):
        a = np.radians(24 + 26 * j); c = np.array([0.128 + 0.045 * np.sin(a) * 1.0, 0.718 + 0.05 * np.cos(a) - 0.006, 0.0]); o = np.array([np.sin(a), np.cos(a), 0]); t = np.array([np.cos(a), -np.sin(a), 0]); L = [c - t * 0.045, c - t * 0.01 + o * 0.012, c + t * 0.03 + o * 0.004, c + t * 0.04 - o * 0.004]; S.loft(L, np.array([0.02, 0.036, 0.036, 0.033]) * (1 - 0.13 * j), np.array([0.04, 0.07, 0.069, 0.065]) * (1 - 0.13 * j), [p if j % 2 == 0 else s, p if j % 2 == 0 else s, g], S.n(14, 10), 2.4, side=tuple(o), fold=45)
    for i in range(3): S.loft([(0.135 + 0.022 * i, 0.765 - 0.012 * i, -0.012), (0.158 + 0.04 * i, 0.86 - 0.03 * i, -0.03)], [0.012, 0.001], [0.022, 0.001], g, 4, turn=0, fold=20)
    A = [(0.165, 0.68, 0.0), (0.178, 0.6, 0.012), (0.176, 0.545, 0.03)]; S.loft(A, [0.034, 0.033, 0.029], None, d, S.n(12, 8), side=(0, 0, 1), fold=60); S.ball((0.177, 0.535, 0.034), (0.034, 0.034, 0.036), g, 10, 7); S.loft([(0.172, 0.535, 0.045), (0.12, 0.51, 0.115), (0.05, 0.495, 0.165)], [0.032, 0.034, 0.023], None, p, S.n(12, 8), side=(0, 1, 0), fold=60); S.loft([(0.075, 0.5025, 0.1475), (0.056, 0.4965, 0.1605)], [0.0305, 0.0275], None, g, S.n(12, 8), side=(0, 1, 0), fold=30); S.ball((0.027, 0.496 , 0.176), (0.034, 0.024, 0.026), d, 10, 7); S.pair = False
    # the sword
    S.loft([(0, 0.44, 0.185), (0, 0.12, 0.195), (0, 0.04, 0.198)], [0.026, 0.022, 0.002], [0.009, 0.008, 0.002], '#e2dace', 4, turn=0, fold=20); S.loft([(-0.1, 0.462, 0.184), (-0.05, 0.446, 0.184), (0, 0.442, 0.184), (0.05, 0.446, 0.184), (0.1, 0.462, 0.184)], [0.015, 0.011, 0.014, 0.011, 0.015], None, g, 8, side=(0, 1, 0), fold=40); S.loft([(0, 0.45, 0.184), (0, 0.53, 0.182)], [0.011, 0.011], None, d, 8, fold=50); S.ball((0, 0.545, 0.182), 0.02, g, 10, 7)
    # the helmet: a slit for the eyes, a ridge, cheek plates; blades in a fan
    S.loft([(0, 0.775, 0.004), (0, 0.8, 0.008), (0, 0.85, 0.01), (0, 0.895, 0.006), (0, 0.925, 0.0), (0, 0.942, -0.004)], [0.044, 0.053, 0.06, 0.057, 0.038, 0.01], ([0.05, 0.064, 0.068, 0.06, 0.038, 0.01], [0.044, 0.052, 0.06, 0.058, 0.04, 0.01]), p, S.n(22, 12), 2.3, rings=11, fold=60); S.tree(); S.paint([(-0.0065, 0.785), (0.0065, 0.785), (0.0065, 0.868), (-0.0065, 0.868)], INK, lift=0.002); [S.paint([(q * a, b) for a, b in O][::q], c, lift=h, fine=f) for q in (1, -1) for O, c, h, f in (([(0.004, 0.85), (0.046, 0.862), (0.046, 0.873), (0.004, 0.868)], INK, 0.0025, 1), ([(0.012, 0.857), (0.032, 0.862), (0.032, 0.868), (0.012, 0.8655)], '#ffb050', 0.004, 0))]
    S.loft([(0, 0.878, 0.0665), (0, 0.915, 0.052), (0, 0.944, 0.0), (0, 0.92, -0.05)], [0.006, 0.008, 0.008, 0.006], [0.008, 0.01, 0.012, 0.01], g, 6, rings=7, fold=50); S.loft([(0, 0.876, 0.007), (0, 0.888, 0.0065)], [0.0605, 0.0595], [0.0685, 0.066], g, S.n(22, 12), 2.3, fold=30)
    for i, a in enumerate(np.radians([-66, -44, -22, 0, 22, 44, 66])): ray(S, a, 0.04, 0.128 - 0.012 * abs(i - 3), 0.0115, (0, 0.888, 0.006), g if i % 2 else p, 0.007)
    # the cloak
    S.sheet(lambda u, v: (u * (0.14 + 0.1 * v), 0.768 - 0.723 * v, -0.092 - 0.115 * min(1, 1.6 * v) ** 0.8 + 0.055 * u * u * (1 + 1.1 * v) - 0.014 * v ** 0.6 * np.cos(u * np.pi * 5)), 30, 7, lambda u, v: g if v > 0.93 else '#8c5a4a', 0.008)

@model
def seer(S):
    """A veiled woman with a crown of rays who lifts a bowl for a fire; its middle is at (0, 0.985, 0.1); 1 high."""
    s, d, g, p = PALEST, DARK, BRASS, '#e6dccd'; fine = S.q > 0.8; S.block((0, 0.02, 0), (0.2, 0.02, 0.2), d, edge=0.005); n = 40 if fine else 24
    S.loft([(0, 0.565, 0), (0, 0.47, 0), (0, 0.28, 0.0), (0, 0.075, 0.0), (0, 0.045, 0)], [0.074, 0.094, 0.122, 0.17, 0.178], [0.058, 0.078, 0.11, 0.162, 0.17], [s, s, s, g], n, 2.0, fold=24, pleat=0.14); S.plate([(-0.02, 0.56, 0.062), (-0.036, 0.09, 0.168), (0.0, 0.06, 0.176), (0.036, 0.09, 0.168), (0.02, 0.56, 0.062)], 0.01, p, g); [S.paint([], g) if False else S.plate([(-0.014 - 0.004 * i, 0.47 - 0.1 * i, 0.0845 + 0.0225 * i), (-0.0 , 0.44 - 0.1 * i, 0.0915 + 0.0225 * i), (0.014 + 0.004 * i, 0.47 - 0.1 * i, 0.0845 + 0.0225 * i), (0.0, 0.5 - 0.1 * i, 0.0775 + 0.0225 * i)], 0.004, g) for i in range(4)]
    K = np.array([(0.55, 0.074, 0.056, 0.052), (0.61, 0.076, 0.06, 0.054), (0.66, 0.092, 0.082, 0.058), (0.7, 0.106, 0.07, 0.056), (0.73, 0.1, 0.052, 0.05), (0.752, 0.06, 0.042, 0.042), (0.772, 0.032, 0.032, 0.034)]); S.loft(np.column_stack([0 * K[:, 0], K[:, 0], 0 * K[:, 0]]), K[:, 1], (K[:, 2], K[:, 3]), s, S.n(22, 12), 2.3, rings=12, fold=70); S.loft([(0, 0.55, 0), (0, 0.572, 0)], [0.0775, 0.0765], [0.0615, 0.0605], g, S.n(22, 12), 2.2, fold=30); S.loft([(0, 0.75, 0.002), (0, 0.82, 0.01)], [0.031, 0.029], None, s, S.n(12, 8), fold=60); collar(S, (0, 0.772, 0.004), 0.036, 0.088, 0.045, [g, p, g], 0.86)
    # arms up to the bowl, long sleeves that hang from the elbows
    S.pair = True; S.loft([(0.09, 0.71, 0), (0.125, 0.725, 0.01), (0.165, 0.785, 0.035), (0.172, 0.82, 0.05)], [0.024, 0.035, 0.033, 0.03], None, s, S.n(12, 8), rings=6, side=(0, 0, 1), fold=70); S.loft([(0.172, 0.815, 0.048), (0.15, 0.88, 0.075), (0.112, 0.94, 0.098)], [0.028, 0.022, 0.015], None, p, S.n(12, 8), rings=5, side=(0, 0, 1), fold=70); S.loft([(0.132, 0.911, 0.087), (0.121, 0.928, 0.093)], [0.0215, 0.0195], None, g, S.n(12, 8), side=(0, 0, 1), fold=30); S.ball((0.103, 0.955, 0.1), (0.017, 0.026, 0.022), p, 8, 6)
    S.sheet(lambda u, v: (0.166 + 0.02 * v + 0.014 * v * np.cos(u * np.pi * 2.5), 0.82 - 0.03 * v * u - 0.33 * v * (1 - 0.25 * u * u), 0.02 + 0.058 * u * (0.4 + 0.75 * v)), 10, 5, lambda u, v: g if v > 0.9 else s, 0.02); S.pair = False
    S.loft([(0, 0.925, 0.1), (0, 0.935, 0.1), (0, 0.965, 0.1), (0, 0.992, 0.1), (0, 1.0, 0.1), (0, 0.985, 0.1)], [0.03, 0.062, 0.1, 0.112, 0.112, 0.098], [0.03, 0.058, 0.09, 0.1, 0.1, 0.086], [g, g, g, g, g], S.n(24, 14), fold=50, caps=(0,)); S.loft([(0, 0.98, 0.1), (0, 0.986, 0.1)], [0.1, 0.099], [0.088, 0.087], '#ff9a3c', S.n(24, 14), fold=30)
    # the head: closed eyes, plaits, veil, crown of rays
    old = S.move; S.move = lambda P: P * 0.105 + np.array([0, 0.862, 0.014]); face(S, s, eyes=False); S.loft([(0, -0.3, -0.1), (0, 0.1, -0.1), (0, 0.4, -0.06), (0, 0.62, -0.08), (0, 0.72, -0.1)], [0.42, 0.47, 0.48, 0.34, 0.1], ([0.02, 0.1, 0.42, 0.3, 0.1], [0.4, 0.46, 0.46, 0.34, 0.1]), '#7a5a48', S.n(24, 14), 2.2, rings=9, fold=60); S.tree(); t = np.linspace(0, 1, 9)
    for q in (1, -1):
        O = [(0.07 + 0.22 * x, 0.075 - 0.045 * np.sin(np.pi * x)) for x in t]; S.paint([(q * a, b) for a, b in (O + [(a, b + 0.03) for a, b in O[::-1]])][::q], '#5a463c', lift=0.008); x = np.linspace(0.06, 0.36, 8); h = 0.17 + 0.045 * np.sin(np.pi * np.linspace(0, 1, 8)); S.paint([(q * a, b) for a, b in list(zip(x, h - 0.014)) + list(zip(x[::-1], (h + 0.014)[::-1]))][::q], '#6a5146', lift=0.007)
    S.pair = True; b = np.linspace(0, 1, 9 if fine else 6); S.loft(np.column_stack([0.47 + 0.12 * np.sin(b * 2.2), 0.1 - 1.55 * b, 0.12 + 0.34 * np.sin(b * 1.7)]), [0.085 if i % 2 else 0.115 for i in range(len(b))], None, '#7a5a48', 8, fold=50); S.pair = False
    S.loft([(0, 0.3, -0.04), (0, 0.42, -0.04)], [0.5, 0.505], ([0.47, 0.475], [0.49, 0.495]), g, S.n(24, 14), 2.2, fold=30); S.loft([(0, 0.31, 0.44), (0, 0.41, 0.44)], [0.07, 0.07], [0.05, 0.05], '#ffb050', 8, fold=30)
    for i, a in enumerate(np.radians(np.linspace(-80, 80, 9))): ray(S, a, 0.4, 1.12 if i % 2 == 0 else 0.86, 0.07, (0, 0.28, -0.06), g, 0.05)
    S.move = old; S.sheet(lambda u, v: (u * (0.05 + 0.1 * v ** 0.7), 0.925 - 0.87 * v, -0.045 - 0.1 * v + 0.05 * u * u * (1 - 0.2 * v) - 0.012 * v ** 0.5 * np.cos(u * np.pi * 4)), 26, 7, lambda u, v: g if v > 0.94 else p, 0.008)

@model
def idol(S):
    """A stone guardian of the jungle, seated, with a bowl in its lap, a tall headdress and moss on its shoulders; 1 high."""
    k, l, g, r, m, t = '#8f9383', '#a7ab98', '#caa34c', '#a8523c', '#6d8a45', '#3f8f86'; fine = S.q > 0.8
    S.block((0, 0.045, 0.02), (0.34, 0.045, 0.28), '#7d8172', edge=0.012); S.block((0, 0.1, 0.02), (0.31, 0.014, 0.255), l)
    for i in range(9 if fine else 5): n = 8 if fine else 4; S.block(((i - n / 2) * 0.6 / n, 0.045, 0.299), (0.02, 0.024, 0.006), (g, t)[i % 2])
    # crossed legs, a heavy body, arms on the knees with bands
    S.pair = True; S.loft([(0.05, 0.19, 0.0), (0.2, 0.195, 0.06), (0.275, 0.18, 0.15), (0.2, 0.165, 0.235), (0.07, 0.155, 0.25)], [0.075, 0.082, 0.07, 0.056, 0.045], None, k, S.n(12, 8), 3, rings=9, side=(0, 1, 0), fold=50); S.block((0.045, 0.135, 0.26), (0.06, 0.028, 0.034), l, edge=0.012); S.pair = False
    S.loft([(0, 0.12, -0.05), (0, 0.24, -0.05), (0, 0.4, -0.05), (0, 0.5, -0.05), (0, 0.55, -0.045)], [0.17, 0.2, 0.19, 0.21, 0.15], [0.13, 0.15, 0.125, 0.11, 0.09], k, S.n(18, 12), 3.4, rings=9, fold=50); S.pair = True
    S.loft([(0.18, 0.5, -0.05), (0.25, 0.475, -0.04), (0.29, 0.38, 0.0), (0.285, 0.3, 0.07), (0.24, 0.265, 0.16), (0.215, 0.25, 0.2)], [0.05, 0.072, 0.062, 0.055, 0.046, 0.04], None, k, S.n(12, 8), 3, rings=11, side=(0, 0, 1), fold=50); S.loft([(0.278, 0.42, -0.018), (0.289, 0.38, 0.0)], [0.074, 0.07], None, g, S.n(12, 8), 3, side=(0, 0, 1), fold=30); S.block((0.21, 0.245, 0.21), (0.042, 0.022, 0.045), l, edge=0.01); S.loft([(0.2, 0.535, -0.05), (0.27, 0.5, -0.05), (0.31, 0.44, -0.04)], [0.03, 0.04, 0.02], [0.07, 0.085, 0.06], m, S.n(12, 8), 2.4, side=(0.4, 1, 0), rings=5, fold=60); S.pair = False
    for y, w, c in ((0.525, 0.15, g), (0.492, 0.165, t), (0.459, 0.15, g), (0.428, 0.115, r)): S.block((0, y, 0.07 - (0.525 - y) * 0.1), (w, 0.0145, 0.016), c)
    S.loft([(0, 0.2, 0.18), (0, 0.23, 0.18), (0, 0.28, 0.18), (0, 0.285, 0.18), (0, 0.262, 0.18)], [0.06, 0.1, 0.13, 0.13, 0.108], [0.05, 0.08, 0.1, 0.1, 0.08], g, S.n(18, 10), 3, fold=40, caps=(0,)); S.loft([(0, 0.255, 0.18), (0, 0.262, 0.18)], [0.112, 0.112], [0.084, 0.084], '#ff9a3c', S.n(18, 10), 3, fold=30)
    # the head: a broad square face, heavy brows, deep golden eyes, a mouth with teeth, great round ears
    S.block((0, 0.675, 0.0), (0.155, 0.125, 0.115), l, 0.94, 0.02); S.block((0, 0.742, 0.115), (0.145, 0.02, 0.022), k, edge=0.006); S.block((0, 0.695, 0.128), (0.03, 0.045, 0.024), k, 0.7, 0.006); S.pair = True; S.block((0.078, 0.704, 0.113), (0.044, 0.02, 0.008), INK); S.block((0.078, 0.704, 0.12), (0.022, 0.015, 0.006), '#ffc84a', edge=0.004); S.block((0.09, 0.655, 0.112), (0.045, 0.022, 0.016), k, edge=0.008); S.loft([(0.16, 0.68, 0.0), (0.2, 0.68, 0.0)], [0.062, 0.062], None, g, S.n(16, 10), side=(0, 1, 0), fold=30); S.loft([(0.19, 0.68, 0.0), (0.21, 0.68, 0.0)], [0.036, 0.036], None, t, S.n(16, 10), side=(0, 1, 0), fold=30); S.pair = False
    S.block((0, 0.6, 0.116), (0.092, 0.026, 0.016), r, edge=0.008); [S.block(((i - 2.5) * 0.028, 0.602, 0.131), (0.0115, 0.0135, 0.005), '#efe6cc', 0.8) for i in range(6)]
    # headdress: two bands, a fan of stone feathers with painted eyes
    S.block((0, 0.81, 0.0), (0.175, 0.022, 0.13), g, edge=0.004); S.block((0, 0.85, 0.0), (0.16, 0.02, 0.118), t, edge=0.004); disc(S, (0, 0.835, 0.135), 0.036, 0.012, r, g)
    for i, a in enumerate(np.radians(np.linspace(-84, 84, 11 if fine else 7))):
        e = 0.27 - 0.045 * abs(np.sin(a)) ** 2; ray(S, a, 0.06, e, 0.034, (0, 0.745, -0.03 - 0.011 * (i % 2)), (r, l, t, l)[i % 4], 0.026); q = 0.62 * e + 0.02; S.block((q * np.sin(a), 0.745 + q * np.cos(a), -0.028), (0.0125, 0.0125, 0.005), g, turn=(0, 0, -np.degrees(a) + 45))

@model
def beast(S):
    """A sitting winged lion with the horns of a ram and a mane of stone blades; 1 high."""
    s, d, g, p = STONES, DARK, BRASS, PALEST; fine = S.q > 0.8; S.block((0, 0.03, -0.02), (0.27, 0.03, 0.42), d, edge=0.006); S.block((0, 0.062, -0.02), (0.25, 0.005, 0.4), g)
    B = np.array([(0.06, -0.19, 0.15, 0.17), (0.14, -0.19, 0.18, 0.2), (0.25, -0.17, 0.175, 0.2), (0.38, -0.08, 0.155, 0.185), (0.5, 0.0, 0.15, 0.165), (0.6, 0.04, 0.13, 0.14), (0.7, 0.06, 0.09, 0.1)]); S.loft(np.column_stack([0 * B[:, 0], B[:, 0], B[:, 1]]), B[:, 2], B[:, 3], s, S.n(22, 12), 2.2, rings=13, fold=70)
    S.pair = True; S.loft([(0.09, 0.55, 0.08), (0.1, 0.42, 0.13), (0.105, 0.26, 0.175), (0.105, 0.1, 0.19)], [0.05, 0.068, 0.052, 0.046], [0.06, 0.08, 0.056, 0.048], s, S.n(14, 8), rings=8, fold=70); S.loft([(0.13, 0.08, -0.17), (0.145, 0.18, -0.14), (0.14, 0.28, -0.11), (0.12, 0.37, -0.08)], [0.06, 0.075, 0.066, 0.03], [0.15, 0.175, 0.15, 0.06], s, S.n(16, 10), rings=8, fold=70)
    for x, z, w in ((0.105, 0.2, 0.052), (0.17, 0.02, 0.05)):
        S.loft([(x, 0.095, z - 0.1), (x, 0.1, z), (x, 0.098, z + 0.05)], [w * 0.8, w, w * 1.05], [0.032, 0.038, 0.034], s, S.n(12, 8), 3, fold=45)
        if fine: [S.loft([(x + (i - 1) * w * 0.68, 0.09, z + 0.03), (x + (i - 1) * w * 0.68, 0.088, z + 0.08), (x + (i - 1) * w * 0.68, 0.08, z + 0.1)], [w * 0.33, w * 0.33, w * 0.2], [0.027, 0.026, 0.014], s, 8, 2.6, fold=50) for i in range(3)]
    # wings: long feathers under short ones
    for k, (n, l, h, c0, c1) in enumerate(((7, 1.0, 0.0, d, s), (6, 0.66, 0.014, s, p), (4, 0.4, 0.026, g, g))):
        for i in range(n if fine else max(3, n - 2)): m = (n if fine else max(3, n - 2)) - 1; t = i / m; a = np.array([0.12 + h, 0.55 - 0.1 * t, -0.03 - 0.03 * t]); q = np.array([0.135 + 0.03 * t, 0.4 - 0.55 * t, -0.27 - 0.12 * t]) * l; S.loft([a, a + 0.45 * q + [0.03, 0.02, 0], a + 0.85 * q + [0.02, 0.0, 0], a + q], [0.018, 0.034, 0.03, 0.002], [0.008, 0.008, 0.006, 0.001], (c0, c1)[i % 2], 6, 2, side=tuple(np.cross(q, [1, 0, 0])), fold=40)
    S.pair = False; S.tube([(0.03, 0.12, -0.38), (0.16, 0.1, -0.42), (0.25, 0.095, -0.3), (0.255, 0.095, -0.12)], [0.028, 0.026, 0.024, 0.022], s, 8, rings=9, side=(0, 1, 0), fold=70); S.ball((0.255, 0.1, -0.07), (0.036, 0.034, 0.06), g, 8, 6)
    # the mane, two rows of blades, then the head
    for z, n, r0, r1, w in ((-0.02, 15, 0.08, 0.255, 0.038), (0.045, 13, 0.07, 0.2, 0.034)): [ray(S, a, r0, r1 * (1.06 if i % 2 else 0.94), w, (0, 0.725, z - 0.012 * (i % 2)), (s, d, p)[i % 3], 0.02) for i, a in enumerate(np.linspace(0, 2 * np.pi, (n if fine else n - 4) + 1)[:-1])]
    H = np.array([(-0.03, 0.72, 0.09, 0.09), (0.05, 0.735, 0.13, 0.118), (0.12, 0.74, 0.13, 0.108), (0.17, 0.727, 0.102, 0.086), (0.205, 0.703, 0.074, 0.062), (0.28, 0.69, 0.064, 0.05), (0.31, 0.687, 0.05, 0.038)]); S.loft(np.column_stack([0 * H[:, 0], H[:, 1], H[:, 0]]), H[:, 2], H[:, 3], s, S.n(20, 12), 2.4, rings=12, fold=70); S.loft([(0, 0.64, 0.14), (0, 0.632, 0.22), (0, 0.635, 0.285)], [0.07, 0.054, 0.035], [0.03, 0.024, 0.016], s, S.n(12, 8), 2.6, rings=5, fold=60); S.block((0, 0.712, 0.312), (0.026, 0.015, 0.013), d, 1.25, 0.004); S.pair = True
    S.loft([(0.012, 0.775, 0.208), (0.055, 0.812, 0.178), (0.115, 0.818, 0.11)], [0.016, 0.021, 0.012], None, p, 8, rings=6, side=(0, 1, 0), fold=60); [S.loft([(0.016 + 0.018 * i, 0.664, 0.295 - 0.012 * i), (0.016 + 0.018 * i, 0.64 - 0.004 * (i == 0), 0.297 - 0.012 * i)], [0.0065, 0.001], None, '#f3ead4', 5, fold=30) for i in range(2)]
    t = np.linspace(0.1, 4.9, 24 if fine else 14); S.loft(np.column_stack([0.085 + 0.115 * np.sin(t) * (1 - 0.09 * t) + 0.02 * t, 0.77 + 0.098 * (1 - np.cos(t)) * (1 - 0.05 * t), 0.09 + 0.012 * t]), (0.045 - 0.0075 * t) * np.where(np.arange(len(t)) % 2, 1.0, 0.86), None, [g, '#b8842f'] * 14, S.n(10, 8), side=(0, 0, 1), fold=30); S.pair = False; S.tree(); u = np.linspace(0, 1, 7)
    for q in (1, -1): [S.paint([(q * a, b) for a, b in [(x0 + (x1 - x0) * v, y + 0.012 * v + h * np.sin(np.pi * v)) for v in u] + [(x0 + (x1 - x0) * v, y + 0.012 * v - h * np.sin(np.pi * v)) for v in u[::-1][1:-1]]][::q], c, (0.55 * q, 0.15, 1), e, 1) for x0, x1, y, h, c, e in ((-0.068, 0.0, 0.752, 0.021, INK, 0.003), (-0.058, -0.012, 0.754, 0.013, '#ffb050', 0.006))]

@model
def colossus(S):
    """A colossal stone face for the walls of caves and temples, crowned with blades, a beard of locks; water or light comes out of the
    open mouth at (0, 0.21, 0.2). Its middle is at (0, 0.5), the back is meant to stand in the rock."""
    s, t, l = '#9b9b95', '#7d807b', '#aeaea6'; fine = S.q > 0.8
    for i, a in enumerate(np.radians(np.linspace(-98, 98, 13 if fine else 9))): ray(S, a, 0.3, 0.6 if i % 2 == 0 else 0.52, 0.062, (0, 0.55, -0.1 - 0.03 * (i % 2)), (l, t)[i % 2], 0.09)
    K = np.array([(0.02, 0.17, 0.13), (0.1, 0.27, 0.19), (0.22, 0.335, 0.2), (0.36, 0.37, 0.2), (0.5, 0.385, 0.2), (0.64, 0.385, 0.215), (0.78, 0.365, 0.21), (0.9, 0.3, 0.15), (0.96, 0.2, 0.08)]); S.loft(np.column_stack([0 * K[:, 0], K[:, 0], 0 * K[:, 0]]), K[:, 1], (K[:, 2], 0.3 + 0 * K[:, 0]), s, S.n(30, 16), 2.6, rings=15, fold=70)
    # a band on the forehead with a stone in the middle
    S.loft([(0, 0.8, 0), (0, 0.815, 0), (0, 0.87, 0), (0, 0.885, 0)], [0.365, 0.38, 0.36, 0.33], ([0.213, 0.228, 0.205, 0.175], [0.3] * 4), t, S.n(30, 16), 2.6, fold=30); S.loft([(0, 0.838, 0.19), (0, 0.838, 0.255)], [0.052, 0.034], [0.052, 0.034], l, 8, side=(1, 0, 0), fold=25)
    # brows, nose, cheeks, eyes half closed
    S.pair = True; S.loft([(0.03, 0.665, 0.25), (0.12, 0.705, 0.25), (0.23, 0.7, 0.215), (0.335, 0.64, 0.12)], [0.028, 0.038, 0.034, 0.02], [0.04, 0.045, 0.045, 0.03], l, S.n(10, 8), rings=8, side=(0, 1, 0), fold=60); S.loft([(0.09, 0.44, 0.19), (0.18, 0.45, 0.185), (0.28, 0.47, 0.13)], [0.03, 0.06, 0.03], [0.012, 0.026, 0.012], s, S.n(12, 8), rings=7, side=(0, 1, 0), fold=70)
    S.add([(0, 0.68, 0.27), (0.045, 0.66, 0.225), (0.05, 0.52, 0.2), (0.095, 0.41, 0.2), (0.075, 0.375, 0.2), (0, 0.37, 0.2), (0, 0.55, 0.32), (0, 0.42, 0.385), (0.05, 0.405, 0.335), (0, 0.375, 0.33)], [(6, 2, 1, 0), (7, 8, 3, 2, 6), (8, 4, 3), (9, 5, 4, 8), (9, 8, 7)], l, 32); S.pair = False; S.tree(); u = np.linspace(0, 1, 9)
    for q in (1, -1):
        L = lambda x0, x1, y, a, b: [(x0 + (x1 - x0) * v, y + a * np.sin(np.pi * v)) for v in u] + [(x0 + (x1 - x0) * v, y - b * np.sin(np.pi * v)) for v in u[::-1][1:-1]]
        S.paint([(q * a, b) for a, b in L(0.075, 0.29, 0.59, 0.052, 0.05)][::q], '#3a3d3b', lift=0.004); S.paint([(q * a, b) for a, b in L(0.092, 0.273, 0.583, 0.012, 0.034)][::q], l, lift=0.009)
    # the open mouth: dark, with lips around it; moustache and beard in locks
    S.paint([(0.15 * np.cos(v), 0.215 + 0.088 * np.sin(v)) for v in arc(0, 360, 17)[:-1]], '#141615', lift=0.004); v = np.linspace(0, 2 * np.pi, 21); S.loft(np.column_stack([0.158 * np.cos(v), 0.215 + 0.1 * np.sin(v), 0.205 - 0.055 * np.cos(v) ** 2 - 0.02 * (np.sin(v) < -0.5)]), 0.026, 0.03, t, S.n(8, 6), side=(0, 0, 1), fold=60, caps=False); S.pair = True
    S.loft([(0.015, 0.345, 0.235), (0.1, 0.345, 0.225), (0.2, 0.28, 0.17), (0.25, 0.17, 0.12), (0.245, 0.09, 0.12)], [0.026, 0.036, 0.034, 0.026, 0.006], [0.03, 0.036, 0.034, 0.026, 0.006], l, S.n(10, 8), rings=9, side=(0, 0, 1), fold=60)
    for i in range(7): x = 0.026 + 0.053 * i; y = 0.115 + 0.012 * i + 0.0075 * i * i; z = 0.2 * (1 - (x / 0.375) ** 2.6) ** 0.4 - 0.03 * (i < 3); S.loft([(x, y + 0.02, z - 0.02), (x * 1.04, y - 0.07, z + 0.01), (x * 1.0, y - 0.17 + 0.012 * i, z - 0.005), (x * 0.9, y - 0.28 + 0.026 * i, z - 0.05)], [0.031, 0.037, 0.03, 0.004], [0.036, 0.042, 0.034, 0.004], (l, t)[i % 2], S.n(8, 6), rings=7, fold=60)
    S.pair = False

IRON, HIDE, SKIN2, LOCKS = '#4c4450', '#6a4a30', '#9a8a78', '#d2c2a6'
@model
def smith(S):
    """A broad smith of stone with a horned helmet behind his anvil; the right arm with the hammer is another model (smitharm), its shoulder is at (0.27, 0.62, -0.02); 1.05 high."""
    k, g, b, m = SKIN2, '#d9a441', HIDE, '#a8742c'; fine = S.q > 0.8; S.block((0, 0.035, 0.04), (0.34, 0.035, 0.31), '#5d544e', edge=0.008)
    K = np.array([(0.28, 0.17, 0.12, 0.13), (0.37, 0.205, 0.155, 0.14), (0.46, 0.215, 0.165, 0.145), (0.55, 0.235, 0.15, 0.15), (0.62, 0.24, 0.125, 0.14), (0.67, 0.19, 0.1, 0.11), (0.71, 0.1, 0.07, 0.07)]); S.loft(np.column_stack([0 * K[:, 0], K[:, 0], 0 * K[:, 0] - 0.04]), K[:, 1], (K[:, 2], K[:, 3]), k, S.n(22, 12), 2.3, rings=11, fold=70)
    front = lambda x, y, e=0.0: -0.04 + (np.interp(y, K[:, 0], K[:, 2]) + e) * max(0.05, 1 - abs(x / (np.interp(y, K[:, 0], K[:, 1]) + e)) ** 2.3) ** (1 / 2.3)
    S.sheet(lambda u, v: (u * (0.115 + 0.05 * min(1, v * 2)), 0.62 - 0.47 * v, max(front(u * (0.115 + 0.05 * min(1, v * 2)), max(0.37, 0.62 - 0.47 * v), 0.014), 0) + 0.012 * v * np.cos(u * 7) * (v > 0.6)), 10, 8, lambda u, v: m if v < 0.09 or v > 0.93 or abs(u) > 0.85 else b, 0.01, rim=m)
    S.loft([(0, 0.385, -0.04), (0, 0.435, -0.04)], [0.231, 0.233], ([0.185, 0.185], [0.158, 0.16]), g, S.n(22, 12), 2.3, fold=30); S.block((0, 0.41, 0.155), (0.045, 0.036, 0.016), m, 0.8)
    S.pair = True; S.loft([(0.1, 0.34, -0.04), (0.125, 0.22, -0.01), (0.13, 0.12, 0.0)], [0.1, 0.092, 0.07], None, '#7a6c5e', S.n(12, 8), rings=5, fold=70); S.loft([(0.135, 0.115, -0.08), (0.135, 0.12, 0.03), (0.135, 0.105, 0.12), (0.135, 0.095, 0.155)], [0.06, 0.07, 0.072, 0.05], [0.045, 0.05, 0.034, 0.02], b, S.n(12, 8), 3, fold=50); S.loft([(0.13, 0.155, 0), (0.13, 0.185, 0)], [0.086, 0.09], None, g, S.n(12, 8), fold=30)
    # layered pauldrons
    for i, c in enumerate((g, m, g)[:3 if fine else 2]): S.loft([(0.2 + 0.03 * i, 0.72 - 0.034 * i, -0.04), (0.27 + 0.022 * i, 0.7 - 0.036 * i, -0.04), (0.31 + 0.016 * i, 0.635 - 0.036 * i, -0.04)], [0.085, 0.1, 0.095], [0.026, 0.026, 0.012], c, S.n(12, 8), 2.6, side=(0, 0, 1), fold=50)
    S.pair = False
    # the left arm holds the tongs on the anvil; only the stub of the right one
    S.loft([(-0.24, 0.62, -0.03), (-0.31, 0.51, 0.01), (-0.315, 0.43, 0.06), (-0.24, 0.375, 0.16), (-0.17, 0.355, 0.215)], [0.068, 0.08, 0.066, 0.068, 0.044], None, k, S.n(14, 8), rings=9, side=(0, 1, 0), fold=70); S.loft([(-0.283, 0.402, 0.105), (-0.2, 0.363, 0.192)], [0.085, 0.071], None, b, S.n(14, 8), side=(0, 1, 0), fold=30); S.loft([(-0.29, 0.405, 0.098), (-0.274, 0.398, 0.115)], [0.09, 0.089], None, g, S.n(14, 8), side=(0, 1, 0), fold=30); S.loft([(-0.19, 0.36, 0.215), (-0.15, 0.352, 0.245), (-0.115, 0.342, 0.26)], [0.046, 0.054, 0.036], [0.046, 0.05, 0.03], k, S.n(12, 8), 2.8, side=(0, 1, 0), fold=60)
    S.loft([(0.2, 0.62, -0.03), (0.285, 0.62, -0.02)], [0.07, 0.078], None, k, S.n(14, 8), side=(0, 0, 1), fold=70); [S.tube([(-0.24, 0.35 + 0.02 * q, 0.285), (-0.11, 0.335 - 0.012 * q, 0.262), (-0.06, 0.318 + 0.007 * q, 0.25)], 0.008, IRON, 6) for q in (-1, 1)]
    # the anvil with a glowing bar
    S.block((-0.04, 0.095, 0.25), (0.12, 0.03, 0.09), IRON, 0.82, 0.006); S.block((-0.04, 0.165, 0.25), (0.062, 0.045, 0.05), IRON); S.block((-0.04, 0.248, 0.25), (0.15, 0.042, 0.078), '#5e5664', edge=0.008); S.loft([(-0.185, 0.255, 0.25), (-0.25, 0.262, 0.25), (-0.31, 0.274, 0.25)], [0.034, 0.026, 0.004], [0.06, 0.038, 0.004], '#5e5664', S.n(10, 8), side=(0, 1, 0), fold=50); S.block((0.0, 0.302, 0.25), (0.1, 0.013, 0.024), '#ff8a3a')
    # head, helmet with horns, brows over glowing eyes
    H = np.array([(0.66, 0.08, 0.09), (0.71, 0.105, 0.105), (0.77, 0.113, 0.112), (0.83, 0.112, 0.11), (0.86, 0.1, 0.1)]); S.loft(np.column_stack([0 * H[:, 0], H[:, 0], 0 * H[:, 0]]), H[:, 1], H[:, 2], k, S.n(18, 12), 2.3, rings=7, fold=70)
    S.loft([(0, 0.83, 0), (0, 0.842, 0), (0, 0.868, 0), (0, 0.88, 0), (0, 0.92, 0), (0, 0.955, 0), (0, 0.972, 0)], [0.127, 0.134, 0.134, 0.119, 0.103, 0.064, 0.012], None, [m, m, m, g, g, g], S.n(20, 12), 2.2, fold=30); S.plate([(-0.016, 0.845, 0.137), (-0.013, 0.775, 0.142), (0, 0.755, 0.144), (0.013, 0.775, 0.142), (0.016, 0.845, 0.137)], 0.03, m); S.loft([(0, 0.88, 0.12), (0, 0.93, 0.1), (0, 0.98, 0.03), (0, 0.97, -0.05), (0, 0.88, -0.12)], 0.013, 0.02, m, 6, 3, fold=40)
    S.pair = True; t = np.linspace(0, 1, 9 if fine else 6); S.loft(np.column_stack([0.105 + 0.11 * np.sin(1.75 * t), 0.885 + 0.17 * t ** 1.5, 0.02 * t]), 0.04 * (1 - t) ** 0.7 + 0.002, None, ['#efe2c4', '#d9c8a2'] * 5, S.n(10, 8), side=(0, 0, 1), fold=35); S.loft([(0.108, 0.88, 0), (0.135, 0.888, 0.002)], [0.047, 0.044], None, m, S.n(10, 8), side=(0, 0, 1), fold=30)
    S.ball((0.047, 0.788, 0.101), (0.02, 0.013, 0.012), '#7affea', 8, 6); S.loft([(0.012, 0.803, 0.118), (0.055, 0.822, 0.112), (0.1, 0.805, 0.07)], [0.012, 0.019, 0.01], None, LOCKS, 8, rings=5, side=(0, 1, 0), fold=60)
    S.loft([(0.006, 0.735, 0.128), (0.05, 0.735, 0.118), (0.09, 0.69, 0.1), (0.095, 0.635, 0.1)], [0.017, 0.024, 0.02, 0.004], None, LOCKS, 8, rings=6, side=(0, 0, 1), fold=60); S.loft([(0.105, 0.8, 0.02), (0.102, 0.72, 0.04), (0.09, 0.62, 0.07)], [0.025, 0.03, 0.02], [0.035, 0.05, 0.035], LOCKS, 8, rings=5, side=(1, 0, 0), fold=60)
    b2 = np.linspace(0, 1, 9 if fine else 6); S.loft(np.column_stack([0.05 + 0.02 * np.sin(b2 * 3), 0.66 - 0.21 * b2, 0.12 + 0.05 * np.sin(b2 * 2)]), [0.036 if i % 2 else 0.027 for i in range(len(b2))], None, LOCKS, 8, side=(1, 0, 0), fold=50); S.loft([(0.055, 0.46, 0.163), (0.055, 0.435, 0.16)], [0.03, 0.03], None, g, 8, fold=30); S.loft([(0.055, 0.44, 0.16), (0.056, 0.395, 0.155)], [0.026, 0.004], None, LOCKS, 8, fold=40); S.pair = False
    S.ball((0, 0.758, 0.128), (0.027, 0.028, 0.028), '#a8937e', 10, 7); S.loft([(0, 0.71, 0.09), (0, 0.64, 0.115), (0, 0.55, 0.13), (0, 0.5, 0.125)], [0.075, 0.07, 0.04, 0.006], [0.04, 0.042, 0.03, 0.006], LOCKS, S.n(12, 8), rings=6, fold=60)

@model
def smitharm(S):
    """The right arm of the smith with his hammer; the shoulder is at the origin, the hammer points up."""
    k, g, b, m = SKIN2, '#d9a441', HIDE, '#a8742c'; S.loft([(0, 0, 0), (0.07, 0.055, 0.02), (0.115, 0.14, 0.055), (0.105, 0.23, 0.085), (0.083, 0.3, 0.1)], [0.076, 0.086, 0.068, 0.07, 0.045], None, k, S.n(14, 8), rings=9, side=(0, 0, 1), fold=70); S.loft([(0.114, 0.175, 0.066), (0.094, 0.27, 0.094)], [0.077, 0.063], None, b, S.n(14, 8), side=(0, 0, 1), fold=30); S.loft([(0.115, 0.165, 0.063), (0.111, 0.187, 0.07)], [0.082, 0.081], None, g, S.n(14, 8), side=(0, 0, 1), fold=30)
    S.loft([(0.08, 0.215, 0.01), (0.08, 0.435, 0.283)], 0.02, None, '#7a5230', 8, side=(1, 0, 0), fold=50); S.ball((0.08, 0.318, 0.11), (0.056, 0.054, 0.052), k, 10, 7); S.block((0.08, 0.413, 0.256), (0.095, 0.058, 0.056), g, turn=(-39, 0, 0), edge=0.012); S.pair = False
    for q in (-1, 1): S.loft([(0.08 + 0.09 * q, 0.413, 0.256), (0.08 + 0.115 * q, 0.413, 0.256)], [0.066, 0.062], None, m, 8, 5, side=(0, 0.63, 0.777), fold=30)

@model
def griffin(S):
    """A sitting griffin: eagle in front, lion behind, the wings raised; 1.05 high."""
    k, g, d, p = '#a3948a', '#d8a23a', '#6a5b56', '#cabdb0'; fine = S.q > 0.8; S.block((0, 0.04, 0.02), (0.22, 0.04, 0.36), d, edge=0.007); S.block((0, 0.083, 0.02), (0.2, 0.004, 0.34), g)
    B = np.array([(0.09, -0.2, 0.125, 0.15), (0.17, -0.2, 0.155, 0.18), (0.28, -0.15, 0.15, 0.185), (0.4, -0.05, 0.135, 0.17), (0.52, 0.03, 0.12, 0.145), (0.62, 0.075, 0.09, 0.105), (0.71, 0.1, 0.072, 0.08)]); S.loft(np.column_stack([0 * B[:, 0], B[:, 0], B[:, 1]]), B[:, 2], B[:, 3], k, S.n(20, 12), 2.2, rings=12, fold=70)
    # three rows of pointed feathers around the neck
    for i, c in enumerate((g, k, p)): y = 0.52 + 0.062 * i; z = 0.028 + 0.034 * i; S.loft([(0, y - 0.075, z - 0.012), (0, y + 0.075, z + 0.025)], [0.158 - 0.022 * i, 0.108 - 0.016 * i], [0.183 - 0.026 * i, 0.125 - 0.018 * i], c, 28 if fine else 16, fold=20, caps=False, pleat=0); S.loft([(0, y - 0.075, z - 0.012), (0, y - 0.118, z - 0.02)], [0.158 - 0.022 * i, 0.15 - 0.022 * i], [0.183 - 0.026 * i, 0.172 - 0.026 * i], c, 28 if fine else 16, fold=20, pleat=0.18, caps=False)
    S.loft([(0, 0.73, 0.03), (0, 0.755, 0.075), (0, 0.76, 0.14), (0, 0.748, 0.2), (0, 0.735, 0.235)], [0.05, 0.083, 0.092, 0.07, 0.045], [0.05, 0.08, 0.085, 0.068, 0.046], p, S.n(16, 10), rings=8, fold=70)
    S.loft([(0, 0.742, 0.22), (0, 0.75, 0.262), (0, 0.735, 0.31), (0, 0.69, 0.338), (0, 0.645, 0.335)], [0.05, 0.044, 0.032, 0.017, 0.002], [0.05, 0.043, 0.032, 0.018, 0.002], g, S.n(12, 8), rings=8, fold=60); S.loft([(0, 0.705, 0.21), (0, 0.7, 0.26), (0, 0.698, 0.295)], [0.04, 0.03, 0.006], [0.016, 0.014, 0.005], '#a8742c', S.n(10, 8), fold=50)
    S.pair = True; S.ball((0.066, 0.768, 0.2), (0.012, 0.018, 0.02), '#ff9a2a', 8, 6); S.ball((0.074, 0.768, 0.206), (0.007, 0.009, 0.01), INK, 6, 5); S.loft([(0.03, 0.775, 0.25), (0.07, 0.8, 0.205), (0.095, 0.798, 0.13)], [0.012, 0.018, 0.008], None, k, 8, rings=5, side=(0, 1, 0), fold=60); S.loft([(0.055, 0.81, 0.12), (0.085, 0.885, 0.075), (0.095, 0.955, 0.02)], [0.03, 0.026, 0.002], [0.016, 0.014, 0.002], k, 8, rings=5, side=(1, 0, 0.4), fold=60)
    S.loft([(0.085, 0.48, 0.06), (0.105, 0.36, 0.14), (0.108, 0.26, 0.185)], [0.058, 0.064, 0.05], [0.07, 0.072, 0.052], k, S.n(12, 8), rings=6, fold=70); S.loft([(0.108, 0.275, 0.18), (0.11, 0.235, 0.195)], [0.056, 0.05], None, k, 12, fold=20, pleat=0.2, caps=False); S.loft([(0.108, 0.27, 0.183), (0.11, 0.17, 0.205), (0.11, 0.1, 0.205)], [0.038, 0.032, 0.036], None, g, S.n(10, 8), fold=60)
    for i in range(3): a = (i - 1) * 0.5; x = 0.11; S.loft([(x, 0.115, 0.205), (x + 0.05 * np.sin(a), 0.112, 0.205 + 0.055 * np.cos(a)), (x + 0.088 * np.sin(a), 0.1, 0.205 + 0.098 * np.cos(a))], [0.024, 0.022, 0.014], None, g, 6, side=(np.cos(a), 0, -np.sin(a)), fold=50); S.loft([(x + 0.084 * np.sin(a), 0.102, 0.205 + 0.092 * np.cos(a)), (x + 0.112 * np.sin(a), 0.09, 0.205 + 0.125 * np.cos(a))], [0.012, 0.001], None, INK, 5, side=(np.cos(a), 0, -np.sin(a)), fold=40)
    S.loft([(0.105, 0.09, -0.17), (0.125, 0.18, -0.14), (0.122, 0.28, -0.11), (0.105, 0.36, -0.08)], [0.05, 0.064, 0.056, 0.024], [0.13, 0.155, 0.13, 0.05], k, S.n(14, 10), rings=7, fold=70); S.loft([(0.155, 0.108, -0.08), (0.158, 0.115, 0.01), (0.158, 0.108, 0.075)], [0.04, 0.046, 0.04], [0.026, 0.032, 0.022], k, S.n(10, 8), 3, fold=50)
    # wings: long feathers, two rows of short ones, the golden arm in front
    for n, l, h, c0, c1 in ((8, 1.0, 0.0, d, k), (6, 0.7, 0.016, k, p), (5, 0.42, 0.03, g, '#b8842f')):
        n = n if fine else max(3, n - 2)
        for i in range(n): t = i / (n - 1); a = np.array([0.1 + h * 0.8, 0.5 - 0.09 * t, -0.03 - 0.05 * t + h * 0.4]); q = np.array([0.2 + 0.07 * t, 0.53 - 0.58 * t, -0.2 - 0.1 * t]) * l; S.loft([a, a + 0.42 * q + [0.035, 0.01, 0.01], a + 0.86 * q + [0.02, 0, 0], a + q], [0.02, 0.036, 0.032, 0.002], [0.009, 0.009, 0.007, 0.001], (c0, c1)[i % 2], 6, 2, side=tuple(np.cross(q, [0.8, 0, 0.6])), fold=40)
    S.loft([(0.1, 0.44, 0.01), (0.14, 0.55, 0.0), (0.205, 0.7, -0.05), (0.26, 0.82, -0.11)], [0.045, 0.045, 0.032, 0.01], [0.03, 0.03, 0.022, 0.008], k, S.n(10, 8), rings=7, fold=60); S.pair = False
    for i in range(5 if fine else 3): t = i / (4 if fine else 2); S.loft([(0, 0.835 - 0.16 * t, 0.1 - 0.1 * t), (0, 0.885 - 0.14 * t, 0.03 - 0.12 * t), (0, 0.9 - 0.15 * t, -0.03 - 0.13 * t)], [0.012, 0.01, 0.002], [0.034, 0.026, 0.002], g, 6, fold=40)
    S.tube([(0, 0.13, -0.34), (0.12, 0.115, -0.39), (0.235, 0.19, -0.35), (0.25, 0.34, -0.28)], [0.03, 0.026, 0.022, 0.018], k, 8, rings=9, side=(0, 0, 1), fold=70); S.loft([(0.25, 0.32, -0.285), (0.252, 0.38, -0.27), (0.25, 0.47, -0.27)], [0.018, 0.045, 0.002], None, g, 8, fold=30)

@model
def peacock(S):
    """A peacock that spreads its tail; 1.75 high, 2.4 wide."""
    b, g, t, t2, w = '#1a4fc0', '#d8b030', '#1f8a5a', '#24a068', '#e8f0f0'; fine = S.q > 0.8
    X = [(0.42, -0.24, 0.06, 0.07), (0.5, -0.14, 0.125, 0.14), (0.51, 0.02, 0.145, 0.16), (0.55, 0.14, 0.115, 0.13), (0.68, 0.21, 0.07, 0.075), (0.84, 0.245, 0.05, 0.052), (0.98, 0.235, 0.045, 0.047), (1.05, 0.24, 0.055, 0.055), (1.1, 0.255, 0.045, 0.04)]; X = np.array(X); S.loft(np.column_stack([0 * X[:, 0], X[:, 0], X[:, 1]]), X[:, 2], X[:, 3], b, S.n(16, 10), rings=16, fold=70)
    S.loft([(0, 1.06, 0.25), (0, 1.06, 0.3), (0, 1.05, 0.34)], [0.05, 0.043, 0.02], [0.045, 0.036, 0.018], b, S.n(12, 8), fold=60); S.loft([(0, 1.052, 0.33), (0, 1.048, 0.38), (0, 1.03, 0.425)], [0.02, 0.014, 0.001], [0.018, 0.013, 0.001], '#c8b8a0', 8, fold=50)
    for i in range(5 if fine else 3): a = (i / (4 if fine else 2) - 0.5) * 1.1; e = np.array([0.15 * np.sin(a), 1.1 + 0.15 * np.cos(a), 0.215]); S.loft([(0.012 * np.sin(a), 1.09, 0.25), e], 0.004, None, t, 4); S.ball(e, (0.018, 0.022, 0.01), '#18b8c8', 6, 5)
    S.pair = True; S.ball((0.044, 1.072, 0.3), (0.01, 0.014, 0.016), INK, 8, 6); S.loft([(0.02, 1.092, 0.335), (0.048, 1.098, 0.3), (0.05, 1.09, 0.25)], [0.004, 0.007, 0.002], None, w, 5, side=(0, 1, 0)); S.loft([(0.03, 1.045, 0.335), (0.052, 1.045, 0.3), (0.054, 1.05, 0.25)], [0.003, 0.007, 0.002], None, w, 5, side=(0, 1, 0))
    S.loft([(0.06, 0.42, 0.02), (0.062, 0.22, 0.0), (0.06, 0.03, 0.05)], [0.045, 0.02, 0.014], None, ['#8a5a34', '#a8967a'], 8, fold=50); [S.loft([(0.06, 0.03, 0.05), (0.06 + 0.04 * (i - 1), 0.012, 0.14 - 0.015 * abs(i - 1))], [0.014, 0.004], None, '#a8967a', 5, fold=50) for i in range(3)]
    for j, (l, c) in enumerate(((0.3, '#a87a4a'), (0.24, '#c89a5e'), (0.15, '#1f6fa0'))): S.loft([(0.115 + 0.012 * j, 0.6, 0.12), (0.142 + 0.012 * j, 0.56 + 0.015 * j, 0.02), (0.13 + 0.012 * j, 0.52 + 0.03 * j, 0.12 - l)], [0.03, 0.088 - 0.018 * j, 0.012], [0.012, 0.016, 0.006], c, S.n(8, 6), rings=5, side=(0, 1, 0), fold=60)
    S.pair = False
    # the fan: a front row of short feathers, behind it the long ones with eyes
    for row, (n, l, z, wd) in enumerate(((19 if fine else 13, 1.2, -0.36, 0.105), (16 if fine else 10, 0.84, -0.32, 0.085), (11 if fine else 7, 0.5, -0.285, 0.075))):
        wd *= 1 if fine else 1.42
        for i in range(n):
            a = np.radians(-90 + 180 * i / (n - 1)) * 0.96; u, v = np.sin(a), np.cos(a); zz = lambda q: z - 0.07 * q + 0.012 * (i % 2); at = lambda q, h, e=0.0: (q * u + h * v, 0.55 + q * v - h * u, zz(q) + e); c = (t, t2)[i % 2] if row < 2 else ('#18788a', '#1f8a9a')[i % 2]
            O = [at(0.1, -0.012), at(0.1, 0.012), at(l * 0.72, wd * 0.72), at(l * 0.9, wd), at(l * 0.985, wd * 0.6), at(l, 0), at(l * 0.985, -wd * 0.6), at(l * 0.9, -wd), at(l * 0.72, -wd * 0.72)]; S.plate(O[::-1] if np.cross(np.array(O[1]) - O[0], np.array(O[2]) - O[0])[2] < 0 else O, 0.012, c)
            if row < 2:
                m = l * 0.87; k = 8 if fine else 6
                for e, (rr, cc) in enumerate(((0.074, g), (0.052, '#18b8c8'), (0.031, '#141a70'))): h = rr * (wd / 0.105) * (1 if fine else 0.85); S.add([at(m - 0.008 * e + h * 1.15 * np.cos(x), h * np.sin(x), 0.004 + 0.003 * e) for x in np.arange(k) / k * 2 * np.pi][::-1], [tuple(range(k))], cc)

@model
def seaking(S):
    """A king of the deep who sits on the coil of his tail, with a crown and a trident; 1 high."""
    k, g, t, t2, w = '#a8b8a4', '#d8a83c', '#4f8a80', '#7fb8a4', '#dde2d2'; fine = S.q > 0.8; S.loft([(0.06, -0.065, 0.01), (0.06, -0.05, 0.01), (0.06, -0.01, 0.01), (0.06, 0.0, 0.01)], [0.265, 0.275, 0.262, 0.245], [0.16, 0.17, 0.16, 0.145], '#7f8f84', S.n(18, 12), 3.5, fold=30)
    # the tail: one coil, then up to the hips; bands of scales
    band = [t, t2] * 30; n = S.n(14, 10); S.loft([(0, 0.46, -0.005), (0, 0.38, 0.0), (0.02, 0.27, 0.035), (0.04, 0.16, 0.045), (0.04, 0.06, 0.045)], [0.095, 0.11, 0.115, 0.108, 0.075], [0.078, 0.092, 0.095, 0.092, 0.07], band, n, rings=13, fold=70)
    S.loft([(0.05, 0.085, 0.05), (-0.06, 0.066, 0.06), (-0.135, 0.06, 0.0), (-0.115, 0.058, -0.08), (-0.01, 0.056, -0.12), (0.1, 0.06, -0.105)], [0.08, 0.072, 0.066, 0.06, 0.056, 0.05], [0.09, 0.08, 0.07, 0.06, 0.055, 0.05], band[1:], n, rings=16, side=(0, 1, 0), fold=70)
    S.loft([(0.09, 0.06, -0.108), (0.17, 0.08, -0.075), (0.225, 0.13, -0.045), (0.245, 0.19, -0.032), (0.245, 0.25, -0.03)], [0.05, 0.045, 0.036, 0.028, 0.016], None, band, n, rings=10, side=(0, 0, 1), fold=70)
    for q in (-1, 1):
        for i in range(3): u = np.array([0.245, 0.24, -0.03]); e = u + [q * (0.1 - 0.03 * i), 0.055 + 0.032 * i, 0.012 * i]; S.loft([u, u + (e - u) * 0.6 + [0, 0.012, 0], e], [0.012, 0.024, 0.002], [0.01, 0.009, 0.002], (t2, t)[i % 2], 6, side=(0, 0.6, 0.0) if False else tuple(np.cross(e - u, [0, 0, 1])), fold=40)
    y = torso(S, 0.44, 0.145, k, 0.1, belt=None); S.loft([(0, 0.425, 0), (0, 0.47, 0)], [0.103, 0.092], [0.086, 0.074], g, S.n(20, 12), 2.3, fold=30); S.loft([(0, 0.447, 0.075), (0, 0.447, 0.095)], [0.026, 0.018], None, '#3fe8e0', 8, side=(1, 0, 0), fold=30)
    for i in range(7 if fine else 5): u = (i / (6 if fine else 4) - 0.5) * 2; S.plate([(0.088 * u - 0.014, 0.432, 0.082 * (1 - 0.5 * u * u) + 0.004), (0.088 * u, 0.37 - 0.02 * (1 - abs(u)), 0.094 * (1 - 0.45 * u * u) + 0.008), (0.088 * u + 0.014, 0.432, 0.082 * (1 - 0.5 * u * u) + 0.004)], 0.008, g)
    # chest plates, arms: one holds the trident, one rests on the hip
    S.pair = True; S.loft([(0.012, 0.6, 0.058), (0.055, 0.605, 0.056), (0.1, 0.615, 0.035)], [0.02, 0.032, 0.02], [0.012, 0.02, 0.012], k, 8, rings=5, side=(0, 1, 0), fold=70); S.loft([(0.1, 0.685, 0), (0.15, 0.672, 0), (0.178, 0.63, 0)], [0.05, 0.058, 0.052], [0.016, 0.017, 0.008], g, S.n(12, 8), 2.6, side=(0, 0, 1), fold=50); S.pair = False
    A = [(0.135, 0.645, 0), (0.185, 0.575, 0.01), (0.215, 0.53, 0.035), (0.245, 0.575, 0.075), (0.265, 0.63, 0.095)]; S.loft(A, [0.042, 0.05, 0.04, 0.043, 0.026], None, k, S.n(12, 8), rings=9, side=(0, 0, 1), fold=70); S.loft([(0.232, 0.555, 0.06), (0.256, 0.605, 0.086)], [0.056, 0.045], None, g, S.n(12, 8), side=(0, 0, 1), fold=30); S.ball((0.272, 0.648, 0.1), (0.032, 0.034, 0.032), k, 8, 6)
    S.loft([(-0.135, 0.645, 0), (-0.195, 0.56, -0.01), (-0.205, 0.505, 0.0), (-0.16, 0.455, 0.04), (-0.115, 0.43, 0.065)], [0.042, 0.05, 0.04, 0.041, 0.024], None, k, S.n(12, 8), rings=9, side=(0, 0, 1), fold=70); S.loft([(-0.185, 0.48, 0.02), (-0.137, 0.44, 0.053)], [0.054, 0.043], None, g, S.n(12, 8), side=(0, 0, 1), fold=30); S.ball((-0.1, 0.422, 0.07), (0.032, 0.026, 0.028), k, 8, 6)
    S.tube([(0.272, -0.01, 0.1), (0.272, 0.84, 0.1)], 0.0115, g, 8); S.loft([(0.272, 0.8, 0.1), (0.272, 0.815, 0.1), (0.272, 0.835, 0.1), (0.272, 0.85, 0.1)], [0.014, 0.024, 0.024, 0.014], None, '#b8842f', 8, fold=30)
    for q in (-1, 0, 1): x = 0.272 + 0.062 * q; (S.tube([(0.272, 0.845, 0.1), (0.272 + 0.045 * q, 0.852, 0.1), (x, 0.885, 0.1), (x, 0.945, 0.1)], 0.0095, g, 6, rings=7, side=(0, 0, 1)) if q else S.tube([(x, 0.845, 0.1), (x, 0.965, 0.1)], 0.0105, g, 6)); h = 0.94 if q else 0.96; S.plate([(x, h + 0.06, 0.106), (x - 0.022, h - 0.012, 0.106), (x, h + 0.004, 0.106), (x + 0.022, h - 0.012, 0.106)], 0.012, g)
    # the head: beard and hair in waves, a crown of shells
    old = S.move; S.move = lambda P: P * 0.15 + np.array([0, 0.793, 0.02]); face(S, k); hair = lambda P, A, B=None, c=w: S.loft(P, A, B, c, S.n(8, 6), rings=8, fold=60); S.loft([(0, -0.35, -0.12), (0, 0.1, -0.12), (0, 0.4, -0.08), (0, 0.62, -0.08), (0, 0.7, -0.1)], [0.4, 0.47, 0.48, 0.34, 0.1], ([0.02, 0.1, 0.42, 0.3, 0.1], [0.38, 0.44, 0.45, 0.34, 0.1]), w, S.n(20, 12), 2.2, rings=8, fold=60)
    for i in range(5): u = (i - 2) / 2; hair([(0.2 * u, -0.28, 0.36 - 0.1 * u * u), (0.26 * u, -0.6, 0.45 - 0.08 * u * u), (0.2 * u + 0.05 * (-1) ** i, -0.95 + 0.12 * abs(u), 0.42), (0.12 * u - 0.03 * (-1) ** i, -1.3 + 0.3 * abs(u), 0.36)], [0.11, 0.13, 0.09, 0.01], [0.1, 0.11, 0.08, 0.01], (w, '#c2ccb8')[i % 2])
    S.pair = True; hair([(0.02, -0.17, 0.46), (0.17, -0.19, 0.42), (0.3, -0.34, 0.33), (0.36, -0.55, 0.3)], [0.05, 0.07, 0.055, 0.008]); hair([(0.44, 0.1, 0.02), (0.55, -0.25, 0.02), (0.52, -0.6, -0.02), (0.64, -0.95, -0.02)], [0.12, 0.14, 0.12, 0.01], [0.16, 0.16, 0.12, 0.01]); S.pair = False
    S.loft([(0, 0.36, -0.03), (0, 0.38, -0.03), (0, 0.48, -0.03), (0, 0.5, -0.03)], [0.5, 0.525, 0.525, 0.5], ([0.47, 0.49, 0.49, 0.47], [0.49, 0.515, 0.515, 0.49]), g, S.n(20, 12), 2.2, fold=30)
    for i in range(9 if fine else 7): v = 2 * np.pi * i / (9 if fine else 7); u = np.array([0.5 * np.sin(v), 0.47, -0.03 + 0.485 * np.cos(v)]); h = 0.45 if i % 2 == 0 else 0.32; S.loft([u, u + [0.06 * np.sin(v), 0.62 * h, 0.06 * np.cos(v)], u + [0.12 * np.sin(v), h, 0.12 * np.cos(v)]], [0.085, 0.1, 0.004], [0.03, 0.03, 0.004], (g, '#ff8f7a')[i % 2], 6, side=(np.cos(v), 0, -np.sin(v)), fold=30)
    S.move = old

@model
def shuttle(S):
    """A small space plane with cockpit, delta wings, a fin and three engines; 1 = 1 m, 8 m long, the nose points to -z."""
    w, o, k, n = '#eef1f5', '#ff7a2e', '#2c3240', '#8b94a4'; fine = S.q > 0.8; S.move = lambda Q: Q * [-1, 1, -1]
    K = np.array([(-3.5, 0.02, 0.6, 0.6, 0.5), (-2.6, 0.02, 0.74, 0.72, 0.56), (-1.0, 0, 0.8, 0.76, 0.58), (0.9, 0, 0.8, 0.76, 0.58), (2.0, -0.02, 0.74, 0.7, 0.54), (2.9, -0.08, 0.56, 0.46, 0.42), (3.6, -0.16, 0.33, 0.24, 0.26), (4.0, -0.2, 0.1, 0.08, 0.09)])
    S.loft(np.column_stack([0 * K[:, 0], K[:, 1], K[:, 0]]), K[:, 2], (K[:, 4], K[:, 3]), lambda i, a, m: k if m[1] < -0.2 or m[2] > 3.55 else o if -2.3 < m[2] < -1.85 or 1.0 < m[2] < 1.2 else w, S.n(20, 12), 2.7, rings=22, fold=50)
    # cockpit with a frame, doors of the hold, windows along the sides
    S.loft([(0, 0.42, 1.45), (0, 0.56, 1.8), (0, 0.5, 2.35), (0, 0.24, 2.85), (0, 0.06, 3.05)], [0.4, 0.5, 0.5, 0.42, 0.28], [0.12, 0.26, 0.26, 0.2, 0.08], '#173a5e', S.n(14, 10), 2.4, rings=8, side=(1, 0, 0), fold=35); S.loft([(0, 0.8, 1.72), (0, 0.745, 2.35), (0, 0.44, 2.86)], 0.022, 0.03, w, 6, fold=40)
    for i in range(3): S.block((0, 0.752, -0.75 + 0.62 * i), (0.52, 0.03, 0.27), n if i % 2 else '#c9d0da', 0.9)
    S.pair = True
    for i in range(5 if fine else 3): S.block((0.795, 0.2, -1.3 + (0.5 if fine else 0.9) * i), (0.02, 0.1, 0.13), '#ffe2a0')
    # wings with coloured edges, tips turned up, flaps
    top = lambda P, y, d, c, side=None: S.plate([(x, y, z) for x, z in P], d, c, side); W = [(0.55, 1.9), (0.55, -3.0), (2.95, -3.0), (2.95, -2.1), (1.35, 0.3)]; top(W[::-1] if np.cross([W[1][0] - W[0][0], 0, W[1][1] - W[0][1]], [W[2][0] - W[0][0], 0, W[2][1] - W[0][1]])[1] < 0 else W, -0.26, 0.17, w, k)
    E = [(0.6, 2.05), (1.28, 0.42), (2.88, -1.98), (3.06, -2.08), (3.06, -2.3), (1.44, 0.28), (0.6, 1.82)]; top(E, -0.235, 0.22, o); top([(0.9, -3.28), (0.9, -2.72), (2.7, -2.72), (2.7, -3.28)], -0.23, 0.09, k)
    S.plate([(2.95, -0.36, -1.95), (2.95, -0.36, -3.05), (3.35, 0.62, -3.35), (3.35, 0.62, -2.85)], 0.09, o); S.pair = False
    # the fin and three engines with flames
    S.plate([(0.07, 0.6, -1.7), (0.07, 0.55, -3.45), (0.07, 1.62, -3.78), (0.07, 1.62, -3.12)], 0.14, w); S.plate([(0.085, 1.6, -3.1), (0.085, 1.6, -3.8), (0.085, 2.05, -3.94), (0.085, 2.05, -3.42)], 0.17, o); S.loft([(0, -0.02, -3.42), (0, -0.02, -3.6)], [0.56, 0.5], [0.5, 0.44], k, S.n(18, 10), 2.7, fold=30)
    for x, y in ((0, 0.3), (-0.31, -0.2), (0.31, -0.2)): S.loft([(x, y, -3.55), (x, y, -3.72), (x, y, -4.05)], [0.13, 0.17, 0.235], None, n, S.n(12, 8), fold=50, caps=False); S.loft([(x, y, -3.86), (x, y, -4.06), (x, y, -4.9)], [0.2, 0.2, 0.01], None, ['#dff6ff', '#6fc8ff'], S.n(10, 6), fold=60)

# --- animals that stand in herds: few triangles, so that hundreds can be seen at once. 1 = 1 m, they look to +z
def body_line(S, X, c, n=14, least=8, rings=None, e=2.0, fold=60, caps=True):
    """A body along points (y, z, half width, half height above, half height below)."""
    X = np.array(X); return S.loft(np.column_stack([0 * X[:, 0], X[:, 0], X[:, 1]]), X[:, 2], (X[:, 3], X[:, 4]), c, S.n(n, least), e, rings=rings, fold=fold, caps=caps)
@model
def penguin(S):
    k, w, o, y = '#1c2634', '#f6f5ee', '#f08a2c', '#f6bc38'; fine = S.q > 0.8; near = lambda x, z, at: at[2] > z and abs(at[0]) < x
    X = np.array([(0.05, 0.12, 0.13, 0.0), (0.1, 0.19, 0.19, 0.01), (0.26, 0.225, 0.215, 0.02), (0.44, 0.21, 0.195, 0.015), (0.6, 0.165, 0.15, 0.0), (0.7, 0.115, 0.11, 0.0), (0.76, 0.108, 0.112, 0.01), (0.86, 0.12, 0.125, 0.02), (0.95, 0.09, 0.09, 0.015), (0.99, 0.035, 0.035, 0.01)])
    front = lambda a: 0.12 * np.pi < a % (2 * np.pi) < 0.88 * np.pi
    S.loft(np.column_stack([0 * X[:, 0], X[:, 0], X[:, 3]]), X[:, 1], X[:, 2], lambda i, a, m: (w if m[1] < 0.63 else y if m[1] < 0.735 else k) if m[2] > (0.055 if m[1] < 0.63 else 0.03) else k, S.n(16, 10), rings=13 if fine else None, fold=70)
    S.loft([(0, 0.85, 0.12), (0, 0.845, 0.17), (0, 0.82, 0.255)], [0.042, 0.032, 0.004], [0.03, 0.024, 0.004], o, S.n(8, 5), fold=50)
    S.pair = True; S.ball((0.092, 0.79, 0.035), (0.034, 0.055, 0.05), y, 6, 5) if fine else None; S.ball((0.075, 0.885, 0.112), (0.02, 0.022, 0.02), w, 7, 5); S.ball((0.08, 0.885, 0.126), (0.012, 0.014, 0.012), '#0a0c10', 6, 5) if fine else None
    S.loft([(0.17, 0.64, 0.0), (0.245, 0.5, -0.01), (0.285, 0.34, -0.02), (0.29, 0.22, -0.045)], [0.03, 0.026, 0.02, 0.008], [0.05, 0.085, 0.07, 0.02], k, S.n(6, 4), fold=50); S.block((0.09, 0.022, 0.13), (0.065, 0.022, 0.1), o, 0.7); S.pair = False
    S.loft([(0, 0.14, -0.14), (0, 0.03, -0.29)], [0.075, 0.02], [0.03, 0.01], k, S.n(6, 4), fold=50)
@model
def flamingo(S):
    k, d, w, b = '#ff8fa6', '#ee4f78', '#fbe9e0', '#1c1618'; fine = S.q > 0.8
    body_line(S, [(0.8, -0.38, 0.012, 0.012, 0.012), (0.85, -0.27, 0.07, 0.06, 0.06), (0.87, -0.1, 0.125, 0.12, 0.13), (0.89, 0.05, 0.125, 0.12, 0.125), (0.93, 0.15, 0.075, 0.07, 0.07)], k, 12, 8, 8 if fine else None, fold=70)
    S.loft([(0, 0.93, 0.13), (0, 1.0, 0.24), (0, 1.12, 0.27), (0, 1.25, 0.2), (0, 1.38, 0.13), (0, 1.5, 0.15), (0, 1.56, 0.23)], [0.055, 0.036, 0.029, 0.026, 0.026, 0.03, 0.036], None, k, S.n(8, 5), rings=13 if fine else 8, fold=70)
    S.loft([(0, 1.56, 0.205), (0, 1.565, 0.25), (0, 1.55, 0.31)], [0.03, 0.045, 0.03], [0.034, 0.05, 0.036], k, S.n(9, 6), fold=70); S.loft([(0, 1.548, 0.305), (0, 1.53, 0.365), (0, 1.485, 0.4), (0, 1.44, 0.405)], [0.028, 0.024, 0.017, 0.005], [0.034, 0.028, 0.02, 0.006], [w, w, b], S.n(7, 5), fold=60)
    S.pair = True; S.ball((0.04, 1.575, 0.27), (0.009, 0.012, 0.012), '#f4e060', 6, 5) if fine else None
    S.loft([(0.1, 0.92, 0.08), (0.128, 0.9, -0.06), (0.105, 0.87, -0.22), (0.05, 0.83, -0.35)], [0.05, 0.1, 0.075, 0.012], [0.016, 0.022, 0.018, 0.006], d, S.n(7, 5), side=(0, 1, 0), fold=60)
    S.loft([(0.045, 0.8, 0.0), (0.05, 0.44, -0.03), (0.05, 0.42, -0.03), (0.05, 0.03, 0.01)], [0.024, 0.013, 0.013, 0.01], None, d, S.n(6, 4), fold=80); S.block((0.05, 0.012, 0.05), (0.035, 0.012, 0.055), d, 0.7); S.pair = False
@model
def camel(S):
    k, d, r, b, y = '#cf9f62', '#a3743f', '#b8302c', '#2f5f9a', '#e8b840'; fine = S.q > 0.8
    body_line(S, [(1.36, -0.86, 0.12, 0.14, 0.14), (1.4, -0.72, 0.27, 0.24, 0.28), (1.4, -0.35, 0.34, 0.3, 0.37), (1.4, 0.05, 0.36, 0.3, 0.4), (1.4, 0.42, 0.3, 0.24, 0.36), (1.42, 0.62, 0.18, 0.18, 0.26)], k, 14, 8, 10 if fine else None, fold=70)
    S.loft([(0, 1.44, 0.45), (0, 1.32, 0.76), (0, 1.36, 1.0), (0, 1.62, 1.15), (0, 1.95, 1.2), (0, 2.13, 1.24)], [0.2, 0.15, 0.125, 0.105, 0.095, 0.09], [0.26, 0.2, 0.16, 0.13, 0.12, 0.1], k, S.n(12, 7), rings=11 if fine else None, fold=70)
    S.loft([(0, 2.17, 1.12), (0, 2.2, 1.22), (0, 2.18, 1.4), (0, 2.11, 1.56), (0, 2.09, 1.63)], [0.05, 0.105, 0.09, 0.07, 0.045], [0.06, 0.115, 0.095, 0.075, 0.05], lambda i, a, m: d if m[2] > 1.55 else k, S.n(10, 7), rings=8 if fine else None, fold=60)
    S.pair = True; S.loft([(0.075, 2.27, 1.19), (0.1, 2.33, 1.17), (0.115, 2.4, 1.15)], [0.028, 0.034, 0.006], [0.014, 0.012, 0.005], d, S.n(6, 4), fold=60); S.ball((0.088, 2.215, 1.36), (0.02, 0.026, 0.028), '#1c140c', 6, 5)
    for z, e in ((0.4, 0.02), (-0.62, -0.05)):
        S.loft([(0.17, 1.42, z), (0.185, 1.1, z + e), (0.18, 0.76, z + e), (0.18, 0.68, z + e + 0.01), (0.18, 0.4, z), (0.18, 0.1, z)], [0.13, 0.115, 0.066, 0.076, 0.05, 0.05], [0.17, 0.15, 0.076, 0.085, 0.056, 0.055], lambda i, a, m: d if 0.62 < m[1] < 0.8 else k, S.n(9, 6), rings=9 if fine else None, fold=70, caps=False); S.block((0.18, 0.045, z + 0.03), (0.075, 0.045, 0.1), d, 0.8)
    # saddle cloth with a golden hem, a cushion before and behind the hump, bags
    S.block((0.355, 1.36, -0.13), (0.02, 0.27, 0.34), r, 1.0, turn=(0, 0, 6)); S.block((0.38, 1.1, -0.13), (0.024, 0.03, 0.35), y, turn=(0, 0, 6)); S.block((0.385, 1.36, -0.13), (0.014, 0.12, 0.2), b, turn=(0, 0, 6)); S.block((0.4, 1.36, -0.13), (0.01, 0.055, 0.1), y, turn=(0, 0, 6)); S.pair = False
    S.loft([(0, 1.6, 0.26), (0, 1.76, 0.16), (0, 1.98, -0.02), (0, 2.03, -0.14), (0, 1.98, -0.26), (0, 1.76, -0.43), (0, 1.6, -0.52)], [0.35, 0.29, 0.17, 0.13, 0.17, 0.29, 0.35], 0.06, r, S.n(10, 6), 3, rings=11 if fine else None, fold=60)
    for z, e in ((0.2, 0.9), (-0.47, 1.0)): S.loft([(-0.2, 1.74, z), (-0.17, 1.8, z), (0.17, 1.8, z), (0.2, 1.74, z)], [0.02, 0.075, 0.075, 0.02], [0.02, 0.09, 0.09, 0.02], y, S.n(8, 6), side=(0, 0, 1), fold=60)
    S.loft([(0, 1.5, -0.84), (0, 1.2, -0.95), (0, 0.98, -0.94)], [0.035, 0.024, 0.045], None, [k, d], S.n(6, 4), fold=60)
    S.loft([(0, 2.13, 1.5), (0, 2.12, 1.53)], [0.09, 0.088], [0.09, 0.088], r, S.n(10, 7), fold=30); S.loft([(0, 2.06, 1.22), (0, 2.02, 1.21)], [0.108, 0.11], [0.125, 0.128], y, S.n(10, 7), fold=30)
@model
def ox(S):
    k, w, d = '#a8693c', '#f0e4cc', '#3a2618'; fine = S.q > 0.8; spot = lambda i, a, m: w if (np.sin(5.1 * m[2] + 1.0) + np.sin(6.3 * m[1] + 2.2 * m[0]) > 0.75) or m[1] < 0.8 else k
    body_line(S, [(1.1, -1.02, 0.14, 0.16, 0.18), (1.14, -0.88, 0.34, 0.32, 0.36), (1.12, -0.45, 0.4, 0.36, 0.42), (1.12, 0.05, 0.41, 0.38, 0.42), (1.2, 0.42, 0.38, 0.42, 0.46), (1.32, 0.68, 0.25, 0.3, 0.42), (1.4, 0.92, 0.18, 0.2, 0.3), (1.42, 1.12, 0.13, 0.14, 0.18)], spot, 14, 8, 15 if fine else 9, fold=70)
    S.loft([(0, 1.5, 1.06), (0, 1.5, 1.18), (0, 1.42, 1.4), (0, 1.3, 1.62), (0, 1.27, 1.7)], [0.1, 0.155, 0.125, 0.115, 0.07], [0.1, 0.15, 0.125, 0.105, 0.07], lambda i, a, m: d if m[2] > 1.56 else w if abs(m[0]) < 0.05 and m[1] > 1.42 else k, S.n(12, 8), rings=8 if fine else None, fold=60)
    S.pair = True
    for z, e in ((0.42, 0.0), (-0.78, -0.05)): S.loft([(0.22, 1.02, z), (0.24, 0.66, z + e), (0.24, 0.5, z + e), (0.24, 0.14, z), (0.24, 0.12, z), (0.24, 0.0, z + 0.02)], [0.15, 0.1, 0.085, 0.07, 0.082, 0.095], [0.19, 0.12, 0.095, 0.08, 0.09, 0.115], lambda i, a, m: d if m[1] < 0.13 else w if m[1] < 0.45 else k, S.n(9, 6), fold=60, caps=(-1,))
    S.loft([(0.08, 1.62, 1.18), (0.26, 1.68, 1.18), (0.42, 1.78, 1.2), (0.5, 1.95, 1.24), (0.49, 2.12, 1.27)], [0.052, 0.048, 0.04, 0.028, 0.004], None, [w, w, w, d], S.n(8, 5), rings=8 if fine else None, fold=70); S.loft([(0.13, 1.54, 1.14), (0.25, 1.52, 1.12), (0.34, 1.46, 1.1)], [0.03, 0.062, 0.008], [0.02, 0.022, 0.006], k, S.n(6, 4), side=(0, 1, 0), fold=60); S.ball((0.118, 1.47, 1.36), (0.02, 0.03, 0.032), '#120a06', 6, 5); S.ball((0.055, 1.31, 1.695), (0.02, 0.02, 0.016), '#120a06', 6, 5) if fine else None; S.pair = False
    S.loft([(0, 1.32, -1.0), (0, 1.0, -1.12), (0, 0.72, -1.1), (0, 0.5, -1.08)], [0.035, 0.022, 0.05, 0.012], None, [k, d, d], S.n(6, 4), fold=60)
@model
def hippo(S):
    k, p, q = '#7d6874', '#c79292', '#5f4e59'; fine = S.q > 0.8; under = lambda i, a, m: p if m[1] < 0.62 else k
    body_line(S, [(1.05, -1.98, 0.2, 0.22, 0.25), (1.08, -1.78, 0.52, 0.5, 0.52), (1.08, -1.2, 0.78, 0.68, 0.74), (1.05, -0.3, 0.88, 0.74, 0.82), (1.08, 0.55, 0.82, 0.72, 0.8), (1.16, 1.15, 0.64, 0.6, 0.66), (1.25, 1.5, 0.5, 0.5, 0.52)], under, 16, 9, 14 if fine else None, fold=70)
    # the head: wide muzzle over a lower jaw, a line of the mouth
    S.loft([(0, 1.34, 1.3), (0, 1.4, 1.6), (0, 1.36, 1.95), (0, 1.27, 2.3), (0, 1.27, 2.62), (0, 1.27, 2.78)], [0.4, 0.46, 0.4, 0.48, 0.47, 0.3], [0.42, 0.42, 0.33, 0.28, 0.27, 0.14], k, S.n(14, 9), 2.4, rings=10 if fine else None, fold=60); S.loft([(0, 1.0, 1.5), (0, 0.93, 2.0), (0, 0.93, 2.45), (0, 0.95, 2.64)], [0.38, 0.38, 0.42, 0.28], [0.22, 0.13, 0.13, 0.08], p, S.n(12, 8), 2.4, fold=60)
    S.pair = True; S.ball((0.22, 1.53, 2.52), (0.1, 0.075, 0.11), k, 8, 5); S.ball((0.23, 1.575, 2.6), (0.045, 0.035, 0.035), '#241a1c', 6, 5); S.ball((0.27, 1.74, 1.86), (0.1, 0.1, 0.11), k, 8, 6); S.ball((0.325, 1.765, 1.92), (0.045, 0.05, 0.05), '#14100e', 7, 5)
    S.loft([(0.3, 1.74, 1.52), (0.37, 1.87, 1.5), (0.42, 1.93, 1.49)], [0.06, 0.09, 0.03], [0.04, 0.045, 0.02], q, S.n(7, 5), fold=60)
    for z in (0.78, -1.28): S.loft([(0.42, 0.95, z), (0.47, 0.5, z), (0.48, 0.14, z), (0.48, 0.0, z + 0.03)], [0.33, 0.27, 0.23, 0.26], [0.38, 0.3, 0.25, 0.3], [k, k, q], S.n(10, 7), fold=60, caps=(-1,))
    S.pair = False; S.loft([(0, 1.3, -1.95), (0, 0.95, -2.12)], [0.07, 0.03], [0.05, 0.02], q, S.n(6, 4), fold=60)

# --- the crowd: thousands of them stand in a picture, so each has few triangles. White cloth gets the colour of the copy; they look to -z.
HUMAN, HAIR, CLOTH, LEG, SHOE = '#d8a07a', '#4a2c18', '#ffffff', '#33405f', '#5a3a22'
def head_of(S, y, hair=HAIR, cap=None, long=False):
    """Neck and head with the chin at y."""
    n = S.n(9, 6); S.loft([(0, y - 0.1, -0.01), (0, y + 0.04, 0.0)], 0.06, 0.06, HUMAN, S.n(6), caps=False, fold=80)
    H = [(0.0, 0.055, 0.06), (0.05, 0.098, 0.115), (0.15, 0.118, 0.13), (0.25, 0.1, 0.11)]; H = H if S.q > 0.8 else [H[0], (0.08, 0.116, 0.13), H[3]]; S.loft([(0, y + h, 0.012) for h, _, _ in H], [a for _, a, _ in H], [b for _, _, b in H], HUMAN, n, 2.3, fold=80, caps=(0,))
    if S.q > 0.8: S.block((0, y + 0.125, 0.15), (0.017, 0.028, 0.022), HUMAN, 0.6); S.pair = True; S.block((0.048, y + 0.165, 0.132), (0.013, 0.016, 0.006), '#2a160e'); S.ball((0.118, y + 0.13, 0.0), (0.016, 0.034, 0.024), HUMAN, 6, 5); S.pair = False
    c = cap or hair; S.loft([(0, y + 0.175, -0.025), (0, y + 0.255, -0.012), (0, y + 0.325, -0.01)], [0.134, 0.132, 0.06], ([0.125 if cap else 0.085, 0.14, 0.06], [0.13, 0.13, 0.06]), c, n, 2.3, fold=80, caps=(-1,))
    S.loft([(0, y + (-0.12 if long else 0.06), -0.075), (0, y + 0.2, -0.055)], [0.1, 0.125], [0.035 if long else 0.05, 0.075], hair, S.n(8, 6), 2.6, fold=80, caps=(0,))
    if cap: S.block((0, y + 0.2, 0.17), (0.085, 0.01, 0.065), cap, 0.8)
def body(S, y0, y1, w0, w1, c=CLOTH):
    h = y1 - y0; S.loft([(0, y0, 0), (0, y0 + 0.45 * h, 0), (0, y0 + 0.86 * h, 0), (0, y1 + 0.03, -0.01)], [w0, (w0 + w1) / 2, w1, 0.075], [w0 * 0.7, w0 * 0.72, w1 * 0.58, 0.06], c, S.n(10, 6), 2.5, fold=80, caps=(0,))
def arm(S, P, k=1): L = (0, 1, 2, 3, 4) if S.q > 0.8 else (0, 1, 2, 4); S.loft([(P[i][0] * k, P[i][1], P[i][2]) for i in L], [[0.064, 0.058, 0.046, 0.048, 0.03][i] for i in L], None, [CLOTH, CLOTH, HUMAN, HUMAN], S.n(6), fold=80, caps=(-1,))
def speck(S, y0, y1, up, hair, sit):
    """A figure of about 70 triangles, for places where it is less than 40 pixels high."""
    h = y1 - y0; S.loft([(0, y0, 0), (0, y1 - 0.12 * h, 0), (0, y1 + 0.05, 0)], [0.19, 0.24, 0.08], [0.13, 0.14, 0.07], CLOTH, 5, 2.5, fold=80, caps=False)
    S.loft([(0, y1 + 0.1, 0.01), (0, y1 + 0.3, 0.02)], [0.075, 0.12], [0.08, 0.13], HUMAN, 5, 2.2, fold=80, caps=False); S.loft([(0, y1 + 0.28, -0.02), (0, y1 + 0.49, -0.01)], [0.137, 0.07], None, hair, 5, 2.2, fold=80, caps=(-1,)); S.pair = True
    if up: S.loft([(0.2, y1 - 0.05, 0), (0.38, y1 + 0.18, 0.03), (0.34, y1 + 0.62, 0.08)], [0.06, 0.055, 0.035], None, [CLOTH, HUMAN], 3, fold=80, caps=False)
    else: S.loft([(0.22, y1 - 0.06, 0), (0.29, y1 - 0.3, 0.03), (0.13, y0 + 0.14, 0.3 if sit else 0.17)], [0.06, 0.055, 0.035], None, [CLOTH, HUMAN], 3, fold=80, caps=False)
    if sit: S.loft([(0.09, -0.34, 0), (0.13, -0.36, 0.45), (0.13, -0.88, 0.45)], [0.09, 0.08, 0.06], None, LEG, 4, fold=80, caps=False)
    elif sit is not None: S.loft([(0.09, y0 + 0.08, 0), (0.115, 0.0, 0.01)], [0.095, 0.062], None, LEG, 4, fold=80, caps=False)
    S.pair = False
def sitter(S, up=False, **o):
    if S.q < 0.3: S.move = lambda Q: Q * [-1, 1, -1]; return speck(S, -0.34, 0.24, up, o.get('cap') or o.get('hair', HAIR), True)
    S.move = lambda Q: Q * [-1, 1, -1]; body(S, -0.34, 0.24, 0.18, 0.225); head_of(S, 0.4, **o)
    if up: arm(S, [(0.2, 0.2, 0), (0.36, 0.42, 0.03), (0.33, 0.7, 0.07), (0.325, 0.78, 0.08), (0.32, 0.87, 0.085)]); arm(S, [(0.2, 0.2, 0), (0.4, 0.36, 0.03), (0.42, 0.64, 0.09), (0.42, 0.72, 0.1), (0.41, 0.8, 0.105)], -1)
    S.pair = True
    if not up: arm(S, [(0.21, 0.19, 0), (0.29, -0.06, 0.03), (0.17, -0.19, 0.27), (0.15, -0.2, 0.32), (0.12, -0.21, 0.38)])
    S.loft([(0.09, -0.35, 0), (0.125, -0.34, 0.42), (0.13, -0.42, 0.47), (0.13, -0.82, 0.42)], [0.09, 0.08, 0.075, 0.055], None, LEG, S.n(6), fold=80, caps=False); S.block((0.13, -0.85, 0.47), (0.052, 0.04, 0.11), SHOE, 0.85); S.pair = False
@model
def fan_calm(S): sitter(S, long=True)
@model
def fan_wild(S): sitter(S, True, hair='#2e1c12')
@model
def fan_cap(S): sitter(S, cap=CLOTH)
def standing(S):
    S.move = lambda Q: Q * [-1, 1, -1]; S.pair = True; S.loft([(0.09, 0.82, 0), (0.105, 0.44, 0.012), (0.11, 0.07, -0.005)], [0.098, 0.072, 0.055], None, LEG, S.n(6), fold=80, caps=False); S.block((0.115, 0.04, 0.045), (0.052, 0.04, 0.11), SHOE, 0.85); S.pair = False
@model
def person_worker(S):
    if S.q < 0.3: S.move = lambda Q: Q * [-1, 1, -1]; return speck(S, 0.74, 1.26, False, CLOTH, False)
    standing(S); body(S, 0.74, 1.26, 0.175, 0.225); S.loft([(0, 0.8, 0), (0, 0.87, 0)], 0.196, 0.142, '#6a4226', S.n(10, 6), 2.5, fold=50); S.block((0, 0.835, 0.145), (0.03, 0.03, 0.012), '#e8b840'); head_of(S, 1.43, cap=CLOTH); S.pair = True; arm(S, [(0.21, 1.22, 0), (0.33, 0.97, -0.03), (0.22, 0.85, 0.13), (0.19, 0.845, 0.16), (0.14, 0.845, 0.19)]); S.pair = False
@model
def person_robe(S):
    if S.q < 0.3: S.move = lambda Q: Q * [-1, 1, -1]; S.loft([(0, 0, 0), (0, 0.72, 0)], [0.27, 0.17], [0.25, 0.13], CLOTH, 5, fold=80, caps=False); return speck(S, 0.7, 1.24, False, '#3a2013', None)
    S.move = lambda Q: Q * [-1, 1, -1]; S.loft([(0, 0.0, 0), (0, 0.45, 0), (0, 0.86, 0), (0, 1.1, 0), (0, 1.24, -0.01)], [0.27, 0.215, 0.15, 0.2, 0.075], [0.25, 0.19, 0.12, 0.125, 0.06], CLOTH, S.n(12, 6), 2.2, fold=80); S.loft([(0, 0.83, 0), (0, 0.89, 0)], 0.165, 0.133, '#e0a83a', S.n(12, 6), 2.2, fold=50); head_of(S, 1.38, hair='#3a2013', long=True)
    S.pair = True; S.loft([(0.18, 1.17, 0), (0.27, 0.97, 0.03), (0.13, 0.94, 0.2)], [0.055, 0.062, 0.075], None, CLOTH, S.n(6), fold=80); S.ball((0.07, 0.955, 0.225), (0.055, 0.04, 0.04), HUMAN, 6, 5); S.block((0.09, 0.03, 0.2), (0.045, 0.03, 0.09), SHOE, 0.85); S.pair = False
@model
def person_wave(S):
    if S.q < 0.3: S.move = lambda Q: Q * [-1, 1, -1]; return speck(S, 0.66, 1.26, True, '#7a4a22', False)
    standing(S); body(S, 0.62, 1.26, 0.215, 0.225); S.loft([(0, 0.83, 0), (0, 0.9, 0)], 0.228, 0.162, '#b8432e', S.n(10, 6), 2.5, fold=50); head_of(S, 1.43, hair='#7a4a22')
    arm(S, [(0.21, 1.22, 0), (0.41, 1.42, 0.03), (0.39, 1.7, 0.05), (0.385, 1.78, 0.055), (0.375, 1.87, 0.06)]); arm(S, [(0.21, 1.22, 0), (0.33, 0.98, -0.03), (0.31, 0.75, 0.05), (0.31, 0.69, 0.065), (0.3, 0.61, 0.075)], -1)

# --- great creatures, 1 = 1 m, looking to +z
def spot(S, p, d, r, c, lift, n=7, turn=0.0, wide=1.0, fine=0):
    """A round spot laid on what is built so far, where the ray from p along the look d comes out; call tree() before. `fine`: a ring more."""
    d = np.array(d, float); d /= np.linalg.norm(d); x = np.cross((0, 1, 0), d); x /= np.linalg.norm(x); y = np.cross(d, x); P = []
    for q in ((0, 0.55, 1) if fine else (0, 1)):
        for v in (np.arange(n) / n * 2 * np.pi + turn if q else (0,)):
            o = np.array(p) + r * q * (wide * np.cos(v) * x + np.sin(v) * y); hit = S._tree.ray_cast(Vector(o + d * S.out), Vector(-d))
            if hit[0] is None: return
            P.append(np.array(hit[0]) + np.array(hit[1]) * lift)
    k = 1 + n * (2 if fine else 1); old, S.move = S.move, None; m, S.pair = S.pair, False
    S.add(P, [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)] + ([(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)] if fine else []), c, 80); S.move, S.pair = old, m
def tentacle(S, a, K, k, under, n=10, rings=14, cups=0, cup='#f4d8c4', at=(0, 0, 0)):
    """An arm that leaves the middle at the angle a: K rows (distance, height, turn to the side, radius); pale below with two rows of suckers."""
    K = curve(K, rings) if S.q > 0.8 else curve(K, max(6, int(rings * 0.6))); P = np.column_stack([at[0] + K[:, 0] * np.sin(a + K[:, 2]), at[1] + K[:, 1], at[2] + K[:, 0] * np.cos(a + K[:, 2])]); T = np.array((np.cos(a), 0, -np.sin(a))); n = S.n(n, 6)
    S.loft(P, K[:, 3], K[:, 3] * 0.92, lambda i, v, m: under if np.sin(v) > 0.3 else k, n, side=T, fold=70, caps=(-1,))
    if cups and S.q > 0.8:
        t = np.gradient(P, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; L = np.linspace(1.5, rings - 2.5, cups)
        for u in L:
            c, r, w = (np.array([np.interp(u, np.arange(len(P)), X[:, e]) for e in range(3)]) if X is not None else np.interp(u, np.arange(len(P)), K[:, 3]) for X in (P, None, t)); w /= np.linalg.norm(w); x = T - (T @ w) * w; x /= np.linalg.norm(x); f = np.cross(x, w)
            for q in (-1, 1): d = np.cos(1.0) * q * x + np.sin(1.0) * f; o = c + d * r * 0.93; S.loft([o, o + d * r * 0.13, o + d * r * 0.1], [r * 0.27, r * 0.22, r * 0.12], None, [cup, '#c98a78'], 6, side=w, fold=40, caps=(-1,))
@model
def octopus(S):
    k, d, u, y = '#e0603c', '#a83034', '#f6c4a8', '#ffe08a'; fine = S.q > 0.8; r = np.random.default_rng(6); S.out = 12
    K = np.array([(0.9, 0.35, 1.0, 1.05, 0.9), (1.5, 0.25, 1.22, 1.15, 1.05), (2.1, 0.0, 1.18, 1.1, 1.1), (2.7, -0.35, 1.38, 1.3, 1.35), (3.5, -0.8, 1.62, 1.6, 1.6), (4.4, -1.2, 1.5, 1.45, 1.5), (5.1, -1.5, 0.95, 0.95, 0.95), (5.4, -1.62, 0.3, 0.3, 0.3)])
    S.loft(np.column_stack([0 * K[:, 0], K[:, 0], K[:, 1]]), K[:, 2], (K[:, 3], K[:, 4]), k, S.n(20, 12), rings=16, fold=70); S.tree()
    for h, a, e in ((4.6, 0.3, 0.42), (4.2, -0.5, 0.36), (3.5, 0.75, 0.3), (3.4, -0.1, 0.26), (3.7, -0.95, 0.4), (4.9, -0.1, 0.3), (4.1, 1.3, 0.44), (4.8, 1.5, 0.3), (3.2, -1.5, 0.3), (4.4, -1.7, 0.42), (4.2, 2.4, 0.5), (4.3, -2.5, 0.46), (3.0, 1.6, 0.26))[:13 if fine else 7]: spot(S, (0, h, -1.0), (np.sin(a), 0.25, np.cos(a)), e, d, 0.05, 8, a, 1.15, int(fine))
    S.pair = True; S.ball((0.86, 2.3, 0.78), (0.46, 0.5, 0.42), k, 12, 8); S.ball((0.93, 2.36, 1.02), (0.31, 0.34, 0.27), y, 12, 7); S.ball((0.97, 2.36, 1.24), (0.2, 0.085, 0.08), '#140c10', 8, 5); S.loft([(0.45, 2.62, 1.12), (0.85, 2.84, 1.12), (1.3, 2.66, 0.86)], [0.05, 0.13, 0.05], [0.12, 0.2, 0.12], d, S.n(8, 6), side=(0, 1, 0), rings=5, fold=60)
    S.loft([(1.1, 1.5, 0.35), (1.45, 1.45, 0.62), (1.62, 1.5, 0.85)], [0.3, 0.26, 0.24], None, [k, d], S.n(9, 6), side=(0, 1, 0), fold=50); S.pair = False
    for i in range(8):
        a = (i + 0.5) / 8 * 2 * np.pi; l = r.uniform(4.4, 5.5); h = r.uniform(0.7, 2.0); c = r.uniform(0.25, 0.55) * (1 if i % 2 else -1); K = [(0.55, 1.35, 0, 0.72), (1.4, 0.95, 0, 0.62), (2.5, 0.42, 0.1 * c, 0.5), (3.6, 0.34, 0.5 * c, 0.4), (l - 0.2, 0.55, 0.9 * c, 0.3), (l + 0.25, 0.8 + 0.6 * h, 1.1 * c, 0.21), (l - 0.1, 1.05 + h, 1.25 * c, 0.14), (l - 0.65, 0.95 + h, 1.35 * c, 0.09), (l - 0.6, 0.62 + h, 1.36 * c, 0.03)]; tentacle(S, a, K, k, u, 10, 17, 8)
@model
def kraken(S):
    k, d, u = '#b0544a', '#6e2f3c', '#e2a48c'; fine = S.q > 0.8; r = np.random.default_rng(8); S.out = 40
    K = np.array([(0.2, 0.2, 3.9, 3.9, 3.9), (3.0, -0.2, 4.4, 4.3, 4.2), (5.5, -1.0, 4.7, 4.4, 4.5), (8.0, -2.0, 4.75, 4.4, 4.7), (10.5, -3.6, 4.2, 4.0, 4.3), (12.8, -5.4, 3.1, 3.0, 3.2), (14.8, -7.4, 1.7, 1.7, 1.8), (16.2, -9.0, 0.25, 0.3, 0.3)])
    S.loft(np.column_stack([0 * K[:, 0], K[:, 0], K[:, 1]]), K[:, 2], (K[:, 3], K[:, 4]), k, S.n(22, 13), rings=17, fold=70); S.tree(); L = [(11.6, 0.1, 0.8), (10.2, -0.45, 0.62), (9.7, 0.42, 0.5), (8.6, 0.0, 0.42), (12.9, -0.25, 0.5), (8.9, -0.95, 0.75), (8.5, 0.95, 0.66), (7.2, 1.35, 0.62), (7.4, -1.4, 0.8), (10.8, 1.3, 0.85), (11.0, -1.35, 0.7), (4.6, 1.5, 0.55), (4.4, -1.55, 0.62), (9.2, 2.2, 0.9), (9.0, -2.3, 0.8), (6.0, 2.7, 0.8), (6.3, -2.8, 0.7), (13.6, 0.6, 0.4)]
    for h, a, e in L[:18 if fine else 11]: spot(S, (0, h, -1.4 - 0.55 * max(0, h - 6)), (np.sin(a), 0.45, np.cos(a)), e, d, 0.1, 9 if fine else 7, a, 1.1, int(fine))
    S.pair = True
    # scalloped fins at the end of the mantle, folds between the eyes, heavy brows, rings around the eyes
    S.plate([(1.6, 12.3, -4.4), (5.2, 11.3, -5.4), (8.4, 11.6, -7.4), (7.4, 12.9, -8.0), (7.6, 14.2, -9.2), (5.6, 14.6, -9.0), (4.6, 15.9, -9.9), (2.6, 15.8, -9.2), (0.5, 15.4, -8.0)], 0.55, d, k); [S.loft([(1.5 + 0.2 * i, 12.7 + 0.75 * i, -4.7 - 1.0 * i), (4.2 - 0.3 * i, 12.6 + 0.95 * i, -5.9 - 1.0 * i), (6.6 - 0.9 * i, 12.4 + 1.1 * i, -7.0 - 0.9 * i)], [0.3, 0.24, 0.08], None, k, 6, side=(0, 1, 0), fold=60) for i in range(3 if fine else 2)]
    S.loft([(0.55, 6.1, 3.7), (1.7, 7.0, 3.9), (3.2, 7.5, 3.3), (4.6, 7.0, 1.9)], [0.35, 0.72, 0.7, 0.25], [0.5, 0.75, 0.75, 0.4], d, S.n(10, 6), side=(0, 1, 0), rings=8, fold=60)
    a = np.linspace(0, 2 * np.pi, S.n(16, 10) + 1); C = np.array((2.8, 5.45, 2.75)); w = np.array((0.42, 0.03, 0.9)); w /= np.linalg.norm(w); x = np.cross((0, 1, 0), w); x /= np.linalg.norm(x); y = np.cross(w, x); O = lambda q, h: [C + w * h + q * (np.cos(v) * x + np.sin(v) * y) for v in a[:-1]]; n = len(a) - 1; Q = O(1.95, -0.5) + O(1.72, 0.42) + O(1.38, 0.62) + O(1.2, 0.2); S.add(Q, [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(3) for j in range(n)], d, 60)
    for i in range(3 if fine else 2): S.loft([(0.1, 7.7 + 1.0 * i, 3.0 - 0.75 * i), (1.2, 8.15 + 1.0 * i, 2.65 - 0.75 * i), (2.3 - 0.2 * i, 8.0 + 1.0 * i, 1.75 - 0.7 * i)], [0.22, 0.32, 0.06], [0.26, 0.36, 0.1], d, 6, side=(0, 1, 0), fold=60)
    S.pair = False
    S.loft([(0, 4.5, 3.2), (0, 3.9, 4.5), (0, 3.0, 5.2), (0, 2.0, 5.2)], [1.0, 0.95, 0.6, 0.04], [0.9, 0.8, 0.5, 0.04], '#2a1a20', S.n(12, 7), rings=7, fold=40); S.loft([(0, 1.7, 3.2), (0, 1.7, 4.4), (0, 2.2, 4.9)], [0.8, 0.62, 0.05], [0.6, 0.45, 0.05], '#3a242a', S.n(10, 6), fold=40)
    for i in range(10):
        a = (i + 0.5) / 10 * 2 * np.pi; e = i % 2; c = 0.35 * (1 if np.sin(a) > 0 else -1); K = [(2.0, 2.3, 0, 1.75), (3.9, 1.9 + 0.5 * e, 0, 1.45), (5.7, 1.5 + 1.2 * e, 0.4 * c, 1.12), (7.6, 0.9 + 1.0 * e, 0.8 * c, 0.85), (9.2, -0.7, 1.15 * c, 0.6), (9.9, -2.4, 1.3 * c, 0.42)]; tentacle(S, a, K, k, u, 10, 10, 6)
@model
def mammoth(S):
    k, d, t, h = '#7a5238', '#553624', '#f3e8c8', '#96683f'; fine = S.q > 0.8; r = np.random.default_rng(3)
    body_line(S, [(2.5, -3.0, 0.45, 0.5, 0.55), (2.7, -2.6, 0.95, 0.95, 1.0), (2.85, -1.5, 1.2, 1.15, 1.25), (3.05, -0.3, 1.27, 1.3, 1.35), (3.35, 0.8, 1.25, 1.5, 1.45), (3.5, 1.6, 1.0, 1.15, 1.2), (3.6, 2.2, 0.6, 0.7, 0.8)], lambda i, a, m: h if m[1] > 4.05 + 0.25 * np.sin(5 * m[2]) else k, 16, 10, 13 if fine else 8, fold=60)
    X = np.array([(2.75, 2.85, 0.36, 0.34, 0.5), (3.2, 2.72, 0.56, 0.5, 0.7), (3.75, 2.5, 0.74, 0.62, 0.8), (4.3, 2.3, 0.74, 0.62, 0.75), (4.85, 2.12, 0.56, 0.52, 0.55), (5.2, 2.0, 0.34, 0.34, 0.34), (5.42, 1.92, 0.08, 0.08, 0.08)]); S.loft(np.column_stack([0 * X[:, 0], X[:, 0], X[:, 1]]), X[:, 2], (X[:, 3], X[:, 4]), lambda i, a, m: h if m[1] > 4.75 else k, S.n(14, 9), 2.3, rings=11 if fine else 6, fold=60)
    S.loft([(0, 3.4, 2.95), (0, 2.6, 3.42), (0, 1.6, 3.5), (0, 0.8, 3.75), (0, 0.72, 4.25), (0, 1.1, 4.5)], [0.44, 0.35, 0.27, 0.21, 0.17, 0.12], [0.42, 0.33, 0.25, 0.2, 0.16, 0.11], ['#74503a', '#6a472f'] * 12, S.n(10, 7), rings=15 if fine else 9, fold=70)
    S.pair = True; S.loft([(0.4, 3.1, 2.95), (0.72, 2.35, 3.55), (1.12, 1.72, 4.35), (1.3, 1.65, 5.15), (1.02, 2.15, 5.75), (0.5, 2.85, 5.85), (0.2, 3.25, 5.6)], [0.2, 0.2, 0.18, 0.155, 0.12, 0.075, 0.01], None, t, S.n(9, 6), rings=13 if fine else 8, side=(0.6, 0.7, 0.3), fold=70)
    S.plate([(0.68, 4.5, 2.1), (0.78, 4.1, 2.4), (1.02, 3.5, 2.3), (1.18, 3.15, 1.95), (1.24, 3.4, 1.55), (1.12, 4.0, 1.5), (0.86, 4.45, 1.7)][::-1], 0.1, d); S.ball((0.6, 4.0, 2.93), (0.075, 0.085, 0.08), '#120c0a', 6, 5); S.loft([(0.36, 4.22, 3.1), (0.6, 4.28, 3.02), (0.78, 4.14, 2.8)], [0.05, 0.08, 0.03], [0.07, 0.1, 0.05], h, 5, side=(0, 1, 0), fold=50)
    for z, e in ((1.2, 0.35), (-1.75, -0.3)):
        S.loft([(0.6, 2.6, z), (0.66, 1.75, z + 0.1 + 0.3 * e), (0.68, 0.95, z + e * 0.6), (0.68, 0.3, z + e * 0.4), (0.68, 0.0, z + e * 0.4 + 0.05)], [0.62, 0.56, 0.47, 0.46, 0.52], [0.72, 0.62, 0.5, 0.5, 0.58], [k, k, d, d], S.n(10, 7), fold=60, caps=(-1,))
        for i in range(3 if fine else 0): S.ball((0.68 + 0.27 * (i - 1), 0.1, z + e * 0.4 + 0.52 - 0.08 * abs(i - 1)), (0.13, 0.12, 0.08), '#d8c8a4', 6, 5)
        # locks of hair on the thighs
        for i in range(5 if fine else 3): v = (i / (4 if fine else 2) - 0.5) * 2.2; x, w = 0.66 + 0.56 * np.cos(v), z + 0.62 * np.sin(v); S.loft([(x - 0.05, 2.1, w), (x + 0.08, 1.5, w + 0.02), (x + 0.04, 0.85 + 0.15 * (i % 2), w - 0.06)], [0.28, 0.24, 0.01], [0.1, 0.09, 0.01], (h, k)[i % 2], 4, side=(-np.sin(v), 0, np.cos(v)), fold=40)
    # the coat: two rows of long locks along the flanks, a beard and the hair on the head
    for row, (y0, l, w, n) in enumerate(((2.75, 1.7, 1.16, 11), (3.45, 1.25, 1.2, 10))):
        n = n if fine else 7
        for i in range(n): z = -2.5 + 4.2 * i / (n - 1); b = np.interp(z, [-2.6, -1.5, -0.3, 0.8, 1.7], [0.86, 1.06, 1.12, 1.1, 0.92]) * w / 1.12; y = y0 + 0.13 * (z + 0.5) + 0.1 * (i % 2); m = l * r.uniform(0.82, 1.12); q = 2.3 / n; S.loft([(b * 0.86, y + 0.45, z), (b * 1.02, y - 0.2 * m, z - 0.03), (b * 0.98, y - 0.62 * m, z - 0.08), (b * 0.86, y - m, z - 0.2)], [q, 1.25 * q, 0.85 * q, 0.01], [0.09, 0.13, 0.09, 0.01], ((d, k, d, k), (k, h, k, h))[row][i % 4], 4, side=(0, 0, 1), fold=40)
    for i in range(4 if fine else 2): S.loft([(0.42 + 0.03 * i, 2.75 - 0.05 * i, 2.75 - 0.35 * i), (0.46, 2.2, 2.7 - 0.35 * i), (0.36, 1.65 - 0.1 * (i % 2), 2.6 - 0.35 * i)], [0.24, 0.2, 0.01], [0.1, 0.08, 0.01], (d, k)[i % 2], 4, side=(0, 0, 1), fold=40)
    for i in range(4 if fine else 3): v = 0.25 + i * 0.75; S.loft([(0.1 * np.sin(v), 5.45, 1.98), (0.5 * np.sin(v), 5.3, 2.0 + 0.5 * np.cos(v)), (0.72 * np.sin(v), 4.72, 2.12 + 0.72 * np.cos(v))], [0.14, 0.24, 0.01], [0.08, 0.1, 0.01], (h, '#a87848')[i % 2], 4, side=(np.cos(v), 0, -np.sin(v)), fold=40)
    S.pair = False; S.loft([(0, 3.1, -2.95), (0, 2.4, -3.25), (0, 1.8, -3.25), (0, 1.35, -3.2)], [0.13, 0.08, 0.14, 0.01], None, [k, d, d], S.n(6, 4), fold=60)
ICO = None
def rock(S, p, r, c, seed, face=(0, 0, 1), rough=0.16, fold=12):
    """A chunk of rock with 20 flat sides, half sizes r (across, up, along `face`), its third size along `face`."""
    f = (1 + 5 ** 0.5) / 2; V = np.array([(a, b * f, 0) for a in (-1, 1) for b in (-1, 1)] + [(0, a, b * f) for a in (-1, 1) for b in (-1, 1)] + [(b * f, 0, a) for a in (-1, 1) for b in (-1, 1)]) / 1.9; g = np.random.default_rng(seed); global ICO
    if ICO is None: ICO = [(i, j, k) for i in range(12) for j in range(i + 1, 12) for k in range(j + 1, 12) if all(abs(np.linalg.norm(V[a] - V[b]) - 2 / 1.9) < 1e-6 for a, b in ((i, j), (j, k), (i, k)))]; ICO = [t if np.dot(np.cross(V[t[1]] - V[t[0]], V[t[2]] - V[t[0]]), V[t[0]]) > 0 else t[::-1] for t in ICO]
    z = np.array(face, float); z /= np.linalg.norm(z); x = np.cross((0, 1, 0) if abs(z[1]) < 0.9 else (0, 0, 1), z); x /= np.linalg.norm(x); y = np.cross(z, x); Q = V * (1 + g.uniform(-rough, rough, (12, 1))) * np.array(r); Q = np.sign(Q) * np.minimum(np.abs(Q), 0.86 * np.array(r)); return S.add(np.array(p) + Q @ np.array([x, y, z]), ICO, [c if isinstance(c, str) else c[int(g.integers(len(c)))]] * 20, fold)
def crag(S, P, R, c, seed, n=8, side=(1, 0, 0), fold=14):
    """A limb of rock between two joints: rough edges, cut off corners; the gaps between such pieces show what is inside."""
    g = np.random.default_rng(seed); a, b = np.array(P, float); L = [a, a + 0.14 * (b - a), a + 0.55 * (b - a), b - 0.12 * (b - a), b]; W = [0.72 * R[0], R[0], 0.55 * R[0] + 0.55 * R[1], R[1], 0.74 * R[1]]; m = len(S.parts); S.loft(L, W, None, c, n, side=side, fold=fold)
    for i in range(m, len(S.parts)): Q, T, K, f = S.parts[i]; M = Q.mean(0); S.parts[i] = (M + (Q - M) * (1 + g.uniform(-0.09, 0.09, (len(Q), 1))), T, K, f)
@model
def titan(S):
    """A titan of basalt plates around a glowing body who climbs out of the lava; 26 m high, with a crown of columns."""
    k, d, a, hot = '#423a3d', '#2f292d', '#5c5151', '#ff9a34'; fine = S.q > 0.8; r = np.random.default_rng(21); tone = (k, d, a, k); n = S.n(14, 9)
    S.loft([(0, -1.5, -1), (0, 3, -1), (0, 8, -1), (0, 12.5, -0.6), (0, 16, -0.3), (0, 18.4, 0.6), (0, 20.5, 2.0)], [6.4, 5.2, 4.4, 6.0, 5.6, 2.2, 1.8], [4.4, 3.5, 3.0, 3.6, 3.0, 1.9, 1.6], hot, n, fold=70, caps=False)
    # plates of rock in rows around the body
    for row, (y, w, t, m, h) in enumerate(((0.7, 6.5, 4.6, 8, 2.6), (4.6, 5.4, 3.9, 7, 2.45), (8.4, 4.9, 3.6, 7, 2.35))):
        for i in range(m):
            v = (i + 0.5 * (row % 2)) / m * 2 * np.pi; s = 2 * np.pi * (w + t) / 2 / m * 0.72
            if not fine and abs(np.cos(v / 2)) < 0.3: continue
            rock(S, (w * np.sin(v), y + r.uniform(-0.2, 0.2), -1 + t * np.cos(v)), (s, h, 1.25), tone, 100 * row + i, (np.sin(v) / w, 0.03, np.cos(v) / t))
    for q in (-1, 1):
        rock(S, (2.95 * q, 14.0, 2.5), (3.7, 3.1, 1.6), a, 50 + q, (0.42 * q, 0.12, 1)); rock(S, (1.75 * q, 11.0, 2.3), (2.1, 1.7, 1.1), k, 60 + q, (0.25 * q, -0.1, 1)); rock(S, (4.6 * q, 11.0, 1.2), (2.0, 1.9, 1.1), d, 63 + q, (0.8 * q, 0, 1)); rock(S, (2.8 * q, 17.4, 0.6), (2.9, 1.5, 2.4), d, 70 + q, (0.2 * q, 0.3, 1)); rock(S, (3.2 * q, 13.6, -3.5), (3.9, 4.0, 1.6), k, 80 + q, (0.4 * q, 0.1, -1)); rock(S, (6.0 * q, 12.0, -0.6), (3.0, 3.2, 1.7), d, 85 + q, (q, 0.0, 0.2))
        rock(S, (7.5 * q, 16.0, 0.2), (3.0, 2.6, 2.9), a, 90 + q, (0.6 * q, 0.5, 0.6), 0.12)
        # columns of basalt grow from the shoulders
        for i, (u, w, h, e) in enumerate(((6.0, -1.6, 4.6, 0.85), (7.6, -2.0, 3.4, 0.8), (8.8, -1.0, 2.4, 0.7), (6.9, -3.2, 5.4, 0.8), (5.0, -3.0, 3.6, 0.7))[:5 if fine else 3]): S.loft([(u * q, 16.0, w), ((u + 0.12 * h) * q, 17.6 + h, w - 0.25 * h)], [e, e * 0.94], None, (d, k, a)[i % 3], 6, fold=20)
    # arms: glowing cores under pieces of rock; one rests on the lava, one is raised
    def limb(P, R, K):
        S.loft(P, [0.62 * v for v in R], None, hot, 7, rings=len(P) * 2, side=(0.1, 0.2, 1), fold=70)
        for i in range(len(P) - 1): crag(S, (P[i], P[i + 1]), (R[i], R[i + 1]), (k, a, d)[i % 3], K + i, 8 if fine else 7, (0.1, 0.2, 1))
    A = [np.array(v, float) for v in ((8.6, 15.0, 0.6), (11.9, 11.6, 3.2), (12.6, 5.9, 8.0), (11.9, 1.6, 10.4))]; gap = lambda a, b, u, v: (a + (b - a) * u, a + (b - a) * v)
    B = [np.array(v, float) for v in ((-8.6, 15.4, 0.4), (-13.2, 17.4, 2.6), (-14.0, 23.6, 5.0), (-14.1, 26.4, 5.8))]
    for L, R, K in ((A, (2.5, 2.35, 2.2, 1.9), 200), (B, (2.5, 2.35, 2.1, 1.8), 220)):
        S.loft(L, [0.66 * v for v in R], None, hot, 7, rings=9, side=(0.1, 0.2, 1), fold=70)
        for i in range(2): crag(S, gap(L[i], L[i + 1], 0.1, 0.94), (R[i], R[i + 1] * 1.05), (k, a)[i], K + i, 8 if fine else 7, (0.1, 0.2, 1))
        rock(S, L[1], (2.0, 2.0, 2.0), d, K + 5, L[1] - (L[0] + L[2]) / 2)
    crag(S, ((12.1, 2.9, 9.7), (11.75, 0.9, 12.0)), (2.2, 2.35), k, 240, 8, (1, 0, 0)); crag(S, ((-14.1, 25.0, 5.4), (-14.2, 28.1, 6.5)), (2.0, 2.25), k, 241, 8, (1, 0, 0))
    for i in range(4): x = 10.1 + 1.25 * i; crag(S, ((x, 1.5, 12.2), (x - 0.2, 1.9, 14.0)), (0.72, 0.66), a, 250 + i, 6); crag(S, ((x - 0.2, 1.7, 14.2), (x - 0.3, 0.2, 15.5)), (0.64, 0.46), k, 255 + i, 6)
    for i in range(4): x = -15.9 + 1.2 * i; e = (i - 1.5) * 0.16; crag(S, ((x, 28.2, 6.8), (x + e, 30.2, 7.5)), (0.68, 0.62), a, 260 + i, 6); crag(S, ((x + e, 30.4, 7.6), (x + 1.5 * e, 31.8, 8.9)), (0.6, 0.42), k, 265 + i, 6)
    crag(S, ((-12.4, 26.4, 6.6), (-11.2, 27.9, 7.4)), (0.8, 0.7), a, 270, 6); crag(S, ((-11.1, 28.1, 7.5), (-11.0, 29.4, 8.3)), (0.66, 0.44), k, 271, 6); crag(S, ((9.6, 1.9, 10.6), (8.5, 0.9, 11.8)), (0.8, 0.66), a, 272, 6)
    # the head: skull, cheeks and jaw apart, with fire in the eyes and between the teeth
    S.loft([(0, 18.6, 2.6), (0, 20.0, 3.4), (0, 21.6, 3.4), (0, 23.0, 3.0)], [1.5, 1.95, 1.95, 1.4], [1.5, 1.85, 1.75, 1.3], hot, 9, fold=70); S.loft([(0, 22.2, 2.6), (0, 22.9, 2.9), (0, 24.3, 2.6), (0, 25.2, 2.0)], [2.3, 2.6, 2.2, 1.0], [2.3, 2.75, 2.1, 0.9], k, 9, 2.6, fold=16)
    S.loft([(0, 17.9, 4.0), (0, 18.7, 4.2), (0, 19.45, 4.0)], [1.0, 1.75, 1.9], [0.9, 1.6, 1.55], a, 8, 2.8, fold=16); rock(S, (0, 21.3, 5.35), (0.55, 0.95, 0.65), a, 281, (0, 0.2, 1), 0.08); S.pair = True
    rock(S, (1.5, 20.65, 4.5), (1.35, 0.95, 1.2), a, 282, (0.55, 0.1, 1), 0.08); rock(S, (1.25, 22.55, 5.0), (1.6, 0.62, 1.0), d, 283, (0.3, 0.3, 1), 0.06); rock(S, (2.1, 21.2, 2.7), (1.9, 2.3, 0.9), d, 284, (1, 0, 0.15), 0.08)
    for i in range(3): S.loft([(0.32 + 0.52 * i, 19.3, 5.55 - 0.18 * i * i), (0.32 + 0.52 * i, 20.0 - 0.1 * i, 5.6 - 0.18 * i * i)], [0.2, 0.07], None, '#8a7c74', 4, fold=20)
    for i, (v, h, e) in enumerate(((0.0, 4.6, 0.62), (0.5, 3.9, 0.58), (1.0, 3.1, 0.55), (1.55, 2.4, 0.5), (2.2, 2.9, 0.55), (2.8, 3.6, 0.55))[:6 if fine else 4]): S.loft([(1.75 * np.sin(v), 24.0, 2.3 + 1.75 * np.cos(v)), (2.35 * np.sin(v), 24.6 + h, 2.2 + 2.35 * np.cos(v) - 0.12 * h)], [e, e * 0.92], None, (d, k)[i % 2], 6, fold=20)
    S.pair = False
@model
def great_tree(S):
    """A tree of the giants' age: strands that wind around each other, run out into roots below and into boughs above; 38 m to the ends of the boughs."""
    B = ['#7a583a', '#664a30', '#8a6644', '#5a4029']; moss, moss2 = '#6f9a3c', '#557f33'; fine = S.q > 0.8; r = np.random.default_rng(12); m = 10 if fine else 8
    S.loft([(0, -1, 0), (0, 5, 0), (0, 14, 0), (0, 24, 0), (0, 31, 0)], [4.2, 3.3, 2.8, 2.3, 1.9], None, B[3], S.n(12, 8), fold=70, caps=(-1,))
    for i in range(m):
        a = i / m * 2 * np.pi; w = r.uniform(0.9, 1.3); l = r.uniform(9.5, 12.5) if i % 2 else r.uniform(6.5, 8.5); P = [(l * np.sin(a - 0.16), -1.6, l * np.cos(a - 0.16)), (l * 0.68 * np.sin(a - 0.06), 0.4 + 0.3 * (i % 2), l * 0.68 * np.cos(a - 0.06)), (5.3 * np.sin(a + 0.03), 2.0 + 0.9 * (i % 2), 5.3 * np.cos(a + 0.03))]; R = [0.25, 0.85, 1.25]
        for h in (6.5, 12, 18, 24, 29.5): e = a + w * h / 28; q = 3.9 - 1.55 * h / 29 + 0.25 * (i % 2); P.append((q * np.sin(e), h, q * np.cos(e))); R.append((1.5 - 0.55 * h / 29) * (1.12 if i % 2 else 0.92) * (10 / m) ** 0.5)
        c = B[i % 3]; S.loft(P, R, None, c, S.n(8, 5), rings=17 if fine else 12, side=(np.cos(a), 0, -np.sin(a)), fold=50, caps=False)
        X = curve(np.column_stack([P, R]), 40) # cushions of moss lie on the roots
        for e, w in (((9, 0.95), (13, 1.15), (17, 0.8)) if fine else ((12, 1.25),)): o = X[e]; f = np.array((np.sin(a), 1.3, np.cos(a))); f /= np.linalg.norm(f); rock(S, o[:3] + f * o[3] * 0.92, (w * o[3] ** 0.3, 1.25 * w, 0.3), (moss, moss2), 300 + 7 * i + e, f, 0.12, 30)
    for i in range(7):
        a = i * 0.9 + 0.2; u, v = np.sin(a), np.cos(a); y = 23 + i * 0.7; T = (v, 0, -u); c = B[i % 3]; S.loft([(1.0 * u, y - 1, 1.0 * v), (4.6 * u, y + 3.6, 4.6 * v), (9.2 * u, y + 7.6, 9.2 * v), (13.6 * u, y + 13, 13.6 * v)], [1.7, 1.3, 0.85, 0.3], None, c, S.n(8, 5), rings=8 if fine else 5, side=T, fold=60); S.loft([(4.8 * u, y + 3.8, 4.8 * v), (7.6 * u + 2.8 * v, y + 8.6, 7.6 * v - 2.8 * u), (8.8 * u + 5.8 * v, y + 14, 8.8 * v - 5.8 * u)], [0.85, 0.6, 0.2], None, B[(i + 1) % 3], S.n(7, 5), rings=6 if fine else 4, side=T, fold=60); S.loft([(8.6 * u, y + 7.2, 8.6 * v), (11 * u - 2.6 * v, y + 9.6, 11 * v + 2.6 * u), (12.6 * u - 4.6 * v, y + 13, 12.6 * v + 4.6 * u)], [0.62, 0.42, 0.12], None, c, S.n(6, 4), side=T, fold=60)
    # a hollow with a thick rim, and shelves of fungus that climb around the trunk
    S.tree(); S.out = 14; spot(S, (0, 9.2, 0), (0, 0, 1), 1.35, '#1a100a', 0.18, 10 if fine else 8, 0, 0.72, 1); b = np.arange(12) / 12 * 2 * np.pi; S.loft([(1.12 * np.cos(v), 9.2 + 1.55 * np.sin(v), 4.55 - 0.25 * np.cos(v) ** 2) for v in np.append(b, 0)], 0.36, None, B[2], 5, side=(0, 0, 1), fold=60, caps=False)
    for i in range(11 if fine else 7):
        e = 1.2 + i * 0.52; h = 3.6 + i * 1.5; q = 4.75 - 1.5 * h / 29; w = 1.25 - 0.05 * i; v = np.linspace(-1.35, 1.35, 7 if fine else 5); U, V = np.array((np.sin(e), 0, np.cos(e))), np.array((np.cos(e), 0, -np.sin(e))); c = ('#f0a24a', '#e8c07a', '#d8743a')[i % 3]; O = [U * (q + w * np.cos(t) * 0.95) + V * w * np.sin(t) + np.array((0, h, 0)) for t in v] + [U * (q - 0.9) + V * s * w * 0.5 + np.array((0, h, 0)) for s in (1, -1)]; S.plate(O, 0.3, c, '#fbe8c4')
@model
def merherald(S):
    """A guard of the sea with a tail of scales, a golden helmet with a coral crest and a great conch; 3.2 m."""
    s, t, t2, g, h, b = '#7fcaa8', '#1f8796', '#2fa3a8', '#ecb94a', '#f0643c', '#2f5cae'; fine = S.q > 0.8; n = S.n(14, 8); X = curve([(1.46, 0, 0.215, 0.165), (1.15, 0.05, 0.25, 0.21), (0.78, 0.07, 0.225, 0.2), (0.45, -0.04, 0.18, 0.17), (0.27, -0.36, 0.135, 0.13), (0.31, -0.76, 0.095, 0.09), (0.55, -1.08, 0.055, 0.05)], 19 if fine else 12)
    S.loft(np.column_stack([0 * X[:, 0], X[:, 0], X[:, 1]]), X[:, 2], X[:, 3], lambda i, a, m: (t, t2)[(i + int(a / (2 * np.pi) * n)) % 2], n, fold=70); S.pair = True
    S.plate([(0.0, 0.5, -1.02), (0.0, 0.62, -1.18), (0.2, 0.98, -1.5), (0.52, 1.16, -1.72), (0.46, 0.92, -1.56), (0.54, 0.8, -1.5), (0.36, 0.7, -1.34), (0.3, 0.58, -1.24)], 0.035, g, h); S.plate([(0.2, 0.98, 0.0), (0.42, 0.78, -0.22), (0.4, 0.68, -0.16), (0.46, 0.56, -0.14), (0.34, 0.6, -0.02), (0.2, 0.74, 0.04)], 0.03, g, h); S.pair = False
    top = torso(S, 1.42, 0.33, b, 0, g); collar(S, (0, top + 0.06, 0.0), 0.11, 0.3, 0.17, [g, (t2, t), g] if fine else [g, t2, g]); S.tree(); S.out = 3
    for i in range(5 if fine else 3): v = (i / (4 if fine else 2) - 0.5) * 2; S.paint([(0.012 * v, 1.55), (0.11 * v + 0.022, 1.74 - 0.03 * v * v), (0.11 * v - 0.022, 1.74 - 0.03 * v * v)] if abs(v) > 0 else [(-0.012, 1.55), (0.012, 1.55), (0.024, 1.75), (-0.024, 1.75)], g, lift=0.012, fine=0)
    S.pair = True; S.loft([(0.27, 2.03, 0), (0.4, 2.05, 0), (0.5, 1.96, 0), (0.53, 1.84, 0)], [0.08, 0.15, 0.15, 0.09], [0.05, 0.08, 0.07, 0.03], [g, '#fbe0a0', g], S.n(10, 6), side=(0, 0, 1), fold=30); S.pair = False
    # arms: both hands hold the conch
    for q, L in ((1, [(0.4, 1.94, 0.0), (0.53, 1.72, 0.12), (0.5, 1.7, 0.3), (0.28, 1.98, 0.5), (0.12, 2.2, 0.62)]), (-1, [(-0.4, 1.94, 0.0), (-0.55, 1.76, 0.2), (-0.48, 1.78, 0.46), (-0.24, 2.08, 0.74), (-0.12, 2.24, 0.9)])): S.loft(L, [0.085, 0.09, 0.075, 0.062, 0.045], None, s, S.n(9, 6), rings=10 if fine else 6, side=(0, 0.4, 1), fold=70); a, e = np.array(L[2]), np.array(L[3]); S.loft([a + (e - a) * 0.25, a + (e - a) * 0.8], [0.088, 0.075], None, g, S.n(9, 6), side=(0, 0.4, 1), fold=30); S.ball(L[4], (0.065, 0.06, 0.075), s, 7, 5)
    # head and helmet with a crest like the fin of a scorpionfish
    S.loft([(0, 2.02, 0.0), (0, 2.26, 0.02)], [0.1, 0.095], None, s, S.n(9, 6), fold=70, caps=False); S.loft([(0, 2.24, 0.06), (0, 2.3, 0.05), (0, 2.42, 0.04), (0, 2.56, 0.03), (0, 2.66, 0.02)], [0.07, 0.125, 0.16, 0.165, 0.14], [0.09, 0.15, 0.17, 0.17, 0.14], s, S.n(12, 8), 2.3, fold=70)
    S.loft([(0, 2.5, 0.0), (0, 2.56, 0.0), (0, 2.7, 0.0), (0, 2.82, -0.01), (0, 2.88, -0.02)], [0.192, 0.2, 0.185, 0.11, 0.02], [0.2, 0.205, 0.19, 0.11, 0.02], [h, g, g, g], S.n(14, 8), fold=40); C = [(2.6, 0.2), (2.86, 0.3), (2.84, 0.18), (3.12, 0.14), (3.02, 0.0), (3.2, -0.16), (3.0, -0.2), (3.02, -0.46), (2.84, -0.34), (2.72, -0.6), (2.6, -0.36), (2.36, -0.56), (2.4, -0.2), (2.7, -0.12)]; S.plate([(0.018, y, z) for y, z in C], 0.036, h, g)
    S.pair = True; S.ball((0.07, 2.46, 0.185), (0.035, 0.03, 0.025), '#f6fbf4', 7, 5); S.ball((0.07, 2.46, 0.208), (0.018, 0.02, 0.012), '#101820', 6, 5); S.plate([(0.15, 2.48, 0.0), (0.34, 2.62, -0.08), (0.27, 2.48, -0.06), (0.33, 2.36, -0.08), (0.15, 2.38, 0.0)], 0.025, t2, g); S.loft([(0.12, 2.42, -0.12), (0.17, 2.1, -0.2), (0.13, 1.7, -0.26), (0.18, 1.4, -0.32)], [0.075, 0.08, 0.06, 0.01], [0.05, 0.05, 0.04, 0.01], h, S.n(7, 5), rings=6, fold=60); S.pair = False
    S.loft([(0, 2.34, 0.2), (0, 2.31, 0.42), (0, 2.33, 0.68), (0, 2.44, 0.96), (0, 2.66, 1.2), (0, 2.84, 1.32), (0, 2.86, 1.335)], [0.028, 0.055, 0.1, 0.17, 0.25, 0.29, 0.2], None, ['#fbead0', '#f0b890', '#fbead0', '#f0b890', '#fbead0', '#e8705e'], S.n(12, 8), fold=40)
    for i in range(6 if fine else 4): v = i * 1.05; z = 0.72 + 0.075 * i; e = 0.11 + 0.024 * i; o = np.array((e * np.cos(v), 2.36 + 0.055 * i + e * np.sin(v) * 0.8, z)); w = np.array((np.cos(v), np.sin(v) * 0.8 + 0.2, -0.35)); S.loft([o, o + 0.13 * w], [0.04, 0.004], None, '#fbead0', 5, side=(0, 0, 1), fold=30)

if __name__ == '__main__':
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for n, f in M.items():
        if not names or n in names:
            for q, tail in ((1.0, ''), (0.42 if n[:4] in ('fan_', 'pers') else 0.62, '-far')) + (((0.36, '-tiny'),) if n in ('sphinx', 'king') else ((0.2, '-tiny'),) if n[:4] in ('fan_', 'pers') else ()): S = Statue(q); f(S); S.save(n.replace('_', '-') + tail)
