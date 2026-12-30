/** What both versions of Colloid Climb share: the picture of the solution, the free view, records and settings. */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { mergeVertices } from '../../../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';
import { BaseGame } from '../../core/BaseGame.js';
import { Overlay2D } from '../../core/overlay2d.js';
import { seeded, sheet } from '../../core/scenery2d.js';
import { requireFiniteNumber, requirePositiveNumber } from '../../core/SettingsValidation.js';
import { ColloidWorld, SHAPES, lump, validateColloid } from './world.js';

const LOOK = Object.freeze({ near: 0.22, dust: 420, pipes: 3, restartDelay: 0.6, fine: 13, coarse: 4, close: 0.075, noise: 32 });

// The same colours for the backdrop and the haze: deep blue below, warm light of the microscope above.
const WATER = `vec3 water(float up, float height) { float h = clamp(height / 400., 0., 1.); vec3 low = mix(vec3(.010,.028,.062), vec3(.02,.035,.09), h), mid = mix(vec3(.022,.115,.17), vec3(.05,.12,.23), h), high = mix(vec3(.11,.40,.46), vec3(.42,.46,.52), h); return up < 0. ? mix(mid, low, pow(min(1., -up * 1.4), .7)) : mix(mid, high, pow(up, 1.25)); }`;
const VERTEX = `attribute vec4 ball; attribute vec4 turn; attribute vec3 look; varying vec3 own; varying vec3 at; varying vec3 bend; varying vec3 look_; varying float size; flat varying vec4 turn_;
vec3 rotate(vec3 v) { return v + 2. * cross(turn.xyz, cross(turn.xyz, v) + turn.w * v); }
void main() { own = position; look_ = look; turn_ = turn; size = ball.w; bend = rotate(normal); at = ball.xyz + rotate(position) * ball.w; gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.); }`;
const FRAGMENT = `precision highp sampler3D; varying vec3 own; varying vec3 at; varying vec3 bend; varying vec3 look_; varying float size; flat varying vec4 turn_; uniform sampler3D noise; uniform float height, near, far, time; uniform vec4 foot, other; ${WATER}
// r = noise, gba = its slope; the coarse and the fine grain together.
vec4 grain(vec3 p) { vec4 t = texture(noise, p); return vec4(t.r, (t.gba - .5) * 2.); }
void main() {
    vec3 away = at - cameraPosition; float dist = length(away); vec3 ray = away / dist, n = normalize(bend);
    // A particle right in front of the eye dissolves into dots instead of hiding everything.
    if (look_.z < .5) { float dots = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584)))); if (dots > smoothstep(.2, 1.7, dist)) discard; }
    // Grain of the material: a noise in the particle's own frame, so it turns with it; its slope bends the light.
    float k = 1.5 + size * .3, soft = clamp(16. * size / dist, 0., 1.), fine = clamp(9. * size / dist - .3, 0., 1.); vec3 q = own * k + look_.y * 7.;
    vec4 a = grain(q * .055), b = grain(q * .15 + .3), c0 = grain(q * .42 + .7); float r = a.r * .5 + b.r * .32 + mix(.5, c0.r, fine) * .18; vec3 slope = a.gba * .5 * .055 + b.gba * .32 * .15 + c0.gba * .18 * .42 * fine; slope = slope + 2. * cross(turn_.xyz, cross(turn_.xyz, slope) + turn_.w * slope); slope -= n * dot(slope, n); n = normalize(n - slope * k * float(textureSize(noise, 0).x) * .17 * soft);
    float sky = .5 + .5 * n.y, rim = pow(1. - max(0., dot(n, -ray)), 3.), pit = smoothstep(.34, .54, r); vec3 white = mix(vec3(.74, .765, .78), vec3(.98, .975, .96), pit) * (.94 + .06 * look_.y);
    vec3 light = mix(vec3(.25, .35, .43), vec3(.88, .96, .98), sky * sky * .85 + sky * .15) + vec3(.42, .38, .31) * max(0., dot(n, normalize(vec3(.35, .8, .3))));
    vec3 c = white * light * .92 + vec3(.45, .66, .72) * rim * (.12 + .4 * sky) + vec3(.5) * pow(max(0., dot(reflect(ray, n), normalize(vec3(.35, .8, .3)))), 22.) * .22;
    // Contact shadow of the microbe and the shadow of the particle that comes closest to it.
    if (foot.w > 0.) { c *= 1. - .62 * smoothstep(foot.w, foot.w * .25, distance(at, foot.xyz)); if (other.w > 0. && look_.z > .5) { float gap = distance(at, other.xyz) - other.w; c *= mix(.22, 1., smoothstep(0., other.w * .8, gap)); } }
    c += vec3(1., .98, .9) * look_.x * (rim * .8 + .13); float haze = smoothstep(near, far, dist); haze = 1. - (1. - haze) * exp(-dist / far * .5);
    gl_FragColor = vec4(mix(c, water(ray.y, height), haze), 1.);
    #include <colorspace_fragment>
}`;
const ground = m => new THREE.MeshStandardMaterial({ roughness: 0.6, ...m });

