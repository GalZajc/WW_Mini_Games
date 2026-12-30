import * as THREE from '../../../node_modules/three/build/three.module.js';
import { BaseGame } from '../../core/BaseGame.js';
import { Overlay2D } from '../../core/overlay2d.js';
import { requireFiniteNumber, requirePositiveNumber } from '../../core/SettingsValidation.js';
import { grainUV, turnedGeometry } from '../../tabletop/core/kit.js';
import { TextureFactory } from '../../tabletop/core/textures.js';
import { Theme } from '../../tabletop/core/theme.js';
import { DEFAULTS, Hand, STEP, V, create, cup, ring, step } from './model-3d.js';

const HOME = new THREE.Vector3(0, 2.45, 0), LIMITS = { stringPoints: 26, stringRadius: 0.016 };
const N = (key, label, group, domainMin, step, value, positive = false) => ({ key, label, type: 'number', domainMin, step, default: value, group, positive });
const SCHEMA = [
    N('gravity', 'Gravity', 'Toy', 0, 0.1, DEFAULTS.gravity, true), N('ropeLength', 'String length', 'Toy', 0.3, 0.05, DEFAULTS.ropeLength, true), N('ballRadius', 'Ball radius', 'Toy', 0.02, 0.01, DEFAULTS.ballRadius, true), N('cupRadius', 'Cup radius', 'Toy', 0.05, 0.01, DEFAULTS.cupRadius, true), N('bounce', 'Bounciness (0–1)', 'Toy', 0, 0.05, DEFAULTS.bounce),
    N('strength', 'Phone movement strength', 'Phone', 0, 0.2, 4), N('lean', 'Phone tilt strength (1 = real)', 'Phone', 0, 0.1, 1),
];

export class CupAndBall3DGame extends BaseGame {
    init() {
        this.wantsPointerLock = false; this.preparePauseSettings(this.settings || {}); this.calibration = this.settings.mobileCalibration || null; this.best = 0; this.neutral = null; this.touched = false; this.clock = 0; this.home = new THREE.Vector3(); this.look = HOME.clone();
        this.mobile.clearCallbacks(); this.overlay = new Overlay2D(); this._build(); this._new(); this._loadBest();
    }

    async _loadBest() { try { const r = await this.app?.records?.getBest('cup-and-ball', null, 'streak'); this.best = Math.max(this.best, Number(r?.results?.streak) || 0); } catch (error) { console.warn('Could not load the cup and ball record:', error); } }
    _parameters() { return { ...DEFAULTS, ...Object.fromEntries(['gravity', 'ropeLength', 'ballRadius', 'cupRadius', 'bounce'].map(k => [k, Number(this.settings[k] ?? DEFAULTS[k])])) }; }
    _new() { this.p = this._parameters(); this.s = create(this.p); this.hand = new Hand(this.p); this.key = [0, 0, 0]; this.rest = 0; this.over = 0; }

    /* ── Toy and room ───────────────────────────────────────── */

