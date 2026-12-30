/**
 * Cliff Bumpers: the learned drivers of the highest skills. They have learned in some billions of decisions in games against each
 * other (tools/cliff-drivers), with the physics of rules.js and with all kinds of cars, settings and outlines.
 *
 * A mind sees its own car, the edge around it and every other car from its own point of view (the same numbers as `observe` in
 * sim.py), and 20 times per second chooses throttle, steering, turbo and flying. What stands on an arena it knows only as holes
 * that it had better not drive into.
 */
import { altitude, toggleLift } from './rules.js';
import { KEY, MINDS } from './minds.js';

const SELF = 46, OTHER = 18, MOST = 7, EVERY = 1 / 20, STEERS = [-1, -0.4, 0, 0.4, 1], HEADS = [3, 5, 2, 2], EIGHTH = Math.PI / 4;
const clip = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v, bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer;

/** The network: two layers for each other car, their strongest and mean answer, and three layers for the decision. */
export class Mind {
    constructor(layers) { this.L = layers.map(({ rows, cols, scale, bias, weight }) => { const s = new Float32Array(bytes(scale)), q = new Int16Array(bytes(weight)), w = new Float32Array(rows * cols); for (let i = 0; i < w.length; i++) w[i] = q[i] * s[i / cols | 0]; return { rows, cols, w, b: new Float32Array(bytes(bias)), y: new Float32Array(rows) }; }); const e = this.L[1].rows; this.pair = new Float32Array(OTHER + KEY.length); this.all = new Float32Array(SELF + 2 * e); }
    _layer({ rows, cols, w, b, y }, x, last) { for (let r = 0, k = 0; r < rows; r++) { let v = b[r]; for (let c = 0; c < cols; c++) v += w[k++] * x[c]; y[r] = last || v > 0 ? v : 0; } return y; }
    /** me: SELF numbers, others: n times OTHER numbers. Returns the 12 answers. */
    think(me, others, n) {
        const [a, b, c, d, e] = this.L, P = this.pair, X = this.all, m = b.rows; X.fill(0); X.set(me); for (let k = 0; k < KEY.length; k++) P[OTHER + k] = me[KEY[k]];
        for (let i = 0; i < n; i++) { for (let k = 0; k < OTHER; k++) P[k] = others[i * OTHER + k]; const y = this._layer(b, this._layer(a, P)); for (let k = 0; k < m; k++) { if (y[k] > X[SELF + k]) X[SELF + k] = y[k]; X[SELF + m + k] += y[k] / n; } } return this._layer(e, this._layer(d, this._layer(c, X)), true);
    }
}
const ready = []; export const mind = i => ready[i] ||= new Mind(MINDS[i]);

