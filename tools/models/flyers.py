"""The bird of the Flappy games, the aeroplane of Sky Pilot and the alien of Pogo Jump. Run from the folder of the app:
   "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P tools/models/flyers.py -- [names]
All look towards +z. The bird's body has the radius 1, the wing starts at 0 and lies along +x."""
import os, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sculpt import Clay, noise, rgb, save
M = {}
def model(f): M[f.__name__] = f; return f
def tint(C, colour, w): return np.where(np.asarray(w)[:, None], rgb(colour) ** 2.2, C)
def like(C, colour, e=0.03): return (np.abs(C - rgb(colour) ** 2.2) < e).all(1)

class Thin(Clay):
    """For wide, very flat shapes: distances are never too long, so that no part of the grid is skipped."""
    def _one(self, s, p): return super()._one(s, p) * (min(s[7]) if s[0] == 'limb' else 1)

@model
def bird():
    c = Clay(0.12); y, l, o, d = '#ffc81e', '#fff1c4', '#ff7a1c', '#f0961a'
    c.ball((0, -0.05, -0.1), (0.9, 0.86, 1.0), y, 0.3).ball((0, 0.24, 0.36), (0.74, 0.7, 0.68), y, 0.25).ball((0, -0.2, 0.3), (0.68, 0.62, 0.66), y, 0.25)
    # tail: a fan of five feathers, and short ones above them
    for a in (0, 0.2, 0.4): c.limb((0.06 + a * 0.3, 0.0, -0.85), (0.02 + a * 1.25, 0.2 - a * 0.12, -1.72 + a * 0.35), 0.13, 0.16, d, 0.04, (1, 0.3, 1))
    for a in (0.06, 0.24): c.limb((a * 0.5, 0.14, -0.75), (a * 1.2, 0.3, -1.25), 0.12, 0.13, y, 0.04, (1, 0.35, 1))
    # crest
    for z, h, t in ((0.5, 0.22, -0.12), (0.32, 0.34, -0.26), (0.12, 0.25, -0.32)): c.path([(0, 0.84, z), (0, 0.9 + h * 0.6, z + t * 0.4), (0, 0.9 + h, z + t)], [0.1, 0.075, 0.02], d, 0.04)
    # beak, a little open
    c.path([(0, 0.17, 0.88), (0, 0.15, 1.18), (0, 0.03, 1.5)], [0.25, 0.18, 0.035], o, 0.04, (1.1, 0.72, 1)).path([(0, -0.04, 0.88), (0, -0.09, 1.1), (0, -0.1, 1.28)], [0.19, 0.13, 0.03], '#d9541a', 0.03, (1.1, 0.55, 1)).ball((0.07, 0.25, 1.17), (0.022, 0.015, 0.035), '#a83c10', 0.004)
    # eyes
    c.ball((0.43, 0.4, 0.72), (0.235, 0.29, 0.25), '#ffffff', 0.015, (0, 32, 0)).ball((0.475, 0.41, 0.885), (0.125, 0.175, 0.11), '#17131f', 0.004, (0, 26, 0)).ball((0.52, 0.49, 0.965), 0.05, '#ffffff', 0.002).ball((0.55, 0.335, 0.95), 0.024, '#ffffff', 0.002).limb((0.26, 0.74, 0.82), (0.54, 0.77, 0.6), 0.04, 0.03, d, 0.02)
    # feet, tucked up
    c.path([(0.3, -0.78, -0.15), (0.32, -0.95, -0.32)], [0.075, 0.06], o, 0.03)
    for a in (-0.1, 0, 0.1): c.limb((0.32, -0.95, -0.32), (0.32 + a, -0.99, -0.58), 0.05, 0.035, o, 0.02)
    def paint(P, C, _):
        x, h, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; skin = like(C, y)
        C = tint(C, l, skin & (h < -0.12 + 0.16 * np.clip(z, -0.6, 0.9) + 0.035 * np.sin(np.arctan2(P[:, 0], z + 0.2) * 16)) & (z > -0.95))
        back = skin & (h > 0.2) & (z < 0.05) & (z > -1.0); C = tint(C, '#f6b012', back & (np.sin(z * 17 + 1.5 * np.abs(np.sin(P[:, 0] * 9))) > 0.45))
        C = tint(C, '#ff9a6a', skin & (((x - 0.66) / 0.2) ** 2 + ((h - 0.05) / 0.12) ** 2 < 1) & (z > 0.3))
        return tint(C, '#ffdf7a', like(C, d) & (z < -1.55 + 0.25 * x))
    save('bird', c, (-1.15, -1.15, -2.0), (1.15, 1.45, 1.65), 0.026, 7000, 0.68, 0.4, paint, far=2600, edge=42)

