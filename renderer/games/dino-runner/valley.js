/**
 * Dino Runner: the valley. Forward is +x, right is +z, up is y; the dinosaur stays at x = 0 and the land moves past it.
 * The land is one piece PERIOD m long that repeats; the mountains behind it move on their own, slower.
 */
import { THREE, Heap, arch, blend, boulder, bones, cactus, clamp, cycad, fbm, fern, flowers, grass, mesa, mix, nest, noise, palm, rgb, rock, seeded, smooth, strata, volcano } from './shapes.js';
import { Canyons } from './canyons.js';
import { model } from '../../models/load.js';
import BRACHIO from '../../models/brachiosaur.js';
import TRIKE from '../../models/triceratops.js';
import TRIKE_FAR from '../../models/triceratops-far.js';

export const LAND = Object.freeze({
    period: 240, parts: 6, side: 150, cell: 2,    // m, pieces along it, m to each side, m between two heights
    far: 1100, fogNear: 70, fogFar: 620, day: 420, // m; one day lasts `day` m of running
    small: 90, middle: 190,                        // m ahead up to which grass and pebbles, and cacti and boulders, are drawn
    shadow: 1024, shadowReach: 15,                 // pixels, m around the dinosaur
});
/** The time of day: 0 late morning, then evening, night and dawn. Colours of the sky from the top down, sun, air. */
const HOURS = [
    { t: 0, top: '#2f8fdc', mid: '#86cbf0', low: '#ffe9c4', sun: '#fff1d2', power: 2.75, sky: '#cfe6ff', earth: '#d99a62', fill: 1.35, star: 0, high: 0.62, moon: 0 },
    { t: 0.24, top: '#3b86d2', mid: '#9acbe4', low: '#ffdfa8', sun: '#ffe6b4', power: 2.7, sky: '#cfe0ff', earth: '#d9925a', fill: 1.3, star: 0, high: 0.42, moon: 0 },
    { t: 0.38, top: '#47539f', mid: '#e4859a', low: '#ffb35e', sun: '#ffb070', power: 2.4, sky: '#c9b4e0', earth: '#c9764e', fill: 1.15, star: 0.1, high: 0.14, moon: 0 },
    { t: 0.47, top: '#232a66', mid: '#7a4f93', low: '#ee7e66', sun: '#d99ab4', power: 1.3, sky: '#9a9ade', earth: '#8a5a72', fill: 1.15, star: 0.55, high: -0.05, moon: 0.4 },
    { t: 0.56, top: '#0d1540', mid: '#25407f', low: '#5b75b4', sun: '#a9c4ff', power: 1.75, sky: '#8ba3ea', earth: '#565b94', fill: 1.3, star: 1, high: -0.3, moon: 1 },
    { t: 0.78, top: '#0f1947', mid: '#2b4788', low: '#6a7fb8', sun: '#a9c4ff', power: 1.75, sky: '#8ba3ea', earth: '#565b94', fill: 1.3, star: 1, high: -0.3, moon: 1 },
    { t: 0.87, top: '#3c5aa6', mid: '#d8a0b4', low: '#ffc98c', sun: '#ffc9a0', power: 1.7, sky: '#b9b4e6', earth: '#b47a66', fill: 1.2, star: 0.3, high: 0.03, moon: 0.2 },
    { t: 1, top: '#2f8fdc', mid: '#86cbf0', low: '#ffe9c4', sun: '#fff1d2', power: 2.75, sky: '#cfe6ff', earth: '#d99a62', fill: 1.35, star: 0, high: 0.62, moon: 0 },
];
export function hour(t) { t = ((t % 1) + 1) % 1; let i = 0; while (HOURS[i + 1].t < t) i++; const a = HOURS[i], b = HOURS[i + 1], u = smooth(0, 1, (t - a.t) / (b.t - a.t)), o = {}; for (const k of Object.keys(a)) o[k] = typeof a[k] === 'number' ? mix(a[k], b[k], u) : blend(a[k], b[k], u); return o; }

