/**
 * Cliff Bumpers: large buildings from simple shapes, all in one mesh. `y` is always the foot. Options of every shape:
 * c colour, k kind (0 plain, 1 windows, 2 shining), turn in rad. The designs are our own: tiered towers with fins and
 * crowns, step pyramids, robed guardians with a lamp. Many more are in shapes.js.
 */
import { THREE, fbm, mix, noise } from './kit.js';
import { model } from '../../../models/load.js';

const S = new THREE.Shape(), up = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1), SPOT = new THREE.Vector3(), OWN = new THREE.Matrix4(), TILT = new THREE.Matrix3();
/** Corners and normals of a cube of 1 m that stands on its foot. */
const CUBE = (() => { const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); return { P: g.attributes.position.array, N: g.attributes.normal.array, I: g.index.array }; })();
/** Corners of loose triangles that are the same in place and normal are kept once: the graphics card then works each out only once. */
const share = (P, N) => { const n = P.length / 3, I = new Uint32Array(n), keep = []; for (let i = 0; i < n; i++) { let same = -1; for (let j = keep.length - 1; j >= 0 && j > keep.length - 9; j--) { const a = keep[j] * 3, b = i * 3; if (P[a] === P[b] && P[a + 1] === P[b + 1] && P[a + 2] === P[b + 2] && Math.abs(N[a] - N[b]) + Math.abs(N[a + 1] - N[b + 1]) + Math.abs(N[a + 2] - N[b + 2]) < 1e-4) { same = j; break; } } if (same < 0) { same = keep.length; keep.push(i); } I[i] = same; } const p = new Float32Array(keep.length * 3), q = new Float32Array(keep.length * 3); keep.forEach((k, o) => { for (let e = 0; e < 3; e++) { p[o * 3 + e] = P[k * 3 + e]; q[o * 3 + e] = N[k * 3 + e]; } }); return { P: p, N: q, I }; };
/** The three parts of a colour, each text read only once. */
const TONES = new Map(), tone = c => { let v = TONES.get(c); if (!v) { const q = new THREE.Color(c); v = [q.r, q.g, q.b]; if (typeof c !== 'string') return v; if (TONES.size > 5000) TONES.clear(); TONES.set(c, v); } return v; };
/** The smallest and largest x, y and z of corners. */
const span = p => { let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity, e = Infinity, f = -Infinity; for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; if (z < e) e = z; if (z > f) f = z; } return [a, b, c, d, e, f]; };
/** Middle and radius of the ball around corners. */
const around_ = p => { const [x0, x1, y0, y1, z0, z1] = span(p), x = (x0 + x1) / 2, y = (y0 + y1) / 2, z = (z0 + z1) / 2; let r = 0; for (let i = 0; i < p.length; i += 3) { const a = p[i] - x, b = p[i + 1] - y, c = p[i + 2] - z, d = a * a + b * b + c * c; if (d > r) r = d; } return [x, y, z, Math.sqrt(r)]; };
export class Builder {
    constructor() { this.I = []; this.P = []; this.N = []; this.C = []; this.K = []; this.flames = []; this.shines = []; this.m = new THREE.Matrix4(); this.base = new THREE.Matrix4(); this.q = new THREE.Quaternion(); }
    /** Everything drawn in `draw` stands at (x, y, z), turned and scaled. */
    at(x, y, z, turn, draw, size = 1) { const old = this.base.clone(); this.base.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, turn), new THREE.Vector3(size, size, size))); draw(this); this.base = old; return this; }
    put(geometry, x, y, z, { c = '#888888', k = 0, turn = 0 } = {}) {
        const A = geometry.attributes, { P, N, I } = geometry.index ? { P: A.position.array, N: A.normal.array, I: geometry.index.array } : share(A.position.array, A.normal.array); this._piece(P, N, I, this._stand(x, y, z, turn), 1, 1, 1, c, k); geometry.dispose(); return this;
    }
    /** Where a piece stands: this.m = base · place · turn. */
    _stand(x, y, z, turn) { SPOT.set(x, y, z); return this.m.multiplyMatrices(this.base, OWN.compose(SPOT, this.q.setFromAxisAngle(up, turn), ONE)); }
    /** Copies one piece straight into arrays of its own: corners P (times w, h, d) with normals N, in the order I. World places are made of thousands of pieces, so nothing here makes a geometry. */
    _piece(P, N, I, M, w, h, d, c, k) {
        const n = P.length / 3, p = new Float32Array(n * 3), q = new Float32Array(n * 3), C = new Float32Array(n * 3), m = M.elements, e = TILT.getNormalMatrix(M).elements, [r, g, b] = tone(c);
        for (let o = 0; o < n * 3; o += 3) { const x = P[o] * w, y = P[o + 1] * h, z = P[o + 2] * d, u = N[o], v = N[o + 1], t = N[o + 2], nx = e[0] * u + e[3] * v + e[6] * t, ny = e[1] * u + e[4] * v + e[7] * t, nz = e[2] * u + e[5] * v + e[8] * t, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); p[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; p[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; p[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; q[o] = nx * l; q[o + 1] = ny * l; q[o + 2] = nz * l; C[o] = r; C[o + 1] = g; C[o + 2] = b; }
        if (k === 2) this._shine(p, c); this._apart(p); this.I.push(I); this.P.push(p); this.N.push(q); this.C.push(C); this.K.push({ n, k });
    }
    /** Makes every piece larger by a few mm of its own, more in the distance: two faces in exactly the same place would flicker. */
    _apart(p) {
        const [x0, x1, y0, y1, z0, z1] = span(p), far = Math.hypot(x0 + x1, z0 + z1) / 120, e = 0.002 + (this.P.length * 0.6180339 % 1) * 0.012 * (1 + far * far), grow = v => v < 1e-4 ? 1 : 1 + Math.min(e / v, 0.2), a = grow((x1 - x0) / 2), b = grow((y1 - y0) / 2), c = grow((z1 - z0) / 2), x = (x0 + x1) / 2 * (1 - a), y = (y0 + y1) / 2 * (1 - b), z = (z0 + z1) / 2 * (1 - c);
        for (let i = 0; i < p.length; i += 3) { p[i] = x + p[i] * a; p[i + 1] = y + p[i + 1] * b; p[i + 2] = z + p[i + 2] * c; }
    }
    /** Remembers small shining parts for a glow around them (World.halos). */
    _shine(p, c) { const [x, y, z, r] = around_(p); if (r > 0.08 && r < 1.5) this.shines.push([x, y, z, r, c]); }
    /** Remembers a place for a flame (World.fires), `size` m high. */
    fire(x, y, z, size) { const p = new THREE.Vector3(x, y, z).applyMatrix4(this.base); this.flames.push([p.x, p.y, p.z, size * this.base.getMaxScaleOnAxis()]); return this; }
    box(x, y, z, w, h, d, { c = '#888888', k = 0, turn = 0 } = {}) { this._piece(CUBE.P, CUBE.N, CUBE.I, this._stand(x, y, z, turn), w, h, d, c, k); return this; }
    /** Upright prism or cone with n flat sides; r1 is the radius at the top. */
    prism(x, y, z, n, r0, r1, h, o = {}) { const g = new THREE.CylinderGeometry(r1, r0, h, n, 1, o.open || false).translate(0, h / 2, 0), f = g.toNonIndexed(); if (n <= 12) f.computeVertexNormals(); g.dispose(); return this.put(f, x, y, z, o); }
    /** Round body from [radius, height] points. */
    lathe(x, y, z, points, n = 16, o) { return this.put(new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), n), x, y, z, o); }
    ball(x, y, z, r, o = {}) { return this.put(new THREE.SphereGeometry(r, o.n || 12, o.m || 8).scale(1, o.flat || 1, 1), x, y, z, o); }
    /** Straight beam between two points. */
    beam(a, b, w, o = {}) {
        const d = SPOT.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), turn = this.q.setFromUnitVectors(up, d.normalize()); if (o.n) { const g = new THREE.CylinderGeometry(o.w1 ?? w, w, l, o.n); g.translate(0, l / 2, 0).applyQuaternion(turn); return this.put(g, a[0], a[1], a[2], { ...o, turn: 0 }); }
        this._piece(CUBE.P, CUBE.N, CUBE.I, this.m.multiplyMatrices(this.base, OWN.compose(SPOT.set(a[0], a[1], a[2]), turn, ONE)), w, l, o.d || w, o.c ?? '#888888', o.k ?? 0); return this;
    }
    /** Wall with one arched opening, middle at x, along the x axis; `open` is the width of the opening, `high` the height of its top. */
    arch(x, y, z, w, h, d, open, high, o = {}) { const s = S.clone(), r = open / 2, spring = Math.max(0.01, high - r * (o.point || 1)); s.moveTo(-w / 2, 0); s.lineTo(-w / 2, h); s.lineTo(w / 2, h); s.lineTo(w / 2, 0); s.lineTo(r, 0); s.lineTo(r, spring); const n = o.steps || 8; for (let i = 1; i <= n; i++) { const a = Math.PI * i / n; s.lineTo(r * Math.cos(a), spring + (o.point || 1) * r * Math.sin(a) ** (o.point > 1 ? 0.8 : 1)); } s.lineTo(-r, 0); return this.put(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), x, y, z, o); }
    /** Tower that rises in tiers, with fins that run up as buttresses and a crown of spires. */
    tower(x, z, r, h, { y = 0, sides = 8, tiers = 4, c = '#8a8580', trim = c, lamp = '#ffc070', fins = sides, spire = 0.35, k = 1, turn = 0, taper = 0.72, crown = true } = {}) {
        return this.at(x, y, z, turn, () => {
            let w = r, at = 0; const body = h * (1 - spire); for (let i = 0; i < tiers; i++) { const t = body * (0.4 + 0.6 * (tiers - i) / tiers) / (tiers * 0.7 + 0.3 * 1) * 0.98, s = t; this.prism(0, at, 0, sides, w, w * 0.94, s, { c, k }); this.prism(0, at + s, 0, sides, w * 1.1, w * 1.02, h * 0.012 + 0.2, { c: trim }); if (crown) for (let j = 0; j < fins; j++) { const a = (j + 0.5) / fins * 6.283185, d = w * 1.02; this.at(Math.sin(a) * d, at, Math.cos(a) * d, a, () => { this.box(0, 0, 0, w * 0.1, s * 1.05, w * 0.3, { c: trim }); this.prism(0, s * 1.05, 0, 4, w * 0.13, 0, w * 0.7, { c: trim, turn: 0.785 }); }); } at += s; w *= taper; }
            if (spire > 0) { const s = h - at; this.prism(0, at, 0, sides, w, w * 0.8, s * 0.22, { c, k: 1 }); this.prism(0, at + s * 0.22, 0, sides, w * 1.05, 0.02 * r, s * 0.78, { c: trim }); this.prism(0, at + s * 0.99, 0, 4, 0.05 * r, 0, s * 0.12, { c: lamp, k: 2 }); }
        });
    }
    /** Colossal robed guardian, h high, that looks towards +z and holds a shining lamp before it. */
    guardian(x, y, z, h, turn, { c = '#9a938a', lamp = '#ffc070' } = {}) {
        return this.at(x, y, z, turn, () => {
            this.prism(0, 0, 0, 8, 0.24, 0.22, 0.07, { c }); this.lathe(0, 0.07, 0, [[0.185, 0], [0.165, 0.12], [0.135, 0.3], [0.115, 0.46], [0.13, 0.58], [0.135, 0.63], [0.1, 0.69], [0.045, 0.72], [0.04, 0.74]], 14, { c }); for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.3; this.beam([0.182 * Math.sin(a), 0.07, 0.182 * Math.cos(a)], [0.11 * Math.sin(a), 0.5, 0.11 * Math.cos(a)], 0.018, { c }); }
            this.ball(0, 0.85, 0.004, 0.056, { c, flat: 1.25, n: 12 }); this.lathe(0, 0.76, -0.012, [[0.085, 0], [0.082, 0.07], [0.066, 0.13], [0.03, 0.17], [0, 0.185]], 12, { c }); // hood
            for (const k of [-1, 1]) { this.beam([k * 0.125, 0.67, 0], [k * 0.15, 0.5, 0.09], 0.046, { c, n: 8, w1: 0.036 }); this.beam([k * 0.15, 0.5, 0.09], [k * 0.035, 0.53, 0.215], 0.038, { c, n: 8, w1: 0.024 }); this.beam([k * 0.15, 0.52, 0.08], [k * 0.13, 0.33, 0.1], 0.03, { c, d: 0.07 }); }
            this.prism(0, 0.5, 0.23, 6, 0.03, 0.045, 0.02, { c }); this.prism(0, 0.52, 0.23, 6, 0.03, 0.036, 0.055, { c: lamp, k: 2 }); this.prism(0, 0.575, 0.23, 6, 0.05, 0, 0.045, { c });
        }, h);
    }
    /** Pyramid in steps with a stair on each side and a small temple on top. */
    steps(x, y, z, w, h, n, { c = '#c49a63', trim = c, lamp = '#ffc070', turn = 0 } = {}) { return this.at(x, y, z, turn, () => { for (let i = 0; i < n; i++) { const s = w * (1 - 0.78 * i / n); this.box(0, h * 0.82 * i / n, 0, s, h * 0.82 / n * 0.94, s, { c }); this.box(0, h * 0.82 * (i + 0.94) / n, 0, s * 1.012, h * 0.82 / n * 0.06, s * 1.012, { c: trim }); } for (let i = 0; i < 4; i++) this.at(0, 0, 0, i * Math.PI / 2, () => { this.beam([0, 0, w * 0.53], [0, h * 0.82, w * 0.12], w * 0.13, { c: trim, d: w * 0.05 }); }); const t = w * 0.2; this.box(0, h * 0.82, 0, t, h * 0.13, t, { c, k: 0 }); this.box(0, h * 0.82, 0, t * 0.4, h * 0.09, t * 1.02, { c: lamp, k: 2 }); this.prism(0, h * 0.95, 0, 4, t * 0.8, 0, h * 0.09, { c: trim, turn: Math.PI / 4 }); }); }
    done() { const G = new THREE.BufferGeometry(); const whole = this.K.reduce((v, o) => v + o.n, 0), join = list => { const A = new Float32Array(whole * 3); let at = 0; for (const a of list) { A.set(a, at); at += a.length; } return new THREE.BufferAttribute(A, 3); }, K = new Float32Array(whole); let at = 0, to = 0; const I = new Uint32Array(this.I.reduce((v, o) => v + o.length, 0)); this.K.forEach(({ n, k }, i) => { K.fill(k, at, at + n); for (const v of this.I[i]) I[to++] = at + v; at += n; }); G.setIndex(new THREE.BufferAttribute(I, 1)); for (const [k, a] of [['position', this.P], ['normal', this.N], ['color', this.C]]) G.setAttribute(k, join(a)); G.setAttribute('kind', new THREE.BufferAttribute(K, 1)); if (whole) { const [x, y, z, r] = around_(G.attributes.position.array); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r); } return G; }
}
/** Points evenly around: calls draw(degrees, i) n times, with a random shift. */
export const around = (n, r, draw, from = 0) => { for (let i = 0; i < n; i++) draw(from + (i + 0.6 * (r() - 0.5)) / n * 360, i); };
/** Turn in rad with which something at (x, z) that looks towards +z looks at the arena. */
export const facing = (x, z) => Math.atan2(-x, -z);
export { mix };
/** Natural rock with a flat top of radius r at height y, `deep` high, in layers of colours; `cap` closes the top; `shape` instead of a circle. */
Builder.prototype.mesa = function (x, y, z, r, deep, { tones = ['#b5613c', '#c97b4e', '#8f4a35', '#d79a6a'], flare = 0.3, rough = 0.12, seed = 1, rows = 14, n = 40, layer = 0.4, cap = null, green = null, shape = null } = {}) {
    const P = [], C = [], I = [], col = tones.map(t => new THREE.Color(t)), g = green && new THREE.Color(green), c = new THREE.Color(); for (let i = 0; i <= rows; i++) for (let j = 0; j <= n; j++) { const t = i / rows, h = -deep * t ** 1.2, a = (j % n) / n, k = a * 12, e = i ? 1 : 0, ledge = noise(k * 2 + seed, Math.floor(h * 0.3 + seed + 2 * noise(k, seed, 12)), 24) - 0.5, d = (shape ? shape.reach(a * 6.283185) : r) * (1 + flare * t * t) + e * (r * rough * 2 * (fbm(k + seed, h * 0.04 + seed, 12, 4) - 0.5) + (0.5 + r * 0.05) * ledge); P.push(x + d * Math.cos(a * 6.283185), y + h, z + d * Math.sin(a * 6.283185)); const v = h * layer + 1.6 * noise(k, h * 0.1, 12) + 900 * tones.length, m = Math.floor(v); c.copy(col[m % col.length]).lerp(col[(m + 1) % col.length], Math.max(0, (v - m) * 3 - 2)); if (g) c.lerp(g, Math.min(1, Math.max(0, 2.6 * (fbm(k * 2 + 5, h * 0.07 + seed, 24, 3) - 0.42) + 0.5 * (1 - t)))); c.multiplyScalar(0.8 + 0.4 * noise(k * 4, h * 0.8, 48)); C.push(c.r, c.g, c.b); }
    for (let i = 0; i < rows; i++) for (let j = 0; j < n; j++) { const a = i * (n + 1) + j, b = a + n + 1; I.push(a, a + 1, b, a + 1, b + 1, b); } const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.setIndex(I); G.computeVertexNormals(); this.raw(G); if (cap) this.put(new THREE.CircleGeometry(r, n).rotateX(-Math.PI / 2), x, y, z, { c: cap, k: -1 }); return this;
};
/** A geometry with colours of its own. */
Builder.prototype.raw = function (geometry, k = -1) {
    const A = geometry.attributes, P = A.position.array, N = A.normal.array, T = A.color.array, n = P.length / 3, I = geometry.index?.array || Uint32Array.from({ length: n }, (_, i) => i), p = new Float32Array(n * 3), q = new Float32Array(n * 3), C = new Float32Array(n * 3), m = this.base.elements, e = TILT.getNormalMatrix(this.base).elements;
    for (let o = 0; o < n * 3; o += 3) { const x = P[o], y = P[o + 1], z = P[o + 2], u = N[o], v = N[o + 1], t = N[o + 2], nx = e[0] * u + e[3] * v + e[6] * t, ny = e[1] * u + e[4] * v + e[7] * t, nz = e[2] * u + e[5] * v + e[8] * t, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); p[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; p[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; p[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; q[o] = nx * l; q[o + 1] = ny * l; q[o + 2] = nz * l; C[o] = T[o]; C[o + 1] = T[o + 1]; C[o + 2] = T[o + 2]; }
    this.I.push(I); this.P.push(p); this.N.push(q); this.C.push(C); this.K.push({ n, k }); geometry.dispose(); return this;
};
/** A sculpture (renderer/models), `size` times as large, that looks towards +z; `tint` colours it, `k` is its kind. */
Builder.prototype.model = function (text, x, y, z, size, turn = 0, { tint = null, k = -3, flip = false, carved = null } = {}) { const g = model(text); if (carved) { const c = new THREE.Color(carved), A = g.attributes.color.array; for (let i = 0; i < A.length; i += 3) { const v = 0.62 + 0.5 * Math.min(1, (A[i] + A[i + 1] + A[i + 2]) / 1.6); A[i] = c.r * v; A[i + 1] = c.g * v; A[i + 2] = c.b * v; } } if (flip) { for (const at of ['position', 'normal']) { const A = g.attributes[at].array; for (let i = 0; i < A.length; i += 3) A[i] = -A[i]; } const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const a = I[i]; I[i] = I[i + 1]; I[i + 1] = a; } } if (tint) { const c = new THREE.Color(tint), A = g.attributes.color.array; for (let i = 0; i < A.length; i += 3) { A[i] *= c.r; A[i + 1] *= c.g; A[i + 2] *= c.b; } } return this.at(x, y, z, turn, () => this.raw(g, k), size); };
/** One part for `many`: a geometry of a single colour (or white, to be tinted). */
export function part(draw) { const B = new Builder(); draw(B); return B.done(); }
