import { BaseGame } from '../../core/BaseGame.js';
import { requireFiniteNumber, requirePositiveNumber } from '../../core/SettingsValidation.js';
import { drawFigure } from '../../core/figure2d.js';
import { meadow } from '../../core/backdrop2d.js';
import { SANS, message, plate, stats } from '../../core/scenery2d.js';
import { DEFAULTS, WORLD, create, energyAngle, forecast, pivot, shouldSquat, step } from './model.js';

const VIEW = 8.4, PIT = 2.6; // visible height and start of the sand [m]
const LOOK = Object.freeze({ skin: '#eab68c', skinDark: '#c98f66', line: '#5a3320', hair: '#6b3a1c', top: '#d8432f', topDark: '#a52c1f', pants: '#34507c', pantsDark: '#263c60', shoes: '#f4efe2' });
const N = (key, label, group, more = {}) => ({ key, label, type: 'number', domainMin: 0, step: 0.05, default: DEFAULTS[key], group, ...more });
const SCHEMA = [
    N('pace', 'Game speed', 'Play', { positive: true }), N('swings', 'Swings before the jump (0 = any)', 'Play', { step: 1 }), { key: 'help', label: 'Show the pumping rhythm', type: 'toggle', default: true, group: 'Play' }, { key: 'path', label: 'Show the flight path', type: 'toggle', default: false, group: 'Play' },
    N('gravity', 'Gravity [m/s²]', 'Swing', { positive: true, step: 0.1 }), N('ropeLength', 'Rope length [m]', 'Swing', { domainMin: 2, step: 0.1 }), N('startAngle', 'Starting angle [°]', 'Swing', { domainMin: 1, domainMax: 90, step: 1 }), N('damping', 'Swing damping [1/s]', 'Swing', { step: 0.005 }),
    N('riderHeight', 'Rider height [m]', 'Rider', { domainMin: 0.8, domainMax: 3 }), N('squat', 'Depth of the squat (0–1)', 'Rider', { domainMax: 0.8 }), N('legSpeed', 'Speed of the legs [m/s]', 'Rider', { step: 0.1, positive: true }), N('jumpPush', 'Push when jumping [m/s]', 'Jump', { step: 0.1 }), N('tuck', 'Faster turning when tucked', 'Jump', { domainMin: 1, step: 0.1 }), N('twist', 'Turning by the arms [rad/s²]', 'Jump', { step: 0.1 }), N('airDrag', 'Air drag [1/m]', 'Jump', { step: 0.001 }),
];

export default class StandingSwingJumpGame extends BaseGame {
    init() { this.wantsPointerLock = false; this.best = 0; this.last = 0; this._loadBest(); this._new(); }

