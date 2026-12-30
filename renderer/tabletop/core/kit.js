/** Workshop: reusable geometry and props for all tabletop games. */
import * as THREE from 'three';
import { RoundedBoxGeometry } from '../../../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries as merge, toCreasedNormals } from '../../../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

/** Merging needs the same attributes everywhere, so texture coordinates are kept only when all parts have them. */
const plain = list => { if (!list.every(g => g.attributes.uv)) list.forEach(g => g.deleteAttribute('uv')); return list; };
export const mergeGeometries = list => merge(plain(list.map(g => g.index ? g.toNonIndexed() : g)), false);
const frac = v => v - Math.floor(v);
const jitter = seed => [frac(Math.sin(seed * 12.9898) * 43758.5453), frac(Math.sin(seed * 78.233) * 12345.678)];

/** Planar texture coordinates in board units; the wood grain follows `grain`. */
export function boxUV(geometry, { scale = 9, grain = 'x', seed = 1 } = {}) {
    const p = geometry.attributes.position, n = geometry.attributes.normal, uv = new Float32Array(p.count * 2);
    const [ou, ov] = jitter(seed);
    for (let i = 0; i < p.count; i++) {
        const x = grain === 'x' ? p.getX(i) : p.getZ(i), z = grain === 'x' ? p.getZ(i) : p.getX(i), y = p.getY(i);
        const nx = Math.abs(grain === 'x' ? n.getX(i) : n.getZ(i)), nz = Math.abs(grain === 'x' ? n.getZ(i) : n.getX(i)), ny = Math.abs(n.getY(i));
        let u = x, v = z;
        if (nz > ny && nz >= nx) v = y; else if (nx > ny && nx > nz) { u = y; v = z; }
        uv[i * 2] = u / scale + ou * 7; uv[i * 2 + 1] = v / scale + ov * 7;
    }
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geometry;
}

const solid = (geometry, material) => { const m = new THREE.Mesh(geometry, material); m.castShadow = m.receiveShadow = true; return m; };
export { solid };

export function box(w, h, d, material, { radius = 0.03, segments = 2, ...uv } = {}) {
    const r = Math.min(radius, w / 2.01, h / 2.01, d / 2.01);
    return solid(boxUV(r > 0 ? new RoundedBoxGeometry(w, h, d, segments, r) : new THREE.BoxGeometry(w, h, d), uv), material);
}

/** Many separately veneered tiles merged into one mesh; items: {x, z, w, d}. */
export function tiles(items, material, { h = 0.1, y = 0, gap = 0.008, bevel = 0.012, scale = 9, alternate = false } = {}) {
    const list = items.map((it, i) => {
        const g = bevelTile(it.w - gap, h, it.d - gap, bevel);
        boxUV(g, { scale, seed: i * 1.37 + 3, grain: alternate && i % 2 ? 'z' : 'x' });
        return g.translate(it.x, y - h / 2, it.z);
    });
    return solid(mergeGeometries(list), material);
}

/** Box with a chamfered top edge only (12 + 8 triangles). */
function bevelTile(w, h, d, b) {
    const x = w / 2, z = d / 2, t = h / 2, xi = x - b, zi = z - b, m = t - b;
    const v = [], quad = (...q) => v.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
    quad([-xi, t, zi], [xi, t, zi], [xi, t, -zi], [-xi, t, -zi]);
    quad([-x, m, z], [x, m, z], [xi, t, zi], [-xi, t, zi]);
    quad([x, m, -z], [-x, m, -z], [-xi, t, -zi], [xi, t, -zi]);
    quad([x, m, z], [x, m, -z], [xi, t, -zi], [xi, t, zi]);
    quad([-x, m, -z], [-x, m, z], [-xi, t, zi], [-xi, t, -zi]);
    quad([-x, -t, z], [x, -t, z], [x, m, z], [-x, m, z]);
    quad([x, -t, -z], [-x, -t, -z], [-x, m, -z], [x, m, -z]);
    quad([x, -t, z], [x, -t, -z], [x, m, -z], [x, m, z]);
    quad([-x, -t, -z], [-x, -t, z], [-x, m, z], [-x, m, -z]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
}

/** Boards are this thick: their playing surface is y = 0 and the table lies at FLOOR. */
export const FLOOR = -0.62;

const arc = (cx, cy, r, a0, a1, n = 6) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });

/** Moulded, mitred frame around a w x d opening. Top of the playing surface is y = 0. */
export function frame(w, d, material, { width = 0.7, lip = 0.09, base = FLOOR, scale = 9, seed = 5 } = {}) {
    const r = Math.min(0.12, width * 0.2), P = Math.PI;
    const profile = [
        [0, -0.05], ...arc(r * 0.5, lip * 0.55, r * 0.5, P, P / 2, 4),
        [width * 0.24, lip * 0.55 + r * 0.5], [width * 0.27, lip * 0.35 + r * 0.5], ...arc(width * 0.62, lip * 0.35 + r * 0.5 - width * 0.5, width * 0.62, P * 0.66, P * 0.42, 6),
        ...arc(width - r, lip * 0.2 - r * 0.6, r, P / 2, 0, 6),
        [width, base * 0.62], ...arc(width - 0.02, base * 0.62 - r * 0.5, r * 0.55, P / 2, -P / 2, 6), [width * 0.98, base],
    ];
    const lengths = [0];
    for (let i = 1; i < profile.length; i++) lengths[i] = lengths[i - 1] + Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]);
    const sides = [];
    for (let s = 0; s < 4; s++) {
        const along = s % 2 ? d : w, off = (s % 2 ? w : d) / 2, position = [], uv = [], [ou, ov] = jitter(seed + s * 2.7);
        const at = (i, e) => [e * (along / 2 + profile[i][0]), profile[i][1], off + profile[i][0]];
        const tex = (i, e) => [e * (along / 2 + profile[i][0]) / scale + ou * 5, lengths[i] / scale + ov * 5];
        for (let i = 0; i + 1 < profile.length; i++) {
            const a = at(i, -1), b = at(i, 1), c = at(i + 1, 1), e = at(i + 1, -1);
            position.push(...a, ...e, ...c, ...a, ...c, ...b);
            uv.push(...tex(i, -1), ...tex(i + 1, -1), ...tex(i + 1, 1), ...tex(i, -1), ...tex(i + 1, 1), ...tex(i, 1));
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.computeVertexNormals(); g.rotateY(s * P / 2);
        sides.push(toCreasedNormals(g, 0.7));
    }
    return solid(mergeGeometries(sides), material);
}

/** Lathe-turned piece. Points are [radius, y]; a third element 1 marks a flowing curve. */
export function turnedGeometry(points, segments = 44, seed = 1) {
    const out = [];
    for (let i = 0; i < points.length; i++) {
        if (!points[i][2]) { out.push(new THREE.Vector2(points[i][0], points[i][1])); continue; }
        const run = [points[Math.max(0, i - 1)]];
        while (i < points.length && points[i][2]) run.push(points[i++]);
        if (i < points.length) run.push(points[i]);
        const curve = new THREE.CatmullRomCurve3(run.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal');
        curve.getPoints((run.length - 1) * 5).slice(1, i < points.length ? -1 : undefined).forEach(p => out.push(new THREE.Vector2(Math.max(0, p.x), p.y)));
        i--;
    }
    const g = toCreasedNormals(new THREE.LatheGeometry(out, segments), 0.62);
    return grainUV(g, seed);
}

/** Smooth body through elliptic sections [x, y, angle, half width in the xy plane, half depth in z]. */
export function loft(sections, { around = 28, steps = 6 } = {}) {
    const mix = (k, t) => { // Catmull-Rom through the section values
        const n = sections.length - 1, i = Math.min(n - 1, Math.floor(t)), f = t - i;
        const [a, b, c, d] = [sections[Math.max(0, i - 1)][k], sections[i][k], sections[i + 1][k], sections[Math.min(n, i + 2)][k]];
        return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
    };
    const rings = (sections.length - 1) * steps, position = [], index = [];
    for (let i = 0; i <= rings; i++) {
        const t = i / steps, [x, y, a, w, d] = [0, 1, 2, 3, 4].map(k => mix(k, t));
        for (let j = 0; j < around; j++) { const p = j / around * 2 * Math.PI, u = Math.cos(p) * w; position.push(x + Math.cos(a) * u, y + Math.sin(a) * u, Math.sin(p) * d); }
    }
    for (const [i, s] of [[0, sections[0]], [rings, sections.at(-1)]]) position.push(s[0], s[1], 0);
    const v = (i, j) => i * around + j % around, end = (rings + 1) * around;
    for (let j = 0; j < around; j++) {
        for (let i = 0; i < rings; i++) index.push(v(i, j), v(i + 1, j), v(i, j + 1), v(i, j + 1), v(i + 1, j), v(i + 1, j + 1));
        index.push(end, v(0, j), v(0, j + 1), end + 1, v(rings, j + 1), v(rings, j));
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setIndex(index); g.computeVertexNormals();
    g.computeBoundingBox(); // make sure the surface faces outwards
    const p = g.attributes.position, q = g.attributes.normal, m = Math.floor(rings / 2) * around + Math.floor(around / 4);
    if (q.getZ(m) * p.getZ(m) < 0) { for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1], index[i]]; g.setIndex(index); g.computeVertexNormals(); }
    return g.toNonIndexed();
}

