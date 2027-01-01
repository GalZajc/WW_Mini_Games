/** Dino Runner: the game around the rules in rules.js, seen from the side or, on lanes, from behind. Forward is +x. */
import { BaseGame } from '../../core/BaseGame.js';
import { InputManager } from '../../core/InputManager.js';
import { Overlay2D } from '../../core/overlay2d.js';
import { requireFiniteNumber } from '../../core/SettingsValidation.js';
import { DINO_LANES_DEFAULTS, DINO_RUNNER_DEFAULTS, DinoRun, MODEL, ledgeSlope, validateDinoRunnerSettings } from './rules.js';
import { Flock, Rex, lifted, outlined, recoloured } from './beasts.js';
import { Valley } from './valley.js';
import { THREE, bones, boulder, cactus, clamp, log, mix, seeded, smooth, spire, termites } from './shapes.js';

const LOOK = Object.freeze({ ratio: 1.5, wide: 17.9, fov: 28, ahead: 2.65, dust: 90, restart: 0.3, near: 36, least: 0.55, line: 0.028, lift: [1.3, 1.75] }); // pixels per point at most; side view: m across and angle; m from the left edge to the dinosaur; grains of dust; s after a fall in which keys are ignored; m ahead up to which obstacles have shadows and all triangles; the coarsest picture when the computer does not keep up; from the side: m of dark line around what matters, and how much brighter than the land it is by day and by night
/** Side view: what matters wears strong, bright, warm colours that the land does not have. [dark, bright, lightness of the dark one, of the bright one] by hue (0..1), saturation and lightness of the sculpture's own colours. */
const green = h => h > 0.19 && h < 0.5, WARM = Object.freeze({
    rex: (h, s, l) => green(h) && s > 0.12 ? ['#c41f0c', '#ff8412', 0.18, 0.4] : null,
    cactus: (h, s, l) => green(h) && s > 0.12 ? ['#c4142c', '#ff6a4a', 0.28, 0.6] : h > 0.85 && s > 0.3 ? ['#ffd02e', '#fff07a', 0.4, 0.8] : null,
    bird: (h, s, l) => h > 0.55 && h < 0.97 && s > 0.1 ? ['#a80d52', '#f0246e', 0.15, 0.5] : ['#f5256a', '#ffa03a', 0.25, 0.75],
});
/** look of an obstacle: how to build one 1 m high; several sizes get shapes of their own. */
const KINDS = { small: p => [cactus(0.62, 2, 1, true, p), cactus(0.66, 1, 2, true, p)], tall: p => [cactus(0.4, 2, 3, true, p), cactus(0.38, 1, 2, true, p)], saguaro: p => [cactus(0.3, 3, 2, true, p), cactus(0.3, 2, 1, true, p)], boulder: () => [spire(1), spire(4)], termites: () => [termites(2), termites(5)], rock: () => [boulder(1), boulder(2)], bones: () => [bones()] };

export class DinoRunner extends BaseGame {
    static lanes = false; static defaults = DINO_RUNNER_DEFAULTS; static nonRecordSettings = ['sfxVolume'];

    init() {
        this.preparePauseSettings(this.settings); this.wantsPointerLock = false; this.volume = Number(this.settings.sfxVolume ?? 0.5); this.best = 0; this.stopped = false;
        this._build(); this.reset(); this._warmUp(); this._loadBest();
    }
    preparePauseSettings(settings) { validateDinoRunnerSettings(settings, { lanes: this.constructor.lanes }); requireFiniteNumber(settings.sfxVolume ?? 0.5, 'SFX volume', { minimum: 0, maximum: 1 }); return settings; }
    wantsPointerLockNow() { return false; }
    async _loadBest() { try { const r = await this.app?.records?.getBest('dino-runner', this.settings, 'distance'); this.best = Math.max(this.best, Number(r?.results?.distance) || 0); } catch (error) { console.warn('Could not load the Dino Runner record:', error); } }
    reset() { this.run = new DinoRun(this.settings, { lanes: this.constructor.lanes }); this.phase = 'ready'; this.record = false; this.fallen = 0; this.clock = 0; this.rex.reset(); this.grains.forEach(g => { g.life = 0; }); this.eye = null; this.stride = 0; }
    /** Same settings again: only the run starts anew, the valley stays. */
    restart() { this.reset(); }

