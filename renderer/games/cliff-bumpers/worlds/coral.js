/** Cliff Bumpers: seven kinds of coral with a painted skin, for every world with a sea. Each is about 1 m in size, pale, and is coloured by `World.reef`. */
import { ORDER, THREE, World, noise, seeded, smooth } from './kit.js';

const TAU = Math.PI * 2, SIDE = 512, HALF = SIDE / 2; // four pictures: 0 polyps, 1 folds of a brain, 2 ridges, 3 the net of a sea fan
let skin = null;
/** The painted skin: white with grey hollows; the sea fan is cut out. */
function paint() {
    if (skin) return skin; const v = document.createElement('canvas'); v.width = v.height = SIDE; const q = v.getContext('2d'), r = seeded(9), im = q.createImageData(SIDE, SIDE), D = im.data;
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const o = (y * SIDE + x) * 4, cell = (x >= HALF ? 1 : 0) + (y >= HALF ? 2 : 0), u = (x % HALF) / HALF, w = (y % HALF) / HALF; let t = 1;
        if (cell === 0) { const i = u * 14, j = w * 14, a = Math.floor(j) % 2 * 0.5, d = Math.hypot(((i + a) % 1) - 0.5, (j % 1) - 0.5); t = 0.8 + 0.2 * smooth(0.5, 0.36, d) - 0.42 * smooth(0.2, 0.1, d); }
        else if (cell === 1) { const f = noise(u * 9 + 4, w * 9 + 7) + 0.5 * noise(u * 17 + 9, w * 17 + 3), e = Math.abs(((f * 5.4) % 1) - 0.5) * 2; t = 0.42 + 0.62 * smooth(0.12, 0.7, e); }
        else if (cell === 2) { const e = Math.abs(((u * 26 + 0.7 * noise(u * 9, w * 6)) % 1) - 0.5) * 2; t = 0.66 + 0.34 * smooth(0.1, 0.8, e) - 0.14 * noise(u * 40, w * 40); }
        const g = Math.round(255 * Math.max(0, Math.min(1, t))); D[o] = D[o + 1] = D[o + 2] = g; D[o + 3] = cell === 3 ? 0 : 255; }
    q.putImageData(im, 0, 0); q.save(); q.beginPath(); q.rect(HALF + 1, HALF + 1, HALF - 2, HALF - 2); q.clip(); q.translate(HALF * 1.5, SIDE - 3); q.lineCap = 'round'; const inside = (x, y) => { const h = -y / (HALF * 0.95), l = Math.abs(x) / (HALF * 0.485); return h > -0.02 && h < 1 && l < Math.sqrt(Math.max(0, 1 - ((h - 0.52) / 0.5) ** 2)) + (h < 0.3 ? 0.08 : 0); };
    const grow = (x, y, a, w, l, depth = 0) => { for (let i = 0; i < l; i++) { const e = x + 5 * Math.sin(a), f = y - 5 * Math.cos(a); if (!inside(e, f)) return; q.strokeStyle = `rgb(${Array(3).fill(Math.round(205 + 45 * r()))})`; q.lineWidth = w; q.beginPath(); q.moveTo(x, y); q.lineTo(e, f); q.stroke(); x = e; y = f; a += (r() - 0.5) * 0.22; w = Math.max(1.9, w * 0.965); if (depth < 3 && r() < 0.2) grow(x, y, a + (r() < 0.5 ? -1 : 1) * (0.35 + 0.35 * r()), w * 0.78, (l - i) * 0.7, depth + 1); } };
    for (let i = 0; i < 9; i++) grow((i - 4) * 1.5, 0, (i - 4) * 0.21, 8 - Math.abs(i - 4) * 0.6, 50); q.globalAlpha = 0.9; q.lineWidth = 1.3; q.strokeStyle = '#c4c4c4'; for (let y = -8; y > -HALF * 0.95; y -= 8) for (let x = -HALF / 2; x < HALF / 2; x += 7) if (inside(x, y) && inside(x + 7, y - 4)) { q.beginPath(); q.moveTo(x, y + 3 * r()); q.lineTo(x + 7, y - 4 + 3 * r()); q.stroke(); } q.restore();
    skin = new THREE.CanvasTexture(v); skin.colorSpace = THREE.SRGBColorSpace; skin.anisotropy = 4; return skin;
}

