"""How strong the drivers of a run became: saved drivers against each other, then a curve of their strength (Elo) over the learning.

python tournament.py folder [folder …] --most 20 --seconds 60     folders are searched for policy_*.pt; progress.csv beside them says how much each had learned
Writes OUTPUT/tournament_<time>: config.json, pairs.csv (who outlasted whom), strength.csv, strength.png, and history.png of the whole learning.
"""
import argparse, csv, json, time
from pathlib import Path
import numpy as np, torch
import sim
from brain import Net, rows as others_of, sample
HERE = Path(__file__).resolve().parent; T = argparse.ArgumentParser(); T.add_argument('folders', nargs='+'); T.add_argument('--most', type=int, default=20); T.add_argument('--seconds', type=float, default=60); T.add_argument('--games', type=int, default=2048); T.add_argument('--seed', type=int, default=7); T.add_argument('--parts', type=int, default=8); args = T.parse_args()
line = 0.8  #LINETHICKNESS
dot = 3.0   #DOT SIZE
dev = 'cuda' if torch.cuda.is_available() else 'cpu'; torch.manual_seed(args.seed); rng = np.random.default_rng(args.seed); out = HERE / 'OUTPUT' / f"tournament_{time.strftime('%Y-%m-%d_%H-%M-%S')}"; out.mkdir(parents=True)

logs = {}; found = []
for f in args.folders:
    for p in sorted(Path(f if Path(f).is_absolute() else HERE / f).rglob('policy_*.pt')):
        if p.parent not in logs: logs[p.parent] = [r for r in csv.DictReader(open(p.parent / 'progress.csv'))]
        L = logs[p.parent]; it = int(p.stem.split('_')[1])
        if L: found.append((float(np.interp(it, [float(r['iteration']) for r in L], [float(r['million_decisions']) for r in L])), p))
found = sorted({round(m, 1): (m, p) for m, p in found}.values(), key=lambda q: q[0])
if len(found) > args.most: found = [found[i] for i in sorted({round(i) for i in np.geomspace(1, len(found), args.most) - 1} | {len(found) - 1})] if len(found) > 3 * args.most else [found[round(i)] for i in np.linspace(0, len(found) - 1, args.most)]
K = len(found); print(K, 'drivers:', ', '.join(f'{m:.0f}M' for m, _ in found), flush=True); nets = []
for _, p in found: S = torch.load(p, map_location=dev); n = Net(12, S['a.weight'].shape[0], S['c.weight'].shape[0]).to(dev); n.load_state_dict(S); nets.append(n)
(out / 'config.json').write_text(json.dumps({**vars(args), 'policies': [[m, str(p)] for m, p in found]}, indent=2), encoding='utf-8')

E, N = args.games, 8; games = sim.Games(E, N, sim.load_shapes(HERE / 'shapes.json'), args.seed, 1.0, 0.0, 0, 0, 0, 0, 0, 1, 0, 0.0); who = rng.integers(K, size=(E, N)); fell = np.full((E, N), np.inf); beat = np.zeros((args.parts, K, K)); clock = np.zeros(E); began = time.time(); seen = 0
def settle(e, n):
    """Everybody outlasted those who fell before."""
    part = seen % args.parts
    for i in range(n):
        for j in range(n):
            if fell[e, i] > fell[e, j] and who[e, i] != who[e, j]: beat[part, who[e, i], who[e, j]] += 1
with torch.no_grad():
    while time.time() - began < args.seconds:
        n, m = games.gather(); up = lambda a, k: torch.from_numpy(a[:k]).to(dev); slot, num, me, ot = up(games.slot, n), up(games.num, n), up(games.me, n), up(games.others, m); first = num.cumsum(0) - num; w = torch.from_numpy(who.ravel()).to(dev)[slot]; act = torch.zeros((E * N, 4), dtype=torch.int64, device=dev)
        for k in range(K):
            j = (w == k).nonzero()[:, 0]
            if len(j): act[slot[j]] = sample(nets[k](me[j], ot[others_of(first, num, j)], num[j]).float() / 0.5)[0]  # as in the game: rather the best choice than any
        games.act[:] = act.view(E, N, 4).cpu().numpy(); cars = games.P[:, sim.COUNT].astype(int); games.step(); clock += 1; down = (games.reward < 0) & (games.done > 0); fell[down] = np.broadcast_to(clock[:, None], down.shape)[down]
        for e in np.nonzero(games.stat[:, 0])[0]: settle(e, cars[e]); seen += 1; who[e] = rng.integers(K, size=N); fell[e] = np.inf; clock[e] = 0

def strength(W):
    """Elo by maximum likelihood, with a weak pull to the middle."""
    r = np.zeros(K); n = W + W.T
    for _ in range(4000): p = 1 / (1 + 10 ** ((r[None] - r[:, None]) / 400)); r += 300 * ((W - n * p).sum(1) / np.maximum(1, n.sum(1))) - 1e-4 * r
    return r - r[0]
R = strength(beat.sum(0)); parts = np.array([strength(np.delete(beat, i, 0).sum(0)) for i in range(args.parts)]); err = np.sqrt((args.parts - 1) * parts.var(0)); X = np.array([m for m, _ in found]) / 1e3; print(seen, 'games')
with open(out / 'pairs.csv', 'w', newline='') as f: w = csv.writer(f); w.writerow(['outlasted / fell before'] + [f'{m:.0f}M' for m, _ in found]); [w.writerow([f'{m:.0f}M', *map(int, q)]) for (m, _), q in zip(found, beat.sum(0))]
with open(out / 'strength.csv', 'w', newline='') as f: w = csv.writer(f); w.writerow(['billion_decisions', 'elo', 'error', 'file']); [w.writerow([round(x, 4), round(a, 1), round(b, 1), str(p)]) for x, a, b, (_, p) in zip(X, R, err, found)]; print('\n'.join(f'{x:8.3f} G  {a:7.0f} +- {b:.0f}' for x, a, b in zip(X, R, err)))
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
fig, ax = plt.subplots(figsize=(7, 4.2)); ax.errorbar(X, R, err, lw=line, marker='o', ms=dot, elinewidth=0.7 * line, capsize=dot * 0.6); ax.set_xlabel(r'decisions [$10^9$]'); ax.set_ylabel(r'strength $\Delta\mathrm{Elo}$'); ax.grid(lw=0.4 * line, alpha=0.5); fig.tight_layout(); fig.savefig(out / 'strength.png', dpi=160); plt.close(fig)
P = [('wins_simple', r'games won against simple drivers'), ('game_s', r'length of a game $t$ [s]'), ('pushed', r'falls after a push'), ('speed', r'speed $v$ [m/s]'), ('turbo', r'share of time with turbo'), ('flying', r'share of time in the air'), ('edge', r'distance from the edge [m]'), ('steering_changes', r'steering changes [s$^{-1}$]'), ('entropy', r'entropy $H$')]; fig, ax = plt.subplots(3, 3, figsize=(12, 8), sharex=True)
for a, (k, label) in zip(ax.flat, P):
    for L in logs.values():
        q = [(float(r['million_decisions']) / 1e3, float(r[k])) for r in L if r.get(k) not in (None, '')]
        if q: a.plot(*zip(*q), lw=line, color='C0')
    a.set_ylabel(label); a.grid(lw=0.4 * line, alpha=0.5)
[a.set_xlabel(r'decisions [$10^9$]') for a in ax[2]]; fig.tight_layout(); fig.savefig(out / 'history.png', dpi=140); print('finished', out)
