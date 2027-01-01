/** Real feathers for the Flappy birds: wings with an arm and a hand, a fan of tail feathers and down all over the body. The bird flies towards -z; 1 = radius of its body. */
import * as THREE from '../../../node_modules/three/build/three.module.js';

const TONES = Object.freeze({ flight: ['#ffc21c', '#f08a12', '#c75c10'], cover: ['#ffd94a', '#ffbe1e', '#f59a16'], small: ['#ffe56e', '#ffd032', '#ffb61c'] }); // root, middle, tip
const DOWN = Object.freeze({ count: 2100, size: 0.27, lift: 0.62 }); // little feathers on the body
const V = (x, y, z) => new THREE.Vector3(x, y, z), rad = d => d * Math.PI / 180;

/** Collects curved feathers as one geometry. */
class Quills {
    constructor() { this.P = []; this.N = []; this.C = []; this.U = []; this.I = []; }
    /** from: root; along: direction; up: outer side; droop: how much the tip bends down, in parts of the length; down: soft feather. */
    add(from, along, up, long, wide, tones, { droop = 0.1, parts = 5, soft = false, shade = 1, like = null } = {}) {
        const d = along.clone().normalize(), s = V().crossVectors(d, up).normalize(), n = V().crossVectors(s, d).normalize(), c = tones.map(t => new THREE.Color(t)), q = new THREE.Color(), first = this.P.length / 3, p = V();
        for (let i = 0; i <= parts; i++) { const t = i / parts; q.copy(c[0]).lerp(c[1], Math.min(1, t * 1.7)).lerp(c[2] ?? c[1], Math.max(0, t * 2.2 - 1.2)).multiplyScalar(shade); for (const k of [-1, 0, 1]) { p.copy(from).addScaledVector(d, long * t).addScaledVector(n, long * (0.1 * Math.sin(t * 3.1) - droop * t * t) - Math.abs(k) * wide * 0.13).addScaledVector(s, k * wide / 2); this.P.push(p.x, p.y, p.z); const m = like ? like.clone().addScaledVector(d, 0.3 * t).normalize() : n.clone().addScaledVector(s, k * 0.55).addScaledVector(d, 0.25 * t).normalize(); this.N.push(m.x, m.y, m.z); this.C.push(q.r, q.g, q.b); this.U.push((soft ? 0.5 : 0) + 0.25 * (k + 1), t); } }
        for (let i = 0; i < parts; i++) for (const k of [0, 1]) { const a = first + i * 3 + k; this.I.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); } return this;
    }
    done() { const g = new THREE.BufferGeometry(); for (const [name, a, n] of [['position', this.P, 3], ['normal', this.N, 3], ['color', this.C, 3], ['uv', this.U, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n)); g.setIndex(this.I); return g; }
}
/** Left half of the picture: a stiff feather with its shaft and barbs; right half: soft down. The root is at the bottom. */
function featherPicture(size = 512) {
    const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'), W = size / 2, H = size; let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const half = t => W * 0.47 * Math.min(1, (t * 7) ** 0.7) * (t < 0.62 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.62) / 0.38) ** 2.4))); x.lineCap = 'round';
    for (let i = 0; i < 520; i++) for (const k of [-1, 1]) { const t = 0.03 + 0.94 * i / 520, w = half(t) * (r() < 0.035 ? 0.72 : 0.96 + 0.05 * r()), y = H * (1 - t), v = 196 + 50 * r() - (i % 9 < 2 ? 26 : 0); x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = H / 300; x.beginPath(); x.moveTo(W / 2, y + H * 0.05); x.quadraticCurveTo(W / 2 + k * w * 0.55, y + H * 0.02, W / 2 + k * w, y - H * 0.012); x.stroke(); }
    const q = x.createLinearGradient(0, H, 0, 0); q.addColorStop(0, '#fff'); q.addColorStop(1, '#ddd'); x.strokeStyle = q; x.lineWidth = W * 0.035; x.beginPath(); x.moveTo(W / 2, H); x.lineTo(W / 2, H * 0.1); x.stroke(); x.strokeStyle = 'rgba(90,70,50,.55)'; x.lineWidth = W * 0.012; x.beginPath(); x.moveTo(W / 2 + W * 0.024, H); x.lineTo(W / 2 + W * 0.018, H * 0.12); x.stroke();
    for (let i = 0; i < 260; i++) { const a = (i * 0.618 % 1 * 2 - 1) * 0.94, l = H * (0.5 + 0.46 * r()) * (1 - 0.42 * a * a), v = 205 + 50 * r(), n = 9, e = W * (1.5 + a * 0.47); for (let j = 0; j < n; j++) { const t0 = j / n, t1 = (j + 1.15) / n, at = t => [W * 1.5 + (e - W * 1.5) * t ** 1.35 + W * 0.012 * Math.sin(t * 9 + i), H - l * t]; x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = H / 30 * (1 - 0.8 * t0); x.beginPath(); x.moveTo(...at(t0)); x.lineTo(...at(t1)); x.stroke(); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** Soft edges of cut-out pictures that do not let the page behind the canvas shine through. */
export const softEdges = () => ({ alphaToCoverage: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor });
export const featherLook = () => { const map = featherPicture(), m = new THREE.MeshPhongMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.45, ...softEdges(), specular: 0x1c1608, shininess: 18, emissive: 0x1c1204 }); m.onBeforeCompile = v => { v.fragmentShader = v.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (gl_FrontFacing ? 0.12 : 0.4); // light comes through the feathers'); }; return m; };

/** A right wing along +x: [arm, hand]; the hand joins at HAND. */
export const HAND = 0.82;
export function wingFeathers() {
    const arm = new Quills(), hand = new Quills(), up = V(0, 1, 0), dir = a => V(Math.cos(rad(a)), 0, Math.sin(rad(a)));
    for (let i = 0; i < 9; i++) { const t = i / 8; arm.add(V(0.0 + 0.86 * t, -0.012 * i * 0.3, 0.1), dir(96 - 20 * t), up, 1.08 + 0.12 * t, 0.27, TONES.flight, { droop: 0.14 }); }
    for (let i = 0; i < 10; i++) { const t = i / 9; hand.add(V(0.02 + 0.3 * t, -0.01 - 0.004 * i, 0.1 - 0.1 * t), dir(74 - 68 * t), up, 1.22 + 0.42 * Math.sin(1.2 + t * 1.5) - 0.12 * t, 0.235 - 0.03 * t, TONES.flight, { droop: 0.1, parts: 6 }); }
    for (let i = 0; i < 9; i++) { const t = i / 8; arm.add(V(-0.02 + 0.88 * t, 0.045, 0.02), dir(95 - 20 * t), up, 0.66, 0.24, TONES.cover, { droop: 0.2, parts: 4 }); } for (let i = 0; i < 8; i++) { const t = i / 7; hand.add(V(0.02 + 0.28 * t, 0.04, 0.03 - 0.08 * t), dir(74 - 62 * t), up, 0.72, 0.2, TONES.cover, { droop: 0.16, parts: 4 }); }
    for (let row = 0; row < 2; row++) { for (let i = 0; i < 9; i++) { const t = i / 8; arm.add(V(-0.05 + 0.92 * t, 0.085 + 0.02 * row, 0.0 - 0.1 * row), dir(97 - 20 * t), up, 0.42, 0.21, TONES.small, { droop: 0.35, parts: 3 }); } for (let i = 0; i < 7; i++) { const t = i / 6; hand.add(V(0.0 + 0.27 * t, 0.075 + 0.02 * row, -0.01 - 0.09 * row), dir(76 - 60 * t), up, 0.42, 0.18, TONES.small, { droop: 0.3, parts: 3 }); } }
    for (let i = 0; i < 11; i++) { const t = i / 10; arm.add(V(-0.05 + 0.92 * t, 0.06, -0.2 + 0.03 * Math.sin(t * 3)), V(0.35, 0.5, 1), V(0, 0.6, -1), 0.3, 0.2, TONES.small, { droop: 0.5, parts: 3, soft: true }); arm.add(V(-0.05 + 0.92 * t, -0.03, -0.16), V(0.3, -0.25, 1), V(0, -1, -0.3), 0.55, 0.24, TONES.small, { droop: -0.05, parts: 3, soft: true }); }
    for (let i = 0; i < 6; i++) { const t = i / 5; hand.add(V(0.34 * t, 0.05, -0.17 + 0.05 * t), V(0.8, 0.35, 0.8), V(0, 0.7, -0.8), 0.28, 0.17, TONES.small, { droop: 0.4, parts: 3, soft: true }); }
    return [arm.done(), hand.done()];
}
export function tailFeathers() {
    const q = new Quills(), n = 11; for (let i = 0; i < n; i++) { const k = (i % 2 ? 1 : -1) * Math.ceil(i / 2), t = k / 5, a = t * 0.78; q.add(V(t * 0.16, 0.06 - Math.abs(t) * 0.05, 0.74), V(Math.sin(a), 0.16, Math.cos(a)), V(0, 1, 0), 1.24 - 0.2 * Math.abs(t), 0.34, TONES.flight, { droop: -0.06, parts: 6 }); }
    for (const [m, l, y, tones] of [[9, 0.72, 0.12, TONES.cover], [7, 0.46, 0.2, TONES.small]]) for (let i = 0; i < m; i++) { const t = i / (m - 1) * 2 - 1, a = t * 0.72; q.add(V(t * 0.26, y - 0.07 * Math.abs(t), 0.72 - y * 0.8), V(Math.sin(a), 0.1, Math.cos(a)), V(0, 1, 0), l, 0.28, tones, { droop: 0.05, parts: 4 }); } for (let i = 0; i < 26; i++) { const t = (i % 9) / 8 * 2 - 1, r = Math.floor(i / 9); q.add(V(t * (0.5 - 0.06 * r), -0.1 - 0.19 * r - 0.05 * Math.abs(t), 0.72 - 0.05 * r - 0.1 * t * t), V(t * 0.5, -0.1 - 0.22 * r, 1), V(0, -1, 0.5), 0.42, 0.34, r ? ['#f4dfa4', '#fff1c4', '#fff6da'] : TONES.small, { droop: -0.1, parts: 3, soft: true, like: V(t * 0.6, -0.3, 0.7).normalize() }); } return q.done();
}
/** Down that grows from the painted body wherever it is not beak, eye or foot. */
export function downFeathers(body, part = 1) {
    const P = body.attributes.position, N = body.attributes.normal, C = body.attributes.color, q = new Quills(), h = {}, c = new THREE.Color(), spots = [], back = V(0, -0.14, 1); let s = 77; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < P.count; i++) { c.fromBufferAttribute(C, i).getHSL(h, THREE.SRGBColorSpace); const x = P.getX(i), y = P.getY(i), z = P.getZ(i), eye = Math.hypot(Math.abs(x) - 0.45, y - 0.42, z + 0.76) < 0.36, beak = z < -0.84 && y > -0.2 && Math.abs(x) < 0.3; if (h.h > 0.105 && h.h < 0.165 && h.l > 0.45 && !eye && !beak && y > -0.92 && z < 0.95 && Math.hypot(x, y * 0.9, z * 0.85) < 1.05) spots.push(i); }
    const wanted = Math.round(DOWN.count * part), taken = [], least = 1.9 / Math.sqrt(wanted); for (let k = 0; k < wanted * 9 && taken.length < wanted; k++) { const i = spots[Math.floor(r() * spots.length)], p = V(P.getX(i), P.getY(i), P.getZ(i)); if (!taken.some(t => t[0].distanceToSquared(p) < least * least)) taken.push([p, i]); } taken.sort((a, b) => b[0].z - a[0].z);
    for (const [p, i] of taken) { const n = V(N.getX(i), N.getY(i), N.getZ(i)).normalize(), d = back.clone().addScaledVector(n, -back.dot(n)); if (d.lengthSq() < 0.02) d.set(r() - 0.5, 0.6, 0.2); d.normalize().add(V(r() - 0.5, r() - 0.5, 0).multiplyScalar(0.34)).addScaledVector(n, DOWN.lift); c.fromBufferAttribute(C, i); const a = c.clone().multiplyScalar(0.88 + 0.1 * r()), b = c.clone().lerp(new THREE.Color('#ffe98a'), 0.05 + 0.1 * r()); q.add(p.addScaledVector(n, -0.02), d, n, DOWN.size * (0.75 + 0.6 * r()) / Math.sqrt(part) ** 0.6, DOWN.size * 1.05, [a, c, b], { droop: 0.3, parts: 3, soft: true, like: n }); } return q.done();
}
