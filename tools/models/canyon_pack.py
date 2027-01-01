# Packs the pictures of canyon.py for the game: python pack.py PICTURES APP
import sys, base64, json, os, numpy as np
from PIL import Image, ImageFilter
src, app = sys.argv[1:3]; out = app + '/renderer/assets/canyon'; os.makedirs(out, exist_ok=True); load = lambda n: Image.open(f'{src}/{n}.png')
def blur(m, r):
    for ax in (0, 1): k = np.pad(np.cumsum(np.pad(m, [(r+1, r) if q == ax else (0, 0) for q in range(3)]), ax, dtype=np.float64), 0); n = m.shape[ax]; m = ((np.take(k, np.arange(2*r+1, n+2*r+1), ax) - np.take(k, np.arange(0, n), ax))/(2*r+1)).astype(np.float32)
    return m
def save(im, name, q): im.save(f'{out}/{name}', quality=q, method=6); print(name, im.size, os.path.getsize(f'{out}/{name}')//1024, 'KB')
if '--cards' not in sys.argv:
  w = np.asarray(load('wall').convert('RGB')).astype(np.float32); W, O = 4096, 512; t = np.linspace(0, 1, O)[None, :, None]; core = w[:, :W].copy(); core[:, :O] = w[:, :O]*t + w[:, W:W+O]*(1-t); im = Image.fromarray(np.clip(255*(core/255*1.5)**.8, 0, 255).astype(np.uint8)); save(im, 'wall.webp', 76); save(im.resize((2048, 1024), Image.LANCZOS), 'wall-s.webp', 74)
  q = np.asarray(load('turf').convert('RGB').resize((1024, 1024))).astype(np.float32); m = blur(np.tile(q, (3, 3, 1)), 60)[1024:2048, 1024:2048]; t = Image.fromarray(np.clip(q*(m.mean((0, 1))/m)**.85*1.12, 0, 255).astype(np.uint8)); save(t, 'turf.webp', 72)
  k = load('sky').convert('RGB'); k = k.crop((0, 0, k.width, round(k.height*(.5+.16/np.pi)))); save(k, 'sky.webp', 82); save(k.resize((2048, k.height//2), Image.LANCZOS), 'sky-s.webp', 80)
size = dict(tree0=(11,11), tree1=(11,11), tree2=(11,11), palm0=(11,12.5), palm1=(11,12.5), bush0=(3.2,2.2), bush1=(3.2,2.2), bush2=(3.2,2.2), fern0=(2.6,1.5), ivy0=(5,11), ivy1=(5,11), rock0=(2.6,1.7), tuft0=(1.6,1.0))
A = np.zeros((2048, 4096, 4), np.float32); x = y = row = 0; C = {}
for n in sorted(size, key=lambda n: -load(n).height):
    im = load(n).convert('RGBA'); im = im.resize((round(im.width*.85), round(im.height*.85)), Image.LANCZOS); pad = 12
    if x + im.width + pad > 4096: x, y, row = 0, y + row + pad, 0
    assert y + im.height <= 2048, n
    A[y:y+im.height, x:x+im.width] = np.asarray(im); C[n] = dict(w=size[n][0], h=size[n][1], uv=[round(v, 5) for v in (x/4096, 1-(y+im.height)/2048, (x+im.width)/4096, 1-y/2048)]); x += im.width + pad; row = max(row, im.height)
a = A[..., 3:]/255; rgb = A[..., :3]; c = rgb*a; weight = a.copy(); base = Image.fromarray(np.zeros((1,1), np.uint8))

fill = rgb*0 + np.array([70, 110, 40], np.float32); near = np.zeros_like(a)
for r in (24, 8, 3): cb, wb = blur(c, r), blur(weight, r); ok = wb > .002; fill = np.where(ok, cb/np.maximum(wb, .002), fill)
im = Image.fromarray(np.clip(np.concatenate([np.where(a > .5, rgb, fill), A[..., 3:]], -1), 0, 255).astype(np.uint8), 'RGBA'); save_ = lambda i, n, q: (i.save(f'{out}/{n}', quality=q, method=4, exact=True), print(n, i.size, os.path.getsize(f'{out}/{n}')//1024, 'KB')); save_(im, 'cards.webp', 80); save_(im.resize((2048, 1024), Image.BOX), 'cards-s.webp', 78)
d = np.load(f'{src}/wall.npz')['d']; d = d - np.median(d, axis=1, keepdims=True)*.6; lo, hi = float(d.min()), float(d.max()); b = base64.b64encode(np.round((d-lo)/(hi-lo)*255).astype(np.uint8).tobytes()).decode()
open(app + '/renderer/games/flappy/canyon-data.js', 'w', encoding='utf-8', newline='\n').write('/** Made by tools/models/canyon_pack.py: the depth of the wall in metres, row by row from its foot, and the places of the plants in cards.webp with their size in metres. */\n' + f"export const WALL = {{ wide: {d.shape[1]}, tall: {d.shape[0]}, low: {lo:.3f}, span: {hi-lo:.3f}, depth: '{b}' }};\nexport const CARDS = {json.dumps(C)};\n"); print('depth', lo, hi)
