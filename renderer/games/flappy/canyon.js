/** A jungle canyon with a river that follows the hoops of the 3D Flappy games. Its pictures come from tools/models/canyon.py; the rest is made here, one piece per pair of hoops. */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { model } from '../../models/load.js';
import MACAW from '../../models/macaw.js';
import { WALL, CARDS } from './canyon-data.js';
import { mergeGeometries } from '../../../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

/** Everything about the looks; lengths in metres. `better` replaces values of `plain` on computers with a strong graphics card. */
const LOOK = Object.freeze({
    high: 64, half: [17, 31], river: 11, water: -0.4, fog: 0xcfe6ee, near: 90, far: 430, wind: 1.5,
    plain: { step: 3, rows: 24, across: 18, plants: 1.7, sprays: 4, macaws: 9, wall: 'wall-s.webp', cards: 'cards-s.webp', sky: 'sky-s.webp', turf: 'turf.webp', smooth: 8, shadows: false },
    better: { step: 1.5, rows: 48, across: 36, plants: 5, sprays: 9, macaws: 26, wall: 'wall.webp', cards: 'cards.webp', sky: 'sky.webp', turf: 'turf.webp', smooth: 16, shadows: true },
});
/** Plants on one metre of each bank, on the edge of the cliff and on its foot: [cards, number, least and greatest size]. */
const BANK = [[['bush0', 'bush1', 'bush2', 'bush0'], 0.34, 0.8, 1.9], [['fern0'], 0.3, 0.8, 1.7], [['rock0'], 0.09, 0.5, 1.5], [['tuft0'], 0.9, 0.7, 1.5]], FOOT = [[['palm0', 'palm1', 'tree0', 'tree1', 'palm0', 'tree2'], 0.045, 0.7, 1.25]], EDGE = [[['tree0', 'tree1', 'palm0', 'tree0', 'tree1', 'tree2'], 0.1, 0.9, 1.7], [['bush0', 'bush2'], 0.12, 1.4, 2.8]];

const RELIEF = 0.62; // how much of the depth of the rock in the picture is really there
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wave = (s, seed) => 0.5 * Math.sin(s * 0.041 + seed) + 0.3 * Math.sin(s * 0.097 + seed * 2.3) + 0.2 * Math.sin(s * 0.23 + seed * 5.1); // −1 … 1
const DEPTH = (() => { const t = atob(WALL.depth), D = new Float32Array(t.length); for (let i = 0; i < t.length; i++) D[i] = WALL.low + t.charCodeAt(i) / 255 * WALL.span; return D; })();
/** How far the rock stands out at u metres along the picture of the wall and at the share v of its height. */
function rock(u, v) {
    const W = WALL.wide, x = ((u % W) + W) % W, i = Math.floor(x), y = clamp(v, 0, 1) * (WALL.tall - 1), j = Math.min(WALL.tall - 2, Math.floor(y)), a = x - i, b = y - j, k = (i + 1) % W; return mix(mix(DEPTH[j * W + i], DEPTH[j * W + k], a), mix(DEPTH[j * W + W + i], DEPTH[j * W + W + k], a), b);
}
const file = name => new URL('../../assets/canyon/' + name, import.meta.url).href;
const FOG = 'uniform vec3 fogColor; uniform float fogNear, fogFar; varying float deep; vec3 misty(vec3 c){ return mix(c, fogColor, smoothstep(fogNear, fogFar, deep)); }';