@model
def bird_wing():
    c = Clay(0.03, False); y, d, w = '#ffc81e', '#f0961a', '#fff1c4'
    c.path([(-0.12, 0, 0.1), (0.35, 0.04, 0.22), (0.8, 0.03, 0.2)], [0.17, 0.16, 0.09], y, 0.08, (1, 0.6, 1))
    for i in range(7): t = i / 6; a = np.radians(-82 + 74 * t); s = np.array((0.08 + 0.72 * t, -0.01, 0.12 + 0.05 * np.sin(t * 3))); L = 0.72 + 0.16 * np.sin(t * 2.6); e = s + L * np.array((np.cos(a), 0, np.sin(a))); c.limb(s, e, 0.1, 0.115, d, 0.018, (1, 0.28, 1))
    for i in range(6): t = i / 5; a = np.radians(-82 + 64 * t); s = np.array((0.08 + 0.64 * t, 0.045, 0.14)); e = s + 0.42 * np.array((np.cos(a), 0, np.sin(a))); c.limb(s, e, 0.1, 0.1, y, 0.02, (1, 0.35, 1))
    def paint(P, C, _): r = np.hypot(P[:, 0] - 0.3, P[:, 2] - 0.15); return tint(C, w, like(C, d) & (r > 0.72 + 0.16 * np.clip(P[:, 0], 0, 1)))
    save('bird-wing', c, (-0.4, -0.2, -0.95), (1.9, 0.25, 0.5), 0.016, 2600, 0.72, 0.2, paint, far=1100, edge=42)

@model
def skyplane():
    # wings 4.8 m from tip to tip; propeller, glass and smoke are added by the game
    c = Thin(0.08); r, w, y, k, g = '#d3202a', '#fbf3e2', '#ffc22e', '#23252d', '#aab2bd'
    c.path([(0, 0, 1.55), (0, 0, 0.9), (0, 0.02, 0.0), (0, 0.06, -1.1), (0, 0.13, -2.15)], [0.46, 0.53, 0.5, 0.33, 0.13], r, 0.1).ball((0, 0, 1.64), (0.44, 0.44, 0.12), g, 0.03).cut((0, 0, 1.82), (0.34, 0.34, 0.16)).limb((0, 0, 1.3), (0, 0, 1.72), 0.16, 0.14, k, 0.01)
    for a in np.radians(np.arange(0, 360, 40)): c.limb((0.2 * np.sin(a), 0.2 * np.cos(a), 1.62), (0.31 * np.sin(a), 0.31 * np.cos(a), 1.6), 0.05, 0.05, '#565c66', 0.01)
    c.limb((0.2, -0.24, 0.35), (2.2, 0.02, 0.22), 0.66, 0.4, r, 0.08, (1, 0.135, 1)).ball((2.36, 0.05, 0.2), (0.07, 0.065, 0.3), y, 0.02)
    c.limb((0.05, 0.16, -2.0), (0.92, 0.22, -2.08), 0.34, 0.2, r, 0.04, (1, 0.13, 1)).limb((0, 0.25, -1.95), (0, 0.98, -2.2), 0.42, 0.21, r, 0.06, (0.13, 1, 1)).limb((0, 0.3, -0.8), (0, 0.42, -1.8), 0.06, 0.1, r, 0.12)
    # undercarriage in spats, exhaust pipes, air scoop
    c.limb((0.62, -0.2, 0.62), (0.78, -0.72, 0.72), 0.13, 0.08, r, 0.05, (0.5, 1, 1)).path([(0.8, -0.84, 0.95), (0.8, -0.8, 0.68), (0.8, -0.78, 0.2)], [0.13, 0.17, 0.03], r, 0.05, (0.75, 1, 1)).ball((0.8, -0.96, 0.74), (0.065, 0.17, 0.17), k, 0.008)
    for z in (0.95, 1.12, 1.29): c.limb((0.45, 0.13, z), (0.58, 0.1, z - 0.13), 0.045, 0.045, '#8a5a3a', 0.01)
    c.limb((0, -0.5, 1.2), (0, -0.48, 0.6), 0.16, 0.08, r, 0.06).ball((0, -0.52, 1.35), (0.12, 0.09, 0.04), k, 0.01)
    # open cockpit under glass: pilot with cap, goggles and scarf
    c.cut((0, 0.62, -0.12), (0.3, 0.3, 0.5)).ball((0, 0.36, -0.15), (0.24, 0.16, 0.2), '#7a4a2a', 0.02).ball((0, 0.64, -0.13), (0.17, 0.19, 0.18), '#8a5530', 0.015).ball((0, 0.61, 0.0), (0.115, 0.11, 0.08), '#f0c49a', 0.01).ball((0.06, 0.66, 0.045), (0.055, 0.045, 0.04), '#9fd8f0', 0.006).path([(0.02, 0.47, -0.16), (0.03, 0.5, -0.36), (0.0, 0.46, -0.52)], [0.1, 0.08, 0.05], y, 0.02)
    def paint(P, C, _):
        x, h, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; skin = like(C, r); hull = skin & (x < 0.56) & (z > -1.75) & (h > -0.45)
        line = 0.04 + 0.02 * (0.5 - z); C = tint(C, w, hull & (np.abs(h - line) < 0.1 - 0.02 * (1 - z)) & (x > 0.12)); C = tint(C, y, hull & (np.abs(h - line + 0.15 - 0.02 * (1 - z)) < 0.022) & (x > 0.12)); C = tint(C, y, skin & (x < 0.6) & (z > 1.32) & (z < 1.45) & (h > -0.6))
        wing = skin & (x > 0.62) & (z > -0.6) & (h > -0.4); C = tint(C, w, wing & (((x > 1.42) & (x < 1.78)) | ((x > 1.9) & (x < 1.98))))
        C = tint(C, '#7c0f18', wing & (((np.abs(z + 0.16 - 0.06 * (x - 1)) < 0.012) & (x > 0.9) & (x < 2.1)) | ((np.abs(x - 0.9) < 0.01) & (z < -0.16))))
        tail = skin & (z < -1.7); C = tint(C, w, tail & (x < 0.09) & (h > 0.6) & (h < 0.82)); C = tint(C, y, tail & (x < 0.09) & (h > 0.86) & (h < 0.92)); C = tint(C, w, tail & (x > 0.6) & (x < 0.8))
        return tint(C, w, skin & (h < -0.62) & (z > 0.42) & (z < 0.56))
    save('skyplane', c, (-2.55, -1.2, -2.65), (2.55, 1.25, 1.85), 0.029, 11000, 0.6, 0.3, paint, edge=38)