/** Drives one car. `late`: s between seeing and doing, `loose`: 0 takes always the best choice, 1 as often as it was learned. */
export class Learned {
    constructor(which = MINDS.length - 1, { late = 0, loose = 0.3 } = {}, random = Math.random) { this.mind = mind(which); this.late = late; this.loose = loose; this.random = random; this.wait = random() * EVERY; this.me = new Float32Array(SELF); this.others = new Float32Array(MOST * OTHER); this.queue = []; }
    update(arena, me, dt) {
        if (me.state !== 'drive') { this.queue.length = 0; me.boost = false; return; } this.wait -= dt; if (this.wait <= 0) { this.wait = Math.max(0, this.wait + EVERY); this.queue.push({ at: arena.now + this.late, ...this.choose(this.mind.think(this.me, this.others, this.see(arena, me))) }); }
        while (this.queue.length && this.queue[0].at <= arena.now + 1e-9) { const q = this.queue.shift(); me.throttle = q.throttle; me.steer = q.steer; me.boost = q.boost; if (q.fly !== me.hover) toggleLift(me); }
    }
    choose(y) { let at = 0; const pick = HEADS.map(n => { let best = 0, top = -Infinity; for (let i = 0; i < n; i++) { const v = y[at + i] + (this.loose ? -Math.log(-Math.log(this.random() * 0.999999 + 1e-9)) * this.loose : 0); if (v > top) { top = v; best = i; } } at += n; return best; }); return { throttle: pick[0] - 1, steer: STEERS[pick[1]], boost: pick[2] > 0, fly: pick[3] > 0 }; }
    /** How far beyond the edge a place is for this car: posts on the arena and the wall of a raised deck count as holes. */
    _out(arena, x, z, deck) { let d = arena.shape.out(x, z); this.post = null; for (const p of arena.pits) { const v = p.r + arena.w - Math.hypot(x - p.x, z - p.z); if (v > d) { d = v; this.post = p; } } if (arena.deck && !deck) { const v = z + arena.l - arena.deck.z; if (v > d) { d = v; this.post = arena.deck; } } return d; }
    /** Fills `me` and `others`; returns how many others it sees. */
    see(arena, c) {
        arena.pits ||= arena.solids.posts.filter(p => arena.shape.out(p.x, p.z) < -0.5); const M = this.me, O = this.others, S = arena.shape, s = Math.sin(c.a), k = Math.cos(c.a), out = this._out(arena, c.x, c.z, c.deck); let nx, nz; if (this.post?.r) { const d = Math.hypot(this.post.x - c.x, this.post.z - c.z) || 1; nx = (this.post.x - c.x) / d; nz = (this.post.z - c.z) / d; } else if (this.post) { nx = 0; nz = 1; } else ({ x: nx, z: nz } = S.normal(c.x, c.z));
        const g = arena.ground?.at(c.x, c.z), gx = g ? g.gx : 0, gz = g ? g.gz : 0; M[0] = (c.vx * s - c.vz * k) / 10; M[1] = (c.vx * k + c.vz * s) / 10; M[2] = c.w / 3; M[3] = c.y / 3; M[4] = c.vy / 5; M[5] = c.air; M[6] = Math.min(3, c.air * arena.tank); M[7] = c.jet; M[8] = c.hover ? 1 : 0; M[9] = c.glide ? 1 : 0; M[10] = c.spent ? 1 : 0;
        M[11] = Math.log(arena.topSpeed / 10); M[12] = Math.log(arena.friction / 0.7); M[13] = Math.log(arena.thrust / 32); M[14] = Math.log(arena.tank / 1.2); M[15] = Math.log(arena.refill / 7); M[16] = Math.log(arena.height / 2.4); M[17] = arena.bounce; M[18] = arena.l / 1.2; M[19] = arena.w / 0.75; M[20] = Math.log(S.size / 14); M[21] = Math.min(1, (c.fill || 1) - 1);
        M[22] = clip(3 * (gx * s - gz * k), -1, 1); M[23] = clip(3 * (gx * k + gz * s), -1, 1); M[24] = clip(out / 10, -3, 1); M[25] = nx * s - nz * k; M[26] = nx * k + nz * s; M[27] = (c.vx * nx + c.vz * nz) / 10; for (let j = 0; j < 8; j++) { const a = c.a + j * EIGHTH, x = Math.sin(a), z = -Math.cos(a); M[28 + j] = clip(this._out(arena, c.x + 4 * x, c.z + 4 * z, c.deck) / 10, -2, 1); M[36 + j] = clip(this._out(arena, c.x + 10 * x, c.z + 10 * z, c.deck) / 10, -2, 1.5); }
        let L = arena.cars.filter(o => o !== c && o.state === 'drive'); M[44] = Math.min(7, L.length) / 8; M[45] = S.out(c.x, c.z) > 0 ? 1 : 0; if (L.length > MOST) L = L.map(o => [Math.hypot(o.x - c.x, o.z - c.z), o]).sort((p, q) => p[0] - q[0]).slice(0, MOST).map(p => p[1]); const up = altitude(c, arena) - c.y;
        L.forEach((o, i) => {
            const q = i * OTHER, dx = o.x - c.x, dz = o.z - c.z, ux = o.vx - c.vx, uz = o.vz - c.vz, os = Math.sin(o.a), ok = Math.cos(o.a), oo = S.out(o.x, o.z), { x: mx, z: mz } = S.normal(o.x, o.z); O[q] = clip((dx * s - dz * k) / 10, -4, 4); O[q + 1] = clip((dx * k + dz * s) / 10, -4, 4); O[q + 2] = Math.min(4, Math.hypot(dx, dz) / 10); O[q + 3] = (ux * s - uz * k) / 10; O[q + 4] = (ux * k + uz * s) / 10; O[q + 5] = os * s + ok * k; O[q + 6] = os * k - ok * s; O[q + 7] = o.w / 3; O[q + 8] = (altitude(o, arena) - up) / 3; O[q + 9] = o.vy / 5; O[q + 10] = o.air; O[q + 11] = o.jet; O[q + 12] = o.hover || o.glide ? 1 : 0;
            O[q + 13] = clip(oo / 10, -3, 1); O[q + 14] = mx * s - mz * k; O[q + 15] = mx * k + mz * s; O[q + 16] = (o.vx * mx + o.vz * mz) / 10; O[q + 17] = (o.vx * os - o.vz * ok) / 10;
        }); return L.length;
    }
}
