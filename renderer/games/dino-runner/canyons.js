/**
 * Dino Runner: chasms across the track and ledges along a cliff. The land of the valley stays as it is: its shaders
 * leave a hole where one of them lies and tilt the path of a ledge; here are the walls, the cliff, the lava and the signs.
 */
import { THREE, Heap, blend, clamp, fbm, mix, noise, smooth, strata } from './shapes.js';
import { MODEL, ledgeSlope, ledgeWidth } from './rules.js';

const MOST = 3, DEPTH = 20, TILT = 0.24, W = MODEL.laneWidth;
const wob = (z, half) => (0.35 * Math.sin(z * 1.3) + 0.2 * Math.sin(z * 3.1 + 1)) * smooth(half, half + 2.5, Math.abs(z));
/** In the shaders: pits(x, z, more) is above 0 in a hole, slant(x, z) how far a ledge sinks. `edge`: nearest and farthest z of a hole. */
const GLSL = ([near, far], half) => `
    uniform vec4 pitA[${MOST}], pitB[${MOST}]; // x0, x1, kind (1 chasm, 2 ledge), side of the wall; z of the lane at the wall, lanes
    float wob(float z) { return (.35 * sin(z * 1.3) + .2 * sin(z * 3.1 + 1.)) * smoothstep(${half.toFixed(2)}, ${(half + 2.5).toFixed(2)}, abs(z)); }
    float steep(vec4 a, float x) { return smoothstep(0., 7., x - a.x) * smoothstep(0., 7., a.y - x); }
    float along(vec4 a, vec4 b, float z) { return (b.x - z) * a.w / ${W.toFixed(2)}; }
    float pits(float x, float z, float more) { float hit = 0.; for (int i = 0; i < ${MOST}; i++) { vec4 a = pitA[i], b = pitB[i]; if (a.z < .5 || x < a.x - 2. - more || x > a.y + 2. + more) continue; float u = x - a.x, l = a.y - a.x;
        if (a.z < 1.5) hit += step(wob(z) - more, u) * step(u, l + wob(z + 9.) + more) * step(${near.toFixed(1)} + .5 * sin(u * 1.1) - more, z) * step(z, ${far.toFixed(1)} + more);
        else hit += step(0., u) * step(u, l) * step(mix(b.y + 2., 1.15 + .2 * sin(u * .33), steep(a, x)) - more, along(a, b, z)) * step(-z * a.w, ${far.toFixed(1)} + more); } return hit; }
    float slant(float x, float z) { float s = 0.; for (int i = 0; i < ${MOST}; i++) { vec4 a = pitA[i]; if (a.z > 1.5) s += steep(a, x) * clamp(along(a, pitB[i], z) + .5, 0., 4.) * ${(TILT * W).toFixed(3)}; } return s; }
    float under(float x, float z) { float s = 0.; for (int i = 0; i < ${MOST}; i++) { vec4 a = pitA[i]; if (a.z > 1.5) s += step(a.x - 3., x) * step(x, a.y + 3.) * step(0., z * a.w) * step(z * a.w, ${(half + 24).toFixed(1)}); } return s; }`;