/** Solid-wood projection for upright pieces: the grain runs along y. */
export function grainUV(g, seed = 1, k = 0.16) {
    const p = g.attributes.position, uv = new Float32Array(p.count * 2), [ou, ov] = jitter(seed);
    for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getY(i) * k + ou * 6; uv[i * 2 + 1] = (p.getX(i) + p.getZ(i) * 0.55) * k + ov * 6; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
}

const shared = new Map();
/** Geometry cache that survives Stage.clear(). */
export function once(key, make) {
    if (!shared.has(key)) { const g = make(); g.userData.shared = true; shared.set(key, g); }
    return shared.get(key);
}

export const turned = (key, points, material, segments) => solid(once(`t:${key}`, () => turnedGeometry(points, segments, key.length * 3.1 + key.charCodeAt(0))), material);
export const disc = (r, h, material, bevel = 0.05) => turned(`disc:${r}:${h}:${bevel}`, [[0, 0], [r - bevel, 0], [r, bevel], [r, h - bevel], [r - bevel, h], [0, h]], material);
export const ball = (r, material, detail = 32) => solid(once(`ball:${r}:${detail}`, () => grainUV(new THREE.SphereGeometry(r, detail, detail / 2), 2, 0.3)), material);

/** Go stone / lens shape. */
export const lens = (r, h, material) => solid(once(`lens:${r}:${h}`, () => { const g = new THREE.SphereGeometry(r, 36, 18); g.scale(1, h / (2 * r), 1); g.translate(0, h / 2, 0); return grainUV(g, 4, 0.3); }), material);

export function pawnFigure(material, size = 1) {
    const m = turned('pawnfig', [[0, 0], [0.3, 0], [0.32, 0.05], [0.3, 0.1, 1], [0.2, 0.2, 1], [0.135, 0.42, 1], [0.12, 0.58, 1], [0.19, 0.62], [0.19, 0.655], [0.12, 0.68], [0.185, 0.76, 1], [0.2, 0.86, 1], [0.14, 0.99, 1], [0, 1.04, 1]], material);
    m.scale.setScalar(size); return m;
}

/** Flat strip between two points on the board (engraved or inlaid line). */
export function strip(a, b, width, y = 0.002) {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) + width;
    const g = new THREE.PlaneGeometry(len, width); g.rotateX(-Math.PI / 2); g.rotateY(-Math.atan2(dz, dx)); g.translate((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2);
    return g;
}
export const flat = (list, material) => { const m = new THREE.Mesh(mergeGeometries(list), material); m.receiveShadow = true; return m; };
export const dot = (x, z, r, y = 0.003, seg = 24) => { const g = new THREE.CircleGeometry(r, seg); g.rotateX(-Math.PI / 2); g.translate(x, y, z); return g; };
export const ring = (x, z, r0, r1, y = 0.003, seg = 40, a0 = 0, a1 = Math.PI * 2) => { const g = new THREE.RingGeometry(r0, r1, seg, 1, a0, a1); g.rotateX(-Math.PI / 2); g.translate(x, y, z); return g; };
/** Polygon given by board points [[x, z], ...]. */
export const poly = (points, y = 0.003) => { const s = new THREE.Shape(points.map(p => new THREE.Vector2(p[0], -p[1]))); const g = new THREE.ShapeGeometry(s); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; };

/** Extruded polygon slab with bevelled edges; its top lies at y = h. */
export function slab(points, h, material, { bevel = 0.03, scale = 9, seed = 1, holes = [], grain = 'x', curve = 6 } = {}) {
    const shape = points instanceof THREE.Shape ? points : new THREE.Shape(points.map(p => new THREE.Vector2(p[0], -p[1])));
    holes.forEach(hole => shape.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(p[0], -p[1])))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: h - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: curve });
    g.rotateX(-Math.PI / 2); g.translate(0, bevel, 0);
    return solid(boxUV(toCreasedNormals(g, 0.7), { scale, seed, grain }), material);
}