export class Canyon {
    /** `route`: a planned way such as river-route.js, otherwise every canyon is another. `spacing`: between hoops; `bend`: the sharpest turn from hoop to hoop in radians; `half`: of the width of the canyon, otherwise chosen for the bends. */
    constructor(scene, renderer, { spacing, bend = 0.8, half = 0, better = false, route = null }) {
        this.route = route; this.dice = Math.random; this.shapes = new Map();
        this.scene = scene; this.fine = better ? LOOK.better : LOOK.plain; this.better = better; this.time = { value: 0 }; this.pieces = []; this.nodes = []; this.own = []; this.spacing = spacing; this.clay = this.keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
        this.half = half || clamp(Math.min(spacing * 0.68, spacing / (2 * Math.tan(Math.max(0.05, bend) / 2)) * 0.62), ...LOOK.half); this.river = Math.min(LOOK.river, this.half * 0.42);
        const load = new THREE.TextureLoader(), T = this.fine, picture = (name, repeat) => { const t = this.keep(load.load(file(name))); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(T.smooth, renderer.capabilities.getMaxAnisotropy()); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
        scene.fog = new THREE.Fog(LOOK.fog, LOOK.near, LOOK.far); scene.background = new THREE.Color(LOOK.fog);
        const wall = picture(T.wall, true); wall.wrapT = THREE.ClampToEdgeWrapping; this.wall = this.keep(new THREE.MeshLambertMaterial({ map: wall, color: new THREE.Color(1.34, 1.3, 1.18), vertexColors: true, side: THREE.DoubleSide })); this.turf = this.keep(new THREE.MeshLambertMaterial({ map: picture(T.turf, true), color: new THREE.Color(1.22, 1.2, 1.05), vertexColors: true }));
        this.cards = this._cards(picture(T.cards)); this.noise = this.keep(noiseTexture()); this.water = this._water(); this.fall = this._fall(); this.spray = this._spray(); this.beam = this._beam(); this.sky = this._sky(picture(T.sky)); this.macaws = this._macaws();
        scene.add(this.sky, this.macaws); scene.add(this.sun = new THREE.HemisphereLight(0xffffff, 0xb9c8a4, 1.35));
    }
    keep(x) { this.own.push(x); return x; }

    /* ---- the way: hoops join a smooth curve */
    /** Starts again; the canyon begins `behind` metres behind the bird at (0, 0) and leads to -z, to the first hoop at z = first. */
    reset(first = -2.5 * this.spacing, behind = 60) { this.todo = []; this.built = false; while (this.pieces.length) this._drop(); this.s = 0; this.count = 0; this.falls = []; this.seed = this.route ? this.route.start : Math.random() * 100; this.arch = 3; this.nodes = []; this.begun = false; const n = Math.max(4, Math.ceil((behind - first) / this.spacing)); this.lead = n; for (let i = n; i > 0; i--) this.nodes.push({ x: 0, z: first + i * this.spacing }); }
    /** Would a hoop at (x, z) keep the canyon clear of its earlier bends? */
    clear(x, z) { const least = this.half * 2 + 22, skip = Math.ceil(least / this.spacing) + 1; let worst = Infinity; for (let i = 0; i < this.nodes.length - skip; i++) worst = Math.min(worst, Math.hypot(this.nodes[i].x - x, this.nodes[i].z - z) - least); return worst; }
    add(x, z) { if (this.route) x += this.route.aside(this.nodes.length - this.lead); this.nodes.push({ x, z }); const n = this.nodes.length; if (!this.begun) { this.begun = true; for (let i = 0; i < n - 3; i++) this._piece(i); } this._piece(n - 3); }
    /** Lets go of everything that lies more than two hoops behind (x, z). */
    follow(x, z) { while (this.pieces.length > 4) { const e = this.pieces[3].way[0]; if (Math.hypot(e.x - x, e.z - z) > this.pieces[0].long * 2.2 && this._index(x, z) > 3) this._drop(); else break; } }
    _index(x, z) { let best = 0, d = Infinity; this.pieces.forEach((p, i) => { for (const w of p.way) { const e = (w.x - x) ** 2 + (w.z - z) ** 2; if (e < d) { d = e; best = i; } } }); return best; }
    /** Distance to the right of the middle of the canyon, and the height of the ground there. */
    at(x, z) {
        let best = null, d = Infinity; for (const p of this.pieces) { const m = p.way[p.way.length >> 1]; if (Math.abs(m.x - x) > this.spacing + 60 || Math.abs(m.z - z) > this.spacing + 60) continue; for (const w of p.way) { const e = (w.x - x) ** 2 + (w.z - z) ** 2; if (e < d) { d = e; best = w; } } }
        if (!best) return { side: 0, ground: 0, free: this.half }; const side = (x - best.x) * best.rx + (z - best.z) * best.rz; return { side, ground: Math.max(0, this._ground(best, side)), free: best.half - 2.5 };
    }
    _drop() { const p = this.pieces.shift(); for (const o of p.all) { this.scene.remove(o); o.geometry.dispose(); } }

    /* ---- one piece of the canyon, from node k to node k + 1 */
    _piece(k) {
        const N = this.nodes, b = N[k], c = N[k + 1], a = N[k - 1] || { x: 2 * b.x - c.x, z: 2 * b.z - c.z }, d = N[k + 2] || { x: 2 * c.x - b.x, z: 2 * c.z - b.z }, T = this.fine, long = Math.hypot(c.x - b.x, c.z - b.z), n = Math.max(4, Math.round(long / T.step)), way = [];
        const row = k - this.lead, way_ = this.route, part = way_?.part(row), R = this.dice = way_ ? way_.dice(row) : Math.random, things = way_ ? way_.things(row) : [], faces = things.filter(t => t.what === 'face'), falls = []; this.plan = part;
        if (part) { for (const side of [-1, 1]) if (!faces.some(f => f.side === side) && R() < part.falls) falls.push({ side, s: this.s + long * (0.2 + 0.6 * R()), wide: part.fall[0] + R() * (part.fall[1] - part.fall[0]) }); for (const f of faces) falls.push({ side: f.side, s: this.s + long * 0.5, wide: f.size * 0.1, spout: f.size }); }
        else if (this.count > 1 && R() < 0.46) falls.push({ side: R() < 0.5 ? -1 : 1, s: this.s + long * (0.3 + 0.4 * R()), wide: 3 + R() * 4.5 });
        this.falls = [...this.falls, ...falls].slice(-6); const broad = t => way_ ? mix(way_.wide(row), way_.wide(row + 1), t) : 1, wet = t => way_ ? mix(way_.water(row), way_.water(row + 1), t) : 1;
        for (let i = 0, s = this.s; i <= n; i++) {
            const t = i / n, q = (p0, p1, p2, p3) => 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3), g = (p0, p1, p2, p3) => 0.5 * (p2 - p0 + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t + 3 * (3 * p1 - p0 - 3 * p2 + p3) * t * t), x = q(a.x, b.x, c.x, d.x), z = q(a.z, b.z, c.z, d.z), gx = g(a.x, b.x, c.x, d.x), gz = g(a.z, b.z, c.z, d.z), l = Math.hypot(gx, gz) || 1;
            if (i) s += Math.hypot(x - way[i - 1].x, z - way[i - 1].z); way.push({ x, z, s, rx: -gz / l, rz: gx / l, half: this.half * broad(t) * (1 + 0.1 * wave(s, this.seed)), mid: this.river * 0.45 * wave(s, this.seed + 7), wide: this.river * wet(t) * (1 + 0.22 * wave(s, this.seed + 3)), pool: this._pool(s) });
        }
        const P = { way, long, all: [], k: this.count++ }; this.s = way[n].s; this.pieces.push(P); const put = (o, order = 0) => { o.renderOrder = order; o.visible = P.on !== false; P.all.push(o); this.scene.add(o); return o; };
        const step = make => this.todo.push(() => { if (!this.pieces.includes(P)) return; this.dice = R; this.plan = part; make(); });
        for (const side of [-1, 1]) step(() => put(this._cliff(way, side))); step(() => { put(this._floor(way)); P.river = put(this._river(way)); }); step(() => put(this._plants(way, long)));
        for (const fall of falls) step(() => { put(this._waterfall(way, fall), 3); put(this._mist(way, fall), 4); }); if (this.better) step(() => put(this._shafts(way), 5)); if (things.length) step(() => { for (const o of this._things(way, things)) put(o); });
        if (way_ ? part.arch && way_.wrap(row) % part.arch === 0 && k > this.lead : --this.arch <= 0 && n > 5) { this.arch = 4 + Math.floor(R() * 4); step(() => { for (const o of this._arch(way[n >> 1])) put(o); }); }
    }
    /** Builds what is still missing: everything at the start, later one part in every picture so that the game never stops. */
    build(all = false) { do this.todo.shift()?.(); while (all && this.todo.length); }
    /** Widens the river towards a waterfall: [left, right], 0 … 1. */
    _pool(s) { const p = [0, 0]; for (const f of this.falls) if (f) p[f.side > 0 ? 1 : 0] = Math.max(p[f.side > 0 ? 1 : 0], Math.exp(-(((s - f.s) / (f.wide + 4)) ** 2))); return p; }
    _shore(w, side) { const edge = w.wide + side * w.mid; return mix(edge, Math.max(edge, w.half - 1), w.pool[side > 0 ? 1 : 0]); } // from the middle of the canyon to the water's edge
    _ground(w, x) { const side = x < 0 ? -1 : 1, d = Math.abs(x) - this._shore(w, side); return d < 0 ? LOOK.water - 2.4 * smooth(0, 5, -d) : LOOK.water + 1.1 * smooth(0, 3, d) + 2.6 * smooth(3, 18, d) + 0.35 * wave(w.s * 3 + x * 2.2, 2); }
    _top(w, side) { return LOOK.high * (1 + 0.13 * wave(w.s * 0.8, this.seed + side * 4)); }
    _cliff(way, side) {
        const R = this.fine.rows, n = way.length, caps = 3, V = R + 1 + caps, P = new Float32Array(n * V * 3), C = new Float32Array(n * V * 3), U = new Float32Array(n * V * 2), N = new Float32Array(n * V * 3), I = [], off = side > 0 ? 0 : 61; let o = 0;
        way.forEach((w, i) => {
            const u = w.s + off, top = this._top(w, side), light = 0.86 + 0.24 * clamp(-side * (w.rx * -0.55 + w.rz * 0.35) + 0.35, -0.6, 1), wet = w.pool[side > 0 ? 1 : 0];
            for (let j = 0; j < V; j++, o++) {
                const v = Math.min(1, j / R), cap = Math.max(0, j - R), out = w.half - clamp(rock(u, v), -6, 7) * RELIEF + cap * 9, y = v * top - 1.5 * (1 - v) + cap * 1.2; P.set([w.x + side * w.rx * out, y, w.z + side * w.rz * out], o * 3); N[o * 3 + 1] = 1; U[o * 2] = u / WALL.wide * side; U[o * 2 + 1] = cap ? 0.985 - cap * 0.004 : 0.004 + v * 0.985;
                const shade = light * (0.62 + 0.38 * smooth(0, 0.35, v)) * (1 - 0.38 * wet * (1 - cap / 4)) * (1 + 0.1 * v); C.set([shade * 1.02, shade, shade * (0.95 + 0.07 * (1 - v))], o * 3); if (i < n - 1 && j < V - 1) { const a = o, b = o + V; side > 0 ? I.push(a, b, a + 1, b, b + 1, a + 1) : I.push(a, a + 1, b, b, a + 1, b + 1); }
            }
        });
        return this._mesh({ position: [P, 3], normal: [N, 3], color: [C, 3], uv: [U, 2] }, I, this.wall, true);
    }
    _floor(way) {
        const A = this.fine.across, n = way.length, P = [], N = [], C = [], U = [], I = []; way.forEach((w, i) => {
            for (let j = 0; j <= A; j++) { const t = j / A * 2 - 1, x = Math.sign(t) * Math.abs(t) ** 0.85 * (w.half + 4), y = this._ground(w, x), side = x < 0 ? -1 : 1, d = Math.abs(x) - this._shore(w, side), sand = smooth(2.6, 0.2, d), dark = 1 - 0.45 * smooth(w.half - 9, w.half + 1, Math.abs(x)); P.push(w.x + w.rx * x, y, w.z + w.rz * x); N.push(0, 1, 0); U.push((w.x + w.rx * x) / 12, (w.z + w.rz * x) / 12); C.push(dark * mix(1.02, 2.1, sand), dark * mix(1.02, 1.5, sand), dark * mix(0.95, 1.9, sand)); if (i < n - 1 && j < A) { const a = i * (A + 1) + j, b = a + A + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } }
        }); return this._mesh({ position: [P, 3], normal: [N, 3], color: [C, 3], uv: [U, 2] }, I, this.turf);
    }
    _river(way) {
        const A = 12, n = way.length, P = [], E = [], F = [], I = []; way.forEach((w, i) => { const l = this._shore(w, -1) + 1, r = this._shore(w, 1) + 1; for (let j = 0; j <= A; j++) { const x = mix(-l, r, j / A); P.push(w.x + w.rx * x, LOOK.water, w.z + w.rz * x); E.push(Math.min(x + l, r - x) - 1, w.s, x); F.push(-w.rz, w.rx, Math.max(x < 0 ? w.pool[0] * smooth(l - 12, l, -x) : 0, x > 0 ? w.pool[1] * smooth(r - 12, r, x) : 0)); if (i < n - 1 && j < A) { const a = i * (A + 1) + j, b = a + A + 1; I.push(a, a + 1, b, b, a + 1, b + 1); } } });
        return this._mesh({ position: [P, 3], flow: [E, 3], way: [F, 3] }, I, this.water);
    }
    /** All plants of a piece are one mesh of cards that turn towards the camera. */
    _plants(way, long) {
        const A = [], S = [], U = [], C = [], I = [], R = this.dice, thick = this.fine.plants * (this.plan?.plants ?? 1), trees = this.plan?.trees, card = (name, x, y, z, size, tone = 1, hang = false, flip = R() < 0.5) => {
            const k = CARDS[name], w = k.w * size / 2, h = k.h * size, [u0, v0, u1, v1] = k.uv, b = A.length / 3, p = R() * TAU, low = hang ? -h : -0.06 * h, high = hang ? 0 : 0.94 * h; for (const [cx, cy, u, v] of [[-w, low, flip ? u1 : u0, v0], [w, low, flip ? u0 : u1, v0], [w, high, flip ? u0 : u1, v1], [-w, high, flip ? u1 : u0, v1]]) { A.push(x, y, z); S.push(cx, cy, p, hang ? 1 : 0); U.push(u, v); C.push(tone, tone, tone); } I.push(b, b + 1, b + 2, b, b + 2, b + 3);
        }, pick = L => L[Math.floor(R() * L.length)], many = (list, place) => { for (const [names, per, a, b] of list) for (let i = per * long * thick + R(); i >= 1; i--) place(names, mix(a, b, R())); }, spot = () => way[Math.floor(R() * (way.length - 0.01))];
        for (const side of [-1, 1]) {
            const on = (w, x) => [w.x + side * w.rx * x + (R() - 0.5), w.z + side * w.rz * x + (R() - 0.5)];
            many(BANK, (names, size) => { const w = spot(), shore = this._shore(w, side), room = w.half - 3 - shore; if (room < 2) return; const x = shore + 0.7 + room * R() ** 1.25, [px, pz] = on(w, x); card(pick(names), px, this._ground(w, side * x), pz, size, 0.84 + 0.25 * R()); });
            many(FOOT, (names, size) => { names = trees || names; const w = spot(), shore = this._shore(w, side), x = Math.max(shore + 3.5, w.half - 5.5 - 3 * R()); if (x > w.half - 3) return; const [px, pz] = on(w, x); card(pick(names), px, this._ground(w, side * x) - 0.1, pz, size, 0.86 + 0.2 * R()); });
            many(EDGE, (names, size) => { if (trees && names.length > 2) names = trees; const w = spot(), x = w.half - clamp(rock(w.s + (side > 0 ? 0 : 61), 1), -6, 7) * RELIEF + 1.5 + 11 * R(), [px, pz] = on(w, x); card(pick(names), px, this._top(w, side) - 0.3, pz, size, 0.9 + 0.2 * R()); });
            for (let i = 0.045 * long * thick + R(); i >= 1; i--) { const w = spot(), v = 0.35 + 0.6 * R(), x = w.half - clamp(rock(w.s + (side > 0 ? 0 : 61), v), -6, 7) * RELIEF - 0.5, [px, pz] = on(w, x); card(R() < 0.6 ? 'ivy0' : 'ivy1', px, v * this._top(w, side), pz, 0.8 + 0.9 * R(), 0.9 + 0.2 * R(), true); }
        }
        const m = this._mesh({ position: [A, 3], corner: [S, 4], uv: [U, 2], color: [C, 3] }, I, this.cards, this.fine.shadows); m.customDepthMaterial = this.cardShadow; return m;
    }
    _mesh(attributes, index, material, cast = false) { const g = new THREE.BufferGeometry(); for (const [name, [data, size]] of Object.entries(attributes)) g.setAttribute(name, new THREE.BufferAttribute(data instanceof Float32Array ? data : new Float32Array(data), size)); g.setIndex(index); g.computeBoundingSphere(); g.boundingSphere.radius += 14; const m = new THREE.Mesh(g, material); m.castShadow = cast && this.fine.shadows; m.receiveShadow = this.better || material === this.turf; return m; }
    /** A natural bridge of rock from cliff to cliff, high above the hoops, with ivy. */
    _arch(w) {
        const n = this.better ? 64 : 34, m = this.better ? 20 : 12, P = [], N = [], C = [], U = [], I = [], reach = w.half + 7, off = this.dice() * 128, dir = [-w.rz, w.rx], A = [], lift = a => 52 + 17 * Math.sqrt(Math.max(0, 1 - a * a * 0.98));
        for (let i = 0; i <= n; i++) { const a = i / n * 2 - 1, x = a * reach, y = lift(a), thick = 3.2 + 4.6 * a * a; for (let j = 0; j <= m; j++) { const t = j / m * TAU, r = thick * (1 + 0.3 * rock(off + i * 1.3, (Math.cos(t) + 1) / 2) / 4), cy = Math.sin(t) * r * 0.85, cz = Math.cos(t) * r * 1.05; P.push(w.x + w.rx * x + dir[0] * cz, y + cy, w.z + w.rz * x + dir[1] * cz); N.push(0, 1, 0); const l = 0.66 + 0.4 * Math.sin(t); C.push(l, l, l * 0.98); U.push((off + x) / WALL.wide, 0.35 + 0.2 * Math.abs(t / Math.PI - 1)); if (i < n && j < m) { const q = i * (m + 1) + j, b = q + m + 1; I.push(q, b, q + 1, b, b + 1, q + 1); } } if (i % 2) A.push([x, y, thick]); }
        const rockMesh = this._mesh({ position: [P, 3], normal: [N, 3], color: [C, 3], uv: [U, 2] }, I, this.wall, true), a = [], S = [], V = [], K = [], J = [], R = this.dice; const card = (name, x, y, z, size, hang) => { const k = CARDS[name], W = k.w * size / 2, h = k.h * size, [u0, v0, u1, v1] = k.uv, b = a.length / 3, p = R() * TAU, lo = hang ? -h : -0.1 * h, hi = hang ? 0 : 0.9 * h; for (const q of [[-W, lo, u0, v0], [W, lo, u1, v0], [W, hi, u1, v1], [-W, hi, u0, v1]]) { a.push(x, y, z); S.push(q[0], q[1], p, hang ? 1 : 0); V.push(q[2], q[3]); K.push(1, 1, 1); } J.push(b, b + 1, b + 2, b, b + 2, b + 3); };
        for (const [x, y, t] of A) { if (Math.abs(x) > w.half) continue; for (let e = 0; e < (this.better ? 3 : 1); e++) { const z = (R() - 0.5) * t * 1.3, px = w.x + w.rx * x + dir[0] * z, pz = w.z + w.rz * x + dir[1] * z; card(R() < 0.6 ? 'bush0' : 'fern0', px, y + t * 0.75, pz, 1.1 + R(), false); const f = (R() < 0.5 ? -1 : 1) * t * 1.02; card(R() < 0.7 ? 'ivy0' : 'ivy1', w.x + w.rx * x + dir[0] * f, y + 0.5, w.z + w.rz * x + dir[1] * f, 0.55 + 0.45 * R(), true); } }
        const plants = this._mesh({ position: [a, 3], corner: [S, 4], uv: [V, 2], color: [K, 3] }, J, this.cards); return [rockMesh, plants];
    }
    _waterfall(way, f) {
        const w = way.reduce((a, b) => Math.abs(b.s - f.s) < Math.abs(a.s - f.s) ? b : a), side = f.side, top = this._top(w, side), R = 26, K = 10, P = [], U = [], I = [], dir = [-w.rz, w.rx], off = side > 0 ? 0 : 61; let far = -Infinity; const line = []; // over the edge, then never back into the rock
        for (let j = 0; j <= R; j++) { const v = 1 - j / R; let d = -Infinity; for (let e = -2; e <= 2; e++) d = Math.max(d, clamp(rock(w.s + off + e * f.wide * 0.4, v), -6, 7) * RELIEF); far = Math.max(far, d + 0.5); line.push([w.half - far - 1.6 * Math.sqrt(1 - v), v * top + 0.25]); } line.unshift([w.half + 5, top + 0.7]); line[line.length - 1][1] = LOOK.water; if (f.spout) { const y0 = f.spout * 0.8, x0 = w.half - f.spout * 0.42; line.length = 0; for (let j = 0; j <= R; j++) { const v = j / R; line.push([x0 - 4.5 * v, mix(y0, LOOK.water, v * v * 0.94 + v * 0.06)]); } }
        line.forEach(([x, y], j) => { const t = j / (line.length - 1), W = f.wide * (0.72 + 0.4 * t); for (let i = 0; i <= K; i++) { const a = i / K * 2 - 1, out = x + 0.9 * a * a; P.push(w.x + side * w.rx * out + dir[0] * a * W, y, w.z + side * w.rz * out + dir[1] * a * W); U.push(a, (top - y) / 64, W); if (i < K && j < line.length - 1) { const q = j * (K + 1) + i; I.push(q, q + 1, q + K + 1, q + 1, q + K + 2, q + K + 1); } } }); f.foot = [w.x + side * w.rx * (line.at(-1)[0] - 1.2), w.z + side * w.rz * (line.at(-1)[0] - 1.2), dir]; return this._mesh({ position: [P, 3], fall: [U, 3] }, I, this.fall);
    }
    _mist(way, f) { const A = [], S = [], I = [], [x, z, d] = f.foot; for (let i = 0; i < this.fine.sprays; i++) { const a = ((i + 0.5) / this.fine.sprays * 2 - 1) * f.wide * 1.1, b = A.length / 3, r = 3 + 3.5 * this.dice(), p = this.dice(); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { A.push(x + d[0] * a, 1.2 + 2.2 * this.dice() * (v > -2 ? 0 : 1), z + d[1] * a); S.push(u, v, r, p); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); } return this._mesh({ position: [A, 3], corner: [S, 4] }, I, this.spray); }