const SKY = {
    vertex: 'varying vec3 way; void main() { way = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
    fragment: `varying vec3 way; uniform vec3 top, mid, low, sun, sunWay, moonWay; uniform float star, moon, time, run; uniform sampler2D soft;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
        vec3 d = normalize(way); float h = max(d.y, 0.); vec3 c = mix(low, mid, smoothstep(0., .22, h)); c = mix(c, top, smoothstep(.12, .75, h));
        float s = max(dot(d, sunWay), 0.); c += sun * (pow(s, 6.) * .16 + pow(s, 60.) * .3) * (1. - moon); c = mix(c, vec3(1., .97, .86), smoothstep(.9986, .9991, s) * step(-.02, d.y));
        if (star > .01) { vec2 q = vec2(atan(d.z, d.x) * 34., asin(clamp(d.y, -1., 1.)) * 38.), i = floor(q), f = fract(q) - .5; float r = hash(i), lit = step(.8, r); vec2 o = (vec2(hash(i + 7.), hash(i + 13.)) - .5) * .7; float size = .035 + .05 * hash(i + 3.);
            c += lit * smoothstep(size, size * .2, length(f - o)) * star * (.65 + .35 * sin(time * (1. + 3. * r) + r * 90.)) * smoothstep(.03, .2, d.y); float band = exp(-pow(dot(d, normalize(vec3(.35, .55, .75))) * 4., 2.)); c += vec3(.16, .17, .3) * band * star * texture2D(soft, q * .02).r; }
        float m = dot(d, moonWay); if (moon > .01) { vec3 a = normalize(cross(moonWay, vec3(0., 1., 0.))), b = cross(a, moonWay); vec2 p = vec2(dot(d, a), dot(d, b)) / .052; float disc = smoothstep(1., .94, length(p)) * step(0., m); c += vec3(.5, .6, .9) * pow(max(m, 0.), 90.) * .4 * moon; c = mix(c, vec3(.96, .95, .86) * (.8 + .25 * texture2D(soft, p * .13 + .4).r), disc * moon); }
        if (d.y > .012) { vec2 p = d.xz / (d.y + .16); float n = texture2D(soft, p * .11 + vec2(time * .0016 + run, 0.)).r * .62 + texture2D(soft, p * .31 - vec2(time * .0022 - run * 2.8, .3)).r * .38, cover = smoothstep(.5, .7, n) * smoothstep(.012, .09, d.y) * (1. - .55 * smoothstep(.3, .9, d.y)), edge = texture2D(soft, p * .11 + vec2(time * .0016 + run, 0.) + sunWay.xz * .02).r; vec3 cloud = mix(mix(low, vec3(1.), .55) * (1. - .62 * moon), mix(mid, low, .35), smoothstep(.45, .75, edge) * .6); c = mix(c, cloud, cover * .82); }
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
    }`,
};
const SOFT = (() => { let data = null; return () => { if (!data) { const n = 256; data = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const ring = v => v, u = x / n * 8, w = y / n, a = fbm(u, w * 8, 8, 5), b = fbm(u, w * 8 - 8, 8, 5), v = clamp((mix(a, b, smooth(0.75, 1, ring(w))) - 0.2) * 1.66), o = (y * n + x) * 4; data[o] = data[o + 1] = data[o + 2] = 255 * v; data[o + 3] = 255; } } const t = new THREE.DataTexture(data, 256, 256); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }; })();

