"""Learns drivers for Cliff Bumpers by games against each other (PPO). All settings are in config.json.

python train.py                          learns for `hours`; 0 hours: until a file STOP appears in the folder of the run, then it saves everything and ends
python train.py --hours 0.02 --name try  a short run to measure the speed
python train.py --resume folder --start 0.2 --hours 2   goes on from the newest state in a folder of an earlier run, of which a fifth was done
Every run writes OUTPUT/<name>_<time>: config.json (settings, seed, versions), progress.csv, progress.png, state.pt, policy_*.pt.
"""
import argparse, csv, json, os, platform, sys, time
from pathlib import Path
HERE = Path(__file__).resolve().parent; T = argparse.ArgumentParser(); T.add_argument('--hours', type=float); T.add_argument('--name', default='drivers'); T.add_argument('--resume'); T.add_argument('--start', type=float, default=0.0); T.add_argument('--set', nargs='*', default=[]); args = T.parse_args()
cfg = json.loads((HERE / 'config.json').read_text(encoding='utf-8'))
for kv in args.set: k, v = kv.split('='); cfg[k] = type(cfg[k])(float(v))
if args.hours is not None: cfg['hours'] = args.hours
os.environ.setdefault('NUMBA_NUM_THREADS', str(min(cfg['threads'], os.cpu_count())))
import numpy as np, torch
import sim
from brain import Net, judge, rows as others_of, sample

dev = 'cuda' if torch.cuda.is_available() else 'cpu'
if os.environ.get('RUN_ON_GAREY_REQUIRE_GPU') == '1' and dev != 'cuda': sys.exit('The graphics card is not available.')
torch.manual_seed(cfg['seed']); torch.backends.cuda.matmul.allow_tf32 = True; torch.backends.cudnn.allow_tf32 = True
E, N, R, K = cfg['envs'], cfg['cars'], cfg['rollout'], cfg['opponents']; out = HERE / 'OUTPUT' / f"{args.name}_{time.strftime('%Y-%m-%d_%H-%M-%S')}"; out.mkdir(parents=True)
(out / 'config.json').write_text(json.dumps({**cfg, 'resume': args.resume, 'start': args.start, 'python': platform.python_version(), 'torch': torch.__version__, 'numpy': np.__version__, 'device': torch.cuda.get_device_name() if dev == 'cuda' else 'cpu'}, indent=2), encoding='utf-8')
games = sim.Games(E, N, sim.load_shapes(HERE / 'shapes.json'), cfg['seed'], cfg['share_self'], cfg['share_past'], cfg['push'], cfg['living'], cfg['draw'], cfg['risk'], cfg['bump'], cfg['gamma'], cfg['calm'], cfg['uneven'])
actor = Net(12, cfg['encoder'], cfg['hidden']).to(dev); critic = Net(1, cfg['encoder'], cfg['hidden'], 1.0).to(dev); opt = torch.optim.Adam([*actor.parameters(), *critic.parameters()], lr=cfg['lr'], eps=1e-5, fused=dev == 'cuda'); scaler = torch.amp.GradScaler(enabled=dev == 'cuda'); half = lambda: torch.autocast('cuda', torch.float16, enabled=dev == 'cuda'); pool = [{k: v.detach().clone() for k, v in actor.state_dict().items()}]; it = 0; total = 0; spent = 0.0
if args.resume:
    s = torch.load(sorted((Path(args.resume) if Path(args.resume).is_absolute() else HERE / args.resume).rglob('state.pt'))[-1], map_location=dev); actor.load_state_dict(s['actor']); critic.load_state_dict(s['critic']); opt.load_state_dict(s['opt']); pool = s['pool']; it = s['it']; total = s['total']
past = [Net(12, cfg['encoder'], cfg['hidden']).to(dev) for _ in range(K)]; rng = np.random.default_rng(cfg['seed'])
def choose():
    for n in past: n.load_state_dict(pool[-1 - int(rng.integers(min(4, len(pool))))] if rng.random() < 0.4 else pool[int(rng.integers(len(pool)))])
choose()
if dev == 'cuda':  # the arrays of the games lie in memory from which the graphics card can fetch them by itself
    PIN = {}
    for k in ('slot', 'num', 'me', 'others', 'reward', 'done', 'kind', 'act'): a = getattr(games, k); PIN[k] = torch.from_numpy(a).pin_memory(); setattr(games, k, PIN[k].numpy())
def up(k, n=None): return (PIN[k][:n].to(dev, non_blocking=True) if dev == 'cuda' else torch.from_numpy(getattr(games, k)[:n]).clone())
clock = dict.fromkeys(('games', 'copy', 'think', 'learn'), 0.0); tick = [time.perf_counter()]
def lap(k):
    if dev == 'cuda' and cfg.get('timing'): torch.cuda.synchronize()
    n = time.perf_counter(); clock[k] += n - tick[0]; tick[0] = n
