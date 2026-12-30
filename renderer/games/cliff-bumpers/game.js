/** Cliff Bumpers: push all the others off the rock; every level has better drivers. The web page (web/cliff-bumpers) uses this same code and overrides only `look`, `again` and `begin`. */
import { BaseGame } from '../../core/BaseGame.js';
import { InputManager } from '../../core/InputManager.js';
import { Overlay2D } from '../../core/overlay2d.js';
import { requireFiniteNumber } from '../../core/SettingsValidation.js';
import { Arena, DEFAULTS, MODEL, toggleLift, validateBumpers } from './rules.js';
import { Driver } from './driver.js';
import { PLACES, placeOf } from './places.js';
import { BumperView } from './view.js';

export const HOLD = 1.5;
const RESTART_DELAY = 0.8, NEXT_LEVEL = 2.6, CRASH_GAP = 0.07, FADE = 0.35; // HOLD: s before all start in the next level; then s after a fall in which keys are ignored; between two levels; between two sounds of hits; the picture fades before another place
const D = 73.42, brass = (...n) => n.map(k => D * 2 ** (k / 12)); // the notes of the tunes in semitones above a low D
const points = v => v ? v.toFixed(2) : '—';

export default class CliffBumpers extends BaseGame {
    init() {
        this.wantsPointerLock = false; this.preparePauseSettings(this.settings); this.volume = Number(this.settings.sfxVolume ?? 0.5); this.best = 0; this.arena = new Arena({ ...this.settings, bumps: 0 }); this.view = new BumperView(this.canvas, this.arena, this.look()); this.view.above = this.settings.camera === 'above'; this.overlay = new Overlay2D(); this._gauge(); this.reset(); this._loadBest(); this.audio.playRush().stop(); // the first sound takes a quarter of a second to prepare
    }
    /** The graphics to draw with; the level to try again after a fall; the start of a level. */
    look() { return this.settings.better; }
    again() { return 1; }
    begin(level) { if (level > 1) this._level(level); else this.reset(); }
    reset() { this.falling?.(); this.falling = null; this.total = 0; this.time = 0; this.record = false; this._level(1); this.phase = 'ready'; }
    /** Goes to a level, or to the start; when the place changes, the picture fades out first. */
    _go(level) { if (this.leaving) return; if (this.view.has(placeOf(level, this.settings.scenery))) { this._enter(level); return; } this.leaving = { level, left: FADE }; this.canvas.style.transition = `opacity ${FADE}s`; this.canvas.style.opacity = '0'; }
    _enter(level) { this.leaving = null; this.begin(level); this.view.update(this.arena, 0); this.view.render(); this.canvas.style.opacity = '1'; }
    _level(level) { this.arena = new Arena({ ...this.settings, bumps: 0 }, Math.random, level); this.drivers = new Map(); this.over = 0; this.view.reset(this.arena); this.phase = 'playing'; this.shown = 2.2; this.hold = level > 1 ? HOLD : 0; this.crashed = -1; }
    preparePauseSettings(settings) { validateBumpers(settings); requireFiniteNumber(settings.sfxVolume ?? 0.5, 'SFX volume', { minimum: 0, maximum: 1 }); return settings; }
    wantsPointerLockNow() { return false; }
    getRecordSettings(settings = this.settings) { const place = PLACES.find(p => p.key === settings.scenery); return { ...Object.fromEntries(Object.keys(DEFAULTS).map(k => [k, k === 'bumps' ? 0 : settings[k] ?? DEFAULTS[k]])), ...(place ? { scenery: place.key } : {}) }; } // a fixed place has an outline of its own
    async _loadBest() { try { const r = await this.app?.records?.getBest('cliff-bumpers', this.getRecordSettings(), 'score'); this.best = Math.max(this.best, Number(r?.results?.score) || 0); } catch (error) { console.warn('Could not load the Cliff Bumpers record:', error); } }