/** Seen from the side, everything behind the track lies in a light haze and loses some of its colour, so that what matters stands out. */
const VEIL = Object.freeze({ most: 0.6, depth: 15, grey: 0.45, cool: 0.5 }); // how bluish the haze is; share of haze far behind, m until most of it is there, share of the colour that is lost
export class Valley {
    /** half: half the width of the track in m; lanes: seen from behind, otherwise from the side. */
    constructor(scene, { half = 1.2, lanes = 1, laneWidth = 1.5 } = {}) {
        this.veilFrom = { value: 1e6 }; this.scene = scene; this.half = half; this.lanes = lanes; this.own = []; this.k = o => { this.own.push(o); return o; }; this.soft = this.k(SOFT()); this.time = { value: 0 }; this.shift = { value: 0 }; this.seen = null;
        scene.fog = new THREE.Fog('#ffffff', LAND.fogNear, lanes > 1 ? LAND.fogFar * 0.62 : LAND.fogFar);
        this.hemi = new THREE.HemisphereLight('#fff', '#fff', 1); this.sun = new THREE.DirectionalLight('#fff', 1); const s = this.sun.shadow, e = LAND.shadowReach; this.sun.castShadow = true; s.mapSize.set(LAND.shadow, LAND.shadow); Object.assign(s.camera, { left: -e, right: e * 1.5, top: e, bottom: -e, near: 1, far: 70 }); s.bias = -0.0008; s.normalBias = 0.03; scene.add(this.hemi, this.sun, this.sun.target);
        this._sky(); this.canyons = new Canyons(scene, { half, lanes, height: (x, z) => this.height(x, z), soft: this.soft, time: this.time, veil: s => this.veil(s) }); this._land(laneWidth); this._mountains(); this._water(); this._smoke(); this.hours(0);
    }
    /** Adds the haze to the shader of a material; `veilFrom` is the distance from the eye at which it begins. */
    veil(shader) {
        if (this.lanes > 1) return shader; shader.uniforms.veilFrom = this.veilFrom; shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n uniform float veilFrom;').replace('#include <fog_fragment>', `{ float veil = 1. - exp(-max(vFogDepth - veilFrom, 0.) / ${VEIL.depth.toFixed(1)}); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(dot(gl_FragColor.rgb, vec3(.3, .59, .11))), veil * ${VEIL.grey}); vec3 air = mix(fogColor, vec3(.62, .8, 1.12) * dot(fogColor, vec3(.3, .59, .11)), ${VEIL.cool}); gl_FragColor.rgb = mix(gl_FragColor.rgb, air, max(veil * ${VEIL.most}, smoothstep(fogNear, fogFar, vFogDepth))); }`); return shader;
    }
    _mesh(g, m, { cast = false, receive = false } = {}) { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = receive; return o; }
    _sky() {
        const c = () => ({ value: new THREE.Color() }), v = (x, y, z) => ({ value: new THREE.Vector3(x, y, z).normalize() }); this.air = { top: c(), mid: c(), low: c(), sun: c(), sunWay: v(0, 1, 0), moonWay: this.lanes > 1 ? v(1, 0.17, 0.36) : v(0.3, 0.2, -1), star: { value: 0 }, moon: { value: 0 }, time: this.time, run: { value: 0 }, soft: { value: this.soft } };
        const m = this._mesh(this.k(new THREE.SphereGeometry(10, 32, 20)), this.k(new THREE.ShaderMaterial({ uniforms: this.air, vertexShader: SKY.vertex, fragmentShader: SKY.fragment, side: THREE.BackSide, depthWrite: false, fog: false }))); m.frustumCulled = false; m.renderOrder = 5; this.scene.add(m);
    }
    /** Height of the land; the track is level, the dunes rise beside it and the lake lies lower. */
    height(x, z) {
        const P = LAND.period, d = Math.abs(z) - this.half, u = ((x / P) % 1 + 1) % 1, near = z > 0 && this.lanes === 1, dune = fbm(u * 12, z * 0.05 + 40, 12, 3), rise = smooth(1.5, 46, d), ripple = 0.1 * (noise(u * 120, z * 0.5 + 9, 120) - 0.5) * smooth(0.2, 2.5, d);
        if (near) return ripple - 0.25 * smooth(1, 12, d); let y = ripple + rise * (dune * 7.5 - 1.6) + 9 * smooth(60, 140, d) * fbm(u * 6, z * 0.02 + 7, 6, 3);
        const lx = (x - this.lake.x) / this.lake.rx, lz = (z - this.lake.z) / this.lake.rz, l = Math.hypot(lx, lz) + 0.16 * (noise(u * 30, z * 0.12 + 3, 30) - 0.5); y = mix(Math.min(y, 0.2) - 1.3, y, smooth(0.72, 1.3, l)); return y;
    }
    _land(laneWidth) {
        const { period, parts, side, cell } = LAND, R = seeded(77), lanes = this.lanes > 1; this.lake = { x: 98, z: lanes ? -44 : -40, rx: 34, rz: 15, y: -0.55 }; const part = period / parts, H = (x, z) => this.height(x, z);
        // the ground: finer beside the track
        const edge = this.half + 0.7, Z = [-side]; while (Z[Z.length - 1] < side) { const z = Z[Z.length - 1], d = Math.max(0, Math.abs(z) - edge), step = d < 8 ? 0.8 : d < 40 ? 2 : 5; Z.push(Math.min(side, z + step)); }
        const last = lanes ? side : 26, rows = Z.filter(z => z <= last + 5), nx = part / cell; const soft = { value: this.soft }, half = this.half, W = laneWidth, n = this.lanes, shift = this.shift;
        // where a chasm or a ledge lies, the land has materials that know of it; everywhere else simpler ones
        const paint = holes => { const M = this.k(new THREE.MeshLambertMaterial({ vertexColors: true })); M.customProgramCacheKey = () => `dino-ground-${n}-${half}-${holes}`; M.onBeforeCompile = s => {
            s.uniforms.soft = soft; s.uniforms.shift = shift; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n varying vec3 spot;').replace('#include <begin_vertex>', '#include <begin_vertex>\n spot = (modelMatrix * vec4(position, 1.)).xyz;');
            s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying vec3 spot; uniform sampler2D soft; uniform float shift;').replace('#include <color_fragment>', `#include <color_fragment>
                { vec2 g = vec2(spot.x + shift, spot.z); float a = texture2D(soft, g / 12.).r, b = texture2D(soft, g / 3.).r, f = texture2D(soft, g / vec2(1.25, .8)).r, way = smoothstep(${(half + 0.55).toFixed(2)}, ${(half - 0.1).toFixed(2)}, abs(spot.z) + (b - .5) * .9);
                diffuseColor.rgb *= .8 + .28 * a + .16 * (b - .5) + .16 * (f - .5); float wave = sin((g.y * 5. + g.x * 1.3 + 5. * a) * 1.3); diffuseColor.rgb *= 1. + .035 * wave * (1. - way);
                vec2 grit = fract(g * 7.) - .5, cell = floor(g * 7.); float h = fract(sin(dot(mod(cell, 1680.), vec2(12.98, 78.23))) * 43758.5), px = fwidth(g.x) + fwidth(g.y), near = smoothstep(.07, .015, px); vec2 off = vec2(h - .5, fract(h * 57.) - .5) * .5; float stone = smoothstep(.17, .1, length((grit - off) * vec2(1., 1.4)) / (.5 + fract(h * 31.))) * step(.8, h); float grain = fract(sin(dot(floor(mod(g, 240.) * 46.), vec2(12.98, 78.23))) * 43758.5); diffuseColor.rgb *= 1. + near * .12 * (grain - .5);
                vec3 path = mix(vec3(.60, .33, .17), vec3(.86, .58, .33), smoothstep(.25, .75, b * .6 + a * .4)) * (.86 + .3 * (f - .3)); diffuseColor.rgb = mix(diffuseColor.rgb, path, way * .78); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.5, .3, .2), vec3(.95, .76, .56), fract(h * 91.)) * (1. - .55 * smoothstep(-.02, .1, grit.y - off.y)), stone * near * .8);
                ${n > 1 ? `float lane = (spot.z + ${(n * W / 2).toFixed(2)}) / ${W.toFixed(2)}, line = abs(fract(lane + .5) - .5) * ${W.toFixed(2)}, inner = step(.5, lane) * step(lane, ${(n - 0.5).toFixed(1)}); diffuseColor.rgb *= 1. - .34 * smoothstep(.085, .03, line + (f - .5) * .07) * inner * smoothstep(.3, .45, b + .1); diffuseColor.rgb += .1 * smoothstep(.05, .0, abs(line - .11)) * inner;` : ''}
                float border = abs(abs(spot.z) - ${(half + 0.15).toFixed(2)} + (a - .5) * .5); diffuseColor.rgb *= 1. - .2 * smoothstep(.35, .0, border); ${n > 1 ? '' : `float front = smoothstep(${(half + 3.5).toFixed(2)}, ${(half + 0.3).toFixed(2)}, abs(spot.z + .4) + (a - .5) * 1.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .77, .43) * (.72 + .5 * dot(diffuseColor.rgb, vec3(.3, .59, .11))), front * .7);`} }`); if (holes) this.canyons.patch(s, 'ground'); this.veil(s);
        }; return M; }; this.ground = paint(false); this.groundHoles = paint(true);
        this.stuff = this.k(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
        this.stuff.onBeforeCompile = s => { this.veil(s); }; this.stuff.customProgramCacheKey = () => `dino-stuff-${lanes}`;
        this.rooted = this.k(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); this.rootedDepth = this.k(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })); for (const m of [this.rooted, this.rootedDepth]) { m.onBeforeCompile = s => { this.canyons.patch(s, 'things'); if (m === this.rooted) this.veil(s); }; m.customProgramCacheKey = () => `dino-rooted-${lanes}-${half}`; }
        this.haze = { value: new THREE.Color() }; this.hillStuff = this.k(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); this.hillStuff.onBeforeCompile = q => { q.uniforms.haze = this.haze; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\n varying vec2 air;').replace('#include <project_vertex>', '#include <project_vertex>\n air = vec2(-mvPosition.z, position.y);'); q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\n varying vec2 air; uniform vec3 haze;').replace('#include <opaque_fragment>', `outgoingLight = mix(outgoingLight, haze, clamp(${lanes ? '.1' : '.4'} + .46 * smoothstep(150., 800., air.x) + .4 * exp(-max(air.y, 0.) / 22.), 0., .88));\n#include <opaque_fragment>`); };
        this.tiles = Array.from({ length: parts }, () => ({ ground: null, things: new Heap(), mid: new Heap(), near: new Heap(), small: new Heap() }));
        for (let p = 0; p < parts; p++) {
            const P = [], N = [], C = [], I = [], m = rows.length, slope = v => v; for (let i = 0; i <= nx; i++) for (const z of rows) { const x = i * cell, X = p * part + x, y = H(X, z), e = 0.8, gx = (H(X + e, z) - H(X - e, z)) / (2 * e), gz = (H(X, z + e) - H(X, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz); P.push(x, y, z); N.push(-gx / l, 1 / l, -gz / l); C.push(...this._tone(X, y, z, slope(1 / l))); }
            for (let i = 0; i < nx; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; I.push(a, a + 1, b, a + 1, b + 1, b); } const g = this.k(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); this.tiles[p].ground = g;
        }
        this._plant(R, H, part); this.copies = []; const reach = lanes ? 300 : 170, back = lanes ? 60 : 150; this.back = back;
        for (const t of this.tiles) { t.shape = this.k(t.things.done()); t.shape.computeBoundingSphere(); t.few = this.k(t.small.done()); t.few.computeBoundingSphere(); t.some = this.k(t.mid.done()); t.some.computeBoundingSphere(); t.close = this.k(t.near.done()); t.close.computeBoundingSphere(); t.things = t.small = t.mid = t.near = null; }
        for (let i = 0; i < Math.ceil((reach + back) / part) + 1; i++) this.copies.push(this.tiles.map(t => { const g = new THREE.Group(); g.add(this._mesh(t.ground, this.ground, { receive: true }), this._mesh(t.shape, this.stuff), this._mesh(t.few, this.stuff, { receive: true }), this._mesh(t.some, this.stuff), this._mesh(t.close, this.stuff, { cast: true, receive: true })); g.visible = false; this.scene.add(g); return g; }));
    }
    _tone(x, y, z, flat) {
        const P = LAND.period, u = x / P, a = fbm(u * 24, z * 0.1 + 20, 24, 3), l = Math.hypot((x - this.lake.x) / this.lake.rx, (z - this.lake.z) / this.lake.rz); let c = blend('#e39a58', '#f7cd8c', smooth(0.3, 0.7, a)); c = blend(c, '#c96f45', smooth(0.97, 0.8, flat) * 0.7);
        const green = clamp(smooth(1.75, 1.05, l + 0.5 * (a - 0.5)) + 0.85 * smooth(0.6, 0.72, fbm(u * 16, z * 0.07 + 60, 16, 3)) * smooth(0.5, 3, Math.abs(z) - this.half)); c = blend(c, blend('#8fb04a', '#5b9a45', a), green * 0.9); return blend(c, '#caa06c', smooth(0.98, 0.84, l));
    }
    _plant(R, H, part) {
        const tiny = new Set(), middle = new Set(), P = LAND.period, lanes = this.lanes > 1, sides = lanes ? [-1, 1] : [-1], put = (g, x, z, size, turn = R() * 6.3, tilt = 0, high = size, sink = 0) => { x = ((x % P) + P) % P; const i = Math.floor(x / part), heap = this.tiles[i][tiny.has(g) ? 'small' : Math.abs(z) < z0 + LAND.shadowReach + 3 ? 'near' : middle.has(g) ? 'mid' : 'things']; heap.put(g, x - i * part, H(x, z) - sink, z, size, turn, tilt, high); const c = heap.parts[heap.parts.length - 1], root = new Float32Array(c.attributes.position.count * 2); for (let q = 0; q < root.length; q += 2) { root[q] = x - i * part; root[q + 1] = z; } c.setAttribute('root', new THREE.BufferAttribute(root, 2)); }, wet = (x, z, k = 1) => Math.hypot((x - this.lake.x) / this.lake.rx, (z - this.lake.z) / this.lake.rz) < k, free = (x, z) => !wet(x, z, 1.02);
        const shapes = (make, n) => Array.from({ length: n }, (_, i) => make(i + 1)), T = { tuft: shapes(s => grass(s), 3), dry: shapes(s => grass(s + 9, true), 3), flower: shapes(s => flowers(s), 4), fern: shapes(s => fern(s), 2), rock: [rock(1), rock(2), rock(3, 1)], cact: [cactus(0.72, 2, 1, true, true), cactus(0.8, 3, 2, true, true), cactus(0.32, 0, 3, true, true)], cycad: shapes(s => cycad(s), 2), palm: [palm(1, 7), palm(2, 8.5), palm(3, 5.5)], boulder: [boulder(1, 2), boulder(2, 2)], bones: bones(), nest: nest() }, pick = l => l[Math.floor(R() * l.length)], z0 = this.half; for (const g of [...T.tuft, ...T.dry, ...T.flower, ...T.fern, ...T.rock]) tiny.add(g); for (const g of [...T.cact, ...T.cycad, ...T.boulder, T.bones, T.nest]) middle.add(g);
        // close to the track: small things, nothing that could be taken for an obstacle
        for (let i = 0; i < 520; i++) { const s = pick(sides), x = R() * P, d = lanes ? 0.7 + 13 * R() ** 1.7 : 2.8 + 15 * R() ** 1.4, z = s * (z0 + d); if (!free(x, z)) continue; const q = R(); put(q < 0.36 ? pick(T.dry) : q < 0.62 ? pick(T.tuft) : q < 0.78 ? pick(T.flower) : q < 0.9 && (lanes || d > 5) ? pick(T.rock) : pick(T.fern), x, z, q >= 0.78 && q < 0.9 ? 0.1 + R() * 0.25 : 0.7 + R() * 0.6); }
        if (!lanes) for (let i = 0; i < 90; i++) { const x = R() * P, z = z0 + 1.6 + R() * 4.9, q = R(); put(q < 0.5 ? pick(T.dry) : q < 0.85 ? pick(T.tuft) : pick(T.flower), x, z, 0.6 + R() * 0.4); }
        // the middle: cacti, palms, stones, bones
        const back = lanes ? 0 : 9; // from the side nothing that looks like an obstacle stands close behind the track
        for (const s of sides) {
            for (let i = 0; i < 34; i++) { const x = R() * P, d = back + 5 + 42 * R(), z = s * (z0 + d); if (!free(x, z)) continue; const k = 1.6 + R() * 2.6; put(pick(T.cact), x, z, k, R() * 6.3, 0, k * (1.1 + 0.4 * R())); }
            for (let i = 0; i < 26; i++) { const x = R() * P, z = s * (z0 + back + 5 + 50 * R()); if (free(x, z)) put(R() < 0.7 ? pick(T.cycad) : pick(T.boulder), x, z, 1 + R() * 1.3); }
            for (let i = 0; i < 16; i++) { const x = R() * P, z = s * (z0 + back + 9 + 55 * R()); if (free(x, z)) put(pick(T.palm), x, z, 0.8 + R() * 0.5); }
            for (let i = 0; i < 4; i++) { const x = (i + 0.2 + 0.6 * R()) * P / 4, z = s * (z0 + back + 4 + 9 * R()); if (free(x, z)) put(i % 2 ? T.nest : T.bones, x, z, i % 2 ? 1 : 1.9, R() * 6.3, 0, i % 2 ? 1 : 1.7, 0.1); }
            for (let i = 0; i < 7; i++) { const g = mesa(i + (s > 0 ? 20 : 3), 5 + R() * 7, 9 + R() * 13, { sides: 30, spire: R() < 0.45 }), x = (i + 0.3 + 0.5 * R()) * P / 7, z = s * (z0 + 62 + 50 * R()); if (free(x, z)) put(g, x, z, 1, 0, 0, 1, 1.5); g.dispose(); }
        }
        // the lake: palms, ferns and reeds all around
        for (let i = 0; i < 30; i++) { const a = R() * 6.3, k = 1.12 + 0.25 * R(), x = this.lake.x + Math.cos(a) * this.lake.rx * k, z = this.lake.z + Math.sin(a) * this.lake.rz * k; put(i % 3 ? pick(T.palm) : pick(T.cycad), x, z, 0.8 + R() * 0.5); } for (let i = 0; i < 130; i++) { const a = R() * 6.3, k = 0.93 + 0.3 * R(), x = this.lake.x + Math.cos(a) * this.lake.rx * k, z = this.lake.z + Math.sin(a) * this.lake.rz * k; put(R() < 0.5 ? pick(T.fern) : pick(T.tuft), x, z, 1.5 + R() * 1.5); }
        const A = arch(3, 26, 15), B = arch(8, 17, 11); put(A, 182, -(z0 + 48), 1, 0.35, 0, 1, 1); put(B, 30, -(z0 + 38), 1, -0.5, 0, 1, 1); if (lanes) { put(B, 120, z0 + 40, 1, 0.8, 0, 1, 1); put(A, 215, z0 + 52, 1, 1.9, 0, 1, 1); } A.dispose(); B.dispose();
        // the animals of the valley; each stands as low as its lowest foot
        const sunk = (x, z, d, t) => H(x, z) - Math.min(...[-1, 1].flatMap(a => [-0.5, 0.5].map(b => H(x + d * (a * Math.sin(t) + b * Math.cos(t)), z + d * (a * Math.cos(t) - b * Math.sin(t)))))) + 0.04;
        const big = model(BRACHIO), trike = model(lanes ? TRIKE_FAR : TRIKE), small = model(TRIKE_FAR); for (const [x, z, k, t] of [[80, -(z0 + 47), 1.15, 1.9], [112, -(z0 + 54), 1.35, 1.2], [96, -(z0 + 60), 0.75, 2.4], ...(lanes ? [[200, z0 + 34, 1.1, -2.2], [60, z0 + 50, 1.3, -1.2]] : [])]) put(big, x, z, k, t, 0, k, sunk(x, z, 1.9 * k, t));
        for (const [x, z, k, t] of [[150, -(z0 + 15), 0.95, 2.1], [156.5, -(z0 + 19), 0.9, 1.1], [153, -(z0 + 12.5), 0.5, 1.7], ...(lanes ? [[40, z0 + 11, 0.95, -1.9], [45, z0 + 15, 0.9, -1.1]] : [])]) put(k > 0.6 ? trike : small, x, z, k, t, 0, k, sunk(x, z, 0.9 * k, t)); for (const g of [big, trike, small, T.bones, T.nest, ...Object.values(T).flat()]) g.dispose?.();
    }
    /** Mountains at the horizon. Seen from the side they pass slowly, seen from behind they stand still. */
    _mountains() {
        const h = new Heap(), R = seeded(5), lanes = this.lanes > 1, put = (g, x, z, y = -6) => { h.put(g, x, y, z); g.dispose(); }; this.wide = 1050; const V = volcano(lanes ? 165 : 150, lanes ? 118 : 112), glow = new Heap(), at = this.peak = lanes ? [640, -190] : [420, -520], from = Math.atan2(at[1], at[0]);
        if (lanes) { for (let i = 0; i < 30; i++) { const a = mix(-1.9, 1.9, (i + 0.5 * R()) / 29), d = 380 + 260 * R(), x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(a) < 0.1 || Math.abs(a - from) < 0.36 && d < 700) continue; put(mesa(i + 40, 24 + 42 * R(), 34 + 62 * R(), { squash: 1 + 0.5 * R(), spire: R() < 0.25 }), x, z); } }
        else for (let i = 0; i < 25; i++) { const x = (i + 0.7 * R()) / 25 * this.wide, z = -(230 + 330 * R()); if (Math.abs(x - at[0]) < 190) continue; put(mesa(i + 40, 20 + 34 * R(), 22 + 46 * R(), { squash: 1 + 0.7 * R(), spire: R() < 0.25 }), x, z); }
        h.put(V.body, at[0], -8, at[1]); glow.put(V.lava, at[0], -8, at[1]); V.body.dispose(); V.lava.dispose(); const a = this.k(h.done()), b = this.k(glow.done()); this.lavaPaint = this.k(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false })); this.hills = Array.from({ length: lanes ? 1 : 2 }, () => { const g = new THREE.Group(); g.add(this._mesh(a, this.hillStuff), this._mesh(b, this.lavaPaint)); this.scene.add(g); return g; }); this.rim = [at[0], lanes ? 109 : 103, at[1]];
    }
    _water() {
        const g = this.k(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2).scale(this.lake.rx * 1.25, 1, this.lake.rz * 1.3)); this.water = this.k(new THREE.ShaderMaterial({ uniforms: { ...this.air, shift: this.shift, fogColor: this.air.low }, transparent: true,
            vertexShader: 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
            fragmentShader: `varying vec3 at; uniform vec3 top, mid, low, sun, sunWay; uniform float time, shift; uniform sampler2D soft; void main() { vec3 v = normalize(at - cameraPosition); vec2 p = vec2(at.x + shift, at.z); float a = texture2D(soft, p * vec2(.05, .16) + time * vec2(.01, .02)).r, b = texture2D(soft, p * vec2(.11, .3) - time * vec2(.017, .012)).r; vec3 n = normalize(vec3((a - .5) * .22, 1., (b - .5) * .5)), r = reflect(v, n); vec3 c = mix(low, mid, smoothstep(0., .25, r.y)); c = mix(c, top, smoothstep(.15, .8, r.y)); float f = .25 + .7 * pow(1. - max(dot(-v, n), 0.), 3.); c = mix(vec3(.02, .2, .24) * (top + .35), c, f); c += sun * pow(max(dot(r, sunWay), 0.), 120.) * .8 + smoothstep(.63, .7, a * .5 + b * .5) * .12; gl_FragColor = vec4(c, .93);
            #include <colorspace_fragment>
            }` }));
        this.lakes = Array.from({ length: 3 }, () => { const m = this._mesh(g, this.water); m.position.set(0, this.lake.y, this.lake.z); this.scene.add(m); return m; });
    }
    /** Smoke over the volcano: soft balls that rise, grow and lean with the wind; lit red from below at night. */
    _smoke() {
        this.puffs = 16; const g = this.k(new THREE.InstancedBufferGeometry()); const q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv; g.setAttribute('seat', new THREE.InstancedBufferAttribute(Float32Array.from({ length: this.puffs }, (_, i) => i / this.puffs), 1)); g.instanceCount = this.puffs;
        this.smokeStuff = this.k(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...this.air, from: { value: new THREE.Vector3() } }, vertexShader: `attribute float seat; uniform float time; uniform vec3 from; varying vec2 v; varying float age; varying float own; void main() { v = uv; own = seat * 13.7; age = fract(seat + time * .018); vec3 c = from + vec3(-age * 95. - 10. * sin(own * 3.), 8. + 120. * pow(age, .8), 12. * cos(own * 5.)); float s = 42. + 85. * age; vec4 p = viewMatrix * vec4(c, 1.); p.xy += position.xy * s; gl_Position = projectionMatrix * p; }`,
            fragmentShader: `varying vec2 v; varying float age, own; uniform sampler2D soft; uniform vec3 mid, low, sun; uniform float moon; void main() { vec2 p = v * 2. - 1.; float n = texture2D(soft, v * .45 + own).r, d = length(p) + (n - .5) * .9, a = smoothstep(.95, .2, d) * smoothstep(0., .08, age) * (1. - smoothstep(.45, 1., age)) * .62; vec3 c = mix(vec3(.24, .19, .24), mix(low, vec3(.9), .3), clamp(.35 + .45 * p.y * .5 + .5 * n + .35 * age, 0., 1.)) * (1. - .5 * moon); c += vec3(1., .3, .08) * (1. - smoothstep(0., .22, age)) * (.35 + .6 * moon); gl_FragColor = vec4(c, a);
            #include <colorspace_fragment>
            }` }));
        this.smoke = Array.from({ length: this.hills.length }, () => { const m = this._mesh(g, this.smokeStuff); m.frustumCulled = false; m.renderOrder = 6; this.scene.add(m); return m; }); if (this.smoke.length > 1) { this.smoke[1].visible = false; }
    }
    hours(t) {
        const o = hour(t), s = this.air, set = (c, v) => c.setRGB(...v); for (const k of ['top', 'mid', 'low', 'sun']) set(s[k].value, o[k]); s.star.value = o.star; s.moon.value = o.moon; this.now = o; const ahead = this.lanes > 1; s.sunWay.value.set(ahead ? 1 : 0.42, Math.tan(o.high * 0.75), ahead ? 0.42 : -1).normalize();
        set(this.scene.fog.color, blend(o.low, o.mid, 0.3)); this.haze.value.copy(this.scene.fog.color); if (this.lanes === 1) { const f = this.haze.value, y = 0.3 * f.r + 0.59 * f.g + 0.11 * f.b, k = VEIL.cool; f.setRGB(mix(f.r, 0.62 * y, k), mix(f.g, 0.8 * y, k), mix(f.b, 1.12 * y, k)); } set(this.hemi.color, o.sky); set(this.hemi.groundColor, o.earth); this.hemi.intensity = o.fill; set(this.sun.color, o.sun); this.sun.intensity = o.power; const high = Math.max(0.55, o.high + 0.62); this.sun.position.set(ahead ? -9 : 11, 20 * high + 4, ahead ? 9 : 9); this.lavaPaint.color.setScalar(mix(0.85, 1.25, o.moon));
    }
    /** distance: how far the dinosaur has run. */
    update(distance, time, lands = []) {
        this.canyons.update(lands, distance);
        this.time.value = time; this.shift.value = distance % 1200; this.hours(distance / LAND.day); const P = LAND.period, part = P / LAND.parts, first = Math.floor((distance - this.back) / part);
        this.copies.forEach(c => c.forEach(g => { g.visible = false; })); for (let i = 0; i < this.copies.length; i++) { const n = first + i, g = this.copies[i][((n % LAND.parts) + LAND.parts) % LAND.parts]; g.position.x = n * part - distance; g.visible = true; const x = g.position.x + part / 2; g.children[2].visible = x < LAND.small; g.children[3].visible = x < LAND.middle; const near = Math.abs(x) < part / 2 + LAND.shadowReach * 1.6; g.children[4].castShadow = near; const holes = lands.some(l => l.x0 - 5 < n * part + part && l.x1 + 5 > n * part); g.children.forEach((c, j) => { c.receiveShadow = near && j !== 1 && j !== 3; c.material = j ? holes ? this.rooted : this.stuff : holes ? this.groundHoles : this.ground; c.customDepthMaterial = j && holes ? this.rootedDepth : undefined; }); }
        const turn = Math.floor((distance - this.lake.x) / P); this.lakes.forEach((m, i) => { m.position.x = (turn + i) * P + this.lake.x - distance; });
        if (this.hills.length > 1) { const w = this.wide, x = ((-distance % w) + w) % w; this.hills[0].position.x = x - w / 2 - w * 0.25; this.hills[1].position.x = this.hills[0].position.x + (this.hills[0].position.x > -w / 4 ? -w : w); const near = this.hills.reduce((a, b) => Math.abs(a.position.x + this.rim[0]) < Math.abs(b.position.x + this.rim[0]) ? a : b); this.smokeStuff.uniforms.from.value.set(near.position.x + this.rim[0], this.rim[1], this.rim[2]); } else this.smokeStuff.uniforms.from.value.set(...this.rim);
        this.air.run.value = this.lanes > 1 ? 0 : distance * 0.00002;
    }
    dispose() { this.canyons.dispose(); for (const o of this.own) o.dispose(); this.sun.shadow.map?.dispose(); this.sun.dispose(); this.hemi.dispose(); }
}
