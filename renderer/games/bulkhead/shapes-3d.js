/** Bulkhead with bodies of several cubes: in the plane like falling blocks, or in space with all turns. Same corridor as the single cube. */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { RoundedBoxGeometry } from '../../../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import Tunnel3D, { BEAM, LOOK } from './tunnel-3d.js';
import { SHAPE_DEFAULTS, SOLID_DEFAULTS, ShapeFlight, validateShapes } from './shape-rules.js';
import { TURNS, pairing } from './shapes.js';

const MORPH = Object.freeze({ time: 0.55, spread: 0.55, stagger: 0.35 }); // s; how far the cubes swing out; how unequally they start
const RIM = 0.07, TEXELS = 8; // width of the bright edge of a hole; points of the light masks per cell
const SIDE = 0.45; // strength of the light to the sides, so the holes behind it stay clear
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
const place = ([x, z, d]) => new THREE.Vector3(x, z, -d), smooth = t => t * t * (3 - 2 * t), within = t => Math.max(0, Math.min(1, t));

/** The shaft of BEAM, but with the silhouette of the body (mask.r) and its own start for every cell (mask.g). */
const swap = (text, pairs) => pairs.reduce((t, [a, b]) => { if (!t.includes(a)) throw new Error('Beam shader has changed: ' + a); return t.replace(a, b); }, text);
const SHAFT = swap(BEAM.fragment, [
    ['uniform float strength', 'uniform sampler2D mask; uniform vec3 across, upward; uniform float span; uniform float strength'],
    ['vec3 side = abs(q - axis * along); float r = max(side.x, max(side.y, side.z)), inside', 'vec4 m = texture2D(mask, vec2(dot(q, across), dot(q, upward)) / span + .5); along -= (m.g * 255. - 128.) / 8.; float inside'],
    ['smoothstep(.5, .3, r) *', 'm.r * smoothstep(-.06, 0., along) *'],
    ['smoothstep(wall.z + .45, wall.z + .55, along)', 'smoothstep(wall.z - .05, wall.z + .05, along)'],
]);
const SPOT = {
    vertex: 'varying vec2 spot; void main() { spot = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragment: 'varying vec2 spot; uniform sampler2D mask; uniform vec3 colour; uniform float strength; void main() { gl_FragColor = vec4(colour * texture2D(mask, spot).r * strength, 1.); }',
};