/** A plump water bear: four body rings, eight stubby legs with claws, two eyes and a snout. */
export function waterBear(keep) {
    const g = new THREE.Group(), skin = keep(ground({ color: '#f0b48c', emissive: '#6b2f1c', emissiveIntensity: 0.38, roughness: 0.42 })), belly = keep(ground({ color: '#f8d3b0', emissive: '#6b3b20', emissiveIntensity: 0.35 })), dark = keep(ground({ color: '#20141a', roughness: 0.2 })), claw = keep(ground({ color: '#fff1d8' })), ball = keep(new THREE.SphereGeometry(1, 20, 14)), cone = keep(new THREE.ConeGeometry(0.035, 0.13, 6)), at = (m, x, y, z, a, b, c, to = g) => { const o = new THREE.Mesh(ball, m); o.position.set(x, y, z); o.scale.set(a, b, c); to.add(o); return o; };
    [[0.52, 0.36, 0.33], [0.2, 0.46, 0.43], [-0.17, 0.5, 0.46], [-0.52, 0.42, 0.38]].forEach(([z, w, h]) => at(skin, 0, 0.62, -z, w, h, 0.29)); at(belly, 0, 0.5, 0, 0.34, 0.27, 0.62);
    const head = new THREE.Group(); head.position.set(0, 0.66, -0.8); g.add(head); at(skin, 0, 0, 0, 0.3, 0.27, 0.27, head); at(belly, 0, -0.05, -0.23, 0.13, 0.11, 0.13, head); at(dark, 0, -0.05, -0.345, 0.055, 0.05, 0.03, head); for (const s of [-1, 1]) { at(dark, s * 0.18, 0.09, -0.17, 0.052, 0.06, 0.045, head); at(claw, s * 0.195, 0.115, -0.205, 0.016, 0.018, 0.012, head); }
    const legs = []; for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const leg = new THREE.Group(); leg.position.set(s * 0.33, 0.48, -0.5 + i * 0.35); at(skin, s * 0.06, -0.17, 0, 0.135, 0.24, 0.135, leg); for (const k of [-1, 0, 1]) { const c = new THREE.Mesh(cone, claw); c.position.set(s * 0.07 + k * 0.055, -0.41, -0.05); c.rotation.x = Math.PI * 0.94; leg.add(c); } g.add(leg); legs.push({ leg, s, i }); }
    g.userData = { legs, head }; return g;
}


/** Slightly lumpy ball; the walking microbe follows the same function lump(). */
function pebble(shape, detail) {
    const g = new THREE.IcosahedronGeometry(1, detail); g.deleteAttribute('uv'); g.deleteAttribute('normal'); const m = mergeVertices(g, 1e-5), p = m.attributes.position; g.dispose();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), l = 1 / Math.hypot(x, y, z), k = lump(shape, x * l, y * l, z * l) * l; p.setXYZ(i, x * k, y * k, z * k); } m.computeVertexNormals(); return m;
}
/** Smooth noise that repeats in all three directions. */
function noiseTexture(n) {
    const r = seeded(77), raw = Float32Array.from({ length: n ** 3 }, () => r()), of = (list, x, y, z) => list[((z + n) % n * n + (y + n) % n) * n + (x + n) % n], each = f => { for (let z = 0, i = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) f(x, y, z, i++); };
    const smooth = new Float32Array(n ** 3), data = new Uint8Array(4 * n ** 3), byte = v => 255 * Math.max(0, Math.min(1, v));
    each((x, y, z, i) => { let v = 0; for (const [a, b, c, w] of [[0, 0, 0, 4], [1, 0, 0, 2], [-1, 0, 0, 2], [0, 1, 0, 2], [0, -1, 0, 2], [0, 0, 1, 2], [0, 0, -1, 2]]) v += w * of(raw, x + a, y + b, z + c); smooth[i] = 0.5 + (v / 16 - 0.5) * 1.8; });
    each((x, y, z, i) => { const d = (a, b, c) => 0.5 + (of(smooth, x + a, y + b, z + c) - of(smooth, x - a, y - b, z - c)) * 0.5; data[i * 4] = byte(smooth[i]); data[i * 4 + 1] = byte(d(1, 0, 0)); data[i * 4 + 2] = byte(d(0, 1, 0)); data[i * 4 + 3] = byte(d(0, 0, 1)); });
    const t = new THREE.Data3DTexture(data, n, n, n); t.format = THREE.RGBAFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}
