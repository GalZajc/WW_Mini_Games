/** Ice Run: a bobsled on a random ice track, scored by how far behind the computed perfect run it finishes. */
import { BaseGame } from '../../core/BaseGame.js';
import { InputManager } from '../../core/InputManager.js';
import { Overlay2D } from '../../core/overlay2d.js';
import { requireFiniteNumber } from '../../core/SettingsValidation.js';
import { DEFAULTS, Sled, Track, validateIceRun } from './physics.js';
import { solve } from './perfect.js';
import { IceView } from './view.js';

const BUDGET = 9; // ms of every frame for computing the perfect run
const RESTART_DELAY = 0.5;
const gap = v => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)} s`;

export default class IceRun extends BaseGame {
    init() {
        this.wantsPointerLock = false; this.preparePauseSettings(this.settings); this.volume = Number(this.settings.sfxVolume ?? 0.5); this.best = null; this.view = new IceView(this.canvas); this.overlay = new Overlay2D(); this.newTrack(); this._loadBest(); this.audio.playRush().stop(); // the first sound takes a quarter of a second to prepare
    }
    preparePauseSettings(settings) { validateIceRun(settings); requireFiniteNumber(settings.sfxVolume ?? 0.5, 'SFX volume', { minimum: 0, maximum: 1 }); return settings; }
    wantsPointerLockNow() { return false; }
    getRecordSettings(settings = this.settings) { const { sfxVolume, ...rest } = settings; return rest; }

    /** Track number 0 means another one every time; any other number always gives the same track. */
    newTrack() {
        const number = Math.round(Number(this.settings.trackNumber ?? 0)); if (!this.track || !number) { this.track = new Track(this.settings, number || 1 + Math.floor(Math.random() * 999999)); this.view.setTrack(this.track); this.perfect = null; this.solver = solve(this.track); }
        this.view.reset(); this.sled = new Sled(this.track); this.phase = 'ready'; this.eager = false; this.behind = 0; this.record = false; this.over = 0;
    }
    async _loadBest() {
        try { const r = await this.app?.records?.getBest('ice-run', this.getRecordSettings(), 'behind', 'min'); const v = r ? Number(r.results.behind) : NaN; if (Number.isFinite(v) && (this.best === null || v < this.best)) this.best = v; }
        catch (error) { console.warn('Could not load the Ice Run record:', error); }
    }
    /** The perfect run is computed in small pieces, so the picture stays smooth. */
    _solve() {
        if (!this.solver) return; const end = performance.now() + BUDGET; do { const r = this.solver.next(); if (r.done) { this.perfect = r.value; this.solver = null; if (this.settings.showLine) this.view.setLine(this.perfect); } } while (this.solver && performance.now() < end);
    }

    steering() {
        const on = a => this.input.isActionDown(a) ? 1 : 0, keys = on('ice_right') - on('ice_left'); if (keys) return keys;
        const stick = [...(navigator.getGamepads?.() || [])].find(Boolean)?.axes[0] ?? 0; return Math.abs(stick) > 0.12 ? stick : 0;
    }
    update(dt) {
        this._solve(); const start = this.input.isActionJustDown('ice_start'), wish = this.steering();
        if (this.phase === 'ready') { if (start) this.eager = true; if (this.eager && this.perfect) { this.phase = 'playing'; this.audio.playWhoosh(0.5 * this.volume, 0.5); } }
        else if (this.phase === 'playing') {
            this.sled.step(dt, wish); this.behind = this.sled.time - this._clock(this.sled.s);
            if (this.sled.out) { this.phase = 'out'; this.over = 0; this.view.throwOut(this.sled); this.audio.playExplosion(0.3 * this.volume); this.audio.playWhoosh(0.8 * this.volume, 0.7); }
            else if (this.sled.finished) this._finish();
        } else { this.over += dt; if (this.phase === 'done') this._coast(dt); if (start && this.over > RESTART_DELAY) this.newTrack(); }
        if (this.view.update(this.sled, dt, this.phase === 'playing')) this.audio.playExplosion(0.35 * this.volume); this._sound();
    }
    _clock(s) { const c = this.perfect.clock, i = Math.max(0, Math.min(c.length - 2, Math.floor(s))); return c[i] + (c[i + 1] - c[i]) * Math.min(1, s - i); }
    _finish() {
        this.phase = 'done'; this.over = 0; this.behind = this.sled.finished - this.perfect.time; const behind = Number(this.behind.toFixed(3)); this.record = this.best === null || behind < this.best; if (this.record) this.best = behind; if (this.record) this.audio.playSuccess(); else this.audio.playBeep(880, 0.2, 0.3 * this.volume);
        this.submitScore({ behind, percent: Number((100 * this.behind / this.perfect.time).toFixed(2)), seconds: Number(this.sled.finished.toFixed(3)), perfect: Number(this.perfect.time.toFixed(3)), track: this.track.seed });
    }
    /** After the finish the sled runs out uphill and stops. */
    _coast(dt) { const s = this.sled; s.finished = 0; const v = s.v; if (v > 1 && s.s < this.track.n - 12) { s.step(dt, -s.phi * 1.4 - s.w * 0.4); s.v = Math.max(0.5, s.v - 5 * dt); s.out = false; } else s.v = s.w = 0; s.finished = this.behind + this.perfect.time; }
    _sound() {
        const speed = this.phase === 'playing' || this.phase === 'done' ? this.sled.speed : 0; if (!this.rush) { if (this.phase !== 'playing') return; this.rush = this.audio.playRush(); }
        const load = Math.min(2, Math.max(0, this.sled.N / 25)); this.rush.set(this.volume * Math.min(1, speed / 32) ** 1.5 * (0.5 + 0.18 * load + 0.25 * Math.abs(this.sled.u)), 130 + speed * 17 + 140 * Math.abs(this.sled.u));
    }
    onPause() { this.rush?.stop(); this.rush = null; }

    rows() { const rows = [['Time', `${(this.phase === 'done' ? this.sled.finished : this.sled.time).toFixed(2)} s`], ['Behind', gap(this.behind)], ['Best', this.best === null ? '—' : gap(this.best)], ['Speed', `${(this.sled.speed * 3.6).toFixed(0)} km/h`], ['To go', `${Math.max(0, this.track.length - this.sled.s).toFixed(0)} m`]]; return rows; }
    _name(action) { const b = this.input._bindings[action]?.[0]; return b ? InputManager.bindingName(b) : '—'; }
    note() {
        const again = Number(this.settings.trackNumber) ? 'Space for the same track again.' : 'Space for a new track.';
        if (this.phase === 'ready') return ['Ice Run', ['← → or A D steer. Every bit of steering costs speed.', 'In a curve the sled climbs the wall; too high and it flies out.', !this.perfect ? 'Computing the perfect run…' : `Perfect run: ${this.perfect.time.toFixed(2)} s. Space to start.`]];
        if (this.phase === 'out') return this.over > 1.1 ? ['Thrown out!', [`After ${this.sled.s.toFixed(0)} m at ${(this.sled.speed * 3.6).toFixed(0)} km/h`, again]] : null;
        if (this.phase === 'done') return [this.record ? `New record: ${gap(this.behind)}` : `Behind perfect: ${gap(this.behind)}`, [`Your time ${this.sled.finished.toFixed(2)} s, perfect run ${this.perfect.time.toFixed(2)} s (+${(100 * this.behind / this.perfect.time).toFixed(1)} %)`, again]];
        return null;
    }
    render() { if (!this.view) return; this.view.render(); this.overlay.show(this.rows(), this.note()); }
    onResize(w, h) { this.view?.resize(w, h); }
    destroy() { this.rush?.stop(); this.rush = null; this.solver = null; this.overlay?.dispose(); this.view?.dispose(); this.view = null; }

    static getSettingsSchema() {
        const d = DEFAULTS, n = (key, label, min, max, step) => ({ key, label, type: 'number', min, max, step, default: d[key] });
        return [
            { ...n('trackNumber', 'Track Number (0 = new every time)', 0, 999999, 1), domainStep: 1 }, n('length', 'Track Length (m)', 200, 5000, 100), n('slope', 'Slope (%)', 2, 25, 0.5), n('tightness', 'Curve Force (g)', 0.5, 6, 0.1),
            n('startSpeed', 'Start Speed (m/s)', 3, 30, 1), n('steering', 'Steering Force (m/s²)', 1, 20, 0.5), n('friction', 'Ice Friction', 0, 0.05, 0.001), { key: 'showLine', label: 'Show Perfect Line', type: 'toggle', default: d.showLine }, { key: 'sfxVolume', label: 'SFX Volume', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
        ];
    }
    static getControlsSchema() {
        return [
            { action: 'ice_left', label: 'Steer Left', defaultBindings: [{ type: 'keyboard', code: 'ArrowLeft' }, { type: 'keyboard', code: 'KeyA' }, { type: 'gamepad', code: 14 }] }, { action: 'ice_right', label: 'Steer Right', defaultBindings: [{ type: 'keyboard', code: 'ArrowRight' }, { type: 'keyboard', code: 'KeyD' }, { type: 'gamepad', code: 15 }] },
            { action: 'ice_start', label: 'Start / Again', defaultBindings: [{ type: 'keyboard', code: 'Space' }, { type: 'keyboard', code: 'Enter' }, { type: 'gamepad', code: 0 }] },
        ];
    }
}