    _build() {
        const r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true }); r.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); r.setSize(window.innerWidth, window.innerHeight, false); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; this.styleBefore = document.documentElement.dataset.tableStyle;
        this.textures = new TextureFactory(r); const t = this.theme = new Theme(r, this.textures, 'atelier'); r.toneMappingExposure = 1.12; const scene = this.scene = new THREE.Scene(); scene.environment = t.environment(); scene.environmentIntensity = 0.75; this.camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60); this.camera.position.set(0, 3.1, 9.4); this._size();
        const key = new THREE.DirectionalLight('#ffe2b8', 2.6); key.position.set(-4.5, 9, 6); key.target.position.set(0, 1.8, 0); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 22 }); key.shadow.radius = 5; key.shadow.normalBias = 0.02; scene.add(key, key.target, new THREE.HemisphereLight('#fff0d8', '#4a2a16', 0.55));
        const wall = document.createElement('canvas'); wall.width = 1024; wall.height = 512; const c = wall.getContext('2d'), g = c.createRadialGradient(430, 190, 20, 470, 250, 640); g.addColorStop(0, '#b98a58'); g.addColorStop(0.35, '#7d5433'); g.addColorStop(1, '#22130b'); c.fillStyle = g; c.fillRect(0, 0, 1024, 512); for (let i = 0; i < 26; i++) { const x = (i * 397) % 1024, y = (i * 211) % 330, q = 14 + (i * 53) % 34; const b = c.createRadialGradient(x, y, 0, x, y, q); b.addColorStop(0, 'rgba(255,214,140,.15)'); b.addColorStop(0.8, 'rgba(255,205,130,.10)'); b.addColorStop(1, 'rgba(255,205,130,0)'); c.fillStyle = b; c.fillRect(x - q, y - q, q * 2, q * 2); }
        this.wall = new THREE.CanvasTexture(wall); this.wall.colorSpace = THREE.SRGBColorSpace; const back = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshBasicMaterial({ map: this.wall, toneMapped: false })); back.position.set(0, 4.6, -11); scene.add(back);
        const table = new THREE.Mesh(grainUV(new THREE.CylinderGeometry(6.2, 6.05, 0.4, 96), 3, 0.09), t.mat('table')); table.position.set(0, -0.2, -0.6); table.receiveShadow = true; scene.add(table); this.toy = new THREE.Group(); scene.add(this.toy); this._toy();
    }

    _toy() {
        const p = this._parameters(), t = this.theme, H = p.handleLength, R = p.cupRadius, w = p.wall, h = p.handleRadius; this.toy.clear(); this.ball && this.scene.remove(this.ball, this.string); this.own?.forEach(o => o.dispose()); this.own = []; const mesh = (g, m) => { this.own.push(g); const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = true; return q; };
        const outer = [[0, -0.62], [h * 0.9, -0.62], [h * 1.35, -0.56], [h * 1.25, -0.46], [h * 0.8, -0.4], [h * 0.85, -0.25], [h * 1.12, 0.02], [h * 0.98, H * 0.3], [h * 0.68, H - R - w - 0.08], [h * 1.3, H - R - w - 0.05], [h * 1.34, H - R - w + 0.0]], arc = []; for (let i = 3; i <= 16; i++) { const a = -Math.PI / 2 + i / 16 * Math.PI / 2; arc.push([Math.cos(a) * (R + w), H + Math.sin(a) * (R + w)]); } const lip = [[R + w * 1.15, H + 0.015], [R + w * 0.9, H + 0.045], [R + w * 0.2, H + 0.04], [R, H]]; const inner = []; for (let i = 0; i <= 14; i++) { const a = -i / 14 * Math.PI / 2; inner.push([Math.max(0.0001, Math.cos(a) * R), H + Math.sin(a) * R]); }
        this.toy.add(mesh(turnedGeometry([...outer, ...arc, ...lip], 64, 7), t.mat('field'))); const bowl = turnedGeometry([...lip.slice(2), ...inner], 64, 9); const inside = t.mat('light').clone(); inside.side = THREE.DoubleSide; this.own.push(inside); this.toy.add(mesh(bowl, inside));
        for (const [y, q] of [[-0.3, h * 1.02], [H - R - w - 0.055, h * 1.36]]) { const b = mesh(new THREE.TorusGeometry(q, 0.014, 10, 48), t.mat('accent')); b.rotation.x = Math.PI / 2; b.position.y = y; this.toy.add(b); } const peg = mesh(new THREE.TorusGeometry(h * 0.95, 0.022, 10, 36), t.mat('pieceB')); peg.rotation.x = Math.PI / 2; peg.position.y = H * p.ropeAt * 0.98 - 0.06; this.toy.add(peg);
        const lacquer = new THREE.MeshPhysicalMaterial({ color: '#a8231b', roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }); this.own.push(lacquer); this.ball = new THREE.Group(); this.ball.add(mesh(new THREE.SphereGeometry(p.ballRadius, 48, 32), lacquer)); for (const s of [-1, 1]) { const b = mesh(new THREE.TorusGeometry(Math.sqrt(1 - 0.09) * p.ballRadius, 0.009, 8, 72), t.mat('accent')); b.rotation.x = Math.PI / 2; b.position.y = s * 0.3 * p.ballRadius; this.ball.add(b); } this.scene.add(this.ball);
        this.string = mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#efe0bd', roughness: 0.9 })); this.own.push(this.string.material); this.string.frustumCulled = false; const n = LIMITS.stringPoints, around = 7, index = []; for (let i = 0; i < n - 1; i++) for (let j = 0; j < around; j++) { const a = i * around + j, b = i * around + (j + 1) % around; index.push(a, b, a + around, b, b + around, a + around); } this.string.geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * around * 3), 3)); this.string.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * around * 3), 3)); this.string.geometry.setIndex(index); this.scene.add(this.string);
    }

    /** A slack string hangs in an arc of the right length; a tight one is straight. */
    _rope() {
        const { s, p } = this, a = ring(s), toBall = V.sub(s.ball, a), end = V.add(s.ball, V.unit(toBall), -p.ballRadius * 0.98), L = Math.max(0.05, p.ropeLength - p.ballRadius), chord = V.sub(end, a), span = V.len(chord), slack = Math.max(0, L * L - span * span), sag = Math.sqrt(slack * 0.375), dir = V.unit(chord); let down = V.add([0, -1, 0], dir, dir[1]); const out = V.sub(s.ball, cup(s)); down = V.unit(V.add(down, [out[0], 0, out[2] + 0.35], 0.5));
        const n = LIMITS.stringPoints, pos = this.string.geometry.attributes.position, nor = this.string.geometry.attributes.normal, P = i => { const t = i / (n - 1); return V.add(V.add(a, chord, t), down, 4 * sag * t * (1 - t)); }; for (let i = 0; i < n; i++) { const c = P(i), f = V.unit(V.sub(P(Math.min(n - 1, i + 1)), P(Math.max(0, i - 1)))), ref = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], u = V.unit([f[1] * ref[2] - f[2] * ref[1], f[2] * ref[0] - f[0] * ref[2], f[0] * ref[1] - f[1] * ref[0]]), v = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; for (let j = 0; j < 7; j++) { const q = j / 7 * Math.PI * 2, d = V.add(V.scale(u, Math.cos(q)), v, Math.sin(q)), k = i * 7 + j; nor.setXYZ(k, ...d); pos.setXYZ(k, ...V.add(c, d, LIMITS.stringRadius)); } } pos.needsUpdate = nor.needsUpdate = true;
    }

    /* ── Control ────────────────────────────────────────────── */

    _phone() {
        const shot = this.mobile.isConnected ? this.mobile.getSnapshot() : null; if (!shot?.orientation) return null; const touch = (shot.touch?.touches?.length || 0) > 0; if (touch && !this.touched) { this.neutral = { ...shot.orientation }; this.tap = true; } this.touched = touch;
        const m = this.mobile.getMotion(shot, this.calibration || undefined, this.neutral), k = Number(this.settings.strength ?? 4), lean = Number(this.settings.lean ?? 1), x = m.tilt.right * lean, z = -m.tilt.forward * lean, a = Math.hypot(x, z), q = a > 1e-6 ? Math.sin(Math.min(a, Math.PI)) / a : 1; return { up: [x * q, Math.cos(Math.min(a, Math.PI)), z * q], accel: [m.accel.right * k, m.accel.up * k, -m.accel.forward * k] };
    }

    _wish(dt) {
        const down = a => this.input.isActionDown(a) ? 1 : 0, x = down('moveRight') - down('moveLeft'), y = down('moveUp') - down('moveDown'), z = down('moveBack') - down('moveForward'), tilt = [down('tiltRight') - down('tiltLeft'), down('tiltDown') - down('tiltUp')], up = V.unit([tilt[0] * 0.75, 1, tilt[1] * 0.75]); const m = this.input.getMousePos(); if (this.mouseAt && Math.hypot(m.x - this.mouseAt.x, m.y - this.mouseAt.y) > 2) this.mouse = true; if (x || y || z) this.mouse = false; this.mouseAt = m; const wide = Math.tan(this.camera.fov * Math.PI / 360) * this.camera.position.z, k = wide / (window.innerHeight / 2);
        const goal = [x * 1.1, y * 1.05, z * 0.9]; this.key = V.mix(this.key, goal, 1 - Math.exp(-dt * 14)); return { up, target: this.mouse ? [(m.x - window.innerWidth / 2) * k, (window.innerHeight * 0.52 - m.y) * k, 0] : this.key };
    }

    update(dt) {
        this.clock += dt; const phone = this._phone(), again = this.input.isActionJustDown('restart') || this.tap; this.tap = false; if (this.input.isActionJustDown('level') && phone) this.neutral = { ...this.mobile.getSnapshot().orientation }; if (this.s.phase === 'over') { this.over += dt; if (this.over > 0.4 && again) { this._new(); return; } }
        const order = phone || this._wish(dt); this.phoneActive = Boolean(phone); this.rest += Math.min(dt, 0.05); while (this.rest >= STEP) { this.rest -= STEP; this.hand.step(STEP, order); if (this.s.phase === 'play') { step(this.s, this.hand); for (const e of this.s.events) this._event(...e); } else { this.s.ballVel = V.add(this.s.ballVel, [0, -this.p.gravity, 0], STEP); this.s.ball = V.add(this.s.ball, this.s.ballVel, STEP); this.s.pos = this.hand.pos; this.s.up = this.hand.up; const a = ring(this.s), d = V.sub(this.s.ball, a), l = V.len(d); if (l > this.p.ropeLength) { const n = V.scale(d, 1 / l), v = V.dot(this.s.ballVel, n); this.s.ball = V.add(a, n, this.p.ropeLength); if (v > 0) this.s.ballVel = V.add(this.s.ballVel, n, -v); this.s.ballVel = V.scale(this.s.ballVel, 0.998); } } }
    }

    _event(kind, value) {
        const { audio } = this; if (kind === 'hit' && this.clock - (this.knock || 0) > 0.05) { this.knock = this.clock; audio.playWood?.(1.1, Math.min(0.5, value * 0.07)); } if (kind === 'catch') { this.best = Math.max(this.best, value); audio.playSuccess?.(); }
        if (kind === 'miss') { this.over = 0; audio.playFail?.(); this.submitScore({ streak: this.s.streak, ropeLength: this.p.ropeLength, ballRadius: this.p.ballRadius, cupRadius: this.p.cupRadius }); }
    }

    render() {
        const { s } = this; if (!this.renderer) return; this.toy.position.fromArray(s.pos).add(HOME); this.toy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...s.up)); this.ball.position.fromArray(s.ball).add(HOME); const pull = V.unit(V.sub(ring(s), s.ball)); this.ball.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...pull)), 0.12); this.string.position.copy(HOME); this._rope(); this.look.lerp(new THREE.Vector3(s.pos[0] * 0.3 + s.ball[0] * 0.1, HOME.y - 0.05 + s.pos[1] * 0.2, 0), 0.06); this.camera.position.x = this.look.x * 0.7; this.camera.lookAt(this.look); this.renderer.render(this.scene, this.camera);
        const how = this.phoneActive ? 'Touch the phone screen to set the straight pose.' : 'Mouse or I J K L moves the hand, arrows lean the cup.'; const first = s.streak === 0 && s.phase === 'play' && !s.trying && !this.best; this.overlay.show([['Catches', s.streak], ['Best', this.best]], s.phase === 'over' && this.over > 0.4 ? [`${s.streak} ${s.streak === 1 ? 'catch' : 'catches'}`, [this.phoneActive ? 'Touch the phone screen to play again.' : 'Click or press Enter to play again.']] : first ? ['Cup and Ball', ['Pull the ball up with a quick jerk and catch it from below.', how], 0.79] : null);
    }

    applyPhoneCalibration(calibration) { this.calibration = calibration ? structuredClone(calibration) : null; this.neutral = null; }
    _size() { this.renderer.setSize(window.innerWidth, window.innerHeight, false); this.camera.aspect = window.innerWidth / window.innerHeight; this.camera.updateProjectionMatrix(); }
    onResize() { if (this.renderer) this._size(); }
    destroy() { this.mobile.clearCallbacks(); this.overlay?.dispose(); this.own?.forEach(o => o.dispose()); this.scene?.traverse(o => o.isMesh && o.geometry.dispose()); this.wall?.dispose(); this.theme?.dispose(); this.textures?.dispose(); this.renderer?.dispose(); if (this.styleBefore) document.documentElement.dataset.tableStyle = this.styleBefore; else delete document.documentElement.dataset.tableStyle; this.renderer = this.scene = null; }

    preparePauseSettings(settings) { for (const s of SCHEMA) { const v = settings[s.key] ?? s.default; s.positive ? requirePositiveNumber(v, s.label) : requireFiniteNumber(v, s.label, { minimum: s.domainMin }); } if (Number(settings.ballRadius ?? DEFAULTS.ballRadius) >= Number(settings.ropeLength ?? DEFAULTS.ropeLength)) throw new Error('The string must be longer than the ball radius.'); return settings; }
    static getSettingsSchema() { return SCHEMA.map(({ positive, ...s }) => ({ ...s, ...(positive && { domainMin: undefined }) })); }
    static getControlsSchema() { const A = (action, label, ...codes) => ({ action, label, defaultBindings: codes.map(code => ({ type: 'keyboard', code })) }); return [A('tiltLeft', 'Lean left', 'ArrowLeft', 'KeyA'), A('tiltRight', 'Lean right', 'ArrowRight', 'KeyD'), A('tiltUp', 'Lean away', 'ArrowUp', 'KeyW'), A('tiltDown', 'Lean towards you', 'ArrowDown', 'KeyS'), A('moveLeft', 'Hand left', 'KeyJ'), A('moveRight', 'Hand right', 'KeyL'), A('moveUp', 'Hand up', 'KeyI'), A('moveDown', 'Hand down', 'KeyK'), A('moveForward', 'Hand away', 'KeyU'), A('moveBack', 'Hand towards you', 'KeyO'), A('level', 'Set the straight pose of the phone', 'KeyC'), { action: 'restart', label: 'Play again', defaultBindings: [{ type: 'keyboard', code: 'Enter' }, { type: 'mouse', code: 0 }, { type: 'gamepad', code: 1 }] }]; }
}