/** Boxes of one thickness, merged into one geometry: group 0 the sides, group 1 the painted faces. */
function plates(boxes, T, W, H) {
    const at = [], uv = [], normal = [], index = [[], []], quad = (points, n, g) => { const k = at.length / 3; for (const p of points) { at.push(...p); normal.push(...n); uv.push(p[0] / W + 0.5, p[1] / H + 0.5); } index[g].push(k, k + 1, k + 2, k, k + 2, k + 3); }, z = T / 2;
    for (const [a, b, c, d] of boxes) {
        quad([[a, c, z], [b, c, z], [b, d, z], [a, d, z]], [0, 0, 1], 1); quad([[b, c, -z], [a, c, -z], [a, d, -z], [b, d, -z]], [0, 0, -1], 1);
        quad([[b, c, z], [b, c, -z], [b, d, -z], [b, d, z]], [1, 0, 0], 0); quad([[a, c, -z], [a, c, z], [a, d, z], [a, d, -z]], [-1, 0, 0], 0); quad([[a, d, z], [b, d, z], [b, d, -z], [a, d, -z]], [0, 1, 0], 0); quad([[a, c, -z], [b, c, -z], [b, c, z], [a, c, z]], [0, -1, 0], 0);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex([...index[0], ...index[1]]); g.addGroup(0, index[0].length, 0); g.addGroup(index[0].length, index[1].length, 1); return g;
}

export class ShapeTunnel extends Tunnel3D {
    static title = 'Polyomino Tunnel';
    static defaults = SHAPE_DEFAULTS;
    static solid = false;
    static haze = 0.0085;
    static body = 'the shape';

    _flight() { return new ShapeFlight({ ...this.settings, solid: this.constructor.solid }); }
    preparePauseSettings(settings) { super.preparePauseSettings(settings); validateShapes(settings, { solid: this.constructor.solid }); return settings; }
    turnNote() { const pair = (a, b) => `${this._name(a)} ${this._name(b)}`; return [`${pair('grid_roll_left', 'grid_roll_right')} turn the shape${this.constructor.solid ? ` like a clock; ${pair('grid_yaw_left', 'grid_yaw_right')} left and right; ${pair('grid_tip_away', 'grid_tip_back')} forward and back` : ''}.`, ...(this.flight.traps ? ['Some holes do not fit in any position.'] : [])]; }

    /** A little from above, so a wide body in the middle does not hide the holes ahead. */
    _aside() { return [0, this.H * 0.16, 1.04]; }

    /* The body */
    _body(keep, material) {
        const box = keep(new RoundedBoxGeometry(0.985, 0.985, 0.985, 3, 0.05)); this.cube = new THREE.Group(); this.cube.material = material; this.cubes = Array.from({ length: this.flight.cubes }, () => new THREE.Mesh(box, material)); this.cube.add(...this.cubes); this.scene.add(this.cube); this._settle();
    }
    /** Every cube at rest in its cell. */
    _settle() { this.from = null; this.to = this.flight.cells.map(place); this.cube.quaternion.identity(); this.cubes.forEach((m, i) => { m.position.copy(this.to[i]); m.quaternion.identity(); }); this.flight.changes.length = 0; }
    onReset() { super.onReset(); this._settle(); this._masks(); }
    _origin() { const at = this.cubes[Math.floor(Math.random() * this.cubes.length)].position.clone(); return at.applyQuaternion(this.cube.quaternion).add(this.cube.position); }

    _follow(dt) {
        const f = this.flight, changes = f.changes.splice(0), q = this.cube.quaternion, still = this.still ||= new THREE.Quaternion(); if (changes.length) this._masks();
        for (const c of changes) {
            if (c.turn) { // The cells are already turned; the picture starts where it was and turns after them.
                const [axis, sign] = TURNS[c.turn].turn, turn = new THREE.Quaternion().setFromAxisAngle(AXES[axis], sign * Math.PI / 2); q.multiply(turn.clone().invert()); for (const list of [this.to, this.from, this.axes]) list?.forEach(p => p.applyQuaternion(turn));
            } else { const now = this.cubes.map(m => m.position.clone()); this.axes = now.map((_, i) => AXES['xyz'[i % 3]].clone()); this.from = pairing(c.from, c.to).map(i => now[i]); this.to = c.to.map(place); this.swing = 0; this.audio.playTone(300, 0.12, 'sine', 0.14 * this.volume); }
        }
        const room = f.inside ? 0 : Math.max(0, (f.nextWall.y - f.y - f.front) * 0.9); q.slerp(still, 1 - Math.exp(-dt * 24)); const left = 2 * Math.acos(Math.min(1, Math.abs(q.w))); if (left > room) q.slerp(still, 1 - room / left); this.tilted = Math.min(left, room);
        if (this.from) { this.swing += dt / MORPH.time; if (this.swing >= 1 || room === 0) this.from = null; }
        this.cubes.forEach((m, i) => {
            if (!this.from) { m.position.copy(this.to[i]); m.quaternion.identity(); return; }
            const late = MORPH.stagger * i / this.cubes.length, t = smooth(within((this.swing - late) / (1 - MORPH.stagger))), out = Math.sin(Math.PI * t); m.position.lerpVectors(this.from[i], this.to[i], t).multiplyScalar(1 + MORPH.spread * out); m.quaternion.setFromAxisAngle(this.axes[i], t * Math.PI / 2); m.userData.out = out;
        });
        if (this.from) this._apart(); this._inside();
    }
    /** Cubes on the way to their new places make room for each other, along the axis on which they are already farthest apart. */
    _apart() {
        const list = this.cubes;
        for (let round = 0; round < 24; round++) for (let i = 0; i < list.length; i++) for (let k = i + 1; k < list.length; k++) {
            const a = list[i], b = list[k], want = 1 + 0.5 * (a.userData.out + b.userData.out) * 0.73, gap = ['x', 'y', 'z'].map(n => b.position[n] - a.position[n]), far = gap.map(Math.abs), n = far.indexOf(Math.max(...far)); if (far[n] >= want - 1e-4) continue;
            const push = (want - far[n]) / 2 * (gap[n] < 0 ? -1 : 1), name = 'xyz'[n]; a.position[name] -= push; b.position[name] += push;
        }
    }
    /** While it turns or rearranges itself, the body keeps clear of the walls of the corridor. */
    _inside() {
        const body = this.cube, q = this.turnNow ||= new THREE.Quaternion(), p = this.spotNow ||= new THREE.Vector3(), m = this.gridNow ||= new THREE.Matrix4(); if (!this.from && !this.tilted) return;
        const push = [0, 0], room = [this.W / 2, this.H / 2], free = []; for (const c of this.cubes) {
            p.copy(c.position).applyQuaternion(body.quaternion).add(body.position); const e = m.makeRotationFromQuaternion(q.multiplyQuaternions(body.quaternion, c.quaternion)).elements;
            [p.x, p.y].forEach((v, k) => { const half = (Math.abs(e[k]) + Math.abs(e[k + 4]) + Math.abs(e[k + 8])) / 2; free[k] = [Math.min(free[k]?.[0] ?? 99, v - half), Math.max(free[k]?.[1] ?? -99, v + half)]; });
        }
        free.forEach(([a, b], k) => { push[k] = Math.max(0, -room[k] - a) - Math.max(0, b - room[k]); }); body.position.x += push[0]; body.position.y += push[1];
    }

    /* Light */
    _shafts(keep, square) {
        const v = (...a) => ({ value: new THREE.Vector3(...a) }), cell = keep(new THREE.BoxGeometry(1, 1, 1)), span = 2 * this.flight.cubes + 1, n = span * TEXELS;
        this.beams = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]].map(axis => {
            const k = axis.findIndex(Boolean), across = k ? [1, 0, 0] : [0, 0, 1], upward = k === 1 ? [0, 0, 1] : [0, 1, 0], mask = keep(new THREE.DataTexture(new Uint8Array(n * n * 4), n, n)); mask.magFilter = mask.minFilter = THREE.LinearFilter;
            const uniforms = { lo: v(), hi: v(), from: v(), axis: v(...axis), across: v(...across), upward: v(...upward), span: { value: span }, mask: { value: mask }, strength: { value: LOOK.beam }, reach: { value: LOOK.reach }, time: { value: 0 }, drift: { value: 0 }, haze: { value: this.constructor.haze }, wall: v(), ...this.seen };
            const mesh = new THREE.Mesh(cell, keep(new THREE.ShaderMaterial({ uniforms, vertexShader: BEAM.vertex, fragmentShader: SHAFT, transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor }))); mesh.frustumCulled = false; mesh.renderOrder = 4;
            const spot = new THREE.Mesh(square, keep(new THREE.ShaderMaterial({ uniforms: { mask: { value: mask }, colour: { value: new THREE.Color(LOOK.light) }, strength: { value: 1 } }, vertexShader: SPOT.vertex, fragmentShader: SPOT.fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }))); spot.scale.set(span, span, 1); spot.renderOrder = 3;
            spot.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(...across), new THREE.Vector3(...upward), new THREE.Vector3().crossVectors(new THREE.Vector3(...across), new THREE.Vector3(...upward)))); this.scene.add(mesh, spot); return { axis, k, sign: axis[k], u: k ? 0 : 2, v: k === 1 ? 2 : 1, mesh, uniforms, spot, mask, n };
        }); this._masks();
    }
    /** The silhouettes of the body in all six directions, soft at the outer edges only. */
    _masks() {
        const cells = this.flight.cells.map(([x, z, d]) => [x, z, -d]), N = this.flight.cubes; this.box = [0, 1, 2].map(k => [Math.min(...cells.map(c => c[k])) - 0.5, Math.max(...cells.map(c => c[k])) + 0.5]);
        for (const b of this.beams) {
            const data = b.mask.image.data, starts = new Map(), key = (u, v) => u + v * 1000; data.fill(0); for (const c of cells) { const q = key(c[b.u], c[b.v]), s = b.sign * c[b.k] + 0.5; starts.set(q, Math.max(starts.get(q) ?? -99, s)); }
            for (const c of cells) { const u = c[b.u], v = c[b.v], start = 128 + 8 * starts.get(key(u, v)); for (let i = 0; i < TEXELS; i++) for (let j = 0; j < TEXELS; j++) {
                const p = (i + 0.5) / TEXELS, q = (j + 0.5) / TEXELS; let edge = 1; for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) if (!starts.has(key(u + dx, v + dy))) edge = Math.min(edge, Math.hypot(dx < 0 ? p : dx ? 1 - p : 0, dy < 0 ? q : dy ? 1 - q : 0));
                const at = 4 * ((u + N) * TEXELS + i + b.n * ((v + N) * TEXELS + j)); data[at] = 255 * smooth(within(edge / 0.2)); data[at + 1] = start; data[at + 3] = 255;
            } } b.mask.needsUpdate = true;
        }
    }
    _beams(x, y, dt) {
        this._follow(dt); const f = this.flight, alive = this.phase !== 'dead', box = this.box, at = [x, y, 0]; this.fade = within((this.fade ?? 1) + (alive ? 1 : -dt * 5)); let end = -LOOK.ahead * 0.8, stop = false;
        for (let i = f.next; ; i++) { const w = f.wall(i), z = -(w.y - f.y); if (z < end) break; if (!f.fits(w)) { end = Math.min(-f.front - 0.01, z); stop = true; break; } }
        const wall = [f.next - 1, f.next - 2].map(i => i >= f.first ? f.wall(i) : null).find(w => w && f.y - f.back - 0.1 < w.y + f.thickness), p = wall && this.pool[wall.index % LOOK.walls], gap = p?.wall === wall ? this.W * (p?.open ?? 0) : 0;
        const fade = this.fade * (this.from ? smooth(within((this.swing - 0.7) / 0.3)) : 1) * within(1 - this.tilted * 1.1), edge = [[-this.W / 2, this.W / 2], [-this.H / 2, this.H / 2], [end, LOOK.behind]];
        for (const b of this.beams) {
            const u = b.uniforms, lo = u.lo.value, hi = u.hi.value, { k, sign } = b, back = k === 2 && sign > 0; b.mesh.visible = b.spot.visible = this.showAim && fade > 0; if (!b.mesh.visible) continue;
            lo.set(...at.map((v, i) => v + box[i][0])); hi.set(...at.map((v, i) => v + box[i][1])); if (sign < 0) lo.setComponent(k, edge[k][0]); else hi.setComponent(k, edge[k][1]);
            b.mesh.position.addVectors(lo, hi).multiplyScalar(0.5); b.mesh.scale.subVectors(hi, lo); u.from.value.set(...at); u.time.value = this.clock; u.drift.value = f.y % 1000; u.strength.value = LOOK.beam * fade * (back ? 0.12 : k < 2 ? SIDE : 1); u.reach.value = back ? 5 : LOOK.reach;
            if (wall && k < 2) u.wall.value.set(f.y - wall.y, f.y - wall.y - f.thickness, gap); else u.wall.value.set(-1e4, -1e4, 0);
            b.spot.visible = k < 2 || sign < 0 && stop; b.spot.position.set(...at); b.spot.position.setComponent(k, k < 2 ? edge[k][sign < 0 ? 0 : 1] - sign * 0.03 : end + 0.06); b.spot.material.uniforms.strength.value = fade * (k < 2 ? 0.6 : 0.95);
        }
        this.nose.position.z = -f.front - 2; this.flame.position.z = f.back + 0.02; this.flame.material.opacity = this.rush * 0.8;
    }

    /* Walls */
    _walls(keep, square, rim, halo) {
        this.pool = Array.from({ length: LOOK.walls }, () => {
            const group = new THREE.Group(), slabs = Array.from({ length: 5 }, () => new THREE.Mesh(new THREE.BufferGeometry(), [this.lining, this.front])), edge = new THREE.Mesh(new THREE.BufferGeometry(), this.rimMaterial), glow = new THREE.Group();
            for (let i = 0; i <= this.flight.traps; i++) glow.add(new THREE.Mesh(square, halo)); group.add(...slabs, edge, glow); this.scene.add(group); return { group, slabs, edge, glow, wall: null };
        });
    }
    /** Each cell of the wall slides out on a way that the body in the hole does not block. Traps look exactly like the right hole. */
    _place(p, wall) {
        if (p.wall === wall) return; p.wall = wall; p.passedAt = null; const W = this.W, H = this.H, T = this.flight.thickness, hole = new Set(wall.hole.map(c => c.join())), xs = wall.hole.map(c => c[0]), x0 = Math.min(...xs), x1 = Math.max(...xs), groups = [[], [], [], [], []];
        const blocked = (x, z, dx, dz) => { for (let a = x + dx, b = z + dz; a >= 0 && a < W && b >= 0 && b < H; a += dx, b += dz) if (hole.has(`${a},${b}`)) return true; return false; };
        const way = (x, z) => x < x0 ? 0 : x > x1 ? 1 : !blocked(x, z, 0, 1) ? 2 : !blocked(x, z, 0, -1) ? 3 : !blocked(x, z, -1, 0) ? 0 : !blocked(x, z, 1, 0) ? 1 : 4;
        for (let z = 0; z < H; z++) for (let x = 0, open = null; x < W; x++) { if (wall.open.has(x + W * z)) { open = null; continue; } const g = way(x, z); if (open && open.g === g) open.box[1]++; else { open = { g, box: [x - W / 2, x + 1 - W / 2, z - H / 2, z + 1 - H / 2] }; groups[g].push(open.box); } }
        groups.forEach((boxes, g) => { const m = p.slabs[g]; m.geometry.dispose(); m.visible = boxes.length > 0; m.geometry = plates(boxes, g > 1 ? T * 0.985 : T, W, H); const far = k => Math.max(0, ...boxes.map(b => [b[1] + W / 2, W / 2 - b[0], H / 2 - b[2], b[3] + H / 2][k])); m.userData = { dx: [-1, 1, 0, 0, 0][g], dy: [0, 0, 1, -1, 0][g], way: g < 4 ? far(g) : 0 }; });
        const bars = [], isOpen = (x, z) => x >= 0 && x < W && z >= 0 && z < H && wall.open.has(x + W * z), r = RIM;
        for (const c of wall.open) { const x = c % W, z = Math.floor(c / W), a = x - W / 2, b = z - H / 2; if (!isOpen(x - 1, z)) bars.push([a - r, a, b - r, b + 1 + r]); if (!isOpen(x + 1, z)) bars.push([a + 1, a + 1 + r, b - r, b + 1 + r]); if (!isOpen(x, z - 1)) bars.push([a, a + 1, b - r, b]); if (!isOpen(x, z + 1)) bars.push([a, a + 1, b + 1, b + 1 + r]); }
        p.edge.geometry.dispose(); p.edge.geometry = plates(bars, 0.01, W, H); p.edge.geometry.clearGroups(); p.edge.position.z = T / 2 + 0.012;
        [wall.hole, ...wall.traps].forEach((cells, i) => { const m = p.glow.children[i], mean = k => cells.reduce((s, c) => s + c[k], 0) / cells.length + 0.5; m.position.set(mean(0) - W / 2, mean(1) - H / 2, T / 2 + 0.03); m.scale.setScalar(2.4 + Math.sqrt(cells.length) * 1.6); }); p.glow.children.forEach((m, i) => { m.visible = i <= wall.traps.length; });
    }
    _isHole(wall, x, y) { return wall.open.has(Math.floor(x + this.W / 2) + this.W * Math.floor(y + this.H / 2)); }
    dispose() { this.pool?.forEach(p => p.edge.geometry.dispose()); super.dispose(); }

    static getSettingsSchema() {
        const d = this.defaults, list = super.getSettingsSchema(); list.splice(2, 0,
            { key: 'cubes', label: 'Cubes in the Shape', type: 'number', min: 1, max: 12, step: 1, domainStep: 1, default: d.cubes },
            { key: 'changeShape', label: 'New Shape after Each Wall', type: 'toggle', default: d.changeShape },
            { key: 'traps', label: 'Trap Holes per Wall', type: 'number', min: 0, max: 8, step: 1, domainStep: 1, default: d.traps }); return list;
    }
    static getControlsSchema() {
        const turn = (action, label, code, key, pad) => ({ action, label, defaultBindings: [key ? { type: 'keyboard', code, match: 'key', key } : { type: 'keyboard', code }, { type: 'gamepad', code: pad }] });
        return [...super.getControlsSchema(), turn('grid_roll_left', 'Turn Anti-Clockwise (y axis)', 'KeyT', 't', 3), turn('grid_roll_right', 'Turn Clockwise (y axis)', 'KeyY', 'z', 1), ...(this.solid ? [
            turn('grid_yaw_left', 'Turn Left (z axis)', 'KeyG', null, 6), turn('grid_yaw_right', 'Turn Right (z axis)', 'KeyH', null, 7), turn('grid_tip_away', 'Tip Forward (x axis)', 'KeyU', null, 10), turn('grid_tip_back', 'Tip Back (x axis)', 'KeyJ', null, 11)] : [])];
    }
}

/** All three axes. The camera stands higher, so the depth of the body can be seen. */
export class SolidTunnel extends ShapeTunnel {
    static title = 'Polycube Tunnel';
    static defaults = SOLID_DEFAULTS;
    static solid = true;
    static haze = 0.0065;
    _aside() { return [this.W * 0.16, this.H * 0.26, 1.12]; }
}