/** Instanced particles of one shape and one level of detail. */
class Balls {
    constructor(scene, geometry, material) { this.scene = scene; this.geometry = geometry; this.material = material; this.room(256); }
    room(n) {
        const g = new THREE.InstancedBufferGeometry(); g.index = this.geometry.index; g.setAttribute('position', this.geometry.attributes.position); g.setAttribute('normal', this.geometry.attributes.normal); const add = (name, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
        const old = this.ball && [this.ball.array, this.turn.array, this.look.array]; this.capacity = n; this.ball = add('ball', 4); this.turn = add('turn', 4); this.look = add('look', 3); if (old) [this.ball, this.turn, this.look].forEach((a, i) => a.array.set(old[i])); this.count ??= 0;
        if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); } this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
    }
    begin() { this.count = 0; }
    add(p, light, solid) { if (this.count === this.capacity) this.room(this.capacity * 2); const i = this.count++, a = this.ball.array, b = this.turn.array, c = this.look.array; a[i * 4] = p.x; a[i * 4 + 1] = p.y; a[i * 4 + 2] = p.z; a[i * 4 + 3] = p.r; b[i * 4] = p.q0; b[i * 4 + 1] = p.q1; b[i * 4 + 2] = p.q2; b[i * 4 + 3] = p.q3; c[i * 3] = light; c[i * 3 + 1] = p.seed; c[i * 3 + 2] = solid; }
    end() { this.mesh.geometry.instanceCount = this.count; this.mesh.visible = this.count > 0; for (const a of [this.ball, this.turn, this.look]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.count * a.itemSize); a.needsUpdate = true; } }
    dispose() { this.mesh.geometry.dispose(); this.geometry.dispose(); }
}

export class ColloidView extends BaseGame {
    static nonRecordSettings = ['mouseSens', 'fov', 'sfxVolume'];
    static surface = false;
    static crowd = false;
    /** What is recorded and compared. */
    static scoreKey = 'height';
    get score() { return this.world.maxHeight; }
    scoreText(v) { return `${v.toFixed(1)} µm`; }
    get _version() { return { surface: this.constructor.surface, crowd: this.constructor.crowd }; }

    init() {
        this.preparePauseSettings(this.settings); const s = this.settings; this.sens = Number(s.mouseSens ?? 0.0022); this.volume = Number(s.sfxVolume ?? 0.5); this.fov = Number(s.fov ?? 62); this.best = 0; this.stopped = false; this.wantsPointerLock = true; this.turnX = this.turnY = 0;
        this._mouse = e => { if (this.stopped || !document.pointerLockElement) return; this.turnX += e.movementX; this.turnY += e.movementY; }; window.addEventListener('mousemove', this._mouse);
        this.turn = new THREE.Quaternion(); this.eye = new THREE.Vector3(); this.sight = new THREE.Vector3(); this._build(); this.again(); this._loadBest();
    }
    again() {
        this.world = new ColloidWorld(this.settings, Math.random, this._version); this.phase = 'ready'; this.deadFor = 0; this.clock = 0; this.saved = false; this.record = false; this.target = null; this.turn.setFromEuler(new THREE.Euler(0.35, 0.7, 0, 'YXZ')); this.onReset(); this._pose(0);
    }
    onReset() {}
    preparePauseSettings(settings) { validateColloid(settings, this.constructor.surface, this.constructor.crowd); requireFiniteNumber(settings.mouseSens ?? 0.0022, 'Mouse sensitivity'); requirePositiveNumber(settings.fov ?? 62, 'Field of view', { maximum: 150 }); requireFiniteNumber(settings.sfxVolume ?? 0.5, 'SFX volume', { minimum: 0, maximum: 1 }); return settings; }
    async _loadBest() { try { const r = await this.app?.records?.getBest('colloid-climb', this.settings, this.constructor.scoreKey); this.best = Math.max(this.best, Number(r?.results?.[this.constructor.scoreKey]) || 0); } catch (error) { console.warn('Could not load the Colloid Climb record:', error); } }
    _save() { const w = this.world; if (this.saved || !w || this.phase === 'ready' || this.score < 0.5) return; this.saved = true; this.submitScore(this.results()); }

