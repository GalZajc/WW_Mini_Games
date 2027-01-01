/** Dino Runner: the living animals. The sculptures come from tools/models/dinosaurs.py and look towards +z; here they get bones and wings that beat. */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { model } from '../../models/load.js';
import TREX from '../../models/trex.js';
import PTERO from '../../models/pterosaur.js';
import PTERO_FAR from '../../models/pterosaur-far.js';

/** A dark line around a shape: the same shape again, `wide` m thicker and seen from within. */
export function outlined(wide) { const M = new THREE.MeshLambertMaterial({ side: THREE.BackSide, fog: false }); M.customProgramCacheKey = () => `dino-line-${wide}`; M.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed += normalize(objectNormal) * ${wide.toFixed(4)};`); s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = vec3(.012, .016, .03);\n#include <opaque_fragment>'); }; return M; }
/** Other colours for a shape: every corner goes from `dark` to `bright` by its own lightness, chosen by hue. pick(h, s, l) gives [dark, bright] or nothing, which keeps the colour. */
export function recoloured(G, pick) {
    const C = G.attributes.color, c = new THREE.Color(), a = new THREE.Color(), b = new THREE.Color(), q = {}; for (let i = 0; i < C.count; i++) { c.setRGB(C.getX(i), C.getY(i), C.getZ(i)).getHSL(q, THREE.SRGBColorSpace); const two = pick(q.h, q.s, q.l); if (!two) continue; a.set(two[0]).lerp(b.set(two[1]), clamp((q.l - two[2]) / (two[3] - two[2]))); C.setXYZ(i, a.r, a.g, a.b); } C.needsUpdate = true; return G;
}
/** Makes a material brighter by `lift.value` and keeps its own colours in any light, so that it also glows warm in the evening and at night. */
export function lifted(M, lift) { const own = M.onBeforeCompile, key = M.customProgramCacheKey?.() || ''; M.customProgramCacheKey = () => `lift-${key}`; M.onBeforeCompile = (s, r) => { own?.call(M, s, r); s.uniforms.lift = lift; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n uniform float lift;').replace('#include <opaque_fragment>', '{ vec3 w = vec3(.3, .59, .11); float shade = dot(outgoingLight, w) / max(dot(diffuseColor.rgb, w), .001) * lift; outgoingLight = diffuseColor.rgb * (.42 + .62 * min(shade, 1.35)); }\n#include <opaque_fragment>'); }; return M; }

const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); };

/** name: [parent, joint x, y, z, where its part ends x, y, z, thickness] */
const BONES = {
    hips: [null, 0, 0.62, -0.05, 0, 0.66, 0.08, 0.17], chest: ['hips', 0, 0.68, 0.1, 0, 0.74, 0.22, 0.15], neck: ['chest', 0, 0.76, 0.21, 0, 0.9, 0.31, 0.1], head: ['neck', 0, 0.93, 0.33, 0, 0.97, 0.6, 0.1], jaw: ['head', 0, 0.9, 0.39, 0, 0.855, 0.6, 0.03],
    tail1: ['hips', 0, 0.62, -0.22, 0, 0.625, -0.42, 0.12], tail2: ['tail1', 0, 0.63, -0.46, 0, 0.66, -0.66, 0.07], tail3: ['tail2', 0, 0.67, -0.7, 0, 0.76, -1.04, 0.04],
    armL: ['chest', 0.105, 0.715, 0.245, 0.145, 0.59, 0.37, 0.03], armR: ['chest', -0.105, 0.715, 0.245, -0.145, 0.59, 0.37, 0.03],
};
for (const [s, k] of [['L', 1], ['R', -1]]) Object.assign(BONES, {
    [`thigh${s}`]: ['hips', 0.105 * k, 0.58, -0.05, 0.135 * k, 0.37, 0.085, 0.1], [`shin${s}`]: [`thigh${s}`, 0.135 * k, 0.37, 0.085, 0.13 * k, 0.185, -0.065, 0.05], [`foot${s}`]: [`shin${s}`, 0.13 * k, 0.185, -0.065, 0.13 * k, 0.05, 0.02, 0.037], [`toe${s}`]: [`foot${s}`, 0.13 * k, 0.05, 0.02, 0.13 * k, 0.025, 0.19, 0.03],
});
const NAMES = Object.keys(BONES), THIGH = [0.135, -0.21], SHIN = [-0.15, -0.185], FOOT = [0.085, -0.135], bend = v => Math.atan2(v[0], -v[1]), long = v => Math.hypot(...v), turned = (v, a) => [v[1] * Math.sin(a) + v[0] * Math.cos(a), v[1] * Math.cos(a) - v[0] * Math.sin(a)];

/** How much every bone moves every corner: by the distance to its part, and only the limbs of the own side. */
function weigh(G) {
    const P = G.attributes.position, n = P.count, index = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
        const x = P.getX(i), y = P.getY(i), z = P.getZ(i), all = [];
        NAMES.forEach((name, k) => {
            const [, ax, ay, az, bx, by, bz, r] = BONES[name], limb = /[LR]$/.test(name); if (limb && x * ax < 0) return; if (limb && !name.startsWith('arm') && (Math.abs(x) < 0.045 || y > 0.66)) return; if (name.startsWith('arm') && (Math.abs(x) < 0.1 || z < 0.2 || y > 0.75)) return;
            if (name === 'jaw') { if (z > 0.41 && y < 0.897 && y > 0.79) all.push([k, 1e6]); return; }
            const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)), d = Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t); all.push([k, 1 / (0.02 + d / r) ** 5]);
        });
        all.sort((a, b) => b[1] - a[1]); let sum = 0; for (let j = 0; j < 4; j++) sum += all[j]?.[1] || 0; for (let j = 0; j < 4; j++) { index[i * 4 + j] = all[j]?.[0] || 0; weight[i * 4 + j] = (all[j]?.[1] || 0) / sum; }
    }
    G.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4)); G.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4)); return G;
}

/** The hero. `pose` is called once a picture; feet follow paths over the ground and the legs bend to reach them. */
export class Rex {
    /** line: m of dark outline, 0 none; lift: how much brighter than the land. */
    constructor({ line = 0, lift = null, paint = null } = {}) {
        const G = weigh(paint ? recoloured(model(TREX), paint) : model(TREX)), bones = {}; for (const name of NAMES) { const [parent, x, y, z] = BONES[name], b = bones[name] = new THREE.Bone(); if (parent) { const q = BONES[parent]; b.position.set(x - q[1], y - q[2], z - q[3]); bones[parent].add(b); } else b.position.set(x, y, z); }
        this.bones = bones; this.material = new THREE.MeshLambertMaterial({ vertexColors: true }); this.mesh = new THREE.SkinnedMesh(G, this.material); this.mesh.add(bones.hips); this.mesh.updateMatrixWorld(true); this.mesh.bind(new THREE.Skeleton(NAMES.map(n => bones[n]))); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
        this.mesh.rotation.y = Math.PI / 2; this.body = new THREE.Group(); this.body.add(this.mesh); if (lift) lifted(this.material, lift);
        if (line) { this.ink = outlined(line); const o = this.inked = new THREE.SkinnedMesh(G, this.ink); o.bind(this.mesh.skeleton, this.mesh.bindMatrix); o.frustumCulled = false; this.mesh.add(o); } this.reset();
    }
    reset() { this.now = { air: 0, duck: 0, idle: 1, dead: 0, land: 0, lean: 0 }; this.phase = 0; this.time = 0; }
    /** One foot at the time p of its step: place along z, height, tilt of the foot and of the toes. */
    static step(p, half, lift) {
        const stand = 0.36; if (p < stand) { const u = p / stand, off = smooth(0.45, 1, u); return [mix(half, -half, u), 0.05, mix(-0.12, 0.85, off), 0]; }
        const u = (p - stand) / (1 - stand), e = u * u * (3 - 2 * u); return [mix(-half, half, e) + 0.05 * Math.sin(u * Math.PI), 0.05 + lift * Math.sin(Math.PI * Math.min(1, u * 1.06)) ** 1.2, mix(0.85, -0.12, smooth(0.35, 1, u)) + 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.5)), mix(1.1, -0.15, smooth(0.25, 0.9, u))];
    }
    /** state: { phase: ready | running | gameover, speed, air, rise (m/s), duck, landed, lean, fallen (s) } */
    pose(dt, s) {
        const n = this.now, B = this.bones, go = (k, to, rate) => { n[k] += (to - n[k]) * (1 - Math.exp(-dt * rate)); }; this.time += dt; const t = this.time;
        go('air', s.air ? 1 : 0, s.air ? 26 : 20); go('duck', s.duck && !s.air ? 1 : 0, 26); go('idle', s.phase === 'ready' ? 1 : 0, 9); go('dead', s.phase === 'gameover' ? 1 : 0, 11); go('lean', s.lean || 0, 14); if (s.landed) n.land = 1; go('land', 0, 11);
        const beat = Math.min(4.6, Math.max(2, s.speed * 0.36 / 0.62)), half = Math.min(0.37, s.speed * 0.36 / beat / 2); if (s.phase === 'running') this.phase = (this.phase + dt * beat) % 1;
        const p = this.phase, two = p * 4 * Math.PI, run = (1 - n.idle) * (1 - n.air) * (1 - n.dead), rise = clamp((s.rise || 0) / 9, -1, 1), side = Math.sin(p * 2 * Math.PI), breath = Math.sin(t * 2.1);
        const hipY = 0.6 + run * (1 - n.duck) * 0.035 * Math.cos(two + 0.6) + n.idle * 0.008 * breath - n.duck * 0.2 - n.land * 0.1 - n.dead * 0.3 + n.air * 0.03, pitch = 0.04 * run * Math.sin(two) + run * 0.06 + n.duck * 0.1 - n.air * 0.34 * rise * (1 - n.dead) + n.land * 0.14 - n.dead * 0.22;
        B.hips.position.set(0, hipY, -0.05); B.hips.rotation.set(pitch, 0.06 * side * run, 0.045 * side * run + n.lean * 0.3);
        B.chest.rotation.set(0.05 * run * Math.sin(two + 0.8) + n.duck * 0.06, -0.09 * side * run, 0); const neck = n.duck * 1.13 + 0.09 * run * Math.sin(two + 1.3) + n.idle * 0.05 * breath + n.land * 0.22 - n.dead * 0.5; B.neck.rotation.set(neck, 0.35 * n.idle * smooth(0.5, 0.9, Math.sin(t * 0.6)) - n.lean * 0.3, 0);
        B.head.rotation.set(-neck * 0.95 - pitch * 0.8 + n.dead * 0.5 + 0.03 * breath * n.idle, 0.3 * n.idle * Math.sin(t * 0.6), n.dead * 0.3 * Math.sin(t * 2.4)); B.jaw.rotation.x = 0.03 + n.air * 0.2 * clamp(rise + 0.4) + n.dead * 0.4 + 0.05 * run * (1 + Math.sin(two));
        const sway = 0.13 * side * run + 0.16 * n.idle * Math.sin(t * 1.5), flow = n.air * 0.3 * rise; for (const [k, a] of [['tail1', 0], ['tail2', 0.7], ['tail3', 1.4]]) B[k].rotation.set(-pitch * 0.32 + 0.07 * run * Math.sin(two - a) - flow * 0.6 - n.duck * 0.02 + n.dead * 0.12, sway * Math.cos(a * 0.6) + 0.12 * run * Math.sin(p * 2 * Math.PI - a) + n.lean * 0.2, 0);
        for (const [k, a] of [['L', 0], ['R', 0.5]]) {
            const sgn = a ? -1 : 1, r = Rex.step((p + a) % 1, half, mix(0.2, 0.12, n.duck)); B[`arm${k}`].rotation.set(0.3 * run * Math.sin(p * 2 * Math.PI + a * 2 * Math.PI) - n.air * 0.7 - n.dead * 0.8 + n.idle * 0.06 * breath, 0, 0);
            const still = [0.03 + 0.05 * sgn, 0.05, 0, 0], tuck = mix(1, 0, clamp(rise * 0.5 + 0.5)), air = [mix(a ? 0.16 : -0.12, a ? 0.2 : 0.05, tuck), mix(0.24, 0.1, tuck), mix(0.6, 0.1, tuck), mix(0.8, 0.1, tuck)], lie = [0.3 + 0.06 * sgn, 0.1, -0.6, -0.5], foot = r.map((v, i) => mix(mix(mix(v, still[i], n.idle), air[i], n.air), lie[i], n.dead));
            // the leg, seen from the side: toe and tilt are given, hip is given, the knee points forwards
            const hip = turned([0, -0.04], pitch), hz = -0.05 + hip[0], hy = hipY + hip[1], m = turned(FOOT, foot[2]), az = foot[0] - m[0], ay = foot[1] - m[1], lt = long(THIGH), ls = long(SHIN); let dz = az - hz, dy = ay - hy; const d = clamp(Math.hypot(dz, dy), 0.06, lt + ls - 0.002), to = Math.atan2(dz, -dy), knee = to + Math.acos(clamp((lt * lt + d * d - ls * ls) / (2 * lt * d), -1, 1)), kz = lt * Math.sin(knee), ky = -lt * Math.cos(knee), ez = d * Math.sin(to), ey = -d * Math.cos(to);
            const a1 = bend(THIGH) - knee, a2 = bend(SHIN) - Math.atan2(ez - kz, -(ey - ky)); B[`thigh${k}`].rotation.x = a1 - pitch; B[`shin${k}`].rotation.x = a2 - a1; B[`foot${k}`].rotation.x = foot[2] - a2; B[`toe${k}`].rotation.x = foot[3] - foot[2];
        }
        const f = n.dead, hop = s.phase === 'gameover' ? Math.max(0, Math.sin(Math.min(1, s.fallen / 0.34) * Math.PI)) * 0.3 : 0; this.body.rotation.z = f * 0.16; this.body.position.y = hop;
    }
    dispose() { this.mesh.geometry.dispose(); this.material.dispose(); this.ink?.dispose(); this.mesh.skeleton.dispose(); }
}

/** Wings bend at the shoulder and at the wrist; every bird beats in its own time. */
const FLAP = { beat: { value: 0 } };
function flapping(M) {
    const own = M.onBeforeCompile, key = Object.hasOwn(M, 'customProgramCacheKey') ? M.customProgramCacheKey() : M.type; M.customProgramCacheKey = () => `flap-${key}`;
    M.onBeforeCompile = (s, r) => {
        own?.call(M, s, r);
        s.uniforms.beat = FLAP.beat; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
            attribute float phase; uniform float beat;
            void wing(inout vec3 p, inout vec3 n) { float side = sign(p.x), x = abs(p.x); if (x < .07) return; float w = beat + phase, a = .22 + .5 * sin(w), b = -.1 + .55 * sin(w - 1.1), c, s; vec2 q = vec2(x - .07, p.y), m = vec2(side * n.x, n.y); float over = max(0., q.x - .39);
                c = cos(b); s = sin(b); if (over > 0.) { vec2 o = vec2(over, q.y); q = vec2(.39 + c * o.x - s * o.y, s * o.x + c * o.y); m = vec2(c * m.x - s * m.y, s * m.x + c * m.y); }
                float k = smoothstep(0., .05, x - .07); a *= k; c = cos(a); s = sin(a); q = vec2(c * q.x - s * q.y, s * q.x + c * q.y); m = vec2(c * m.x - s * m.y, s * m.x + c * m.y); p.x = side * (q.x + .07); p.y = q.y; n.x = side * m.x; n.y = m.y; }`)
            .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vec3 wp = position; wing(wp, objectNormal);').replace('#include <begin_vertex>', `${M.isMeshDepthMaterial ? 'vec3 wp = position, wn = vec3(0., 1., 0.); wing(wp, wn);' : ''} vec3 transformed = wp;`);
    };
    return M;
}
function outline() {
    const P = [], C = [], p = [0.14, 0.06, 0.23], m = [0.86, 0.3, 0.07], y = [0.88, 0.48, 0.07], r = [0.86, 0.08, 0.07], t = (a, b, c, k) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) C.push(...k); };
    for (const s of [-1, 1]) { t([0, 0.1, 0.2], [s * 0.09, 0, 0], [0, 0.1, -0.2], p); t([0, -0.09, 0], [0, 0.1, 0.2], [s * 0.09, 0, 0], p); t([0, -0.09, 0], [s * 0.09, 0, 0], [0, 0, -0.38], p); t([0, 0.16, 0.42], [s * 0.05, 0.1, 0.36], [0, 0.07, 0.72], y); t([0, 0.18, 0.38], [s * 0.05, 0.1, 0.36], [0, 0.02, 0.16], p); t([s * 0.07, 0.04, 0.1], [s * 0.46, 0.06, 0.2], [s * 0.06, 0, -0.22], m); t([s * 0.46, 0.06, 0.2], [s * 0.4, 0.02, -0.14], [s * 0.06, 0, -0.22], m); t([s * 0.46, 0.06, 0.2], [s, 0.02, -0.16], [s * 0.4, 0.02, -0.14], m); } t([0, 0.18, 0.38], [0, 0.29, 0.07], [0, 0.13, 0.28], r);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g;
}
export class Flock {
    /** detail: 2 the whole sculpture, 1 fewer triangles, 0 a mere outline for the distance. */
    constructor(most, detail = 2, { line = 0, lift = null, veil = null, paint = null } = {}) {
        const G = this.geometry = detail ? model(detail > 1 ? PTERO : PTERO_FAR) : outline(); if (paint) recoloured(G, paint); this.phase = new THREE.InstancedBufferAttribute(new Float32Array(most), 1); G.setAttribute('phase', this.phase); this.material = flapping(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); if (lift) lifted(this.material, lift); if (veil) { const own = this.material.onBeforeCompile; this.material.customProgramCacheKey = () => 'flap-veil'; this.material.onBeforeCompile = (s, r) => { own.call(this.material, s, r); veil(s); }; } this.depth = flapping(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }));
        this.mesh = new THREE.InstancedMesh(G, this.material, most); this.mesh.customDepthMaterial = this.depth; this.mesh.castShadow = true; this.mesh.frustumCulled = false; this.mesh.count = 0; this.most = most; if (line) { this.ink = flapping(outlined(line)); const o = this.inked = new THREE.InstancedMesh(G, this.ink, most); o.instanceMatrix = this.mesh.instanceMatrix; o.frustumCulled = false; this.mesh.add(o); } this.at = new THREE.Object3D();
    }
    static tick(t) { FLAP.beat.value = t * 13; }
    begin() { this.mesh.count = 0; }
    /** A bird at x, y, z that flies towards `turn` (rad, 0 = +z). */
    put(x, y, z, size, turn, phase, bank = 0) { const i = this.mesh.count; if (i >= this.most) return; const o = this.at; o.position.set(x, y, z); o.rotation.set(0, turn, bank, 'YXZ'); o.scale.setScalar(size); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix); this.phase.array[i] = phase; this.mesh.count = i + 1; }
    end() { if (this.inked) this.inked.count = this.mesh.count; this.mesh.instanceMatrix.needsUpdate = true; this.phase.needsUpdate = true; }
    dispose() { this.geometry.dispose(); this.material.dispose(); this.ink?.dispose(); this.depth.dispose(); this.mesh.dispose(); }
}
