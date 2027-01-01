# Packs the strips for the games: python pack_forests.py PICTURES APP [season ...]
import sys, os, numpy as np
from PIL import Image, ImageEnhance
src, app, *only = sys.argv[1:]; out = app + '/renderer/assets/forests'; os.makedirs(out, exist_ok=True)
MIST = dict(autumn=('#ffe2b0', .5), blossom=('#fbeaf6', .42), summer=('#dcecf8', .4), winter=('#eef2fb', .5), jungle=('#d9f2e6', .5)); GROUND = dict(mid=.80/.92, far=.74/.9); hexa = lambda h: np.array([int(h[i:i+2], 16) for i in (1, 3, 5)], np.float32); total = 0
LIGHT = dict(autumn=1.14, blossom=1.1, summer=1.08, winter=1.16, jungle=1.1) # a little brighter than the render, without burning out
def lift(rgb, k): return 255*(1-(1-np.clip(rgb/255, 0, 1))**k)
def bleed(rgb, a):
    c = rgb*a; w = a.copy(); fill = rgb*0 + (c.sum((0, 1))/max(1, a.sum()))
    for r in (24, 6):
        def blur(m):
            for ax in (0, 1): k = np.cumsum(np.pad(m, [(r+1, r) if q == ax else (0, 0) for q in range(3)]), ax, dtype=np.float64); n = m.shape[ax]; m = ((np.take(k, np.arange(2*r+1, n+2*r+1), ax) - np.take(k, np.arange(n), ax))/(2*r+1)).astype(np.float32)
            return m
        wb = blur(w); fill = np.where(wb > .004, blur(c)/np.maximum(wb, .004), fill)
    return np.where(a > .35, rgb, fill)
for s in only or MIST:
    for l in ('sky', 'far', 'mid', 'near'):
        im = Image.open(f'{src}/{s}-{l}.png'); name = f'{out}/{s}-{l}.webp'
        if l == 'sky': ImageEnhance.Color(Image.fromarray(lift(np.asarray(im.convert('RGB')).astype(np.float32), LIGHT[s]*1.12).astype(np.uint8))).enhance(1.25).save(name, quality=84, method=6)
        else:
            A = np.asarray(im.convert('RGBA')).astype(np.float32); a = A[..., 3:]/255; rgb = bleed(A[..., :3], a); g = rgb.mean(-1, keepdims=True); rgb = lift(g + (rgb-g)*1.12, LIGHT[s])
            if l != 'near': # mist that lies on the ground between the trees
                c, k = MIST[s]; y = np.linspace(0, 1, A.shape[0])[:, None, None]; d = (y - GROUND[l])/.16; m = np.maximum(.24 if l == 'far' else .15, k*(.9 if l == 'far' else .6)*np.exp(-d*d)) # everywhere a little, so that the game stands out in front; rgb = rgb*(1-m) + hexa(c)*m
            Image.fromarray(np.clip(np.concatenate([rgb, A[..., 3:]], -1), 0, 255).astype(np.uint8), 'RGBA').save(name, quality=dict(far=76, mid=78, near=78)[l], method=4)
        total += os.path.getsize(name)
print('KB', total//1024)