def fresh(*s, t=torch.float32): return torch.zeros(s, device=dev, dtype=t)
LP, VA, RE, DO = (fresh(R, E * N) for _ in range(4)); group = torch.arange(E, device=dev)[:, None].expand(E, N).flatten() % K
lr = 0.0004; table = open(out / 'progress.csv', 'w', newline=''); log = csv.writer(table); log.writerow(['minutes', 'iteration', 'million_decisions', 'per_second', 'game_s', 'wins_past', 'wins_simple', 'draws', 'entropy', 'kl', 'value_loss', 'reward', 'lr', 'speed', 'turbo', 'flying', 'edge', 'steering_changes', 'pushed']); began = time.time(); saved = began; shown = began; rows = []; count = 0; W = np.zeros((3, 3)); GT = []; LOOKS = []; FALLS = np.zeros(2)

def save(final=False):
    if not all(torch.isfinite(p).all() for p in actor.parameters()): sys.exit('The network has broken numbers; the last saved state is still good.')
    state = {'actor': actor.state_dict(), 'critic': critic.state_dict(), 'opt': opt.state_dict(), 'pool': pool, 'it': it, 'total': total}; torch.save(state, out / 'state.tmp'); os.replace(out / 'state.tmp', out / 'state.pt'); torch.save({k: v.cpu() for k, v in actor.state_dict().items()}, out / f'policy_{it:06d}_{total / 1e6:.0f}M.pt'); table.flush(); draw()

def draw():
    if len(rows) < 3: return
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    line = 0.7  #LINETHICKNESS
    D = np.array(rows, float); fig, ax = plt.subplots(3, 3, figsize=(12, 8), sharex=True)
    for a, (cols, label) in zip(ax.flat, [((5, 6, 7), r'share of games'), ((4,), r'length of a game $t$ [s]'), ((8,), r'entropy $H$'), ((13,), r'speed $v$ [m/s]'), ((14, 15), r'share of time'), ((16,), r'distance from the edge [m]'), ((17,), r'steering changes [s$^{-1}$]'), ((18,), r'falls after a push'), ((10,), r'loss of the value')]):
        for c in cols: a.plot(D[:, 2] / 1e3, D[:, c], lw=line, label={5: 'won against earlier drivers', 6: 'won against simple drivers', 7: 'undecided', 14: 'turbo', 15: 'flying'}.get(c))
        a.set_ylabel(label); a.grid(lw=0.4 * line, alpha=0.5)
    [a.legend(fontsize=7, frameon=False) for a in (ax[0, 0], ax[1, 1])]; [a.set_xlabel(r'decisions [$10^9$]') for a in ax[2]]; fig.tight_layout(); fig.savefig(out / 'progress.png', dpi=130); plt.close(fig)