    /** Sculptures and animals of a planned way, all of one piece as one mesh; great trees also get a crown of leaves. */
    _things(way, list) {
        const parts = [], R = this.dice, A = [], S = [], U = [], C = [], I = [], card = (name, x, y, z, size, tone, hang) => { const q = CARDS[name], w = q.w * size / 2, h = q.h * size, [u0, v0, u1, v1] = q.uv, b = A.length / 3, p = R() * TAU, lo = hang ? -h : -h / 2, hi = hang ? 0 : h / 2; for (const [cx, cy, u, v] of [[-w, lo, u0, v0], [w, lo, u1, v0], [w, hi, u1, v1], [-w, hi, u0, v1]]) { A.push(x, y, z); S.push(cx, cy, p, hang ? 1 : 0); U.push(u, v); C.push(tone, tone, tone); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
        for (const t of list) for (let i = 0; i < (t.many || 1); i++) {
            const shape = this.shapes.get(t.what); if (!shape) continue; const group = (t.many || 1) > 1, w = way[group ? Math.floor(R() * (way.length - 0.01)) : way.length >> 1], side = t.side, shore = this._shore(w, side), face = t.what === 'face', x = face ? w.half - t.size * 0.18 : clamp(mix(shore + 1, w.half - 5, t.out + (group ? 0.3 * (R() - 0.5) : 0)), 3, w.half - 4), at = x * side, size = t.size * (group ? 0.8 + 0.4 * R() : 1), y = face ? t.size * 0.62 : Math.max(LOOK.water - 0.25 * size, this._ground(w, at)) - 0.03 * size;
            const turn = face ? -side * 1.05 : -side * (t.turn + (group ? 0.9 * (R() - 0.5) : 0)), to = new THREE.Matrix4().compose(new THREE.Vector3(w.x + w.rx * at, y, w.z + w.rz * at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn + Math.atan2(-w.rz, w.rx)), new THREE.Vector3(size, size, size)); parts.push(shape.clone().applyMatrix4(to));
            if (t.what === 'great-tree') for (let q = 0; q < 46 * Math.min(2, this.fine.plants / 1.7); q++) { const a = R() * TAU, d = Math.sqrt(R()) * 17 * size, px = w.x + w.rx * at + Math.cos(a) * d, pz = w.z + w.rz * at + Math.sin(a) * d, py = y + (43 - 7 * (d / 17) ** 2 + 5 * (R() - 0.3)) * size; card(R() < 0.5 ? 'bush0' : 'bush2', px, py, pz, 4.5 + 3 * R(), 0.8 + 0.3 * R(), false); if (q % 4 === 0) card('ivy0', px, py - 1, pz, 1.1 + 0.6 * R(), 0.95, true); }
        }
        const made = []; if (parts.length) { const g = mergeGeometries(parts); parts.forEach(q => q.dispose()); g.computeBoundingSphere(); const m = new THREE.Mesh(g, this.clay); m.castShadow = this.fine.shadows; m.receiveShadow = this.better; made.push(m); } if (I.length) { const m = this._mesh({ position: [A, 3], corner: [S, 4], uv: [U, 2], color: [C, 3] }, I, this.cards, this.fine.shadows); m.customDepthMaterial = this.cardShadow; made.push(m); } return made;
    }
    /** Better graphics: beams of sunlight that fall through the trees on the edge. */
    _shafts(way) { const A = [], S = [], I = []; for (let i = 0; i < 1; i++) { const w = way[Math.floor(this.dice() * way.length)], x = (this.dice() - 0.5) * w.half, b = A.length / 3, r = 3 + 4 * this.dice(), p = this.dice(); for (const [u, v] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { A.push(w.x + w.rx * x + 26 * v, 66 * v, w.z + w.rz * x + 21 * v); S.push(u, v, r, p); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); } return this._mesh({ position: [A, 3], corner: [S, 4] }, I, this.beam); }

    /* ---- materials */
    _cards(map) {
        const turn = 'uniform float time; attribute vec4 corner;', stand = (from, sway) => `vec3 look = ${from}; vec3 across = normalize(vec3(look.z, 0.0, -look.x) + vec3(1e-5, 0.0, 0.0)), rise = normalize(vec3(0.0, 1.0, 0.0) - normalize(look) * normalize(look).y * 0.75); float free = corner.w > 0.5 ? -corner.y : max(0.0, corner.y); float bend = ${sway} * free * free / (free + 3.0) * 0.045; vec3 transformed = position + across * (corner.x + bend * sin(time * ${LOOK.wind.toFixed(1)} + corner.z + position.x * 0.07)) + rise * corner.y;`;
        const M = this.keep(new THREE.MeshLambertMaterial({ map, color: new THREE.Color(1.2, 1.17, 1.08), vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide })); M.onBeforeCompile = s => { s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + turn).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <begin_vertex>', stand('cameraPosition - position', '1.0')); };
        const D = this.cardShadow = this.keep(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4, side: THREE.DoubleSide })); D.onBeforeCompile = s => { s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + turn).replace('#include <begin_vertex>', stand('vec3(0.6, 0.0, 0.48)', '1.0')); }; return M;
    }
    _uniforms(more) { const c = new THREE.Color(LOOK.fog); return { time: this.time, noise: { value: this.noise }, fogColor: { value: c }, fogNear: { value: LOOK.near }, fogFar: { value: LOOK.far }, ...more }; }
    _water() {
        this.mirror = { value: null }; this.mirrorOf = { value: new THREE.Matrix4() };
        return this.keep(new THREE.ShaderMaterial({ defines: this.better ? { MIRROR: 1 } : {}, uniforms: this._uniforms({ mirror: this.mirror, mirrorOf: this.mirrorOf }), vertexShader: 'attribute vec3 flow, way; varying vec3 at, f, w; varying float deep; varying vec4 m; uniform mat4 mirrorOf; void main(){ f = flow; w = way; at = position; m = mirrorOf * vec4(position, 1.0); vec4 q = modelViewMatrix * vec4(position, 1.0); deep = -q.z; gl_Position = projectionMatrix * q; }', fragmentShader: `varying vec3 at, f, w; varying vec4 m; uniform float time; uniform sampler2D noise, mirror; ${FOG}
            void main(){
                vec2 p = vec2(f.z, f.y); float speed = 3.4; vec3 a = texture2D(noise, p * vec2(0.085, 0.05) + vec2(0.0, -time * speed * 0.05)).rgb, b = texture2D(noise, p * vec2(0.21, 0.13) + vec2(0.31, -time * speed * 0.16)).rgb, c = texture2D(noise, p * vec2(0.03, 0.017) + vec2(0.7, -time * speed * 0.02)).rgb;
                vec2 tilt = (a.xy - 0.5) * 0.55 + (b.xy - 0.5) * 0.5 + (c.xy - 0.5) * 0.3; float calm = smoothstep(260.0, 20.0, deep); tilt *= 0.25 + 0.75 * calm; vec2 along = normalize(w.xy), side = vec2(-along.y, along.x); vec2 t = side * tilt.x + along * tilt.y; vec3 n = normalize(vec3(t.x, 1.0, t.y)), v = normalize(cameraPosition - at), r = reflect(-v, n); r.y = abs(r.y);
                float shore = f.x, fresnel = 0.05 + 0.9 * pow(1.0 - max(0.0, dot(v, n)), 4.0), depth = smoothstep(0.0, 7.0, shore);
                vec3 body = mix(vec3(0.34, 0.80, 0.70), vec3(0.015, 0.33, 0.38), depth) * (0.82 + 0.36 * c.z), sky = mix(vec3(0.10, 0.24, 0.10), vec3(0.62, 0.84, 0.95), smoothstep(0.42, 0.86, r.y + (c.z - 0.5) * 0.2));
                #ifdef MIRROR
                    sky = texture2D(mirror, m.xy / m.w + t * 0.055).rgb;
                #endif
                vec3 colour = mix(body, sky, clamp(fresnel, 0.0, 0.85)); colour += vec3(1.0, 0.95, 0.8) * pow(max(0.0, dot(r, normalize(vec3(0.42, 0.62, -0.65)))), 420.0) * 0.9 * calm;
                float lace = a.z * 0.55 + b.z * 0.45, foam = smoothstep(0.34, 0.1, shore / 2.2 + (lace - 0.42) * 3.0) * 0.75 + smoothstep(0.55, 0.74, lace + w.z * 0.42) * (0.12 + 0.88 * w.z); colour = mix(colour, vec3(0.93, 0.985, 1.0), clamp(foam, 0.0, 1.0) * 0.82);
                gl_FragColor = vec4(misty(colour), 1.0);
                #include <colorspace_fragment>
            }` }));
    }
    _fall() {
        return this.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this._uniforms(), vertexShader: 'attribute vec3 fall; varying vec3 f; varying float deep; void main(){ f = fall; vec4 q = modelViewMatrix * vec4(position, 1.0); deep = -q.z; gl_Position = projectionMatrix * q; }', fragmentShader: `varying vec3 f; uniform float time; uniform sampler2D noise; ${FOG}
            void main(){ float x = f.x * f.z, y = sqrt(f.y + 0.02) * 2.2; float a = texture2D(noise, vec2(x * 0.11, y * 0.55 - time * 0.62)).z, b = texture2D(noise, vec2(x * 0.27 + 0.4, y * 0.9 - time * 0.95)).z, c = texture2D(noise, vec2(x * 0.05, y * 0.2 - time * 0.3)).x; float body = a * 0.55 + b * 0.45, edge = smoothstep(1.0, 0.62, abs(f.x) + (b - 0.5) * 0.55); float solid = clamp(smoothstep(0.30, 0.62, body + 0.1) + 0.34, 0.0, 1.0) * edge;
                vec3 colour = mix(vec3(0.42, 0.66, 0.74), vec3(0.97, 1.0, 1.0), smoothstep(0.36, 0.64, body)) * (0.9 + 0.2 * c); gl_FragColor = vec4(misty(colour), solid * 0.96);
                #include <colorspace_fragment>
            }` }));
    }
    _spray() {
        return this.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this._uniforms(), vertexShader: 'attribute vec4 corner; uniform float time; varying vec2 c; varying float deep, life; void main(){ c = corner.xy; life = fract(time * 0.16 + corner.w); vec4 q = modelViewMatrix * vec4(position + vec3(0.0, life * 5.0, 0.0), 1.0); q.xy += corner.xy * corner.z * (0.7 + 0.9 * life); deep = -q.z; gl_Position = projectionMatrix * q; }', fragmentShader: `varying vec2 c; varying float life; uniform sampler2D noise; ${FOG} void main(){ float r = length(c), n = texture2D(noise, c * 0.13 + life * 0.1).z; float a = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.7) * sin(life * 3.1416) * 0.5 * smoothstep(3.0, 16.0, deep); gl_FragColor = vec4(misty(vec3(0.95, 0.99, 1.0)), a);
                #include <colorspace_fragment>
            }` }));
    }
    _beam() {
        return this.keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: this._uniforms(), vertexShader: 'attribute vec4 corner; varying vec2 c; varying float deep, own; void main(){ c = corner.xy; own = corner.w; vec3 look = normalize(cameraPosition - position), along = normalize(vec3(26.0, 66.0, 21.0)); vec4 q = modelViewMatrix * vec4(position + normalize(cross(along, look)) * corner.x * corner.z * (1.3 - 0.5 * corner.y), 1.0); deep = -q.z; gl_Position = projectionMatrix * q; }', fragmentShader: `varying vec2 c; varying float own; uniform float time; uniform sampler2D noise; ${FOG} void main(){ float n = texture2D(noise, vec2(c.x * 0.16 + own, own * 3.0 + time * 0.008)).z, a = pow(max(0.0, 1.0 - c.x * c.x), 1.5) * smoothstep(0.0, 0.25, c.y) * smoothstep(1.0, 0.7, c.y) * (0.25 + 1.2 * n * n) * smoothstep(8.0, 45.0, deep) * smoothstep(130.0, 50.0, deep); gl_FragColor = vec4(vec3(1.0, 0.93, 0.7) * a * 0.09, 1.0);
                #include <colorspace_fragment>
            }` }));
    }
    _sky(map) { const s = new THREE.Mesh(this.keep(new THREE.SphereGeometry(800, 48, 24, 0, TAU, 0, Math.PI / 2 + 0.16)), this.keep(new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false }))); s.renderOrder = -10; s.frustumCulled = false; s.onBeforeRender = (_r, _s, camera) => { s.position.setFromMatrixPosition(camera.matrixWorld); s.position.y -= 10; s.updateMatrixWorld(); s.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, s.matrixWorld); }; return s; }
    /** Macaws cross the canyon in front of the bird, in groups of three. */
    _macaws() {
        const n = this.fine.macaws, M = this.keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), g = this.keep(model(MACAW)), m = new THREE.InstancedMesh(g, M, n); M.onBeforeCompile = s => { s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat own = float(gl_InstanceID) * 1.7, wing = max(0.0, abs(position.x) - 0.1); transformed.y += wing * 0.85 * sin(time * 10.5 + own) + wing * wing * 0.4 * sin(time * 10.5 + own - 0.9);'); };
        m.frustumCulled = false; this.flock = Array.from({ length: n }, (_, i) => ({ i: -1, t: 0, k: i, v: 9 + 4 * Math.random(), h: 0, x: 0 })); return m;
    }
    _fly(dt, x, z) {
        const now = this._index(x, z), q = new THREE.Object3D(); this.flock.forEach((b, k) => {
            const ahead = b.p ? this.pieces.indexOf(b.p) : -1; if (ahead < 0 || ahead < now - 1) { const g = Math.floor(k / 3), lead = k % 3 ? this.flock[g * 3] : null; b.p = lead?.p && this.pieces.includes(lead.p) ? lead.p : this.pieces[Math.min(this.pieces.length - 1, now + 2 + Math.floor(Math.random() * 5))]; b.t = lead ? lead.t - 0.05 * (k % 3) : 0.9 * Math.random(); b.h = lead ? lead.h + 1.5 - 3 * Math.random() : 22 + 30 * Math.random(); b.x = lead ? lead.x + (k % 3 === 1 ? 3 : -3) : (Math.random() - 0.5) * this.half; b.v = lead ? lead.v : 8 + 5 * Math.random(); b.d = lead ? lead.d : Math.random() < 0.5 ? 1 : -1; }
            b.t += dt * b.v * b.d / b.p.long; let j = this.pieces.indexOf(b.p); if (b.t > 1 && this.pieces[j + 1]) { b.p = this.pieces[j + 1]; b.t -= 1; } else if (b.t < 0 && this.pieces[j - 1]) { b.p = this.pieces[j - 1]; b.t += 1; }
            const W = b.p.way, f = clamp(b.t, 0, 0.999) * (W.length - 1), i = Math.floor(f), w = W[i], e = W[i + 1], u = f - i, side = b.x + 5 * Math.sin(this.time.value * 0.35 + k); q.position.set(mix(w.x, e.x, u) + w.rx * side, b.h + 1.6 * Math.sin(this.time.value * 0.8 + k), mix(w.z, e.z, u) + w.rz * side); q.rotation.set(0, Math.atan2(-(e.x - w.x) * b.d, -(e.z - w.z) * b.d), 0.15 * Math.sin(this.time.value * 0.35 + k)); q.scale.setScalar(2.1); q.updateMatrix(); this.macaws.setMatrixAt(k, q.matrix);
        }); this.macaws.instanceMatrix.needsUpdate = true;
    }

    /* ---- every picture */
    tick(dt, camera, x, z) { this.build(!this.built); this.built = true; this.time.value += dt; this.follow(x, z); this._fly(dt, x, z); const c = camera.position, reach = LOOK.far + 40; for (const p of this.pieces) { const m = p.way[p.way.length >> 1], on = Math.hypot(m.x - c.x, m.z - c.z) < reach; if (p.on !== on) { p.on = on; for (const o of p.all) o.visible = on; } } }
    /** Better graphics: what the river mirrors, at half the resolution. */
    reflect(renderer, camera) {
        if (!this.better) return; const size = renderer.getDrawingBufferSize(new THREE.Vector2()).multiplyScalar(0.5).floor(); if (!this.target) { this.target = this.keep(new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType })); this.eye = new THREE.PerspectiveCamera(); this.mirror.value = this.target.texture; } else if (this.target.width !== size.x || this.target.height !== size.y) this.target.setSize(size.x, size.y);
        const e = this.eye, y = LOOK.water; camera.updateMatrixWorld(); const at = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), to = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion); e.position.set(at.x, 2 * y - at.y, at.z); e.up.set(-up.x, up.y, -up.z); e.up.set(up.x, -up.y, up.z).negate(); e.lookAt(at.x + to.x, 2 * y - at.y - to.y, at.z + to.z); e.projectionMatrix.copy(camera.projectionMatrix); e.updateMatrixWorld(); e.matrixWorldInverse.copy(e.matrixWorld).invert();
        const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -y + 0.05).applyMatrix4(e.matrixWorldInverse), P = e.projectionMatrix, E = P.elements, c = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), q = new THREE.Vector4((Math.sign(c.x) + E[8]) / E[0], (Math.sign(c.y) + E[9]) / E[5], -1, (1 + E[10]) / E[14]); c.multiplyScalar(2 / c.dot(q)); E[2] = c.x; E[6] = c.y; E[10] = c.z + 1; E[14] = c.w;
        this.mirrorOf.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(camera.projectionMatrix).multiply(e.matrixWorldInverse); const hidden = this.pieces.map(p => p.river).filter(Boolean); hidden.forEach(o => { o.was = o.visible; o.visible = false; }); const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(this.target); renderer.clear(); renderer.render(this.scene, e); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = auto; hidden.forEach(o => { o.visible = o.was; });
    }
    dispose() { while (this.pieces.length) this._drop(); this.scene.remove(this.sky, this.macaws, this.sun); this.macaws.dispose(); this.own.forEach(x => x.dispose()); }
}
/** Tiling noise: slopes in red and green, height in blue. */
function noiseTexture(size = 256) {
    const H = new Float32Array(size * size), L = [[4, 1], [8, 0.6], [16, 0.38], [32, 0.24], [64, 0.13]]; for (const [n, a] of L) { const G = Float32Array.from({ length: n * n }, () => Math.random()); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const u = x / size * n, v = y / size * n, i = Math.floor(u), j = Math.floor(v), f = (u - i) ** 2 * (3 - 2 * (u - i)), g = (v - j) ** 2 * (3 - 2 * (v - j)), at = (p, q) => G[(q % n) * n + p % n]; H[y * size + x] += a * mix(mix(at(i, j), at(i + 1, j), f), mix(at(i, j + 1), at(i + 1, j + 1), f), g); } }
    let low = Infinity, high = -Infinity; for (const h of H) { low = Math.min(low, h); high = Math.max(high, h); } const D = new Uint8Array(size * size * 4), h = (x, y) => (H[((y + size) % size) * size + (x + size) % size] - low) / (high - low); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const o = (y * size + x) * 4; D[o] = clamp(127.5 + (h(x + 1, y) - h(x - 1, y)) * 900, 0, 255); D[o + 1] = clamp(127.5 + (h(x, y + 1) - h(x, y - 1)) * 900, 0, 255); D[o + 2] = h(x, y) * 255; D[o + 3] = 255; }
    const t = new THREE.DataTexture(D, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