/** Collects smooth surfaces with colour and a place in the painted skin. */
class Coral {
    constructor() { this.P = []; this.C = []; this.U = []; this.I = []; }
    put(p, tone, cell, u, v) { this.P.push(...p); this.C.push(tone, tone, tone); const k = 0.012, f = t => k + (1 - 2 * k) * Math.max(0, Math.min(1, t)); this.U.push(((cell & 1) + f(u)) / 2, 1 - ((cell >> 1) + 1 - f(v)) / 2); return this.P.length / 3 - 1; }
    /** A net of points at(i, j) => [x, y, z, tone, u, v]; `closed`: the last row meets the first. */
    net(n, m, cell, at) { const s = this.P.length / 3; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const [x, y, z, tone, u, v] = at(i / n, j / m); this.put([x, y, z], tone, cell, u, v); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = s + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; this.I.push(a, b, d, a, d, c); } }
    /** A tube along points [x, y, z, radius, tone]. */
    tube(path, n = 6, cell = 0) { const V = path.map(p => new THREE.Vector3(p[0], p[1], p[2])), side = new THREE.Vector3(), up = new THREE.Vector3(), way = new THREE.Vector3(); this.net(n, path.length - 1, cell, (s, t) => { const j = Math.round(t * (path.length - 1)), p = path[j], a = s * TAU; way.copy(V[Math.min(V.length - 1, j + 1)]).sub(V[Math.max(0, j - 1)]).normalize(); side.set(1, 0.13, 0.31).cross(way).normalize(); up.copy(way).cross(side); const c = Math.cos(a) * p[3], e = Math.sin(a) * p[3]; return [p[0] + side.x * c + up.x * e, p[1] + side.y * c + up.y * e, p[2] + side.z * c + up.z * e, p[4], s, t]; }); }
    done() { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); G.setIndex(this.I); G.computeVertexNormals(); return G; }
}