    pedals() {
        const on = a => this.input.isActionDown(a) ? 1 : 0; let throttle = on('bump_forward') - on('bump_back'), steer = on('bump_right') - on('bump_left'); const pad = [...(navigator.getGamepads?.() || [])].find(Boolean);
        if (pad) { if (!steer && Math.abs(pad.axes[0]) > 0.15) steer = pad.axes[0]; const t = (pad.buttons[7]?.value || 0) - (pad.buttons[6]?.value || 0); if (!throttle && Math.abs(t) > 0.1) throttle = t; } return { throttle, steer };
    }
    update(dt) {
        const A = this.arena, { throttle, steer } = this.pedals(), pressed = a => this.input.isActionJustDown(a), start = pressed('bump_start'), turbo = this.input.isActionDown('bump_turbo'), lift = pressed('bump_lift'); if (pressed('bump_camera')) { this.view.above = !this.view.above; this.view.look = null; }
        if (this.phase === 'ready' && (start || turbo || lift || throttle || steer)) { this.phase = 'playing'; this.shown = 0; }
        if (this.hold > 0 && this.phase === 'playing') { const n = Math.ceil(this.hold * 2); this.hold -= dt; if (Math.ceil(this.hold * 2) < n) this.audio.playTone(this.hold > 0 ? 440 : 880, this.hold > 0 ? 0.09 : 0.3, 'triangle', 0.22 * this.volume); } // all of them start at the same signal
        else if (this.phase !== 'ready') {
            if (!A.dead) { const p = A.player; p.throttle = throttle; p.steer = steer; if (turbo && !p.boost && p.air > 0) this.audio.playAirBlast(0.7 * this.volume); p.boost = turbo; if (lift && !toggleLift(p) || turbo && p.spent && !this.empty) this.audio.playTone(150, 0.07, 'triangle', 0.12 * this.volume); this.empty = p.spent; } const before = A.knocked;
            for (const c of A.cars) if (c !== A.player) { let d = this.drivers.get(c); if (!d) this.drivers.set(c, d = new Driver()); const jet = c.boost || c.burst > 0; d.update(A, c, dt); if (!jet && c.air > 0 && (c.boost || c.burst > 0)) this.audio.playAirBlast(0.4 * this.volume / (1 + Math.hypot(c.x - A.player.x, c.z - A.player.z) / 7)); }
            A.step(dt); this._hits(A); if (A.knocked > before) { this.audio.playBeep(740, 0.09, 0.3 * this.volume); this.audio.playTone(1110, 0.16, 'triangle', 0.22 * this.volume); }
            if (A.guards && A.guards.rams !== this.rams) { if (A.guards.rams > (this.rams || 0)) { this.audio.playTone(310, 0.16, 'sawtooth', 0.12 * this.volume); this.audio.playTone(465, 0.24, 'triangle', 0.2 * this.volume); } this.rams = A.guards.rams; }
            if (A.giant) { const g = A.giant, near = this.volume / (1 + Math.hypot(g.x - A.player.x, g.z - A.player.z) / 40); if (g.roars > (this.roars || 0)) this.audio.playGrowl(near); if (g.throws > (this.throws || 0)) { this.audio.playWhoosh(0.8 * near, 0.5); this.audio.playGrowl(0.6 * near, 1.35); } this.roars = g.roars; this.throws = g.throws; }
            if (this.phase === 'playing') { this.time += dt; this.shown = Math.max(0, this.shown - dt); if (A.dead) this._fall(); else if (A.won) this._won(); }
        }
        if (this.leaving && (this.leaving.left -= dt) < 0) { this._enter(this.leaving.level); this._sound(); this._air(); return; }
        if (this.phase === 'won' && (this.over += dt) > NEXT_LEVEL) this._go(A.level + 1);
        if (this.phase === 'over') { this.over += dt; if ((start || lift) && this.over > RESTART_DELAY) this._go(this.again()); } this.view.update(this.arena, dt); this._sound(); this._air();
    }
    _hits(A) {
        let loud = null, most = 0; for (const h of A.hits) {
            this.view.hit(h); const mine = h.p === A.player || h.q === A.player || h.landed === A.player || h.sunk === A.player, d = Math.hypot(h.x - A.player.x, h.z - A.player.z), near = mine ? 1 : 0.55 / (1 + d / 7); if (h.sunk) { const into = A.place.into; if (mine) { const at = Math.max(0.3, 2.1 - this.over); this.audio.playLanding(into, this.volume); this.audio.playBrass(this.record ? [[at, 0.3, 0.8, ...brass(12, 19)], [at + 0.3, 1.1, 1, ...brass(12, 16, 19, 24)]] : [[at, 1.8, 0.9, ...brass(-12, 0, 3)]], this.volume); } else this.audio.playLanding(into, 0.35 * this.volume); continue; }
            const v = Math.min(1, h.power / 9) * near; if (v > most) { most = v; loud = h; } if (mine) this.view.knock(h.power);
        }
        // Cars that push each other touch in every step; only the hardest hit of a moment is heard.
        if (loud && most > 0.03 && (this.view.clock - this.crashed > CRASH_GAP || most > 1.6 * this.crashPower)) { this.crashed = this.view.clock; this.crashPower = most; if (loud.landed) { this.audio.playTone(62, 0.16, 'sine', 0.8 * most * this.volume); this.audio.playPlasticImpact(0.5 * most * this.volume); } else this.audio.playCrash(most ** 0.7 * this.volume, Math.min(1, loud.power / 11)); }
    }
    _won() { this.phase = 'won'; this.over = 0; this.total += this.arena.knocked; this.audio.playBrass([[0, 0.13, 0.8, ...brass(12, 19)], [0.15, 0.13, 0.8, ...brass(12, 19)], [0.3, 0.13, 0.9, ...brass(16, 19)], [0.45, 0.9, 1, ...brass(12, 19, 24, 28)]], this.volume); }
    _fall() {
        const A = this.arena; this.phase = 'over'; this.over = 0; this.total += A.knocked; const score = Number(A.score.toFixed(3)); this.record = score > this.best; this.best = Math.max(this.best, score); this.falling = this.audio.playFall(this.volume, A.place.steps ? 1 : Math.max(1, 0.43 * Math.sqrt(A.place.deep))); this.audio.playBrass([[0, 0.28, 0.9, ...brass(12, 15, 19)], [0.32, 0.28, 0.9, ...brass(11, 14, 18)], [0.64, 1.2, 1, ...brass(7, 10, 14)]], this.volume); this.submitScore({ score, level: A.level, knocked: this.total, seconds: Number(this.time.toFixed(1)) });
    }
    /** Hum of the motor, the hiss of the jets and the tyres of the player; the tyres of the others from afar; the air of the place, and the volcanoes. */
    _sound() {
        if (this.phase !== 'playing' && this.phase !== 'won') { this._quiet(); return; } this.hum ||= this.audio.playRush(); this.hiss ||= this.audio.playRush(); const p = this.arena.player, v = Math.hypot(p.vx, p.vz) / this.arena.topSpeed, fly = p.air > 0 && p.glide ? 0.5 : 0, blow = p.jet ? 0.9 : 0; this.hum.set(this.volume * (0.05 + 0.14 * Math.min(1.5, v)) * (p.y > 0 ? 0.3 : 1), 90 + 210 * Math.min(2, v)); this.hiss.set(this.volume * Math.max(fly, blow), blow ? 2100 : 1500); this.skid ||= this.audio.playSkid(); const own = this.view.slip, other = 0.5 * this.view.noise, still = this.phase === 'won' ? 0.4 : 1; this.skid.set(0.8 * this.volume * still * Math.max(own, other) ** 1.3, 720 + 330 * Math.min(1.4, v) + 120 * own); const [loud, pitch] = this.arena.place.air, t = this.view.clock; this.wind ||= this.audio.playRush(); this.wind.set(this.volume * loud * (1 + 0.35 * Math.sin(t * 0.5) + 0.2 * Math.sin(t * 1.3)), pitch * (1 + 0.12 * Math.sin(t * 0.37))); const event = this.view.scenery.event; if (event === 'eruption') this.audio.playRumble(0.3 * this.volume, 5); else if (event) this.audio.playRumble(0.14 * this.volume, 2.6);
    }
    /** Compressed air left in the tank. */
    _gauge() { const g = this.gauge = document.createElement('div'); g.style.cssText = 'position:fixed;left:50%;bottom:16px;width:220px;margin-left:-110px;z-index:761;pointer-events:none;font:10px system-ui,sans-serif;color:#cfd8ea;text-align:center;letter-spacing:.03em'; g.innerHTML = `<div style="position:relative;height:5px;border-radius:3px;background:rgba(10,14,26,.7);overflow:hidden;margin-bottom:3px"><i style="position:absolute;inset:0;transform-origin:left;background:#dfeaff"></i></div><span></span>`; g.lastChild.textContent = `Hold ${this._name('bump_turbo')} turbo · ${this._name('bump_lift')} fly / land`; document.body.appendChild(g); this.bar = g.querySelector('i'); }
    _air() { const p = this.arena.player; this.bar.style.transform = `scaleX(${p.air.toFixed(3)})`; this.bar.style.background = p.air * this.arena.tank > 0.25 ? '#dfeaff' : '#ff9a6a'; }
    _quiet() { this.hum?.stop(); this.hiss?.stop(); this.skid?.stop(); this.wind?.stop(); this.hum = this.hiss = this.skid = this.wind = null; }
    onPause() { this._quiet(); this.falling?.(); this.falling = null; }