while True:
    spent = (time.time() - began) / 3600; done = min(1.0, args.start + (1 - args.start) * spent / (cfg['hours'] or cfg['settle']))  # how far the learning step and the randomness have come down
    if cfg['hours'] and done >= 1 or (out / 'STOP').exists(): break
    lr = min(lr, cfg['lr'] + (cfg['lr_end'] - cfg['lr']) * done); ent = cfg['entropy'] + (cfg['entropy_end'] - cfg['entropy']) * done; games.pay[4] = cfg['bump_end'] + (cfg['bump'] - cfg['bump_end']) * max(0.0, 1 - done / 0.4)
    for g in opt.param_groups: g['lr'] = lr
    with torch.no_grad():
        roll = []
        for t in range(R + 1):
            lap('learn' if t == 0 else 'think'); n, m = games.gather(); lap('games'); slot, num, me, ot, kind = up('slot', n), up('num', n), up('me', n), up('others', m), up('kind').flatten()[:]; lap('copy'); first = num.cumsum(0) - num; kind = kind[slot]; j = (kind == sim.LEARNER).nonzero()[:, 0]; at = slot[j]; mine = (me[j], ot[others_of(first, num, j)], num[j])
            with half(): v = critic(*mine)[:, 0].float()
            now = fresh(E * N); now[at] = v
            if t == R: last = now; break
            act = fresh(E * N, 4, t=torch.int64)
            with half(): a, p = sample(actor(*mine).float())
            act[at] = a; VA[t] = now; roll.append((*mine, a, p, at + t * E * N))
            for k in range(K):
                j = ((kind == sim.PAST) & (group[slot] == k)).nonzero()[:, 0]
                if len(j):
                    with half(): act[slot[j]] = sample(past[k](me[j], ot[others_of(first, num, j)], num[j]).float())[0]
            games.act[:] = act.view(E, N, 4).cpu().numpy(); lap('think'); games.step(); lap('games'); RE[t] = up('reward').flatten(); DO[t] = up('done').flatten(); S = games.stat; F = S[S[:, 0] > 0]; GT += list(F[:, 2]); FALLS += F[:, 4:6].sum(0)
            for w, h in ((0, sim.LEARNER), (1, sim.PAST), (2, sim.RAIDER)): q = F[F[:, 3] == h]; W[w] += [len(q), (q[:, 1] == sim.LEARNER).sum(), (q[:, 1] == -1).sum()]
        adv = fresh(R, E * N); g = fresh(E * N)
        for t in reversed(range(R)):
            nv = last if t == R - 1 else VA[t + 1]; go = 1 - DO[t]; d = RE[t] + cfg['gamma'] * nv * go - VA[t]; g = d + cfg['gamma'] * cfg['gae'] * go * g; adv[t] = g
        fm, fo, fn, fa, fl, at = (torch.cat(q) for q in zip(*roll)); first = fn.cumsum(0) - fn; fv = adv.view(-1)[at]; fr = fv + VA.view(-1)[at]; mean_reward = RE.view(-1)[at].mean()
    steer = torch.full((R * E * N,), 9.0, device=dev); steer[at] = (fa[:, 1] - 2).sign().float(); steer = steer.view(R, -1); both = (steer[1:] < 9) & (steer[:-1] < 9) & (DO[:-1] == 0); LOOKS.append(torch.stack((10 * torch.hypot(fm[:, 0], fm[:, 1]).mean(), fm[:, 7].mean(), fm[:, 8].mean(), -10 * fm[:, 24].mean(), sim.DECIDE * ((steer[1:] != steer[:-1]) & both).sum() / both.sum().clamp_min(1))))
    n = len(at); total += n; count += n; m, s = fv.mean(), fv.std() + 1e-6; kls = []; vls = []; ens = []
    for epoch in range(cfg['epochs']):
        order = torch.randperm(n, device=dev)
        for b in order.split(cfg['minibatch']):
            if len(b) < cfg['minibatch'] // 4 and len(order) > cfg['minibatch']: continue
            x = (fm[b], fo[others_of(first, fn, b)], fn[b])
            with half(): y, v = actor(*x), critic(*x)
            p, h = judge(y.float(), fa[b]); r = (p - fl[b]).exp(); a = (fv[b] - m) / s; vl = ((v.float()[:, 0] - fr[b]) ** 2).mean(); loss = -torch.min(r * a, r.clamp(1 - cfg['clip'], 1 + cfg['clip']) * a).mean() + cfg['value'] * vl - ent * h.mean()
            opt.zero_grad(set_to_none=True); scaler.scale(loss).backward(); scaler.unscale_(opt); torch.nn.utils.clip_grad_norm_([*actor.parameters(), *critic.parameters()], cfg['max_grad']); scaler.step(opt); scaler.update(); kls.append(((r - 1) - (p - fl[b])).mean().detach()); vls.append(vl.detach()); ens.append(h.mean().detach())
        if torch.stack(kls[-3:]).mean() > 0.03: break
    it += 1; kl = float(torch.stack(kls).mean()); lr = max(5e-5, lr / 1.3) if kl > 1.6 * cfg['kl'] else lr * 1.2 if kl < 0.6 * cfg['kl'] else lr  # the step follows how much the drivers change
    if it % cfg['snapshot_every'] == 0:
        pool.append({k: v.detach().clone() for k, v in actor.state_dict().items()})
        if len(pool) > cfg['snapshots']: pool.pop(1 + int(rng.integers(len(pool) - 6)))  # the newest ones stay, of the older ones a random one goes
    if it % 5 == 0: choose()
    now = time.time()
    if now - shown > cfg['log_seconds']:
        share = lambda w, k: W[w, k] / max(1, W[w, 0]); row = [round((now - began) / 60, 2), it, round(total / 1e6, 1), int(count / (now - shown)), round(float(np.mean(GT or [0])), 1), round(share(1, 1), 3), round(share(2, 1), 3), round(W[:, 2].sum() / max(1, W[:, 0].sum()), 3), round(float(torch.stack(ens).mean()), 3), round(float(torch.stack(kls).mean()), 4), round(float(torch.stack(vls).mean()), 4), round(float(mean_reward), 5), round(lr, 6), *(round(float(v), 4) for v in torch.stack(LOOKS).mean(0)), round(FALLS[0] / max(1, FALLS.sum()), 4)]; LOOKS = []; FALLS[:] = 0; rows.append(row); log.writerow(row); table.flush(); W[:] = 0; GT = []; count = 0; shown = now
        left = f"{cfg['hours'] * 60 - row[0]:.0f} min left" if cfg['hours'] else 'until STOP'; print(f'[{100 * done:5.1f} %] {row[0]:.1f} min, {left} | {row[2]} M decisions, {row[3] / 1000:.0f} k/s | game {row[4]} s, won: past {row[5]}, simple {row[6]}, undecided {row[7]} | H {row[8]} kl {row[9]} v {row[10]} lr {row[12]} | ' + ' '.join(f'{k} {v / max(1e-9, sum(clock.values())):.0%}' for k, v in clock.items()), flush=True); clock = dict.fromkeys(clock, 0.0)
    if now - saved > cfg['save_minutes'] * 60: save(); saved = now
save(True); print('finished', out, flush=True)
