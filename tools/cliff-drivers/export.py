"""Writes learned drivers for the game: python export.py policy.pt [more.pt …] -> renderer/games/cliff-bumpers/minds.js, the best one last.

Weights are kept as 16-bit whole numbers with one scale for each row. check.json (python export.py … --check file) holds inputs and answers for checking brain.js."""
import argparse, base64, json
from pathlib import Path
import numpy as np, torch
from brain import KEY, Net
T = argparse.ArgumentParser(); T.add_argument('policies', nargs='+'); T.add_argument('--out', default=str(Path(__file__).resolve().parents[2] / 'renderer/games/cliff-bumpers/minds.js')); T.add_argument('--check'); args = T.parse_args(); minds = []; answers = []
for path in args.policies:
    S = torch.load(path, map_location='cpu'); enc, hid = S['a.weight'].shape[0], S['c.weight'].shape[0]; net = Net(12, enc, hid); layers = []
    for k in 'abcde':
        w = S[k + '.weight'].numpy(); s = np.abs(w).max(1) / 32767 + 1e-12; q = np.round(w / s[:, None]).astype('<i2'); layers.append({'rows': w.shape[0], 'cols': w.shape[1], 'scale': base64.b64encode(s.astype('<f4').tobytes()).decode(), 'bias': base64.b64encode(S[k + '.bias'].numpy().astype('<f4').tobytes()).decode(), 'weight': base64.b64encode(q.tobytes()).decode()}); S[k + '.weight'] = torch.from_numpy(q * s[:, None]).float()
    minds.append(layers); net.load_state_dict(S)
    if args.check:
        g = torch.Generator().manual_seed(1); me = torch.randn(6, 46, generator=g); ot = torch.randn(6, 7, 18, generator=g); c = [0, 1, 2, 4, 6, 7]; answers.append({'me': me.tolist(), 'others': ot.tolist(), 'n': c, 'want': net(me, torch.cat([o[:k] for o, k in zip(ot, c)]), torch.tensor(c)).tolist()})
Path(args.out).write_text('/** Cliff Bumpers: what the learned drivers know, for brain.js. Written by tools/cliff-drivers/export.py. */\nexport const KEY = ' + json.dumps(KEY) + ';\nexport const MINDS = ' + json.dumps(minds, separators=(',', ':')) + ';\n', encoding='utf-8', newline='\n')
if args.check: Path(args.check).write_text(json.dumps(answers))
print(args.out, Path(args.out).stat().st_size // 1024, 'kB')
