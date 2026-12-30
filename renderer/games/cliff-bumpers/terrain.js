/**
 * Cliff Bumpers: the uneven top of the rock, a sum of random long waves. No drawing here.
 * `bumps` is the height of the highest bump or the depth of the deepest hollow in m; the edge itself is always level.
 */
import { Shape } from './shape.js';

export const WAVES = Object.freeze({ count: 11, shortest: 2.7, longest: 7.5, rim: 0.24, cell: 0.4 }); // waves, their length in car lengths, share of the radius that levels out, m between two stored points

export class Terrain {
    /** On a band the ground repeats after shape.tile metres in z. */
    constructor(arena, bumps, carLength, random) {
        const shape = this.shape = arena instanceof Shape ? arena : new Shape(arena), radius = shape.size, loop = this.loop = shape.band ? shape.tile : 0; this.bumps = bumps; const cell = this.cell = Math.max(WAVES.cell, radius / 90), n = this.n = Math.ceil(2 * (shape.band || shape.outer) / cell) + 5, m = this.m = loop ? Math.round(loop / cell) : n, long = this.long = loop ? loop / m : cell, off = this.off = (n - 1) / 2, start = this.start = loop ? 0 : off; this.h = new Float32Array(n * m); this.gx = new Float32Array(n * m); this.gz = new Float32Array(n * m); this.out = { h: 0, gx: 0, gz: 0 };
        const waves = Array.from({ length: WAVES.count }, () => { const a = random() * 6.28319, l = carLength * WAVES.shortest * (WAVES.longest / WAVES.shortest) ** random(), k = 6.28319 / l; return { x: k * Math.cos(a), z: loop ? Math.round(k * Math.sin(a) * loop / 6.283185307) * 6.283185307 / loop : k * Math.sin(a), p: random() * 6.28319, a: l }; }); let most = 0;
        for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const x = (i - off) * cell, z = (j - start) * long, r = 1 + shape.out(x, z) / radius; if (r >= 1) continue; const u = Math.min(1, (1 - r) / WAVES.rim); let v = 0; for (const w of waves) v += w.a * Math.sin(w.x * x + w.z * z + w.p); v *= u * u * (3 - 2 * u); this.h[j * n + i] = v; most = Math.max(most, Math.abs(v)); }
        const k = bumps / (most || 1), H = this.h; for (let i = 0; i < H.length; i++) H[i] *= k; for (let j = 0; j < m; j++) { if (!loop && (!j || j === m - 1)) continue; const up = (j + 1) % m * n, down = (j + m - 1) % m * n; for (let i = 1; i < n - 1; i++) { const o = j * n + i; this.gx[o] = (H[o + 1] - H[o - 1]) / (2 * cell); this.gz[o] = (H[up + i] - H[down + i]) / (2 * long); } }
    }
    /** Height and slope at a place; the same object every time. */
    at(x, z) {
        const o = this.out; if (this.shape.out(x, z) >= 0) { o.h = o.gx = o.gz = 0; return o; } let v = z / this.long + this.start; if (this.loop) { v %= this.m; if (v < 0) v += this.m; if (v >= this.m) v = 0; }
        const u = x / this.cell + this.off, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.n + i, l = (this.loop && j === this.m - 1 ? 0 : k - i + this.n) + i, p = (1 - a) * (1 - b), q = a * (1 - b), r = (1 - a) * b, s = a * b, mix = A => A[k] * p + A[k + 1] * q + A[l] * r + A[l + 1] * s;
        o.h = mix(this.h); o.gx = mix(this.gx); o.gz = mix(this.gz); return o;
    }
}