export class Canyons {
    constructor(scene, { half, lanes, height, soft, time, veil }) {
        this.scene = scene; this.half = half; this.lanes = lanes; this.soon = lanes > 1 ? 40 : 24; this.height = height; this.edge = lanes > 1 ? [-22, 22] : [-17, 24]; this.glsl = GLSL(this.edge, half); this.now = new Map(); const four = () => ({ value: Array.from({ length: MOST }, () => new THREE.Vector4()) }); this.uniforms = { pitA: four(), pitB: four() };
        this.rock = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); this.rock.onBeforeCompile = s => { veil(s); }; this.rock.customProgramCacheKey = () => `dino-rock-${lanes > 1}`; this.hot = new THREE.ShaderMaterial({ uniforms: { soft: { value: soft }, time }, vertexShader: 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 p; uniform sampler2D soft; uniform float time; void main() { float a = texture2D(soft, p * .06 + time * vec2(.004, .011)).r, b = texture2D(soft, p * .17 - time * vec2(.006, .013)).r, v = a * .6 + b * .4; gl_FragColor = vec4(mix(vec3(.32, .04, .02), mix(vec3(1., .2, .02), vec3(1., .78, .22), smoothstep(.52, .72, v)), smoothstep(.32, .52, v)), 1.);\n#include <colorspace_fragment>\n}` });
    }
    /** Lets the land's materials know the holes. kind: 'ground' | 'things'. */
    patch(shader, kind) {
        Object.assign(shader.uniforms, this.uniforms); const v = s => { shader.vertexShader = s(shader.vertexShader); };
        if (kind === 'ground') { v(s => s.replace('#include <common>', `#include <common>\n${this.glsl}`).replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec3 w = (modelMatrix * vec4(position, 1.)).xyz; transformed.y -= slant(w.x, w.z); }')); shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${this.glsl}`).replace('#include <color_fragment>', 'if (pits(spot.x, spot.z, 0.) > .5) discard;\n#include <color_fragment>\n { float rim = pits(spot.x, spot.z, .28); diffuseColor.rgb *= 1. - .45 * min(rim, 1.); }'); }
        else v(s => s.replace('#include <common>', `#include <common>\n attribute vec2 root;\n${this.glsl}`).replace('#include <begin_vertex>', '#include <begin_vertex>\n { vec3 w = (modelMatrix * vec4(root.x, 0., root.y, 1.)).xyz; if (pits(w.x, w.z, .9) + under(w.x, w.z) > .5) transformed = vec3(0., -60., 0.); else transformed.y -= slant(w.x, w.z); }'));
    }
    /** How much lower the ground is at the place x (of the rules) and the side z. */
    sink(lands, x, z) { let s = 0; for (const l of lands) if (l.type === 'ledge') s += ledgeSlope(l, x) * clamp(this._along(l, z) + 0.5, 0, 4) * TILT * W; return s; }
    _wallZ(l) { return (l.lane - (this.lanes - 1) / 2) * W; }
    _along(l, z) { return (this._wallZ(l) - z) * l.wall / W; }
    /** Builds in small steps, each a fraction of a picture long. */
    *_build(l, g) {
        const long = l.x1 - l.x0, [near, far] = this.edge, loop = [], top = (x, z) => this.height(l.x0 + x, z) - this.sink([l], l.x0 + x, z) + 0.01, line = (a, b, step, at) => { const n = Math.max(1, Math.ceil(Math.abs(b - a) / step)); for (let i = 0; i < n; i++) loop.push(at(mix(a, b, i / n))); };
        if (l.type === 'chasm') { line(near, far, 0.8, z => [wob(z, this.half), z]); line(0, long, 1.2, x => [x, far]); line(far, near, 0.8, z => [long + wob(z + 9, this.half), z]); line(long, 0, 1.2, x => [x, near + 0.5 * Math.sin(x * 1.1)]); }
        else { const out = -l.wall * far, edge = x => this._wallZ(l) - l.wall * W * ledgeWidth(l, l.x0 + x); line(0, long, 0.9, x => [x, edge(x)]); line(0, 1, 0.08, u => [long, mix(edge(long), out, u)]); line(long, 0, 2, x => [x, out]); line(0, 1, 0.08, u => [0, mix(out, edge(0), u)]); }
        // the walls: down from the edge, a little inwards, with ledges and furrows
        const n = loop.length, rows = 10, P = [], C = [], I = [], mx = loop.reduce((s, p) => s + p[0], 0) / n, mz = loop.reduce((s, p) => s + p[1], 0) / n, turn = Math.sign(loop.reduce((s, p, i) => { const q = loop[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) || 1;
        for (let j = 0; j <= rows; j++) for (let i = 0; i <= n; i++) { if (i % 24 === 0) yield; const a = loop[i % n], p = loop[(i - 1 + n) % n], q = loop[(i + 1) % n], dx = q[0] - p[0], dz = q[1] - p[1], e = Math.hypot(dx, dz) || 1, t = Math.max(0, j - 1) / (rows - 1), y = mix(top(a[0], a[1]), -DEPTH, t ** 1.15) - 0.05, inn = j === 1 ? 0.05 : j ? (0.2 + 2.3 * t + 1.1 * (fbm((i % n) * 0.45 + 9, j * 0.9 + l.id, 1e6, 3) - 0.35)) * Math.min(1, long / 9) : -0.55; P.push(a[0] - dz / e * turn * inn, y, a[1] + dx / e * turn * inn); C.push(...blend(blend(strata(y + 0.6 * noise(i * 0.3 + 5, 3), 1.9), '#5a2a26', 0.1 + 0.6 * t), '#ff8a35', 0.75 * smooth(0.72, 1, t))); }
        for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } yield; const walls = new THREE.Mesh(this._facets(P, C, I), this.rock); walls.receiveShadow = true; g.add(walls);
        const z0 = l.type === 'chasm' ? near : Math.min(mz - 30, -far), z1 = l.type === 'chasm' ? far : far; g.add(new THREE.Mesh(new THREE.PlaneGeometry(long + 2, z1 - z0).rotateX(-Math.PI / 2).translate(long / 2, -DEPTH + 0.9, (z0 + z1) / 2), this.hot));
        yield; if (l.type === 'ledge') yield* this._cliff(l, long, g); yield; g.add(this._sign(l));
    }
    /** The rock beside a ledge: steep towards the path, sloping away behind. */
    *_cliff(l, long, g) {
        const S = [[0, -1.2], [0.02, 0.5], [0.22, 0.9], [0.24, 2.1], [0.1, 2.7], [0.3, 3.8], [0.55, 4.3], [0.5, 5.6], [0.85, 6.3], [0.8, 7.6], [1.3, 8.4], [1.35, 9.6], [2.2, 10.7], [5, 11.6], [10, 9.4], [17, 4.5], [25, -3]], n = Math.ceil((long + 6) / 1.05), P = [], C = [], I = [], m = S.length; for (let i = 0; i <= n; i++) { if (i % 3 === 0) yield; const x = mix(-3, long + 3, i / n), u = (x + 3) / (long + 6), k = smooth(0, 0.15, u) * smooth(1, 0.85, u), high = k * (0.8 + 0.45 * noise(x * 0.16 + l.id, 4)); S.forEach(([out, y], j) => { const r = j ? 1.5 * fbm(x * 0.33 + l.id * 3, y * 0.35 + 8, 1e6, 3) * Math.min(1, j / 3) * k + (j > 2 ? 0.35 * noise(x * 1.1 + 3, y * 1.4) * k : 0) : 0, far = (1 - k) * 0.9; const Y = y > 0 ? y * high + (j > 2 ? 0.5 * (noise(x * 0.7, j) - 0.5) : 0) : y, q = S[Math.min(m - 1, j + 1)], flat = Math.abs(q[0] - out) / (Math.abs(q[0] - out) + Math.abs(q[1] - y) + 0.01); C.push(...blend(blend(strata(Y + 0.5 * noise(x * 0.3 + 7, 2), 1.05), '#7a3a2c', 0.45 * noise(x * 1.7 + 11, Y * 0.5 + 3)), '#f4c892', flat * 0.6)); P.push(x, Y, l.wall * (this.half + 0.12 + out * (0.35 + 0.65 * k) + r + far)); }); }
        for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; if (l.wall > 0) I.push(a, a + 1, b, a + 1, b + 1, b); else I.push(a, b, a + 1, a + 1, b, b + 1); } yield; const c = new THREE.Mesh(this._facets(P, C, I), this.rock); c.castShadow = c.receiveShadow = true; l.cliff = c; g.add(c);
    }
    _facets(P, C, I) { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); G.setIndex(I); const flat = G.toNonIndexed(); G.dispose(); flat.computeVertexNormals(); return flat; }
    /** A wooden board where it is time to sprint, or to go to the wall. */
    _sign(l) {
        const h = new Heap(), wood = (x, y, z) => blend('#7c4f2c', '#b98048', noise(x * 9 + 20, y * 9 + z * 7 + 20)), box = (w, t, d, x, y, z) => h.add(new THREE.BoxGeometry(w, t, d).translate(x, y, z), wood, true), ink = '#fff0c8', c = l.type === 'chasm' ? '#d8452c' : '#e39a26'; box(0.13, 1.5, 0.13, 0, 0.7, 0); box(1.5, 0.84, 0.1, 0, 1.55, 0.02); h.sheet([[-0.69, 1.19, 0.075, c], [0.69, 1.19, 0.075, c], [0.69, 1.91, 0.075, c], [-0.69, 1.19, 0.075, c], [0.69, 1.91, 0.075, c], [-0.69, 1.91, 0.075, c]], [0, 0, 1]);
        const s = l.type === 'chasm' || l.wall > 0 ? 1 : -1; for (const x of l.type === 'chasm' ? [-0.42, 0, 0.42] : [0]) { const a = l.type === 'chasm' ? 0.17 : 0.36, t = 0.13, z = 0.085, q = (u, v) => [x + s * u, 1.55 + v, z, ink]; h.sheet([q(-a, 0.27), q(-a + t, 0.27), q(a, 0), q(-a + t, 0.27), q(a + t, 0), q(a, 0), q(-a, -0.27), q(a, 0), q(-a + t, -0.27), q(-a + t, -0.27), q(a, 0), q(a + t, 0)], [0, 0, 1]); }
        const G = h.done(), g = new THREE.Group(), many = this.lanes > 1; for (const k of many ? [-1, 1] : [-1]) { const m = new THREE.Mesh(G, this.rock), z = k * (this.half + 0.95); m.position.set(l.sign - l.x0, this.height(l.sign, z), z); m.rotation.y = many ? -Math.PI / 2 - k * 0.25 : 0.12; m.scale.setScalar(many ? 1.15 : 0.95); m.castShadow = true; g.add(m); } return g;
    }
    /** lands: as in the rules; x: where the dinosaur is. */
    update(lands, x) {
        for (const [l, g] of this.now) if (!lands.includes(l)) { this._drop(g); this.now.delete(l); } const A = this.uniforms.pitA.value, B = this.uniforms.pitB.value;
        for (let i = 0; i < MOST; i++) { const l = lands[i]; if (!l) { A[i].set(0, 0, 0, 0); continue; } if (!this.now.has(l)) { const g = new THREE.Group(); g.visible = false; this.scene.add(g); this.now.set(l, g); g.steps = this._build(l, g); }
            const g = this.now.get(l); if (g.steps) { const until = performance.now() + 1.2, hurry = l.sign - x < this.soon; while (g.steps && (hurry || performance.now() < until)) if (g.steps.next().done) g.steps = null; if (g.steps) { A[i].set(0, 0, 0, 0); continue; } g.visible = true; } g.position.x = l.x0 - x; if (l.cliff) l.cliff.scale.y = smooth(135, 95, l.x0 - x) || 0.001; A[i].set(l.x0 - x, l.x1 - x, l.type === 'chasm' ? 1 : 2, l.wall || 0); B[i].set(l.lane === undefined ? 0 : this._wallZ(l), l.lanes || 1, 0, 0); }
    }
    _drop(g) { this.scene.remove(g); g.traverse(o => o.geometry?.dispose()); }
    dispose() { for (const g of this.now.values()) this._drop(g); this.now.clear(); this.rock.dispose(); this.hot.dispose(); }
}