    _new() { const p = Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, Number(this.settings[k] ?? DEFAULTS[k])])); this.s = create(p); this.rest = 0; this.clock = 0; this.cam = 1.2; this.lift = 0; this.saved = false; this.overAt = 0; this.free = false; this.jumped = false; this.sand = []; this.hair = { x: 0, y: 0 }; this.trail = []; }

    async _loadBest() { try { const r = await this.app?.records?.getBest('standing-swing-jump', this.getRecordSettings(this.settings), 'distance'); this.best = Number(r?.results?.distance) || 0; } catch (error) { console.warn('Could not load the jump record:', error); } }

    update(dt) {
        const { input, s } = this, down = a => Boolean(input.isActionDown(a)); this.clock += dt; const squat = down('squat'); if (!squat) this.free = true;
        if (s.phase === 'over') { this.overAt += dt; if (this.overAt > 0.6 && (input.isActionJustDown('squat') || input.isActionJustDown('jump'))) { this.last = s.distance; this._new(); } this._follow(dt); return; }
        if (s.phase === 'ready' && !this.free && this.clock < 0.3) return; if (input.isActionJustDown('jump') && s.phase === 'swing') this.jumped = true;
        const control = { squat, jump: this.jumped, lean: (down('right') ? 1 : 0) - (down('left') ? 1 : 0) }; this.rest += Math.min(dt, 0.05) * s.p.pace;
        while (this.rest >= WORLD.step) { this.rest -= WORLD.step; step(s, WORLD.step, control); for (const e of s.events) this._event(e); } this._follow(dt);
    }

    _event(e) {
        const { s, audio } = this; if (e === 'bottom') { const v = Math.min(1, Math.abs(s.spin) / 3); audio.playTone(92 + v * 60, 0.22, 'sine', 0.05 + v * 0.1); } if (e === 'jump') { audio.playCard?.(0.5); audio.playTone(420, 0.18, 'triangle', 0.14); }
        if (e === 'land') { audio.playWood?.(0.7, 0.35); const r = Math.random; for (let i = 0; i < 46; i++) this.sand.push({ x: s.x + (r() - 0.5) * 0.5, y: 0.05, vx: s.vx * 0.28 * r() + (r() - 0.4) * 2.4, vy: 1 + r() * 3.4, r: 0.012 + r() * 0.03, t: 0 }); if (s.landing === 'clean') audio.playSuccess?.(); if (!this.saved) { this.saved = true; const distance = Math.round(s.distance * 100) / 100; this.record = distance > this.best; this.best = Math.max(this.best, distance); this.submitScore({ distance, flips: s.flips, landing: s.landing, height: Math.round(s.peak * 100) / 100, time: Math.round(s.time * 10) / 10 }); } }
    }

    _follow(dt) {
        const { s } = this, k = 1 - Math.exp(-dt * 3.4), air = s.phase === 'fly' || s.phase === 'over', gx = air ? Math.max(1.2, s.x + (s.phase === 'over' ? -0.8 : 1.2)) : 1.2 + s.x * 0.12; this.cam += (gx - this.cam) * k; this.lift += (Math.max(0, s.y - 5.9) - this.lift) * k; this.hair.x += (s.vx - this.hair.x) * 0.2; this.hair.y += (s.vy - this.hair.y) * 0.2; if (s.phase === 'fly' && (!this.trail.length || Math.hypot(s.x - this.trail.at(-1)[0], s.y - this.trail.at(-1)[1]) > 0.28)) this.trail.push([s.x, s.y]);
        for (const g of this.sand) { g.t += dt; g.vy -= 9.8 * dt; g.x += g.vx * dt; g.y += g.vy * dt; if (g.y < 0.02) { g.y = 0.02; g.vx = g.vy = 0; } } this.sand = this.sand.filter(g => g.t < 3);
    }

    /* ── Picture ────────────────────────────────────────────── */

    _ground(c, x1) {
        const g = c.createLinearGradient(0, 0.1, 0, -0.55); g.addColorStop(0, '#f1d79c'); g.addColorStop(1, '#c79a5b'); c.fillStyle = '#7a5531'; c.beginPath(); c.roundRect(PIT - 0.14, -0.62, 60, 0.7, 0.05); c.fill(); c.fillStyle = g; c.fillRect(PIT, -0.56, 60, 0.58); c.fillStyle = 'rgba(122,82,40,.25)'; for (let i = 0; i < 150; i++) { const x = PIT + ((i * 0.7548) % 1) * 24, y = -((i * 0.5698) % 1) * 0.5; if (x < x1) c.fillRect(x, y, 0.05, 0.014); }
        for (let m = Math.ceil(PIT); m < x1; m++) { c.strokeStyle = m % 5 ? 'rgba(96,60,28,.45)' : 'rgba(120,40,20,.85)'; c.lineWidth = m % 5 ? 0.018 : 0.035; c.beginPath(); c.moveTo(m, 0.02); c.lineTo(m - 0.12, -0.5); c.stroke(); }
    }
    _text(c, k, t, x, y, size, colour, align = 'center') { c.save(); c.translate(x, y); c.scale(1 / k, -1 / k); c.font = `600 ${size}px ${SANS}`; c.textAlign = align; c.fillStyle = colour; c.fillText(t, 0, 0); c.restore(); }
    _flag(c, k, x, colour, text) { c.strokeStyle = '#5a3d22'; c.lineWidth = 0.035; c.beginPath(); c.moveTo(x, -0.05); c.lineTo(x, 0.95); c.stroke(); c.fillStyle = colour; const f = Math.sin(this.clock * 3) * 0.03; c.beginPath(); c.moveTo(x, 0.95); c.quadraticCurveTo(x + 0.22, 0.97 + f, x + 0.44, 0.84 + f); c.quadraticCurveTo(x + 0.2, 0.76 - f, x, 0.72); c.fill(); this._text(c, k, text, x, 1.03, 10, '#4a2c12'); }

    _beam(c, a, b, w) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); c.save(); c.translate(...a); c.rotate(Math.atan2(dy, dx)); const g = c.createLinearGradient(0, w / 2, 0, -w / 2); g.addColorStop(0, '#d79a5a'); g.addColorStop(0.35, '#a96c36'); g.addColorStop(1, '#5a3418'); c.fillStyle = g; c.beginPath(); c.roundRect(-w * 0.3, -w / 2, l + w * 0.6, w, w * 0.3); c.fill(); c.strokeStyle = 'rgba(70,36,12,.35)'; c.lineWidth = 0.012; for (const u of [-0.2, 0.05, 0.25]) { c.beginPath(); c.moveTo(0, u * w); c.lineTo(l, u * w * 0.8); c.stroke(); } c.restore(); }

    _rider(c, s, seat, rope) {
        const H = s.p.riderHeight, q = s.squat, air = s.phase === 'fly' || s.phase === 'over', b = air ? s.body : s.angle, up = { x: -Math.sin(b), y: Math.cos(b) }, fwd = { x: Math.cos(b), y: Math.sin(b) }, P = (o, u, f) => ({ x: o.x + up.x * u + fwd.x * f, y: o.y + up.y * u + fwd.y * f });
        let hip, angle, hands, feet; if (!air) { hip = P(seat, H * (0.49 - 0.24 * q), -0.16 * q); angle = s.angle - 0.42 * q; feet = [P(seat, 0.055, 0.02), P(seat, 0.055, -0.05)]; const g = H * (0.76 - 0.12 * q), hold = rope(g); hands = [hold, { x: hold.x - up.x * 0.09, y: hold.y - up.y * 0.09 }]; }
        else if (s.phase === 'over' && s.landing !== 'clean') { const fall = s.landing === 'fall', f = s.vx < -0.2 ? -1 : 1; hip = { x: s.x, y: fall ? 0.2 : 0.4 }; angle = fall ? 0.9 * f : -0.45; feet = fall ? [{ x: s.x + 0.72, y: 0.12 }, { x: s.x + 0.66, y: 0.2 }] : [{ x: s.x + 0.32, y: 0.06 }, { x: s.x - 0.42, y: 0.07 }]; hands = fall ? [{ x: s.x - 0.5, y: 0.08 }, { x: s.x - 0.42, y: 0.1 }] : [{ x: s.x + 0.5, y: 0.1 }, { x: s.x + 0.35, y: 0.5 }]; }
        else if (s.phase === 'over') { hip = { x: s.x, y: H * 0.45 }; angle = 0.05; feet = [{ x: s.x + 0.16, y: 0.06 }, { x: s.x - 0.12, y: 0.06 }]; const w = Math.sin(this.clock * 9) * 0.06; hands = [{ x: s.x + 0.42, y: H * 1.02 + w }, { x: s.x - 0.42, y: H * 1.02 - w }]; }
        else { const com = { x: s.x, y: s.y }; hip = P(com, -H * 0.07 * (1 - q), -0.05 * q); angle = b - 0.75 * q; feet = [P(hip, -H * (0.475 - 0.24 * q), 0.1 + 0.18 * q), P(hip, -H * (0.465 - 0.24 * q), -0.08 + 0.2 * q)]; hands = q > 0.5 ? [P(hip, -0.12, 0.42), P(hip, -0.16, 0.36)] : [P(hip, H * 0.5, 0.42), P(hip, H * 0.46, -0.34)]; }
        drawFigure(c, { hip, angle, hands, feet, face: 1, hair: this.hair, elbow: air ? 1 : -1 }, LOOK, H);
    }

    render() {
        const { ctx: c, s } = this, w = this.w, h = this.h, k = h / VIEW, dy = this.lift * k, x0 = this.cam * k - w / 2, base = 0.9; c.setTransform(1, 0, 0, 1, 0, 0); meadow(c, w, h, { x: x0, lift: dy, t: this.clock }); c.setTransform(k, 0, 0, -k, w / 2 - this.cam * k, h - base * k + dy); const right = this.cam + w / k / 2 + 1; this._ground(c, right);
        for (let m = Math.ceil(PIT); m < right; m++) this._text(c, k, `${m}`, m - 0.16, -0.76, m % 5 ? 10 : 12, m % 5 ? '#e9f3cf' : '#fff3c9'); if (this.last && this.last > PIT) this._flag(c, k, this.last, '#7fa7d8', 'last'); if (this.best > PIT) this._flag(c, k, this.best, '#e0a92c', 'best');
        const Y = pivot(s.p), leg = Y * 0.36; c.fillStyle = 'rgba(30,50,12,.22)'; c.beginPath(); c.ellipse(0, -0.02, 2.1, 0.13, 0, 0, 6.3); c.fill(); this._beam(c, [-leg - 0.22, 0], [-0.16, Y + 0.1], 0.15); this._beam(c, [leg - 0.22, 0], [-0.16, Y + 0.1], 0.15);
        const l = s.p.ropeLength, flying = s.phase === 'fly' || s.phase === 'over'; if (flying) { this.seat ??= { a: s.angle, w: s.spin * 0.7 }; this.seat.w += (-9.81 / l * Math.sin(this.seat.a) - 0.5 * this.seat.w) / 60; this.seat.a += this.seat.w / 60; } else this.seat = null; const a = flying ? this.seat.a : s.angle, seat = { x: l * Math.sin(a), y: Y - l * Math.cos(a) }, rope = d => ({ x: seat.x - Math.sin(a) * d, y: seat.y + Math.cos(a) * d });
        if (!flying && this.settings.help !== false) { const top = Math.max(0.35, energyAngle(s)); c.lineCap = 'round'; for (const [from, to, col] of [[-top, top, 'rgba(255,255,255,.35)'], [-0.17, 0.17, 'rgba(255,206,84,.95)']]) { c.strokeStyle = col; c.lineWidth = 0.035; c.beginPath(); c.arc(0, Y, l + 0.2, from - Math.PI / 2, to - Math.PI / 2); c.stroke(); } }
        if (this.settings.path && s.phase === 'swing' && s.angle > 0.1 && s.spin > 0) { c.fillStyle = '#fff6cf'; for (const [x, y] of forecast(s).path) { c.beginPath(); c.arc(x, y, 0.03, 0, 6.3); c.fill(); } } this.trail.forEach(([x, y], i) => { c.globalAlpha = 0.15 + 0.5 * i / this.trail.length; c.fillStyle = '#fffdf0'; c.beginPath(); c.arc(x, y, 0.03, 0, 6.3); c.fill(); }); c.globalAlpha = 1;
        const line = off => { c.strokeStyle = '#6a4a2a'; c.lineWidth = 0.055; c.beginPath(); c.moveTo(off, Y); c.lineTo(seat.x + off, seat.y); c.stroke(); c.strokeStyle = '#d9b27a'; c.lineWidth = 0.026; c.stroke(); }; line(-0.05); if (!flying) this._rider(c, s, seat, rope); line(0.05); c.save(); c.translate(seat.x, seat.y); c.rotate(a); const g = c.createLinearGradient(0, 0.05, 0, -0.05); g.addColorStop(0, '#e2ab6c'); g.addColorStop(1, '#7b4a22'); c.fillStyle = g; c.beginPath(); c.roundRect(-0.27, -0.05, 0.54, 0.09, 0.03); c.fill(); c.restore();
        this._beam(c, [-leg + 0.22, 0], [0.16, Y + 0.1], 0.17); this._beam(c, [leg + 0.22, 0], [0.16, Y + 0.1], 0.17); c.fillStyle = '#6d4120'; c.beginPath(); c.arc(0, Y, 0.17, 0, 6.3); c.fill(); c.fillStyle = '#c58a4c'; c.beginPath(); c.arc(-0.02, Y + 0.03, 0.12, 0, 6.3); c.fill(); c.fillStyle = '#4d2c14'; c.beginPath(); c.arc(0, Y, 0.045, 0, 6.3); c.fill();
        if (flying) { const hgt = Math.max(0, 1 - s.y / 7); c.fillStyle = `rgba(80,48,18,${0.3 * hgt})`; c.beginPath(); c.ellipse(s.x, 0.01, 0.45, 0.06, 0, 0, 6.3); c.fill(); this._rider(c, s); } c.fillStyle = '#e3c184'; for (const q of this.sand) { c.globalAlpha = Math.min(1, 3 - q.t); c.beginPath(); c.arc(q.x, q.y, q.r, 0, 6.3); c.fill(); } c.globalAlpha = 1;
        c.setTransform(1, 0, 0, 1, 0, 0); const left = s.p.swings ? Math.max(0, s.p.swings - Math.floor(s.crossings / 2)) : '∞'; stats(c, flying ? [['Distance', `${Math.max(0, s.phase === 'over' ? s.distance : s.x).toFixed(2)} m`], ['Height', `${s.peak.toFixed(1)} m`], ['Best', `${this.best.toFixed(2)} m`]] : [['Swings left', left], ['Swing angle', `${Math.round(energyAngle(s) * 57.296)}°`], ['Best', `${this.best.toFixed(2)} m`]]);
        if (s.phase === 'swing' && this.settings.help !== false) { const should = shouldSquat(s), x = w / 2 - 78, y = h - 40; plate(c, x, y, 156, 24, 0.55); c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [i, t] of ['Squat', 'Stand'].entries()) { const on = should === !i; c.font = `${on ? 600 : 400} 11.5px ${SANS}`; c.fillStyle = on ? '#ffd873' : 'rgba(240,226,200,.45)'; c.fillText(t, x + 39 + i * 78, y + 12.5); } }
        if (s.phase === 'ready') message(c, w, h, 'Swing Jump', ['Hold Space to squat, let go to stand up.', 'Squat at the highest points and stand up quickly at the bottom.', 'Enter or the right mouse button jumps off.', 'In the air: squat turns you faster, ← → balances. Land on your feet.']);
        if (s.phase === 'over' && this.overAt > 0.6) message(c, w, h, `${s.distance.toFixed(2)} m`, [`${{ clean: 'Clean landing', stumble: 'Stumbled', fall: 'Fell over' }[s.landing]}${s.flips ? ` · ${s.flips} ${s.flips > 1 ? 'flips' : 'flip'}` : ''}${this.record && s.distance ? ' · your best jump' : ''}`, 'Space to swing again.']);
    }

    preparePauseSettings(settings) { for (const s of SCHEMA) if (s.type === 'number') { const v = settings[s.key] ?? s.default; s.positive ? requirePositiveNumber(v, s.label) : requireFiniteNumber(v, s.label, { minimum: s.domainMin, ...(s.domainMax !== undefined && { maximum: s.domainMax }) }); } return settings; }
    getRecordSettings(settings = this.settings) { return Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, Number(settings?.[k] ?? DEFAULTS[k])])); }
    static getSettingsSchema() { return SCHEMA.map(({ positive, ...s }) => ({ ...s, ...(positive && { domainMin: undefined }) })); }
    static getControlsSchema() { const key = (...codes) => codes.map(code => ({ type: 'keyboard', code })); return [{ action: 'squat', label: 'Squat (hold) / stand up', defaultBindings: [...key('Space'), { type: 'mouse', code: 0 }] }, { action: 'jump', label: 'Jump off', defaultBindings: [...key('Enter', 'ArrowUp'), { type: 'mouse', code: 2 }] }, { action: 'left', label: 'Turn backwards in the air', defaultBindings: key('ArrowLeft', 'KeyA') }, { action: 'right', label: 'Turn forwards in the air', defaultBindings: key('ArrowRight', 'KeyD') }]; }
}
