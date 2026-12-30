/** Cliff Bumpers: everything that flies in circles around the arena: gulls, macaws, dragons, and the sleigh with its reindeer. */
import { ORDER, THREE, World, seeded } from './kit.js';
import { model } from '../../../models/load.js';
import GULL from '../../../models/gull.js';
import MACAW from '../../../models/macaw.js';
import BAT from '../../../models/bat.js';
import DRAGON from '../../../models/dragon.js';
import DRAGON_ from '../../../models/dragon-far.js';
import FIREBIRD from '../../../models/firebird.js';
import FIREBIRD_ from '../../../models/firebird-far.js';
import SLEIGH from '../../../models/sleigh.js';
import DEER from '../../../models/reindeer.js';

/** Moves the points p of a body that looks to -z along the circle path = (angle, height, distance, size); positive speeds fly to the right. */
const FLIGHT = 'uniform float time; attribute vec4 path; attribute vec2 pace; mat3 course(out vec3 at){ float way = sign(pace.x), a = path.x + time * pace.x / path.z; at = vec3(sin(a) * path.z, path.y + path.z * 0.03 * sin(time * 0.31 + path.x * 5.0), cos(a) * path.z); vec3 f = way * vec3(cos(a), 0.0, -sin(a)), r = way * vec3(sin(a), 0.0, cos(a)); float bank = -0.28 * way, s = sin(bank), c = cos(bank); return mat3(r * c + vec3(0.0, s, 0.0), vec3(0.0, c, 0.0) - r * s, -f); }';
/** The body looks to -z. list: [angle, height, distance, size, speed in m/s, colour]. `beat`: beats of the wings in rad/s; `lift`: how high they go; `root`: where the wing starts; `glide`: share of the time without a beat. */
World.prototype.flock = function (geometry, list, { beat = 9, lift = 0.7, root = 0.1, glide = 0.4, glow = 0.34, order = ORDER.slopes } = {}) {
    const A = new Float32Array(list.length * 4), P = new Float32Array(list.length * 2), r = seeded(list.length), M = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); list.forEach(([a, y, d, s, v], i) => { A.set([a, y, d, s], i * 4); P.set([v, r() * 6.28], i * 2); });
    geometry.setAttribute('path', new THREE.InstancedBufferAttribute(A, 4)); geometry.setAttribute('pace', new THREE.InstancedBufferAttribute(P, 2)); M.onBeforeCompile = s => { s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + FLIGHT).replace('#include <beginnormal_vertex>', `vec3 home; mat3 turn = course(home); float on = smoothstep(${(glide * 2 - 1).toFixed(2)}, ${(glide * 2 - 0.6).toFixed(2)}, sin(time * 0.6 + pace.y)), out_ = max(0.0, abs(position.x) - ${root.toFixed(2)}), swing = ${lift.toFixed(2)} * (on * sin(time * ${beat.toFixed(1)} + pace.y) + 0.22), late = ${lift.toFixed(2)} * (on * sin(time * ${beat.toFixed(1)} + pace.y - 0.9) + 0.1); vec3 objectNormal = turn * normalize(normal - vec3(sign(position.x) * swing * step(0.001, out_), 0.0, 0.0));`).replace('#include <begin_vertex>', 'vec3 body = position; body.y += out_ * mix(swing, late, 0.5) - on * 0.12 * swing; body.x *= 1.0 - 0.12 * abs(swing) * step(0.001, out_); vec3 transformed = home + turn * (body * path.w);'); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += ${glow.toFixed(2)} * diffuseColor.rgb;`); };
    return this.many(geometry, M, list.map(p => [0, 0, 0, 1, 1, 1, 0, p[5] ?? 1]), order);
};
/** Birds in four groups between `far` and far + 110 m; the first two groups fly high + 14 m apart. */
World.prototype.birds = function (count, far, high, colour, { size = 1.7, kind = 'gull' } = {}) {
    const r = seeded(41), L = []; for (let i = 0; i < count; i++) { const g = i % 4; L.push([g * 1.7 + (r() - 0.5) * 0.5, high + g * 9 + (r() - 0.5) * 9, far + g * 34 + (r() - 0.5) * 24, size * (0.85 + 0.3 * r()), (g % 2 ? -1 : 1) * (8 + 2 * r()), colour]); } return this.flock(model(kind === 'gull' ? GULL : MACAW), L, { beat: kind === 'gull' ? 7 : 11, glide: kind === 'gull' ? 0.55 : 0.2 });
};
/** Swarms of bats between `near` and near + 60 m, `low` m high and more. */
World.prototype.bats = function (count, near, low, { size = 1.5, swarms = 5 } = {}) {
    const r = seeded(77), L = []; for (let i = 0; i < count; i++) { const g = i % swarms; L.push([g * 6.283 / swarms * 2 + (r() + r() - 1) * 0.5, low + (g * 5.3) % 17 + (r() + r() - 1) * 5, near + (g * 23) % 61 + (r() + r() - 1) * 8, size * (0.7 + 0.6 * r()), (g % 2 ? -1 : 1) * (9 + 4 * r()), 0.8 + 0.5 * r()]); } return this.flock(model(BAT), L, { beat: 15, lift: 0.85, root: 0.08, glide: 0.12, glow: 0.4 });
};
/** list as for `flock`; they look along their way and are 15 m long at size 1. */
World.prototype.dragons = function (list) { return this.flock(model(this.fine.plain ? DRAGON_ : DRAGON).rotateY(Math.PI), list, { beat: 2.3, lift: 0.5, root: 0.8, glide: 0.45, glow: 0.16 }); };
/** Birds of fire, 9 m wide at size 1; list as for `flock`. */
World.prototype.firebirds = function (list) { return this.flock(model(this.fine.plain ? FIREBIRD_ : FIREBIRD), list, { beat: 3.4, lift: 0.42, root: 0.35, glide: 0.35, glow: 0.85 }); };
/** The sleigh on a circle of radius d at height y, drawn by eight reindeer, with a tail of golden stars. */
World.prototype.sleighs = function (d, y, speed = 13, size = 1.7) {
    const G = new THREE.Group(), body = new THREE.Mesh(this.k(model(SLEIGH)), this.k(new THREE.MeshLambertMaterial({ vertexColors: true }))), M = new THREE.MeshLambertMaterial({ vertexColors: true }), L = [], reins = []; body.renderOrder = ORDER.slopes; G.add(body);
    for (let i = 0; i < 4; i++) for (const k of [-1, 1]) { const z = -5 - i * 2.9; L.push([k * 0.85, -0.35, z, 1, 1, 1, 0]); reins.push(k * 0.34, 1.5, -1, k * 0.85, 1, z + 0.4, k * 0.57, 1, z - 0.3, k * 0.57, 1, z + 0.3); }
    M.onBeforeCompile = s => { s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat step_ = time * 7.0 + instanceMatrix[3][2] * 0.8 + instanceMatrix[3][0], low = max(0.0, 1.05 - transformed.y); transformed.z += low * sign(-transformed.z) * 0.75 * sin(step_ + (transformed.z < 0.0 ? 0.0 : 0.9)); transformed.y += 0.11 * sin(step_ + 1.2) + 0.1 * transformed.z * cos(step_) + low * 0.2 * (0.5 + 0.5 * sin(step_));'); };
    const deer = this.many(model(DEER), M, L, ORDER.slopes); this.scene.remove(deer); G.add(deer); G.add(new THREE.LineSegments(this.k(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(reins, 3))), this.k(new THREE.LineBasicMaterial({ color: '#f0bc3c' })))); G.scale.setScalar(size); this.scene.add(G);
    const n = 260, r = seeded(12), P = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) P[i] = r(); const S = new THREE.BufferGeometry(); S.setAttribute('position', new THREE.BufferAttribute(P, 3)); const at = { value: 0 };
    const tail = new THREE.Points(this.k(S), this.k(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: this.time, at }, vertexShader: `uniform float time, at; varying float glow; float high(float a){ return ${y.toFixed(1)} + 2.5 * sin(a * 3.0); } void main(){ float u = position.x * position.x, a = at - ${(3 * size / d).toFixed(4)} - u * 0.75, w = 0.5 + 2.4 * u; vec3 p = vec3(sin(a) * (${d.toFixed(1)} + w * (position.y - 0.5) * 2.4), high(a) + 0.6 + w * (position.z - 0.5) * 2.4 - 3.0 * u, -cos(a) * (${d.toFixed(1)} + w * (position.y - 0.5) * 2.4)); glow = (1.0 - u) * (0.35 + 0.65 * abs(sin(time * (3.0 + 5.0 * position.y) + position.z * 40.0))); vec4 q = modelViewMatrix * vec4(p, 1.0); gl_PointSize = clamp(420.0 / -q.z * (0.5 + position.z), 2.0, 12.0); gl_Position = projectionMatrix * q; }`, fragmentShader: 'varying float glow; void main(){ vec2 q = abs(gl_PointCoord - 0.5); float s = max(0.0, 1.0 - 9.0 * q.x * q.y * 8.0 - 2.0 * length(q)); gl_FragColor = vec4(vec3(1.0, 0.78, 0.36) * glow * s, 1.0); }' }))); tail.frustumCulled = false; tail.renderOrder = 7; this.scene.add(tail);
    return { move: t => { const a = at.value = t * speed / d + 2.4; G.position.set(d * Math.sin(a), y + 2.5 * Math.sin(3 * a), -d * Math.cos(a)); G.rotation.set(0.08 * Math.cos(3 * a), -a - Math.PI / 2, -0.16, 'YXZ'); } };
};