@model
def alien():
    # the middle of the hips is 0; 1 = 50 pixels of Pogo Jump before it is scaled
    c = Clay(0.05); y, g, l, s, o = '#ffd21f', '#2fa35e', '#dff7d8', '#c6ced8', '#ff8a2a'
    c.ball((0, 0.66, 0.0), (0.42, 0.47, 0.42), y, 0.1).ball((0, 0.92, -0.03), (0.33, 0.27, 0.33), y, 0.12).path([(0, 0.56, 0.28), (0, 0.55, 0.52), (0, 0.57, 0.68)], [0.19, 0.125, 0.155], y, 0.1).ball((0, 0.575, 0.75), (0.185, 0.185, 0.06), o, 0.03).cut((0, 0.58, 0.83), (0.12, 0.12, 0.13))
    c.ball((0.2, 0.83, 0.29), (0.155, 0.19, 0.13), '#ffffff', 0.012, (-8, 24, 0))
    c.path([(0.13, 1.12, -0.04), (0.2, 1.32, -0.1), (0.3, 1.43, -0.06)], [0.035, 0.024, 0.02], y, 0.03).ball((0.31, 1.46, -0.05), 0.075, '#7dff9a', 0.01)
    # suit, collar ring, belt, pack with two bottles
    c.path([(0, 0.06, 0), (0, 0.3, 0)], [0.36, 0.37], g, 0.08, (1, 1, 0.93)).ball((0, 0.4, 0), (0.43, 0.065, 0.42), s, 0.015).ball((0, 0.06, 0), (0.385, 0.05, 0.365), '#3a4350', 0.01).box((0, 0.065, 0.35), (0.08, 0.055, 0.03), '#ffc83a', 0.008, None, 0.015)
    c.box((0, 0.3, -0.42), (0.21, 0.2, 0.09), s, 0.02, None, 0.05).limb((0.13, 0.14, -0.53), (0.13, 0.48, -0.53), 0.1, 0.1, o, 0.012).ball((0.13, 0.6, -0.53), (0.045, 0.05, 0.045), '#3a4350', 0.01).path([(0.2, 0.5, -0.45), (0.37, 0.5, -0.25), (0.36, 0.38, -0.02)], [0.03, 0.03, 0.03], '#3a4350', 0.01)
    # arms bent forward, gloves
    c.path([(0.34, 0.27, 0.02), (0.53, 0.1, 0.1), (0.43, 0.13, 0.38)], [0.11, 0.095, 0.08], g, 0.04).limb((0.45, 0.125, 0.31), (0.43, 0.13, 0.37), 0.1, 0.1, s, 0.01).ball((0.42, 0.15, 0.47), (0.105, 0.1, 0.11), '#f4f6f8', 0.02).ball((0.34, 0.22, 0.47), (0.04, 0.065, 0.045), '#f4f6f8', 0.02)
    c.limb((0.16, 0.02, 0), (0.17, -0.06, 0.02), 0.15, 0.13, g, 0.05)
    def paint(P, C, _):
        x, h, z = np.abs(P[:, 0]), P[:, 1], P[:, 2]; C = tint(C, l, like(C, g) & (x < 0.42) & (((h > 0.13) & (h < 0.185)) | ((h > 0.255) & (h < 0.31)))); C = tint(C, '#ffab2e', like(C, y) & (((x - 0.33) / 0.1) ** 2 + ((h - 0.6) / 0.07) ** 2 < 1) & (z > 0))
        for a, b, t in ((0.1, 1.02, 0.055), (0.24, 0.98, 0.04), (0.06, 0.88, 0.035)): C = tint(C, '#eeb010', like(C, y) & ((x - a) ** 2 + (h - b) ** 2 < t ** 2) & (z < -0.1))
        return C
    save('alien', c, (-0.75, -0.3, -0.75), (0.75, 1.65, 0.95), 0.0135, 12000, 0.62, 0.16, paint, edge=42)

for n in (sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []) or list(M): M[n]()