/** `few`: 0 all of it, 1 simpler, 2 for those far away. */
const FAR = 20; // further than so many times its size a coral of the basic graphics is drawn in the simplest way
const KINDS = [
    // Antlers with white tips.
    (b, few) => { const r = seeded(3), grow = (x, y, z, a, up, l, w, n) => { const path = []; for (let i = 0; i <= 3; i++) { const t = i / 3; path.push([x, y, z, w * (1 - 0.3 * t) * (n ? 1 : [1, 0.95, 0.8, 0.28][i]), n ? 0.42 + 0.12 * (2 - n) + 0.08 * t : 0.62 + 0.75 * t]); if (i < 3) { const c = Math.sqrt(1 - up * up); x += l / 3 * c * Math.cos(a); y += l / 3 * up; z += l / 3 * c * Math.sin(a); up = Math.min(0.96, up + 0.1); a += (r() - 0.5) * 0.3; } } b.tube(few > 1 ? [path[0], path[2], path[3]] : path, [7, 5, 3][few]); if (n) for (let i = 0; i < 3; i++) grow(x, y, z, a + (i - 1) * 1.5 + (r() - 0.5) * 0.7, 0.5 + 0.4 * r(), l * 0.72, w * 0.72, n - 1); }; for (let i = 0; i < (few ? 5 : 6); i++) grow(0, 0, 0, i * 1.26, 0.62, 0.42, 0.075, few ? 1 : 2); },
    // Brains.
    (b, few) => { for (const [x, z, s, y] of [[0, 0, 0.72, 0.12], [0.72, 0.28, 0.4, 0.04], [-0.42, 0.62, 0.34, 0.03]]) b.net([22, 14, 9][few], [12, 7, 4][few], 1, (u, v) => { const a = u * TAU, t = v * 1.85, k = 0.94 + 0.12 * noise(Math.cos(a) * Math.sin(t) * 2 + 5 + s, Math.sin(a) * Math.sin(t) * 2 + 5); return [x + s * k * Math.sin(t) * Math.sin(a), y + s * 0.82 * k * Math.cos(t), z + s * k * Math.sin(t) * Math.cos(a), 0.5 + 0.55 * Math.max(0, Math.cos(t)) + 0.12, 0.5 + 0.48 * v * Math.cos(a), 0.5 + 0.48 * v * Math.sin(a)]; }); },
    // Tubes with a dark mouth.
    (b, few) => { const r = seeded(5); for (let i = 0; i < [11, 7, 6][few]; i++) { const a = i * 2.4, d = i ? 0.17 + 0.035 * i : 0, h = (0.65 + 0.65 * r()) * (1 - 0.02 * i), lean = 0.25 * d, w = 0.1 + 0.035 * r(), x = d * Math.cos(a), z = d * Math.sin(a), e = t => [x * (1 + lean * t * 3), h * t, z * (1 + lean * t * 3)]; b.tube([[...e(0), w * 0.8, 0.4], [...e(0.35), w, 0.62], [...e(0.75), w * 1.02, 0.85], [...e(0.97), w * 1.3, 1.15], [...e(1), w * 1.12, 1.2], [...e(0.93), w * 0.74, 0.3], [...e(0.6), w * 0.3, 0.05]].filter((_, k) => few < 2 || ![1, 2, 6].includes(k)), [10, 7, 5][few], 2); } },
    // Sea fans, a little bent.
    (b, few) => { for (const [x, z, a, s] of few ? [[0, 0, 0.2, 1.25], [0.25, -0.2, 1.3, 0.95]] : [[0, 0, 0.2, 1.3], [0.3, -0.25, 1.2, 1], [-0.35, -0.2, -0.8, 0.85]]) b.net(4, 3, 3, (u, v) => { const w = (u - 0.5) * 1.15 * s, bend = 0.16 * s * (Math.cos((u - 0.5) * 3) - 0.6 + v * v); return [x + w * Math.cos(a) + bend * Math.sin(a), v * 1.18 * s, z - w * Math.sin(a) + bend * Math.cos(a), 0.62 + 0.55 * v, u, v]; }); },
    // Tables on a stalk, one above the other, with a pale rim.
    (b, few) => { for (const [x, z, y, s] of [[0, 0, 0.62, 0.95], [0.34, 0.24, 0.36, 0.66], [-0.4, 0.2, 0.2, 0.52]]) { b.tube([[x * 0.4, 0, z * 0.4, 0.16 * s, 0.5], [x * 0.8, y * 0.6, z * 0.8, 0.11 * s, 0.62], [x, y, z, 0.24 * s, 0.72]], 6, 2); const n = [26, 16, 10][few], edge = u => s * (0.8 + 0.3 * noise(Math.cos(u * TAU) * 1.6 + s * 9, Math.sin(u * TAU) * 1.6 + 7) + 0.05 * Math.cos(u * TAU * 9)); b.net(n, 4, 2, (u, v) => { const [q, h, t] = [[0, 0.03, 0.8], [0.6, 0.05, 0.92], [0.97, 0.14, 1.3], [0.95, 0.09, 1.1], [0.1, -0.05, 0.72]][Math.round(v * 4)], a = u * TAU, d = q * edge(u % 1); return [x + d * Math.sin(a), y + h * s, z + d * Math.cos(a), t, u, q]; }); } },
    // Lettuce: a ruffled leaf that winds outwards.
    (b, few) => { const n = [72, 40, 28][few]; b.net(n, 3, 2, (u, v) => { const a = u * TAU * 2.3, d = 0.1 + 0.42 * u + v * (0.16 + 0.34 * u), wave = Math.sin(a * 7.3) * 0.16 * v * (0.4 + u); return [(d + wave * 0.5) * Math.cos(a), 0.05 + v * (0.62 - 0.22 * u) + wave * 0.8, (d + wave * 0.5) * Math.sin(a), 0.42 + 0.8 * v * v, (u * 6) % 1, v]; }); },
    // Fingers, thick and round.
    (b, few) => { const r = seeded(8), N = [15, 9, 7][few]; for (let i = 0; i < N; i++) { const a = i * 2.4, d = 0.62 * Math.sqrt(i / N), h = (0.72 + 0.35 * r()) * (1 - 0.6 * d), w = 0.13 + 0.05 * r(), x = d * Math.cos(a), z = d * Math.sin(a), e = t => [x * (1 + 0.35 * t), h * t, z * (1 + 0.35 * t)]; b.tube([[...e(0), w * 0.7, 0.36], [...e(0.5), w, 0.66], [...e(0.86), w * 0.98, 1], [...e(0.98), w * 0.62, 1.2], [...e(1.02), 0.005, 1.25]].filter((_, k) => few < 2 || k !== 2), [8, 6, 5][few]); } },
];
const TONES = ['#ff6f91', '#ff9d4a', '#b07bff', '#ffd24a', '#3fd6c4', '#ff5560', '#6fa8ff', '#f0f0d8', '#7fd85a', '#ff8fd8'];
/** A reef: list of [x, y, z, size] is filled with all kinds in strong colours. */
World.prototype.reef = function (list, { tones = TONES, seed = 61 } = {}) {
    const r = seeded(seed), S = KINDS.map(() => []), plain = this.fine.plain, [M, FAN] = [0, 0.42].map(alphaTest => new THREE.MeshLambertMaterial({ map: paint(), vertexColors: true, alphaTest, side: THREE.DoubleSide, emissive: '#123a44' })); // only the sea fan has holes // the skin is shared and stays
    for (const [x, y, z, s] of list) S[Math.floor(r() * KINDS.length)].push([x, y, z, s * (0.85 + 0.4 * r()), s * (0.85 + 0.45 * r()), s * (0.85 + 0.4 * r()), r() * TAU, tones[Math.floor(r() * tones.length)], (r() - 0.5) * 0.5, (r() - 0.5) * 0.5]);
    KINDS.forEach((draw, i) => { if (!S[i].length) return; const far = p => plain && i !== 3 && Math.hypot(p[0], p[2]) - this.radius > FAR * p[3]; for (const few of plain ? [1, 2] : [0]) { const L = S[i].filter(p => !plain || far(p) === few > 1), b = new Coral(); if (L.length) { draw(b, few); this.many(b.done(), i === 3 ? FAN : M, L, ORDER.slopes); } } });
};