    rows() { const A = this.arena; return [['Level', A.level], ['Knocked off', `${A.knocked} / ${A.others}`], ['Still there', A.others - A.cars.filter((c, i) => i && c.state === 'fall').length], ['Score', points(A.score)], ['Best', points(this.best)]]; }
    _name(action) { const b = this.input._bindings[action]?.[0]; return !b ? '—' : ['Space', 'Enter'].includes(b.code) ? b.code : b.code.startsWith('Shift') ? 'Shift' : InputManager.bindingName(b); }
    note() {
        const A = this.arena; if (this.phase === 'ready') return ['Cliff Bumpers', ['↑ ↓ or W S drive and reverse, ← → or A D steer.', `Hold ${this._name('bump_turbo')}: turbo with compressed air. ${this._name('bump_lift')}: take off and land.`, `Push all the others off the rock to win the level. ${this._name('bump_camera')} changes the view.`]];
        if (this.phase === 'won') return [`Level ${A.level} won`, [`${A.knocked} of ${A.others} knocked off by you`]]; if (this.phase === 'playing' && this.shown > 0) return [`Level ${A.level} · ${A.place.name}`, [A.skill <= 10 ? `Drivers of skill ${Number(A.skill.toFixed(1))}` : 'Drivers of skill 10 with faster tanks', ...(A.guards ? ['Stay near the others: the patrol rams whoever drives away.'] : [])]];
        if (this.phase === 'over' && this.over > 0.9) return [this.record ? `New record: ${points(A.score)}` : `Score ${points(A.score)}`, [`Level ${A.level}, ${A.knocked} of ${A.others} knocked off`, `${this._name('bump_lift')} or ${this._name('bump_start')} to try again.`]]; return null;
    }
    render() { if (!this.view) return; this.view.render(); this.overlay.show(this.rows(), this.note()); }
    onResize(w, h) { this.view?.resize(w, h); }
    destroy() { this.onPause(); this.canvas.style.opacity = this.canvas.style.transition = ''; this.overlay?.dispose(); this.gauge?.remove(); this.view?.dispose(); this.view = null; this.drivers?.clear(); }