    update(dt) {
        if (this.stopped || !this.run) return; const i = this.input, run = this.run, jump = i.isActionJustDown('jump'), duck = i.isActionDown('crouch'), start = jump || i.isActionJustDown('dino_start'); this.clock += dt; let landed = false;
        if (this.phase === 'ready' && start) { this.phase = 'running'; if (jump) run.jump(); }
        else if (this.phase === 'gameover') { this.fallen += dt; if (start && this.fallen > LOOK.restart) { this.reset(); this.phase = 'running'; } }
        else if (this.phase === 'running') { if (i.isActionJustDown('dino_left')) run.steer(-1); if (i.isActionJustDown('dino_right')) run.steer(1); if (jump && !duck) run.jump(); run.duck(duck); run.run(i.isActionDown('dino_sprint')); run.lean(this._way(i)); run.advance(dt); }
        for (const e of run.events.splice(0)) { if (e === 'land') { landed = true; this._dust(9, 0.1, 1); this.audio.playTone(92, 0.07, 'sine', 0.3 * this.volume); } else if (e === 'jump') { this._dust(6, 0, 0.7); this.audio.playWhoosh(0.34 * this.volume, 0.26); this.audio.playTone(310, 0.09, 'triangle', 0.1 * this.volume); } else if (e === 'dive') this.audio.playWhoosh(0.22 * this.volume, 0.16); else if (e === 'sprint') { this.audio.playWhoosh(0.3 * this.volume, 0.5); this._dust(8, 0, 1.2); } else if (e === 'fall') this._fall(); else if (e === 'side') this.audio.playWhoosh(0.22 * this.volume, 0.2); else if (e === 'crash') this._crash(); }
        if (this.phase === 'running') { if (run.distance > this.best) { if (this.best > 0 && !this.record) this.audio.playSuccess(); this.best = run.distance; this.record = true; } const hundred = Math.floor(run.distance / 100); if (hundred > Math.floor((run.distance - run.speed * dt) / 100)) this.audio.playBeep(880, 0.08, 0.2 * this.volume); }
        const before = this.rex.phase; this.rex.pose(Math.min(dt, 0.05), { phase: this._sunk ? 'running' : this.phase, speed: run.speed, air: !run.onGround || this._sunk, rise: this._sunk ? 4 * Math.sin(this.clock * 9) : run.vy, duck: run.ducking, landed, lean: clamp(run.lane - run.side, -1, 1), fallen: this.fallen });
        if (this.phase === 'running' && run.onGround && Math.floor(before * 2) !== Math.floor(this.rex.phase * 2)) { this._dust(2, 0.02, 0.5); this.audio.playTone(70, 0.035, 'sine', 0.11 * this.volume); }
        this._grow(dt);
    }
    /** The held direction; of two keys the one pressed later counts. */
    _way(i) { const a = i.isActionDown('dino_left'), b = i.isActionDown('dino_right'); if (i.isActionJustDown('dino_left')) this.later = -1; if (i.isActionJustDown('dino_right')) this.later = 1; return a && b ? this.later || 0 : b ? 1 : a ? -1 : 0; }
    _fall() { this._end(); this.audio.playFall(0.55 * this.volume, 1.5); this.audio.playGrowl(0.4 * this.volume, 1.7); this._dust(10, 0, 1); }
    _crash() { this._end(); this._dust(26, 0.4, 2); this.audio.playCrash(0.5 * this.volume, 0.3); this.audio.playGrowl(0.55 * this.volume, 1.5); }
    _end() { this.phase = 'gameover'; this.fallen = 0; const r = this.run; if (r.distance > this.best) { this.best = r.distance; this.record = true; } this.submitScore({ distance: Number(r.distance.toFixed(1)), seconds: Number(r.time.toFixed(2)), seed: r.seed }); }
    /** Into a chasm or from a ledge, not against an obstacle. */
    get _sunk() { return this.phase === 'gameover' && this.run.dead?.x0 !== undefined; }