    results() { const w = this.world; return { height: Number(w.maxHeight.toFixed(1)), jumps: w.jumps, seconds: Number(w.time.toFixed(1)) }; }

    _build() {
        this.own = []; const keep = o => { this.own.push(o); return o; }, probe = new ColloidWorld(this.settings, Math.random, this._version), far = probe.visibility; this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true }); this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); this.renderer.setSize(window.innerWidth, window.innerHeight, false);
        this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(this.fov, window.innerWidth / window.innerHeight, 0.05, far * 3); this.scene.add(new THREE.HemisphereLight('#e8fff8', '#16406a', 1.6)); this.sun = new THREE.DirectionalLight('#fff0d0', 1.8); this.sun.position.set(0.35, 0.8, 0.3); this.scene.add(this.sun);
        this.shared = { height: { value: 0 }, near: { value: far * LOOK.near }, far: { value: far + probe.maxRadius * 0.5 }, time: { value: 0 }, noise: { value: keep(noiseTexture(LOOK.noise)) }, foot: { value: new THREE.Vector4() }, other: { value: new THREE.Vector4() } };
        // Backdrop with soft shafts of light and big, blurred particles far away.
        this.dome = new THREE.Mesh(keep(new THREE.SphereGeometry(far * 2.5, 40, 24)), keep(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.shared, vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec3 dir; uniform float height, time; ${WATER}
            float spot(vec3 d, vec3 c, float r) { float k = distance(d, normalize(c)); return smoothstep(r, r * .72, k) * (.55 + .45 * smoothstep(0., r, k)); }
            void main() { vec3 d = normalize(dir); vec3 c = water(d.y, height); float a = atan(d.z, d.x), s = sin(a * 7. + time * .05) * sin(a * 13. - time * .04 + 2.) + .4 * sin(a * 29. + time * .07); c += vec3(.25, .55, .55) * max(0., s) * .10 * smoothstep(-.1, .7, d.y) * smoothstep(1., .75, d.y);
            for (int i = 0; i < 14; i++) { float f = float(i), t = f * 2.399 + time * .004; vec3 p = vec3(cos(t), .9 - f * .13, sin(t)); c += vec3(.8, .95, 1.) * spot(d, p, .05 + .05 * fract(f * .618)) * .035; } gl_FragColor = vec4(c, 1.);
            #include <colorspace_fragment>
            }` }))); this.dome.renderOrder = -10; this.dome.frustumCulled = false; this.scene.add(this.dome);
        const material = keep(new THREE.ShaderMaterial({ uniforms: this.shared, vertexShader: VERTEX, fragmentShader: FRAGMENT })); this.balls = [LOOK.fine, LOOK.coarse].map(detail => Array.from({ length: SHAPES }, (_, i) => new Balls(this.scene, pebble(i, detail), material)));

        // Fine dust shows where the solution flows; each speck is as long as its way in a short time.
        const r = seeded(4), span = this.span = far * 1.2; this.dust = Array.from({ length: LOOK.dust }, () => [r() * span, r() * span, r() * span]); this.dustGeometry = keep(new THREE.BufferGeometry()); this.dustGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LOOK.dust * 6), 3).setUsage(THREE.DynamicDrawUsage)); const lines = new THREE.LineSegments(this.dustGeometry, keep(new THREE.LineBasicMaterial({ color: '#bff4ee', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))); lines.frustumCulled = false; this.scene.add(lines);

        // Pipes: steel tubes with a flared mouth and a pale light inside.
        const R = probe.pipeRadius, shape = [[R * 0.86, -40 * R], [R * 0.86, -5], [R * 0.9, -3], [R * 1.12, -1.2], [R * 1.42, 0], [R * 1.5, 0.12], [R * 1.42, 0.1], [R * 1.05, -1.4], [R * 1.0, -3.2], [R * 1.0, -40 * R]].map(p => new THREE.Vector2(...p));
        this.scene.fog = new THREE.Fog('#174a5c', far * LOOK.near, far * 1.25); const steel = keep(ground({ color: '#8fb6c4', emissive: '#12333f', roughness: 0.22, metalness: 0.35, side: THREE.DoubleSide })), lip = keep(new THREE.MeshBasicMaterial({ color: '#f2fbff' })), hole = keep(new THREE.MeshBasicMaterial({ color: '#05080c' })), glowMap = keep(new THREE.CanvasTexture(sheet(128, 128, (q, n) => { const g = q.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, 'rgba(210,240,255,.5)'); g.addColorStop(0.4, 'rgba(190,230,255,.18)'); g.addColorStop(1, 'rgba(180,220,255,0)'); q.fillStyle = g; q.fillRect(0, 0, n, n); }))), glow = keep(new THREE.MeshBasicMaterial({ map: glowMap, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
        const tube = keep(new THREE.LatheGeometry(shape, 40)), ring = keep(new THREE.TorusGeometry(R * 1.47, R * 0.045, 10, 48)), disc = keep(new THREE.CircleGeometry(R, 30)), halo = keep(new THREE.PlaneGeometry(R * 5, R * 5)); this.pipes = Array.from({ length: LOOK.pipes ** 2 }, () => { const g = new THREE.Group(), a = new THREE.Mesh(tube, steel), b = new THREE.Mesh(ring, lip), c = new THREE.Mesh(disc, hole), d = new THREE.Mesh(halo, glow); b.rotation.x = c.rotation.x = d.rotation.x = -Math.PI / 2; c.position.y = -4 * R; d.position.y = 0.3; g.add(a, b, c, d); this.scene.add(g); return g; });
        this.ring = new THREE.Mesh(keep(new THREE.RingGeometry(1.13, 1.17, 64)), keep(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthTest: false, depthWrite: false, fog: false }))); this.ring.renderOrder = 20; this.scene.add(this.ring);
        this.overlay = new Overlay2D(); this.keep = keep; this.furnish(); this.renderer.compile(this.scene, this.camera);
    }
    furnish() {}

    update(dt) {
        // The click or key that chose this mode must not leap at the same time.
        const w = this.world, press = this.clock > 0.15 && this.input.isActionJustDown('colloid_jump'), again = this.input.isActionJustDown('colloid_restart'); this.clock += dt; this.shared.time.value = this.clock;
        // The mouse turns the view about its own axes: every direction is alike and there is no pole where it would stop.
        const x = -this.turnY * this.sens, y = -this.turnX * this.sens, angle = Math.hypot(x, y); this.turnX = this.turnY = 0; if (angle > 1e-7) this.turnView(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(x / angle, y / angle, 0), angle));
        if (this.phase === 'dead') { this.deadFor += dt; if ((press || again) && this.deadFor > LOOK.restartDelay) this.again(); }
        else {
            if (again) { this._save(); this.again(); return; }
            this.target = w.pick(this.eye, this.sight); const walk = this.walk(); if (walk && this.phase === 'ready') this.phase = 'playing';
            if (press) this.press();
            const flying = w.jump, hit = w.ride?.hit; if (this.phase === 'playing') w.step(dt, walk); if (flying && w.jump !== flying && !w.dead) { this.audio.playTone(210, 0.1, 'sine', 0.3 * this.volume); this.onLand(); } else if (w.ride && w.ride.hit !== hit) this.audio.playTone(95, 0.12, 'sine', 0.34 * this.volume);
            if (this.score > this.best + 0.05 && this.phase === 'playing') { this.best = this.score; this.record = true; }
            if (w.dead) { this.phase = 'dead'; this.deadFor = 0; this._save(); if (w.cause === 'crush') { this.audio.playPlasticImpact(0.6 * this.volume); this.audio.playTone(70, 0.4, 'sine', 0.5 * this.volume); } else { this.audio.playWhoosh(0.6 * this.volume, 0.9); this.audio.playTone(110, 0.7, 'sine', 0.35 * this.volume); } }
        }
        this._pose(dt);
    }
    press() { if (this.target && this.world.leap(this.target)) { this.phase = 'playing'; this.audio.playWhoosh(0.32 * this.volume, 0.26); } else this.audio.playTone(150, 0.05, 'sine', 0.14 * this.volume); }
    turnView(q) { this.turn.multiply(q).normalize(); }
    walk() { return null; }
    onLand() {}
    /** Places the eye; the microbe version also moves its microbe here. */
    place() { const a = this.world.player; this.eye.set(a.x, a.y, a.z); }
    hidden(p) { return p === this.world.ride; }

    _pose(dt) {
        const w = this.world; this.place(dt); this.sight.set(0, 0, -1).applyQuaternion(this.turn); this.camera.position.copy(this.eye); this.camera.quaternion.copy(this.turn); this.camera.updateMatrixWorld(); this.dome.position.copy(this.eye); this.sun.target.position.copy(this.eye); this.sun.position.copy(this.eye).add(new THREE.Vector3(0.35, 0.8, 0.3)); this.sun.target.updateMatrixWorld(); this.shared.height.value = Math.max(0, this.eye.y);
        for (const level of this.balls) for (const b of level) b.begin(); const e = this.eye, s = this.sight, limit = Math.cos(Math.min(1.5, Math.atan(Math.tan(this.fov * Math.PI / 360) * Math.hypot(1, this.camera.aspect)) + 0.06));
        for (const p of w.particles) {
            if (this.hidden(p)) continue; const x = p.x - e.x, y = p.y - e.y, z = p.z - e.z, d = Math.sqrt(x * x + y * y + z * z) || 1e-6; if (d - p.r > w.visibility + 2) continue;
            // Outside the picture?
            const cos = (x * s.x + y * s.y + z * s.z) / d; if (d > p.r * 1.2 && Math.acos(Math.max(-1, Math.min(1, cos))) - Math.asin(Math.min(1, p.r * 1.12 / d)) > Math.acos(limit)) continue;
            this.balls[p.r / d > LOOK.close ? 0 : 1][p.shape].add(p, p === this.target && this.phase !== 'dead' ? 1 : 0, p === w.ride ? 1 : 0);
        }
        for (const level of this.balls) for (const b of level) b.end();
        const t = this.phase === 'dead' ? null : this.target; this.ring.visible = Boolean(t && !t.gone); if (this.ring.visible) { this.ring.position.set(t.x, t.y, t.z); this.ring.quaternion.copy(this.turn); this.ring.scale.setScalar(t.r + 0.004 * Math.hypot(t.x - e.x, t.y - e.y, t.z - e.z)); }
        const S = w.pipeSpacing, m = (LOOK.pipes - 1) / 2, px = Math.round(e.x / S), pz = Math.round(e.z / S); this.pipes.forEach((g, i) => { if (!w.crowd) g.position.set((px + i % LOOK.pipes - m) * S, w.pipeMouth, (pz + Math.floor(i / LOOK.pipes) - m) * S); g.visible = !w.crowd && e.y - w.pipeMouth < w.visibility * 1.5; });
        const lines = this.dustGeometry.attributes.position.array, L = this.span, box = v => v - Math.round(v / L) * L, k = L / 60; this.dust.forEach((d, i) => { const v = this.phase === 'ready' ? 0 : w.stream(d[1]); d[1] += v * dt; d[0] = e.x + box(d[0] - e.x); d[1] = e.y + box(d[1] - e.y); d[2] = e.z + box(d[2] - e.z); lines.set([d[0], d[1], d[2], d[0] + 0.05 * k, d[1] + Math.max(0.07 * k, -v * 0.06), d[2]], i * 6); }); this.dustGeometry.attributes.position.needsUpdate = true;
    }

    static title = 'Colloid Climb';
    help() { return []; }
    render() {
        if (!this.renderer) return; this.renderer.render(this.scene, this.camera); const w = this.world, alive = this.phase !== 'dead', on = Boolean(this.target);
        const rows = this.rows(), end = w.cause === 'crush' ? 'You were squashed between two particles.' : 'A pipe has swallowed you.';
        const note = this.phase === 'ready' ? [this.constructor.title, this.help()] : !alive ? [this.record ? `New record: ${this.scoreText(this.score)}` : `${rows[0][0]}: ${this.scoreText(this.score)}`, [`${this.summary()}${end}`, 'Click to try again.']] : null;
        // The small arrow at the crosshair shows where up is; the longer it is, the more it lies in the picture.
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(this.turn.clone().invert()), long = Math.hypot(up.x, up.y), danger = alive && w.threat ? this.danger() : null;
        this.overlay.show(rows, note, (c, W, H) => {
            if (!alive) return; const x = W / 2, y = H / 2; c.strokeStyle = on ? '#ffffff' : 'rgba(255,255,255,.55)'; c.lineWidth = 1.4; c.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * 4, y + b * 4); c.lineTo(x + a * 9, y + b * 9); } c.stroke();
            if (long > 0.08) { const a = up.x / long, b = -up.y / long, l = 6 + 9 * long, r = 17; c.globalAlpha = 0.35 + 0.5 * long; c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x + a * (r + l), y + b * (r + l)); c.lineTo(x + a * r - b * 3.2, y + b * r + a * 3.2); c.lineTo(x + a * r + b * 3.2, y + b * r - a * 3.2); c.fill(); c.globalAlpha = 1; }
            if (danger) { c.strokeStyle = `rgba(255,255,255,${0.25 + 0.75 * danger.near})`; c.lineWidth = 2 + 7 * danger.near; const s = 0.28 + 0.4 * danger.near; c.beginPath(); c.arc(x, y, 92, danger.angle - s, danger.angle + s); c.stroke(); }
        }, `${alive}${on}${up.x.toFixed(2)}${up.y.toFixed(2)}${danger ? danger.angle.toFixed(2) + danger.near.toFixed(2) : ''}`);
    }
    rows() { const w = this.world, um = v => `${v.toFixed(1)} µm`; return [['Height', um(w.height)], ['Highest', um(w.maxHeight)], ['Best', um(this.best)], ['Stream', `${Math.abs(w.stream(w.player.y)).toFixed(1)} µm/s ↓`]]; }
    summary() { return `${this.world.jumps} leaps in ${this.world.time.toFixed(0)} s. `; }
    danger() { return null; }
    onResize(w, h) { if (!this.renderer) return; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    onPause() { this.stopped = true; this.turnX = this.turnY = 0; }
    onResume() { this.stopped = false; }
    destroy() { this._save(); window.removeEventListener('mousemove', this._mouse); this.overlay?.dispose(); this.balls?.flat().forEach(b => b.dispose()); this.own?.forEach(o => o.dispose()); this.renderer?.dispose(); this.renderer?.forceContextLoss(); this.renderer = null; this.world = null; }

    static settings(d) {
        const n = (key, label, min, max, step) => ({ key, label, type: 'number', min, max, step, default: d[key] });
        return [
            ...('doubling' in d ? [n('doubling', 'Concentration Doubles Every (s)', 5, 300, 5)] : [n('gradient', 'Stream Gradient (µm/s per µm)', 0, 0.5, 0.01), n('thinning', 'Thinning Height (µm)', 2, 200, 2)]), n('spacing', 'Particle Spacing at Start (µm)', 4, 40, 0.5), n('speed', 'Random Speed (µm/s)', 0, 20, 0.2), n('minRadius', 'Smallest Particle (µm)', 0.2, 8, 0.1), n('maxRadius', 'Largest Particle (µm)', 0.3, 15, 0.1), n('visibility', 'jumpSpeed' in d ? 'Visibility and Jump Range (µm)' : 'Visibility (µm)', 15, 200, 5), ...('jumpSpeed' in d ? [n('jumpSpeed', 'Jump Speed (µm/s)', 5, 200, 5)] : []), ...('walkSpeed' in d ? [n('walkSpeed', 'Walking Speed (µm/s)', 1, 40, 0.5)] : []),
            { key: 'mouseSens', label: 'Mouse Sensitivity', type: 'number', min: 0.0002, max: 0.02, step: 0.0002, default: 0.0022 }, { key: 'fov', label: 'Field of View (°)', type: 'number', min: 40, max: 110, step: 1, default: 62 }, { key: 'sfxVolume', label: 'SFX Volume', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
        ];
    }
    static getControlsSchema() { return [{ action: 'colloid_jump', label: 'Leap to Particle', defaultBindings: [{ type: 'mouse', code: 0 }, { type: 'keyboard', code: 'Space' }] }, { action: 'colloid_restart', label: 'Start Again', defaultBindings: [{ type: 'keyboard', code: 'KeyR' }] }]; }
}
