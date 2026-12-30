/**
 * Cliff Bumpers: the car and its jets of air. An own design: a low electric coupe with a glass canopy, wide haunches over
 * round wheel arches, and four round nozzles at the back.
 * 2.4 m long, 1.5 m wide, ahead is -z. Cars near the camera take three draws (body, parts, wheels), those farther away three
 * with a quarter of the triangles; the jets of all are one more.
 */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { mergeGeometries } from '../../../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';

export const COLOURS = ['#eef0f3', '#c8130f', '#0f56c8', '#f09a05', '#0f8f4c', '#7a2cc4', '#ff5a10', '#0aa0b4', '#d8267c', '#8aa814', '#3f4be0', '#a8481c'];
/** Where the air comes out: place, direction, size, and when: `down` hovering, `back` turbo, the rest steer in the air. */
export const NOZZLES = [
    ...[-0.375, -0.125, 0.125, 0.375].map(x => ({ p: [x, 0.385, 1.2], d: [0, 0, 1], w: 0.17, l: 2.4, on: 'back' })),
    ...[[-0.36, -1.0], [0.36, -1.0], [-0.36, 0.3], [0.36, 0.3]].map(([x, z]) => ({ p: [x, 0.14, z], d: [0, -1, 0], w: 0.3, l: 2.2, on: 'down' })),
    { p: [-0.68, 0.3, -0.2], d: [-1, 0, 0], w: 0.15, l: 0.9, on: 'right' }, { p: [0.68, 0.3, -0.2], d: [1, 0, 0], w: 0.15, l: 0.9, on: 'left' }, { p: [0, 0.25, -1.2], d: [0, 0, -1], w: 0.18, l: 1.0, on: 'front' },
];
export const WHEELS = [[-0.6, -0.74], [0.6, -0.74], [-0.62, 0.74], [0.62, 0.74]], WHEEL = 0.215, TYRE = 0.075, STEER = 0.42; // m; radius and half width of a wheel in m; rad of the front wheels at full lock
/** m: radius of the openings and how near to the middle they reach. A front wheel sweeps 0.44 to 0.76 when it turns and stays clear of the car at every lock (tests). */
export const ARCH = Object.freeze({ front: 0.262, inside: 0.41, rear: 0.25, deep: 0.48, skin: 0.52 });
/** Is a place on the shell cut out for a wheel? The same as in the paint (bodyMaterial). */
export const cutOut = (x, y, z) => { const ax = Math.abs(x), front = Math.hypot(y - WHEEL, z - WHEELS[0][1]), rear = Math.hypot(y - WHEEL, z - WHEELS[2][1]); return ax > ARCH.skin && (front < ARCH.front || rear < ARCH.rear); };

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };
/** Smooth curve through points [z, value] (monotone, so it never swings past them). */
function curve(points) {
    const X = points.map(p => p[0]), Y = points.map(p => p[1]), n = X.length, d = X.slice(1).map((x, i) => (Y[i + 1] - Y[i]) / (x - X[i])), m = X.map((_, i) => i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    return z => { if (z <= X[0]) return Y[0]; if (z >= X[n - 1]) return Y[n - 1]; let i = 0; while (z > X[i + 1]) i++; const h = X[i + 1] - X[i], t = (z - X[i]) / h, a = t * t * (3 - 2 * t), b = t * (1 - t) ** 2 * h, c = t * t * (t - 1) * h; return Y[i] * (1 - a) + Y[i + 1] * a + b * m[i] + c * m[i + 1]; };
}
// The shape along the car: half width, height where the side begins, bonnet and deck on the middle line, canopy and its half width.
const SHAPE = {
    wide: curve([[-1.2, 0.4], [-1.13, 0.55], [-0.98, 0.655], [-0.74, 0.7], [-0.4, 0.665], [0.05, 0.63], [0.45, 0.675], [0.76, 0.71], [1.02, 0.68], [1.16, 0.625]]),
    belt: curve([[-1.2, 0.24], [-1.05, 0.3], [-0.74, 0.45], [-0.3, 0.44], [0.2, 0.45], [0.74, 0.53], [1.16, 0.53]]),
    deck: curve([[-1.2, 0.265], [-1.05, 0.325], [-0.74, 0.41], [-0.45, 0.485], [0.1, 0.52], [0.7, 0.575], [1.05, 0.6], [1.16, 0.615]]),
    roof: curve([[-0.62, 0.44], [-0.5, 0.505], [-0.2, 0.7], [0.0, 0.775], [0.16, 0.79], [0.4, 0.765], [0.75, 0.675], [1.02, 0.6]]),
    cabin: curve([[-0.62, 0.43], [-0.2, 0.475], [0.15, 0.475], [0.6, 0.4], [1.02, 0.24]]),
};
/** Height of the upper side at (x, z), and how much of it is canopy (0 to 1). */
function top(x, z, W) {
    const t = Math.min(1, x / W), deck = SHAPE.deck(z), belt = SHAPE.belt(z), wing = 0.2 * Math.exp(-(((z + 0.76) / 0.27) ** 2)) + 0.115 * Math.exp(-(((z - 0.72) / 0.36) ** 2)), crown = deck - 0.03 * t * t + wing * smooth(0.3, 0.56, x) * (1 - 0.25 * smooth(0.6, 0.7, x));
    const up = Math.max(0, SHAPE.roof(z) - deck), u = x / SHAPE.cabin(z), canopy = z < -0.62 || z > 1.02 || u >= 1 ? 0 : (1 - u ** 3.2) ** 0.75, y = belt + (crown - belt) * (1 - t ** 9) ** 0.5; return [y + up * canopy, up > 0.012 ? canopy : 0];
}
function shell(NZ = 46, NX = 20, NY = 7) {
    const P = [], K = [], I = [], across = 2 * (NX + NY) + 1, stations = Array.from({ length: NZ + 1 }, (_, i) => { const t = i / NZ; return -1.2 + 2.36 * (t < 0.12 ? t * t / 0.24 + t * 0.5 : t); });
    const half = z => { const W = SHAPE.wide(z), belt = SHAPE.belt(z), R = []; for (let i = 0; i <= NX; i++) { const t = 1 - (1 - i / NX) ** 1.45, [y, k] = top(t * W, z, W); R.push([t * W, y, k]); } const scoop = 0.055 * Math.exp(-(((z - 0.08) / 0.3) ** 2)); for (let i = 1; i <= NY; i++) { const u = i / NY, y = belt + (0.13 - belt) * u; R.push([W * (1 - 0.06 * u ** 3) - scoop * Math.exp(-(((y - 0.3) / 0.075) ** 2)) + 0.012 * Math.sin(Math.PI * u), y, 0]); } return R; };
    const rings = stations.map(z => { const R = half(z); return [...R.slice(1).reverse().map(([x, y, k]) => [-x, y, k]), ...R].map(([x, y, k]) => [x, y, z, k]); }); for (const r of rings) for (const [x, y, z, k] of r) { P.push(x, y, z); K.push(k); }
    for (let i = 0; i < NZ; i++) for (let j = 0; j + 1 < across; j++) { const a = i * across + j, b = a + across; I.push(a, b, a + 1, a + 1, b, b + 1); }
    // Nose and tail are flat and get corners of their own, so that they have a sharp edge.
    for (const [r, back] of [[rings[0], false], [rings[NZ], true]]) { const n = P.length / 3; P.push(0, 0.2, r[0][2]); K.push(0); for (const [x, y, z] of r) { P.push(x, y, z); K.push(0); } for (let j = 1; j < across; j++) back ? I.push(n, n + j + 1, n + j) : I.push(n, n + j, n + j + 1); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('canopy', new THREE.Float32BufferAttribute(K, 1)); G.setIndex(I); G.computeVertexNormals(); return G;
}
/** The numbers of the cars, 5 x 5. */
let numbers = null;
const digits = () => { if (numbers) return numbers; const c = document.createElement('canvas'); c.width = c.height = 640; const q = c.getContext('2d'); q.fillStyle = '#000'; q.fillRect(0, 0, 640, 640); q.fillStyle = '#fff'; q.textAlign = 'center'; q.textBaseline = 'middle'; for (let i = 0; i < 25; i++) { const t = String((i * 7 + 1) % 25 || 25); q.font = `900 ${t.length > 1 ? 82 : 100}px Arial, sans-serif`; q.fillText(t, (i % 5 + 0.5) * 128, (Math.floor(i / 5) + 0.54) * 128); } numbers = new THREE.CanvasTexture(c); numbers.anisotropy = 4; return numbers; };
/** Light of the lamps on the ground, one patch for each car: `reach` is how far there is ground, in m. */
export function beamMesh(count, power) {
    const g = new THREE.PlaneGeometry(9, 12.4, 1, 1).rotateX(-Math.PI / 2).translate(0, 0.05, -3.4), M = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: { power: { value: power } }, vertexShader: 'attribute float reach; varying vec2 at; varying float far; void main(){ at = position.xz; far = reach; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float power; varying vec2 at; varying float far; void main(){ float d = -at.y - 1.15, t = max(0.0, d) / 8.4, w = 0.2 + 1.35 * t, a = (at.x - 0.42 - 0.5 * t) / w, b = (at.x + 0.42 + 0.5 * t) / w, on = smoothstep(0.0, 0.5, d) * pow(max(0.0, 1.0 - t), 1.6) * smoothstep(far, far - 1.2, -at.y); vec3 c = vec3(1.0, 0.9, 0.72) * (exp(-a * a * 2.2) + exp(-b * b * 2.2)) * on * 0.62; vec2 r = vec2(at.x * 0.8, at.y - 1.5) * 1.5; c += vec3(1.0, 0.05, 0.03) * exp(-dot(r, r)) * step(1.1, at.y) * 0.5; gl_FragColor = vec4(c * power, 1.0); }' });
    g.setAttribute('reach', new THREE.InstancedBufferAttribute(new Float32Array(count), 1)); const m = new THREE.InstancedMesh(g, M, count); m.frustumCulled = false; m.renderOrder = 2; return m;
}
/** Paint, glass, shut lines, wheel arches and lamps, all on the one shell; the colour comes with each car. */
export function bodyMaterial() {
    const M = new THREE.MeshStandardMaterial({ roughness: 0.27, metalness: 0.28, envMapIntensity: 1.35, side: THREE.DoubleSide });
    M.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float canopy, own; varying float vCanopy, vOwn; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCanopy = canopy; vAt = position; vOwn = own;'); s.uniforms.digits = { value: digits() };
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
            varying float vCanopy, vOwn; varying vec3 vAt; uniform sampler2D digits; float glassy, darkly; vec3 lamp;
            float seam(float d, float w){ float f = fwidth(d) + 1e-5; return (1.0 - smoothstep(w, w + f, abs(d))) * min(1.0, 2.5 * w / f); }
            float over(float v, float edge){ float f = fwidth(v) + 1e-5; return smoothstep(edge - f, edge + f, v); }`)
            .replace('#include <map_fragment>', `
            float ax = abs(vAt.x), front = length(vAt.yz - vec2(${WHEEL.toFixed(3)}, ${WHEELS[0][1].toFixed(3)})), rear = length(vAt.yz - vec2(${WHEEL.toFixed(3)}, ${WHEELS[2][1].toFixed(3)}));
            if (ax > ${ARCH.skin.toFixed(3)} && (front < ${ARCH.front.toFixed(3)} || rear < ${ARCH.rear.toFixed(3)})) discard;
            // Canopy: a dark frame, side windows, and the painted rail between them and the roof.
            float cab = over(vCanopy, 0.26), rail = over(vCanopy, 0.80) * (1.0 - over(vCanopy, 0.90)), post = seam(vAt.z - 0.36 + (vAt.y - 0.62) * 0.7, 0.022) * (1.0 - over(vCanopy, 0.80)), cover = over(vAt.z, 0.60 + 0.25 * ax);
            glassy = cab * (1.0 - rail) * (1.0 - post) * (1.0 - cover);
            float louvre = cover * cab * over(vCanopy, 0.45) * step(0.5, fract(vAt.z * 15.0)) * (1.0 - over(vAt.z, 0.95));
            float line = seam(vAt.z + 0.34 - (vAt.y - 0.3) * 0.25, 0.005) * (1.0 - cab) * step(0.5, ax) + seam(vAt.z - 0.33 + (vAt.y - 0.3) * 0.3, 0.005) * (1.0 - cab) * step(0.45, ax) + seam(ax - 0.33 - 0.12 * (vAt.z + 1.0), 0.005) * (1.0 - over(vAt.z, -0.52)) * over(vAt.z, -1.08) + seam(vCanopy - 0.26, 0.05) * 0.7 + seam(vAt.z - 0.99, 0.005) * step(ax, 0.56);
            float skirt = 1.0 - over(vAt.y, 0.185), panel = step(1.155, vAt.z) * over(vAt.y, 0.27) * (1.0 - over(vAt.y, 0.505)) * (1.0 - over(ax, 0.55)), mouth = (1.0 - over(vAt.z, -1.195)) * (1.0 - over(vAt.y, 0.225));
            float vent = over(vAt.z, 0.1) * (1.0 - over(vAt.z, 0.5)) * step(0.56, ax) * step(0.0, 0.10 - abs(vAt.z - 0.31 + (vAt.y - 0.3) * 0.9)) * over(vAt.y, 0.245) * (1.0 - over(vAt.y, 0.36));
            float hood = vAt.z + 0.78 - (ax - 0.2) * 0.5, grille = seam(hood, 0.055) * over(ax, 0.10) * (1.0 - over(ax, 0.27)) * over(vAt.y, 0.3) * step(0.35, fract(hood * 32.0));
            float slant = vAt.z + 1.075 - (ax - 0.36) * 0.62, socket = seam(slant - 0.012, 0.042) * over(ax, 0.315) * over(vAt.y, 0.275) * (1.0 - over(ax, 0.6)); vent = max(vent, max(grille, socket));
            darkly = clamp(max(max(skirt, panel), max(max(mouth, vent), max(line * 0.85, louvre))), 0.0, 1.0); if (!gl_FrontFacing) darkly = 1.0;
            // Racing colours: each car has stripes of its own and a number on the bonnet and the doors.
            { float own = floor(vOwn + 0.5), kind = mod(own, 5.0), light = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)); vec3 second = own < 0.5 ? vec3(0.95, 0.16, 0.02) : light > 0.16 ? vec3(0.012, 0.014, 0.022) : vec3(0.86, 0.87, 0.9); float up = smoothstep(0.42, 0.5, vAt.y + 0.16 * smoothstep(-0.5, -1.15, vAt.z)), m = 0.0;
                if (kind < 0.5) m = over(ax, 0.075) * (1.0 - over(ax, 0.17)) * up; else if (kind < 1.5) m = (1.0 - over(ax, 0.16) + over(ax, 0.19) * (1.0 - over(ax, 0.215))) * up; else if (kind < 2.5) { float d = vAt.z * 0.8 + vAt.y - 0.42; m = max(over(d, -0.09) * (1.0 - over(d, 0.09)), over(d, 0.13) * (1.0 - over(d, 0.17))) * over(ax, 0.42); } else if (kind < 3.5) m = max(over(vAt.x, 0.16) * (1.0 - over(vAt.x, 0.36)) * up, over(vAt.x, 0.39) * (1.0 - over(vAt.x, 0.42)) * up); else m = max(over(vAt.z, 0.5), 1.0 - over(vAt.z, -0.98));
                vec2 q = vAt.z < -0.75 && ax < 0.2 && vAt.y > 0.24 ? vec2(-vAt.x, vAt.z + 0.93) / vec2(0.13, 0.15) : ax > 0.55 ? vec2(sign(vAt.x) * (-0.06 - vAt.z), vAt.y - 0.335) / 0.115 : vec2(9.0); float r = length(q); diffuseColor.rgb = mix(diffuseColor.rgb, second, m); if (r < 1.3) { float inside = 1.0 - over(r, 1.0), ring = 1.0 - over(r, 1.12); vec2 c = (vec2(mod(own, 5.0), 4.0 - floor(own / 5.0)) + clamp(q * 0.52 + 0.5, 0.02, 0.98)) / 5.0; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02), ring); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.9), vec3(0.015), texture2D(digits, c).r), inside); } }
            diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(0.006, 0.008, 0.012), glassy), vec3(0.012, 0.013, 0.016), darkly); diffuseColor.rgb *= 0.45 + 0.55 * smoothstep(0.12, 0.42, vAt.y);
            float eye = seam(slant, 0.015) * over(ax, 0.34) * (1.0 - over(ax, 0.565)) * over(vAt.y, 0.29), tail = step(1.155, vAt.z) * seam(vAt.y - 0.55, 0.012) * (1.0 - over(ax, 0.585));
            lamp = vec3(2.6, 2.9, 3.4) * eye + vec3(4.2, 0.10, 0.06) * tail; if (!gl_FrontFacing) lamp = vec3(0.0);`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.05, glassy), 0.62, darkly);')
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(mix(metalnessFactor, 0.55, glassy), 0.1, darkly);')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += lamp;');
    }; return M;
}
const plain = g => { const v = g.index ? g.toNonIndexed() : g; v.deleteAttribute('uv'); return v; };
const tint = (g, colour) => { const v = plain(g), n = v.attributes.position.count, c = new THREE.Color(colour), A = new Float32Array(n * 3); for (let i = 0; i < n; i++) A.set([c.r, c.g, c.b], i * 3); v.setAttribute('color', new THREE.BufferAttribute(A, 3)); return v; };
const box = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
/** A flat plate with the outline of the car, `out` wider, between two places along it. */
function plate(from, to, out, y, thick) { const S = new THREE.Shape(), n = 16, side = k => Array.from({ length: n + 1 }, (_, i) => { const z = from + (to - from) * (k > 0 ? i : n - i) / n; return [k * (SHAPE.wide(z) + out), z]; }); [...side(1), ...side(-1)].forEach(([x, z], i) => i ? S.lineTo(x, z) : S.moveTo(x, z)); return new THREE.ExtrudeGeometry(S, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y, 0); }

/** `coarse`: for a car some way off, where nobody sees the difference. */
export function carGeometry(coarse = false) {
    const N = n => coarse ? Math.max(6, Math.round(n * 0.42)) : n, dark = '#15171b', carbon = '#24272d', steel = '#a9b0ba', parts = [
        tint(plate(-1.2, -1.06, 0.035, 0.135, 0.022), carbon), tint(plate(-0.36, 0.36, 0.045, 0.15, 0.03), carbon), tint(plate(-1.18, 1.14, -0.335, 0.17, 0.04), dark), tint(plate(-0.42, 0.42, -0.1, 0.17, 0.04), dark), tint(box(1.02, 0.03, 0.2, 0, 0.17, 1.1).rotateX(0.0), carbon),
        tint(box(1.02, 0.018, 0.1, 0, 0.632, 1.14), carbon), tint(box(0.96, 0.05, 0.06, 0, WHEEL, -0.74), dark), tint(box(1.02, 0.05, 0.06, 0, WHEEL, 0.74), dark)];
    // Dark wells, so that nobody looks through the openings into the empty shell.
    for (const k of [-1, 1]) for (const [z, r, x] of [[-0.74, ARCH.front, ARCH.inside], [0.74, ARCH.rear, ARCH.deep]]) { const deep = 0.63 - x; parts.push(tint(new THREE.CircleGeometry(r, N(26)).rotateY(k * Math.PI / 2).translate(k * x, WHEEL, z), dark), tint(new THREE.CylinderGeometry(r, r, deep, N(22), 1, true, -Math.PI / 2 - 0.35, Math.PI + 0.7).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(k * (x + deep / 2), WHEEL, z), dark)); }
    for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) parts.push(tint(box(0.014, 0.1, 0.2, x, 0.2, 1.12), carbon));
    for (const k of [-1, 1]) { parts.push(tint(box(0.1, 0.014, 0.03, k * 0.53, 0.575, -0.33), dark), tint(new THREE.SphereGeometry(0.055, N(9), coarse ? 4 : 6).scale(1, 0.62, 0.75).translate(k * 0.6, 0.592, -0.33), carbon)); for (const [z, r] of [[-0.74, ARCH.front], [0.74, ARCH.rear]]) { const L = Array.from({ length: 9 }, (_, i) => { const a = -0.3 + i / 8 * (Math.PI + 0.6), v = z + (r + 0.004) * Math.cos(a); return new THREE.Vector3(k * (SHAPE.wide(v) - 0.002), WHEEL + (r + 0.004) * Math.sin(a), v); }); parts.push(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(L), N(24), 0.014, coarse ? 3 : 5), carbon)); } }
    for (const n of NOZZLES) if (n.on === 'back' || n.on === 'down') {
        const r = n.on === 'back' ? 0.098 : 0.075, bell = new THREE.LatheGeometry([[0.0, 0.1], [r * 0.45, 0.1], [r * 0.62, 0.05], [r * 0.9, 0], [r, -0.05]].map(v => new THREE.Vector2(...v)), N(16)), rim = new THREE.TorusGeometry(r, 0.013, coarse ? 3 : 5, N(18)).rotateX(Math.PI / 2).translate(0, -0.05, 0), heart = new THREE.CylinderGeometry(r * 0.3, r * 0.3, 0.01, N(12)).translate(0, 0.085, 0);
        for (const [v, c] of [[bell, '#3a3530'], [rim, n.on === 'back' ? '#c9a877' : steel], [heart, '#08090b']]) { if (n.on === 'back') v.rotateX(-Math.PI / 2); v.translate(n.p[0], n.p[1], n.p[2] - (n.on === 'back' ? 0.03 : 0)); parts.push(tint(v, c)); }
    }
    // A wheel with its axle along x and the outer side at +x: tyre with grooves and a light ring, brake disc, ten thin spokes.
    const T = 0.3, tyre = new THREE.LatheGeometry((coarse ? [[0.2, -0.105], [T - 0.008, -0.092], [T, -0.07], [T, 0.07], [T - 0.008, 0.092], [0.2, 0.105]] : [[0.2, -0.105], [0.27, -0.112], [T - 0.008, -0.092], [T, -0.07], [T, -0.034], [T - 0.012, -0.03], [T - 0.012, -0.022], [T, -0.018], [T, 0.018], [T - 0.012, 0.022], [T - 0.012, 0.03], [T, 0.034], [T, 0.07], [T - 0.008, 0.092], [0.27, 0.112], [0.2, 0.105]]).map(v => new THREE.Vector2(...v)), coarse ? 16 : 28).rotateZ(Math.PI / 2);
    const wheel = [tint(tyre, '#1a1b1f'), tint(new THREE.CylinderGeometry(0.2, 0.2, 0.1, coarse ? 16 : 28, 1, true).rotateZ(Math.PI / 2), '#2b2e34'), tint(new THREE.CylinderGeometry(0.145, 0.145, 0.05, N(24)).rotateZ(Math.PI / 2), '#6b6f77')];
    wheel.push(tint(new THREE.CylinderGeometry(0.2, 0.2, 0.01, N(20)).rotateZ(Math.PI / 2).translate(-0.09, 0, 0), '#1c1e23')); wheel.push(tint(new THREE.TorusGeometry(0.205, 0.0125, coarse ? 3 : 4, coarse ? 16 : 26).rotateY(Math.PI / 2).translate(0.104, 0, 0), '#dfe4ea'), tint(new THREE.TorusGeometry(0.25, 0.006, 3, coarse ? 16 : 26).rotateY(Math.PI / 2).translate(0.112, 0, 0), '#e9edf2'), tint(new THREE.CylinderGeometry(0.034, 0.042, 0.03, N(12)).rotateZ(-Math.PI / 2).translate(0.1, 0, 0), '#dfe4ea'));
    for (let i = 0; i < 10; i++) wheel.push(tint(box(0.018, 0.19, 0.02, 0.092, 0.11, 0).rotateX(i * Math.PI / 5 + (i % 2 ? 0.17 : -0.17) * 0.55), '#c3c9d2'));
    const shade = [shell(14, 6, 2), box(1.2, 0.36, 2.25, 0, 0.19, 0), ...WHEELS.map(([x, z]) => new THREE.CylinderGeometry(WHEEL, WHEEL, 2 * TYRE, 14).rotateZ(Math.PI / 2).translate(x, WHEEL, z))].map(plain); shade[0].deleteAttribute('canopy'); // a simple shape is enough for the shadow
    return { body: coarse ? shell(26, 11, 3) : shell(), shade: mergeGeometries(shade), parts: mergeGeometries(parts.map(plain)), wheel: mergeGeometries(wheel.map(plain)).scale(TYRE / 0.112, WHEEL / T, WHEEL / T) };
}

/** Plumes of cold air with bright knots, drawn as three crossed sheets; one draw for all cars. */
export function jetMesh(count) {
    const sheets = [0, 1, 2].map(i => new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0).rotateY(i * Math.PI / 3)), G = mergeGeometries(sheets);
    const M = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 } },
        vertexShader: 'attribute float power; varying vec2 at; varying float force; varying float seed; void main(){ at = uv; force = power; seed = instanceMatrix[3][0] * 3.7 + instanceMatrix[3][2]; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float time; varying vec2 at; varying float force; varying float seed;
            float n(float x){ return fract(sin(x * 91.7) * 4375.5); } float s(float x){ float i = floor(x), f = fract(x); return mix(n(i), n(i + 1.0), f * f * (3.0 - 2.0 * f)); }
            void main(){ float d = 1.0 - at.y, x = (at.x - 0.5) * 2.0; x += (s(d * 7.0 - time * 26.0 + seed) - 0.5) * 0.35 * d; float w = 0.24 + 0.62 * d, r = abs(x) / w;
                float core = exp(-r * r * 7.0) * exp(-d * 3.4) * (1.0 - d), haze = exp(-r * r * 2.6) * pow(1.0 - d, 1.5), knots = pow(0.5 + 0.5 * cos(d * 38.0), 3.0) * exp(-d * 4.5) * exp(-r * r * 6.0), rag = 0.6 + 0.6 * s(d * 11.0 - time * 34.0 + seed * 2.0);
                vec3 c = vec3(0.86, 0.94, 1.0) * (core * 1.15 + knots * 1.3) + vec3(0.42, 0.6, 0.95) * haze * rag * 0.95; gl_FragColor = vec4(c * force, 1.0); }` });
    const mesh = new THREE.InstancedMesh(G, M, count); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.setAttribute('power', new THREE.InstancedBufferAttribute(new Float32Array(count), 1)); mesh.frustumCulled = false; mesh.renderOrder = 7; sheets.forEach(s => s.dispose()); return mesh;
}
/** Soft balls of steam, dust and sparks of any size; one draw. Their depth is a little nearer, so the ground does not cut them. */
export function puffMesh(count) {
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); G.setAttribute('tone', new THREE.BufferAttribute(new Float32Array(count * 4), 4)); G.setAttribute('size', new THREE.BufferAttribute(new Float32Array(count), 1)); G.setAttribute('way', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); // `way`: in m per s, only of sparks
    const M = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { scale: { value: 600 } },
        vertexShader: 'attribute vec4 tone; attribute float size; attribute vec3 way; uniform float scale; varying vec4 c; varying vec3 turn; varying float own; void main(){ c = tone; own = float(gl_VertexID) * 1.7; turn = vec3(1.0, 0.0, 1.0); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; vec4 q = projectionMatrix * vec4(p.xy, min(-0.3, p.z + size * 1.3), 1.0); gl_Position.z = q.z / q.w * gl_Position.w; gl_PointSize = tone.a > 0.0 ? min(220.0, size * scale / max(0.1, -p.z)) : 0.0; if (dot(way, way) > 0.0) { vec2 v = (modelViewMatrix * vec4(way, 0.0)).xy; float l = length(v); turn = vec3(v / max(l, 0.01), 1.0 + min(7.0, l * 0.8)); gl_PointSize *= 0.6 * turn.z; } }',
        fragmentShader: 'varying vec4 c; varying vec3 turn; varying float own; void main(){ vec2 p = gl_PointCoord - 0.5; p.y = -p.y; float high = p.y, puffy = step(turn.z, 1.001) * step(c.a, 0.8); p = vec2(dot(p, turn.xy), dot(p, vec2(-turn.y, turn.x)) * turn.z); vec2 q = p * 11.0 + own; p += puffy * 0.055 * (sin(q.yx * vec2(1.0, 1.3) + own) + 0.6 * sin(q * 2.1 + own * 2.0)); float d = 1.0 - smoothstep(0.0, 0.46, length(p)); if (d <= 0.0) discard; gl_FragColor = vec4(c.rgb * (1.0 + puffy * 0.7 * high), c.a * d * (puffy > 0.5 ? smoothstep(0.0, 0.7, d) : d)); }' });
    const mesh = new THREE.Points(G, M); mesh.frustumCulled = false; mesh.renderOrder = 6; return mesh;
}