    static getSettingsSchema() {
        const d = DEFAULTS, n = (key, label, min, max, step) => ({ key, label, type: 'number', min, max, step, default: d[key] });
        return [
            { key: 'better', label: 'Better Graphics (strong graphics card)', type: 'toggle', default: false },
            n('radius', 'Arena Size (m)', 5, 60, 1), n('carLength', 'Car Length (m)', 0.8, 8, 0.1), n('carWidth', 'Car Width (m)', 0.8, 8, 0.1), { ...n('cars', 'Number of Cars (with you)', 2, MODEL.maxCars, 1), domainStep: 1 }, n('skill', 'Opponent Skill in Level 1 (1–10)', 1, 10, 0.5), n('skillStep', 'Skill Added per Level', 0, 5, 0.25), n('friction', 'Tyre Friction (0.05 ice, 1 asphalt)', 0.05, 20, 0.05), n('thrust', 'Turbo Thrust (m/s²)', 2, 150, 1), n('tank', 'Air Tank (s of turbo)', 0.1, 30, 0.1), n('refill', 'Air Tank Refill Time (s)', 0.5, 60, 0.5), n('height', 'Flying Height (m)', 0.5, 8, 0.1),
            n('topSpeed', 'Top Speed (m/s)', 3, 25, 0.5), n('bounce', 'Bounciness', 0, 1, 0.05), { key: 'scenery', label: 'Place', type: 'select', options: [{ value: 'levels', label: 'Another one in every level' }, ...PLACES.map(p => ({ value: p.key, label: p.name }))], default: 'levels' }, { key: 'camera', label: 'Camera', type: 'select', options: [{ value: 'behind', label: 'Behind the car' }, { value: 'above', label: 'Whole arena' }], default: 'behind' }, { key: 'sfxVolume', label: 'SFX Volume', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
        ];
    }
    static getControlsSchema() {
        const move = (action, label, arrow, key, pad) => ({ action, label, defaultBindings: [{ type: 'keyboard', code: arrow }, { type: 'keyboard', code: key }, { type: 'gamepad', code: pad }] });
        return [move('bump_forward', 'Drive Forward', 'ArrowUp', 'KeyW', 12), move('bump_back', 'Brake / Reverse', 'ArrowDown', 'KeyS', 13), move('bump_left', 'Steer Left', 'ArrowLeft', 'KeyA', 14), move('bump_right', 'Steer Right', 'ArrowRight', 'KeyD', 15), { action: 'bump_turbo', label: 'Turbo (Hold)', defaultBindings: [{ type: 'keyboard', code: 'ShiftLeft' }, { type: 'keyboard', code: 'ShiftRight' }, { type: 'gamepad', code: 2 }] }, { action: 'bump_lift', label: 'Take Off / Land', defaultBindings: [{ type: 'keyboard', code: 'Space' }, { type: 'gamepad', code: 0 }] }, { action: 'bump_camera', label: 'Change View', defaultBindings: [{ type: 'keyboard', code: 'KeyC' }, { type: 'gamepad', code: 3 }] }, { action: 'bump_start', label: 'Start / Again', defaultBindings: [{ type: 'keyboard', code: 'Enter' }, { type: 'gamepad', code: 9 }] }];
    }
}