    /* The picture */
    _build() {
        const lanes = this.constructor.lanes, n = lanes ? Number(this.settings.lanes ?? DINO_LANES_DEFAULTS.lanes) : 1; this.half = lanes ? n * MODEL.laneWidth / 2 : 1.15; this.own = []; const k = o => { this.own.push(o); return o; };
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }); this.renderer.setPixelRatio(Math.min(LOOK.ratio, window.devicePixelRatio || 1)); this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(lanes ? 56 : LOOK.fov, 1, 0.3, 1400); this.valley = new Valley(this.scene, { half: this.half, lanes: n, laneWidth: MODEL.laneWidth }); const side = !lanes, line = side ? LOOK.line : 0; this.lift = { value: 1 }; const lift = side ? this.lift : null; this.rex = new Rex({ line, lift, paint: side ? WARM.rex : null }); this.place = new THREE.Group(); this.place.add(this.rex.body); this.scene.add(this.place);
        this.stuff = k(new THREE.MeshLambertMaterial({ vertexColors: true })); if (side) { lifted(this.stuff, this.lift); this.ink = k(outlined(line * 1.1)); } this.kinds = {}; const add = (g, most, near = true) => { const m = new THREE.InstancedMesh(k(g), this.stuff, most); m.castShadow = m.receiveShadow = near; m.frustumCulled = false; m.count = 0; this.scene.add(m); if (side) { const o = m.inked = new THREE.InstancedMesh(m.geometry, this.ink, most); o.instanceMatrix = m.instanceMatrix; o.frustumCulled = false; m.add(o); } return m; };
        for (const [name, make] of Object.entries(KINDS)) if (lanes || name === 'small' || name === 'tall') { this.kinds[name] = make(false).map(g => add(side ? recoloured(g, WARM.cactus) : g, 40)); if (lanes) this.kinds[`${name}-`] = make(true).map(g => add(g, 70, false)); } if (lanes) for (const far of ['', '-']) this.kinds[`log${far}`] = [add(log(n * MODEL.laneWidth + 0.7, 0.62), 12, !far)];
        this.birds = new Flock(90, lanes ? 1 : 2, { line: line * 1.4, lift, paint: side ? WARM.bird : null }); this.distant = new Flock(260, 0, { veil: side ? s => this.valley.veil(s) : null }); this.distant.mesh.castShadow = false; this.scene.add(this.birds.mesh, this.distant.mesh); this._dustStuff(k); this.seat = new THREE.Object3D(); this.overlay = new Overlay2D(); this.onResize(window.innerWidth, window.innerHeight);
    }
    /** Draws a chasm and a ledge once before the run, so that none of them has to be prepared in the middle of it. */
    _warmUp() {
        const lanes = this.run.lanes > 1, x = this.run.x, pit = { type: 'chasm', id: -1, x0: x + 4, x1: x + 14, sign: x + 1 }, ledge = { type: 'ledge', id: -2, x0: x + 20, x1: x + 70, wall: 1, lanes: this.run.lanes, lane: this.run.lanes - 1, sign: x + 16 }, lands = this.run.lands; this.onResize(window.innerWidth, window.innerHeight); this._look();
        this.run.lands = lanes ? [pit, ledge] : [pit]; this._obstacles(); for (const l of Object.values(this.kinds)) for (const m of l) m.count = Math.max(1, m.count); for (let i = 0; i < 2; i++) { this.valley.update(x, 0, this.run.lands); this.renderer.render(this.scene, this.camera); } this.run.lands = lands;
    }
    _dustStuff(k) {
        const n = LOOK.dust, g = this.dust = k(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('grain', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); this.grains = Array.from({ length: n }, () => ({ life: 0, age: 1 })); this.next = 0;
        this.dustPaint = k(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tall: { value: 1 }, tone: { value: new THREE.Color() } }, vertexShader: 'attribute vec2 grain; uniform float tall; varying float a; void main() { a = grain.y; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = grain.x * tall / -p.z; }', fragmentShader: 'uniform vec3 tone; varying float a; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(tone * (1.08 - .25 * gl_PointCoord.y), a * smoothstep(1., .25, d));\n#include <colorspace_fragment>\n}' }));
        const p = new THREE.Points(g, this.dustPaint); p.frustumCulled = false; p.renderOrder = 7; this.scene.add(p);
    }
    _dust(n, up, wild) { const z = this._z(this.run.side); for (let i = 0; i < n; i++) { const g = this.grains[this.next = (this.next + 1) % LOOK.dust]; Object.assign(g, { x: -0.1 + (Math.random() - 0.5) * 0.4 * wild, y: 0.05 + Math.random() * 0.1 + up, z: z + (Math.random() - 0.5) * 0.5, vx: (Math.random() - 0.6) * 1.6 * wild, vy: 0.5 + Math.random() * 1.3 * wild, vz: (Math.random() - 0.5) * 1.6 * wild, size: 0.16 + Math.random() * 0.22, life: 0.45 + Math.random() * 0.4, age: 0 }); } }
    _grow(dt) { const P = this.dust.attributes.position, G = this.dust.attributes.grain, move = this.phase === 'running' ? this.run.speed * dt : 0; this.grains.forEach((g, i) => { if (g.life > 0) { g.age += dt; g.x += g.vx * dt - move; g.y += g.vy * dt; g.z += g.vz * dt; g.vy -= 1.8 * dt; if (g.age > g.life) g.life = 0; } const u = g.life > 0 ? g.age / g.life : 1; P.setXYZ(i, g.x || 0, g.life > 0 ? Math.max(0.04, g.y) : -50, g.z || 0); G.setXY(i, g.life > 0 ? g.size * (0.7 + 1.6 * u) : 0, 0.5 * (1 - u)); }); P.needsUpdate = G.needsUpdate = true; }
    _z(lane) { return (lane - (this.run.lanes - 1) / 2) * MODEL.laneWidth; }
    _obstacles() {
        for (const list of Object.values(this.kinds)) for (const m of list) m.count = 0; this.birds.begin(); this.distant.begin(); const run = this.run, lanes = run.lanes > 1, o3 = this.seat;
        const low = (x, z) => this.valley.canyons.sink(run.lands, run.x + x, z), put = (kind, which, x, z, w, h, turn) => { const list = this.kinds[x > LOOK.near ? `${kind}-` : kind] || this.kinds[kind], m = list[which % list.length]; if (m.count >= m.instanceMatrix.count) return; o3.position.set(x, run.lands.length ? -low(x, z) : 0, z); o3.rotation.set(0, turn, 0); o3.scale.set(w, h, w); o3.updateMatrix(); m.setMatrixAt(m.count++, o3.matrix); };
        for (const o of run.obstacles) {
            const x = o.x - run.x, z = lanes ? o.span > 1 && !o.ledge ? 0 : this._z(o.lane) : 0, r = seeded(o.id * 7919 + 13); if (x > (lanes ? 135 : 30)) continue;
            if (o.type === 'cactus') { const c = o.cluster, kind = o.look === 'tall' || o.look === 'cluster' ? 'tall' : 'small'; for (let i = 0; i < c; i++) { const off = c > 1 ? (i / (c - 1) - 0.5) * (o.width - 0.36) : 0, h = o.height * (c > 1 ? [1, 0.84, 0.92][(i + o.id) % 3] : 1); put(kind, o.id + i, x + off, z + (c > 1 ? (i % 2 - 0.5) * 0.24 : 0), kind === 'tall' ? h * 1.05 : h * 0.98, h, (r() - 0.5) * 0.5 + (lanes ? Math.PI / 2 : 0)); } }
            else if (o.type === 'wall') put(o.look, o.id, x, z, o.look === 'saguaro' ? o.height * 1.15 : 1.25, o.height, o.look === 'saguaro' ? Math.PI / 2 + (r() - 0.5) * 0.6 : r() * 6.3);
            else if (o.type === 'rocks') for (let i = 0; i < 2; i++) put('rock', o.id + i, x + (i ? 0.1 : -0.05), z - o.ledge * (i * 1.05 - 0.08), i ? 0.86 : 1.0, o.height * (i ? 0.92 : 1), r() * 6.3); else if (o.type === 'rock') put('rock', o.id, x, z, 0.86, o.height, r() * 6.3); else if (o.type === 'bones') put('bones', 0, x, z, 0.95, o.height, r() < 0.5 ? 0 : Math.PI); else if (o.type === 'log') put('log', 0, x, 0, o.width, o.height, 0);
            else { // birds: what has passed rises out of the way of the eye
                const gone = lanes ? smooth(-1.2, -3.6, x) : 0; if (gone >= 1) continue; const size = 0.66 * (1 - gone), turn = -Math.PI / 2, one = o.type === 'bird', rows = one ? 1 : Math.max(2, Math.round((o.height - 0.1) / 0.52)), across = o.ledge ? 2 : o.span > 1 ? run.lanes : 1, flock = x > LOOK.near ? this.distant : this.birds;
                for (let a = 0; a < across; a++) for (let j = 0; j < rows; j++) { const q = (o.id * 1.7 + a * 2.3 + j * 1.1) % 6.28, y = o.y + (one ? 0.17 : 0.22 + j * (o.height - 0.3) / Math.max(1, rows - 1) * 0.94), zz = z + (o.ledge ? -o.ledge * a * 1.5 : o.span > 1 ? this._z(a) : 0) + (one || !lanes ? 0 : 0.12 * Math.sin(j * 2 + a)); flock.put(x + (one ? 0 : 0.14 * (j % 2 ? 1 : -1)), y - (o.ledge ? low(x, zz) : 0) + 0.025 * Math.sin(this.clock * 3 + q), zz, size, turn, q, 0.08 * Math.sin(this.clock * 2 + q)); }
            }
        }
        // a few that only pass by, high above
        for (let i = 0; i < 7; i++) { const t = this.clock * 0.11 + i * 0.9, far = lanes ? 1 : 0; this.distant.put(far ? 60 + 34 * Math.cos(t) + i * 5 : 16 + 36 * Math.cos(t) + i * 4, (far ? 17 : 22) + i * (far ? 0.8 : 1.6) + Math.sin(t * 2 + i), far ? -10 + 34 * Math.sin(t) : -75 - 20 * Math.sin(t) - i * 3, far ? 2 : 2.1, -t + Math.PI, i * 1.3, 0.3); }
        for (const list of Object.values(this.kinds)) for (const m of list) { m.instanceMatrix.needsUpdate = true; if (m.inked) m.inked.count = m.count; } this.birds.end(); this.distant.end();
    }
    _look() {
        const c = this.camera, run = this.run, shake = this.phase === 'gameover' ? 0.16 * Math.exp(-this.fallen * 6) : 0, sx = shake * Math.sin(this.clock * 71), sy = shake * Math.sin(this.clock * 83 + 1), a = c.aspect;
        if (run.lanes > 1) { const z = this._z(run.side), fast = clamp((run.speed - 8) / 14); c.fov = mix(a < 1 ? 74 : 56, 68, fast * 0.6); const l = run.ledge, k = l ? ledgeSlope(l, run.x) : 0, low = this.sink * 0.7; c.fov += 7 * run.sprint; c.position.set(-5.9 + sx, 3.75 + run.y * 0.18 + sy - low, z * 0.86); c.lookAt(7.5, 0.75 + run.y * 0.1 - low, z * 0.74); if (k) c.rotateZ(-0.07 * k * l.wall); c.updateProjectionMatrix(); }
        else { const tan = Math.tan(LOOK.fov * Math.PI / 360), high = Math.max(LOOK.wide / a, 7.6), wide = high * a, far = high / 2 / tan; c.position.set(wide / 2 - LOOK.ahead + sx, high * 0.32 + sy, far); c.rotation.set(0, 0, 0); c.updateProjectionMatrix(); this.valley.veilFrom.value = far + 0.9; this.lift.value = mix(...LOOK.lift, this.valley.now.moon); }
    }
    /** Coarser pictures when too many come late, so that the run stays smooth on any computer. */
    _keepUp() {
        const now = performance.now(), d = now - (this.last || now); this.last = now; if (this.phase !== 'running' || d > 200) { this.counted = this.late = 0; return; } this.counted++; if (d > 22) this.late++; if (this.counted < 120) return;
        if (this.late > 20 && this.renderer.getPixelRatio() > LOOK.least) { this.renderer.setPixelRatio(Math.max(LOOK.least, this.renderer.getPixelRatio() * 0.86)); this.onResize(window.innerWidth, window.innerHeight); } this.counted = this.late = 0;
    }
    /** Where the dinosaur is: on the slope of a ledge, falling, or thrown back from what it ran into. */
    _stand(run) {
        const P = this.place, z = this._z(run.side), l = run.ledge, k = l ? ledgeSlope(l, run.x) : 0, t = this.fallen, sunk = this._sunk, wall = run.dead?.wall || 0; this.sink = k ? this.valley.canyons.sink(run.lands, run.x, z) : 0;
        P.position.set(sunk ? (wall ? 1.4 : 1.9) * (1 - Math.exp(-t * 2.2)) : this.phase === 'gameover' ? -0.5 * smooth(0, 0.16, t) : 0, run.y - this.sink - (sunk ? 0.5 * run.p.gravity * 0.75 * t * t : 0), z - (sunk ? wall * 2.2 * (1 - Math.exp(-t * 2)) : 0)); P.rotation.x = l ? -0.24 * k * l.wall : 0; P.visible = P.position.y > -17;
    }
    render() {
        if (!this.renderer) return; this._keepUp(); const run = this.run; this._stand(run); this.place.rotation.y = -0.34 * clamp(run.lane - run.side, -1, 1) * (run.lanes > 1 ? 1 : 0); Flock.tick(this.clock); this.valley.update(run.x, this.clock, run.lands); this._obstacles(); this._look();
        this.dustPaint.uniforms.tone.value.copy(this.scene.fog.color).lerp(this._sand ||= new THREE.Color('#e0a468'), 0.55); this.renderer.render(this.scene, this.camera); this._hints();
    }
    /** What to hold, while a chasm or a ledge is near, and how fast the sprint already is. */
    _hints() {
        const run = this.run, on = this.phase === 'running', pit = on && run.chasm, l = on && run.lands.find(q => q.type === 'ledge' && run.x > q.sign - 6 && run.x < q.x1 - 5), full = on ? Math.round(run.sprint * 50) / 50 : 0, text = pit ? `Hold ${this._name('dino_sprint')}` : l ? `Hold ${this._name(l.wall < 0 ? 'dino_left' : 'dino_right')}` : '';
        this.overlay.show(this.rows(), this.note(), (c, w, h) => { if (!text && !full) return; const y = h - 34, b = 170, x = (w - b) / 2; c.save(); c.textAlign = 'center'; c.font = '600 13px Inter, system-ui, sans-serif'; if (text) { c.fillStyle = 'rgba(20,14,8,.55)'; const m = c.measureText(text).width + 20; c.beginPath(); c.roundRect((w - m) / 2, y - 27, m, 21, 5); c.fill(); c.fillStyle = '#fff3d0'; c.fillText(text, w / 2, y - 12); }
            if (pit || full) { c.fillStyle = 'rgba(20,14,8,.55)'; c.beginPath(); c.roundRect(x, y, b, 8, 4); c.fill(); if (full) { c.fillStyle = full >= MODEL.chasmNeeds ? '#8fd35a' : '#ffb648'; c.beginPath(); c.roundRect(x, y, Math.max(8, b * full), 8, 4); c.fill(); } c.fillStyle = '#fff'; c.fillRect(x + b * MODEL.chasmNeeds - 1, y - 2, 2, 12); } c.restore(); }, `${text}|${full}`);
    }
    rows() { return [['Distance', `${this.run.distance.toFixed(0)} m`], ['Best', `${this.best.toFixed(0)} m`], ...(this.run.p.speedGain ? [['Speed', `${this.run.speed.toFixed(1)} m/s`]] : [])]; }
    _name(action) { const b = this.input._bindings[action]?.[0]; return !b ? '—' : b.code === 'Space' ? 'Space' : /^Shift/.test(b.code) ? 'Shift' : InputManager.bindingName(b); }
    note() {
        if (this.phase === 'ready') return [this.constructor.title, [`${this._name('jump')} jumps, ${this._name('crouch')} ducks; in the air it drops you faster.`, ...(this.constructor.lanes ? [`${this._name('dino_left')} ${this._name('dino_right')} change the lane. Go around what is too tall.`] : []), ...(this.run.p.duckOnlyBirds > 0 ? ['A whole flock can only be ducked under.'] : []), ...(this.run.p.chasmEvery > 0 ? [`Hold ${this._name('dino_sprint')} from the sign on to clear a chasm.`] : []), ...(this.run.p.ledgeEvery > 0 ? ['On a ledge, hold the arrow towards the wall.'] : []), `${this._name('jump')} starts.`]];
        if (this.phase === 'gameover') return [this.record ? `New record: ${this.run.distance.toFixed(1)} m` : `${this.run.distance.toFixed(1)} m`, [`${this.run.time.toFixed(1)} s · best ${this.best.toFixed(1)} m`, `${this._name('jump')} to run again.`]]; return null;
    }
    onPause() { this.stopped = true; } onResume() { this.stopped = false; }
    onResize(w, h) { if (!this.renderer) return; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.dustPaint.uniforms.tall.value = h * this.renderer.getPixelRatio() / (2 * Math.tan(this.camera.fov * Math.PI / 360)); }
    destroy() { this.overlay?.dispose(); this.valley?.dispose(); this.rex?.dispose(); this.birds?.dispose(); this.distant?.dispose(); for (const l of Object.values(this.kinds || {})) for (const m of l) m.dispose(); for (const o of this.own || []) o.dispose(); this.renderer?.dispose(); this.renderer?.forceContextLoss(); this.renderer = null; this.run = null; }

    static getSettingsSchema() {
        const d = this.defaults, n = (key, label, min, max, step, rest = {}) => ({ key, label, type: 'number', min, max, step, default: d[key], ...rest });
        return [
            ...(this.lanes ? [n('lanes', 'Lanes', 2, 9, 1, { domainStep: 1 })] : []), n('runningSpeed', this.lanes ? 'Starting Speed (m/s)' : 'Running Speed (m/s)', 1, 30, 0.1), ...(this.lanes ? [n('speedGain', 'Speed Gain (m/s per 100 m)', 0, 5, 0.05), n('laneTime', 'Lane Change Time (s)', 0.03, 1, 0.01), n('das', 'DAS (ms)', 0, 400, 10), n('arr', 'ARR (ms)', 0, 400, 5)] : []),
            n('gravity', 'Gravity (m/s²)', 1, 80, 0.5), n('jumpSpeed', 'Jump Speed (m/s)', 1, 30, 0.1), n('meanObstacleGap', 'Mean Obstacle Gap (m)', 1, 60, 0.1), n('obstacleGapDeviation', 'Obstacle Gap Std. Dev. (m)', 0, 20, 0.05), n('duckOnlyBirds', 'Duck-Only Flocks (%)', 0, 100, 1), n('chasmEvery', 'Obstacles between Chasms (0 = none)', 0, 200, 1), n('sprintBoost', 'Sprint Boost (%)', 5, 200, 5), ...(this.lanes ? [n('ledgeEvery', 'Obstacles between Ledges (0 = none)', 0, 200, 1), n('slideSpeed', 'Ledge Slide (lanes/s)', 0, 3, 0.1)] : []), n('jumpBufferTime', 'Jump Buffer (s)', 0, 0.5, 0.01),
            { key: 'sfxVolume', label: 'SFX Volume', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
        ];
    }
    static getControlsSchema() {
        const key = code => ({ type: 'keyboard', code }), pad = code => ({ type: 'gamepad', code });
        return [{ action: 'jump', label: 'Jump', defaultBindings: [key('Space'), key('ArrowUp'), key('KeyW'), { type: 'mouse', code: 0 }, pad(0)] }, { action: 'crouch', label: 'Duck / Drop', defaultBindings: [key('ArrowDown'), key('KeyS'), { type: 'mouse', code: 2 }, pad(13)] },
            { action: 'dino_sprint', label: 'Sprint (hold)', defaultBindings: [key('ShiftLeft'), key('ShiftRight'), pad(5)] },
            ...(this.lanes ? [{ action: 'dino_left', label: 'Lane Left', defaultBindings: [key('ArrowLeft'), key('KeyA'), pad(14)] }, { action: 'dino_right', label: 'Lane Right', defaultBindings: [key('ArrowRight'), key('KeyD'), pad(15)] }] : []), { action: 'dino_start', label: 'Start / Again', defaultBindings: [key('Enter'), pad(9)] }];
    }
}