/* ── Text and pictures ────────────────────────────────────────── */

export const FONT = { atelier: '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif', palazzo: '"Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif', orbital: 'Inter, "Segoe UI", sans-serif' };

export function canvasTexture(w, h, paint, { anisotropy = 8 } = {}) {
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    paint(canvas.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; return t;
}

const labels = new Map();
/** Text lying on the board. `size` is the letter height in board units. */
export function label(text, { size = 0.4, color = '#2a160b', style = 'atelier', weight = 600, glow = false, upright = false } = {}) {
    const key = [text, color, style, weight].join('|');
    if (!labels.has(key)) {
        if (labels.size > 400) { const [old, entry] = labels.entries().next().value; entry.texture.dispose(); labels.delete(old); } // changing numbers must not pile up
        const probe = document.createElement('canvas').getContext('2d'), font = `${weight} 96px ${FONT[style]}`;
        probe.font = font; const w = Math.ceil(probe.measureText(text).width) + 24;
        labels.set(key, { aspect: w / 128, texture: canvasTexture(w, 128, ctx => { ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, w / 2, 68); }) });
    }
    const { texture, aspect } = labels.get(key), g = new THREE.PlaneGeometry(size * 1.33 * aspect, size * 1.33);
    if (!upright) g.rotateX(-Math.PI / 2);
    const material = glow || style === 'orbital' ? new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false, toneMapped: false }) : new THREE.MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 0.6 });
    const m = new THREE.Mesh(g, material); m.receiveShadow = !glow; m.renderOrder = 2; return m;
}

/* ── Dice ─────────────────────────────────────────────────────── */

const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };

/** A cube with pips for six sides, otherwise a long die with `sides` numbered faces. */
export function die(theme, sides = 6, size = 0.62, role = 'ivory') {
    const group = new THREE.Group(); group.userData.sides = sides;
    const ink = theme.id === 'orbital' ? theme.mat('accent') : theme.mat('hole');
    if (sides === 6) {
        group.add(box(size, size, size, theme.mat(role), { radius: size * 0.16, segments: 5 }));
        const pips = [], e = size / 2 + 0.001, s = size * 0.25;
        // Faces: +y 1, +z 2, +x 3, -x 4, -z 5, -y 6 (opposite sides add up to seven).
        const faces = [[1, g => g], [2, g => g.rotateX(Math.PI / 2)], [3, g => g.rotateZ(-Math.PI / 2)], [4, g => g.rotateZ(Math.PI / 2)], [5, g => g.rotateX(-Math.PI / 2)], [6, g => g.rotateX(Math.PI)]];
        for (const [value, turn] of faces) for (const [x, z] of PIPS[value]) pips.push(turn(dot(x * s, z * s, size * (value === 1 ? 0.13 : 0.092), e)));
        group.add(new THREE.Mesh(mergeGeometries(pips), ink));
    } else {
        const r = size * 0.62, len = size * 1.7, inner = r * Math.cos(Math.PI / sides), prism = new THREE.CylinderGeometry(r, r, len, sides, 1);
        prism.rotateY(Math.PI / sides); prism.rotateZ(Math.PI / 2);
        group.add(solid(boxUV(toCreasedNormals(prism, 0.2), {}), theme.mat(role)));
        const tall = Math.min(size * 0.62, 2 * r * Math.sin(Math.PI / sides) * 0.8);
        for (let i = 0; i < sides; i++) {
            const l = label(String(i + 1), { size: tall, style: theme.id, color: theme.id === 'orbital' ? '#eaffff' : '#24140b' }), holder = new THREE.Group();
            l.position.y = inner + 0.004; holder.add(l); holder.rotation.x = i * 2 * Math.PI / sides; group.add(holder);
        }
    }
    return group;
}

/** Orientation that shows `value` on top. */
export function dieQuaternion(sides, value, spin = 0) {
    const q = new THREE.Quaternion();
    if (sides === 6) q.setFromEuler(new THREE.Euler(...{ 1: [0, 0, 0], 2: [-Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2], 4: [0, 0, -Math.PI / 2], 5: [Math.PI / 2, 0, 0], 6: [Math.PI, 0, 0] }[value]));
    else q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -(value - 1) * 2 * Math.PI / sides);
    return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin).multiply(q);
}
export const dieRest = (sides, size) => sides === 6 ? size / 2 : size * 0.62 * Math.cos(Math.PI / sides);
