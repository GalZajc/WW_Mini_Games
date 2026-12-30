"""Compares sim.py with games played by the real rules (verify.mjs): python verify.py file"""
import json, sys
import numpy as np
import sim as M
names = ['x', 'z', 'a', 'vx', 'vz', 'w', 'y', 'vy', 'air']; cols = [M.X, M.Z, M.A, M.VX, M.VZ, M.W, M.Y, M.VY, M.AIR]; worst = 0.0; view = 0.0; views = 0; falls = 0; steps = 0; off = 0
for g, game in enumerate(json.load(open(sys.argv[1]))):
    S = game['S']; n = len(game['start']); planes = game['planes']; C = np.zeros((1, n, M.NF)); P = np.zeros((1, M.NP)); PL = np.zeros((1, max(1, len(planes)), 3)); CN = np.array([len(planes)]); G = np.zeros((1, M.WAVES, 4)); fell = np.zeros(n)
    if planes: PL[0] = planes
    for k, v in [(M.SIZE, 'size'), (M.TOP, 'top'), (M.FR, 'fr'), (M.THRUST, 'thrust'), (M.TANK, 'tank'), (M.REFILL, 'refill'), (M.HEIGHT, 'height'), (M.BOUNCE, 'bounce'), (M.L, 'l'), (M.WI, 'w')]: P[0, k] = S[v]
    P[0, M.COUNT] = P[0, M.LEFT] = n; C[0, :, M.FILL] = 1; C[0, :, M.BY] = -1; C[0, :, cols] = np.array(game['start'])[:, :9].T; C[0, :, M.ALIVE] = 1; most = 0.0
    for t, (act, state) in enumerate(zip(game['acts'], game['states'])):
        for i in range(n):
            c = C[0, i]
            if c[M.ALIVE]: c[M.THR] = act[i][0] - 1; c[M.STE] = M.STEERS[act[i][1]]; c[M.BOOST] = act[i][2]; M.fly(c, act[i][3] > 0)
        for s in range(M.SUB): M.physics(C, P, PL, CN, G, 0, fell, fell * 0)
        want = np.array(state); live = want[:, 9] > 0; steps += 1
        if (live != (C[0, :, M.ALIVE] > 0)).any(): off += 1; print('game', g, 'step', t, 'other cars left'); break
        if live.any(): most = max(most, np.abs(C[0][live][:, cols] - want[live][:, :9]).max())
        if most > 1e-3: print('game', g, 'step', t, 'differs by', most); off += 1; break
        P[0, M.LEFT] = (C[0, :, M.ALIVE] > 0).sum()
        for q in game['seen']:
            if q['t'] == t:
                for i, w in enumerate(q['cars']):
                    if w and C[0, i, M.ALIVE]: me = np.zeros(M.NSELF); ot = np.zeros((8, M.NOTHER)); m = M.observe(C, P, PL, CN, G, 0, i, me, ot); view = max(view, np.abs(me - w['me']).max(), np.abs(ot[:m].ravel() - w['others']).max() if m else 0); views += 1
    falls += int((C[0, :, M.ALIVE] == 0).sum()); worst = max(worst, most)
print(f'{steps} decisions, {falls} falls, largest difference {worst:.2e}, {off} games differ; {views} views, largest difference {view:.2e}')
