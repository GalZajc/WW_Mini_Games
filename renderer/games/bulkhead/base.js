/** What the 3D and the 2D version of Bulkhead have in common: keys, phases, records and settings. */
import { BaseGame } from '../../core/BaseGame.js';
import { InputManager } from '../../core/InputManager.js';
import { requireFiniteNumber } from '../../core/SettingsValidation.js';
import { GRID_DEFAULTS, GridFlight, validateGrid } from './rules.js';

const ACTIONS = Object.freeze({ grid_left: 'left', grid_right: 'right', grid_up: 'up', grid_down: 'down', grid_dash: 'dash', grid_turbo: 'turbo', grid_roll_left: 'rollLeft', grid_roll_right: 'rollRight', grid_yaw_left: 'yawLeft', grid_yaw_right: 'yawRight', grid_tip_away: 'tipAway', grid_tip_back: 'tipBack' });
const RESTART_DELAY = 0.35; // s after a crash in which keys are ignored

export class GridFlightBase extends BaseGame {
    /** Settings that do not change the difficulty and therefore do not split the records. */
    static nonRecordSettings = ['das', 'arr', 'turbo', 'dashTime', 'sfxVolume', 'showAim'];
    static flat = false;
    static body = 'the cube';
    static defaults = GRID_DEFAULTS;

    init() {
        this.preparePauseSettings(this.settings); this.wantsPointerLock = false;
        this.volume = Number(this.settings.sfxVolume ?? 0.5); this.showAim = this.settings.showAim ?? true;
        this.best = 0; this.stopped = false; this.keys = [];
        this._keyDown = e => { if (!e.repeat) this._key(e, true); }; this._keyUp = e => this._key(e, false); this._blur = () => this.flight?.releaseAll();
        window.addEventListener('keydown', this._keyDown); window.addEventListener('keyup', this._keyUp); window.addEventListener('blur', this._blur);
        this.reset(); this.build(); this._loadBest();
    }
    reset() {
        this.flight = this._flight(); this.phase = 'ready'; this.record = false; this.deadFor = 0; this.keys.length = 0;
        this.viewX = this.flight.x; this.viewZ = this.flight.z; this.clock = 0;
    }
    _flight() { return new GridFlight({ ...this.settings, flat: this.constructor.flat }); }
    /** Same settings again: only the flight starts anew, the scene stays. */
    restart() { this.reset(); this.onReset(); }
    build() {} onReset() {} onCrash() {} dispose() {}

    preparePauseSettings(settings) {
        validateGrid(settings, { flat: this.constructor.flat });
        requireFiniteNumber(settings.sfxVolume ?? 0.5, 'SFX volume', { minimum: 0, maximum: 1 });
        return settings;
    }
    wantsPointerLockNow() { return false; }

    async _loadBest() {
        try { const r = await this.app?.records?.getBest('bulkhead', this.settings, 'score'); this.best = Math.max(this.best, Number(r?.results?.score) || 0); }
        catch (error) { console.warn('Could not load the Bulkhead record:', error); }
    }

    /* Keyboard events keep their own time stamps, so clicks count to the millisecond and none is lost between two frames. */
    _key(event, down) {
        if (this.stopped) return;
        for (const [action, direction] of Object.entries(ACTIONS)) {
            const bound = (this.input._bindings[action] || []).some(b => b.type === 'keyboard' && (b.match === 'key' && b.key ? b.key.toLowerCase() === event.key?.toLowerCase() : b.code === event.code));
            if (bound) { this.keys.push({ direction, down, at: event.timeStamp }); return; }
        }
    }
    /** Buttons of a gamepad or mouse, checked once per frame. */
    _buttons() {
        for (const [action, direction] of Object.entries(ACTIONS)) for (const b of this.input._bindings[action] || []) {
            if (b.type === 'keyboard') continue; const now = performance.now();
            if (this.input._isJustDown(b)) this.keys.push({ direction, down: true, at: now });
            if (this.input._isJustUp(b)) this.keys.push({ direction, down: false, at: now });
        }
    }

    update(dt) {
        this._buttons(); const now = performance.now(), start = this.input.isActionJustDown('grid_start'), waiting = this.phase !== 'playing';
        let events = this.keys.splice(0).map(e => ({ ...e, t: Math.max(0, Math.min(dt, dt - (now - e.at) / 1000)) }));
        if (this.phase === 'ready' && (start || events.some(e => e.down))) this.phase = 'playing';
        // The key that starts the flight must not dash at the same time.
        if (waiting) events = events.filter(e => e.direction !== 'dash');
        if (this.phase === 'playing') {
            const { score, moves, dashing } = this.flight; this.flight.step(dt, events);
            if (this.flight.dashing && !dashing) this.audio.playWhoosh(this.volume, Math.max(0.3, Math.min(0.6, this.flight.dashTime * 1.1)));
            if (this.flight.moves !== moves) this.audio.playTone(520, 0.03, 'triangle', 0.16 * this.volume);
            if (this.flight.score !== score) this.audio.playBeep(660 + 40 * (this.flight.score % 8), 0.06, 0.24 * this.volume);
            if (this.flight.score > this.best) { this.best = this.flight.score; this.record = true; }
            if (this.flight.dead) this._crash();
        } else if (this.phase === 'dead') { this.deadFor += dt; if (start && this.deadFor > RESTART_DELAY) this.restart(); }
        const k = 1 - Math.exp(-dt * 42); this.viewX += (this.flight.x - this.viewX) * k; this.viewZ += (this.flight.z - this.viewZ) * k; this.clock += dt;
    }
    _crash() {
        const f = this.flight; this.phase = 'dead'; this.deadFor = 0; this.crashSound();
        this.submitScore({ score: f.score, topSpeed: Number(f.base.toFixed(2)), seconds: Number(f.time.toFixed(2)) }); this.onCrash();
    }

    crashSound() { this.audio.playTone(130, 0.28, 'sawtooth', 0.3 * this.volume); }

    onPause() { this.stopped = true; this.keys.length = 0; this.flight?.releaseAll(); }
    onResume() { this.stopped = false; }
    destroy() {
        window.removeEventListener('keydown', this._keyDown); window.removeEventListener('keyup', this._keyUp); window.removeEventListener('blur', this._blur);
        this.dispose(); this.flight = null;
    }

    rows() { return [['Walls', this.flight.score], ['Best', this.best], ['Speed', `${this.flight.base.toFixed(1)} /s`]]; }
    _name(action) { const b = this.input._bindings[action]?.[0]; return !b ? '—' : b.code === 'Space' ? 'Space' : InputManager.bindingName(b); }
    turnNote() { return []; }
    note() {
        const keys = this.constructor.flat ? '← →' : '← → ↑ ↓';
        if (this.phase === 'ready') return [this.constructor.title, [`${keys} move ${this.constructor.body} by one cell${this.flight.holdRepeat ? '; hold to repeat' : ''}.`, ...this.turnNote(), ...(this.flight.holdRepeat ? [`Hold ${this._name('grid_turbo')} for turbo.`] : []), `${this._name('grid_dash')} dashes to the next hole.`, 'Space or an arrow starts.']];
        if (this.phase === 'dead') return [this.record ? `New record: ${this.flight.score}` : `Walls: ${this.flight.score}`, [`Speed ${this.flight.base.toFixed(1)} cells/s after ${this.flight.time.toFixed(1)} s`, 'Space to try again.']];
        return null;
    }

    static getSettingsSchema() {
        const d = this.defaults;
        return [
            { key: 'cols', label: this.flat ? 'Columns' : 'Grid Width', type: 'number', min: this.flat ? 2 : 1, max: 40, step: 1, domainStep: 1, default: d.cols },
            ...(this.flat ? [] : [{ key: 'rows', label: 'Grid Height', type: 'number', min: 1, max: 40, step: 1, domainStep: 1, default: d.rows }]),
            { key: 'startSpeed', label: 'Starting Speed (cells/s)', type: 'number', min: 1, max: 60, step: 1, default: d.startSpeed },
            { key: 'acceleration', label: 'Acceleration (cells/s²)', type: 'number', min: 0, max: 5, step: 0.05, default: d.acceleration },
            { key: 'gapMin', label: 'Min Wall Distance (cells)', type: 'number', min: 2, max: 200, step: 1, default: d.gapMin },
            { key: 'gapMax', label: 'Max Wall Distance (cells)', type: 'number', min: 2, max: 200, step: 1, default: d.gapMax },
            { key: 'wallThickness', label: 'Wall Thickness (cells)', type: 'number', min: 0.1, max: 5, step: 0.1, default: d.wallThickness },
            { key: 'holdRepeat', label: 'Hold to Repeat (DAS/ARR)', type: 'toggle', default: d.holdRepeat },
            { key: 'das', label: 'DAS (ms)', type: 'number', min: 0, max: 400, step: 10, default: d.das },
            { key: 'arr', label: 'ARR (ms)', type: 'number', min: 0, max: 200, step: 5, default: d.arr },
            { key: 'turbo', label: 'Turbo Multiplier', type: 'number', min: 1, max: 10, step: 0.5, default: d.turbo },
            { key: 'dashTime', label: 'Dash Time (ms)', type: 'number', min: 50, max: 1500, step: 50, default: d.dashTime },
            { key: 'showAim', label: 'Light Beams', type: 'toggle', default: true },
            { key: 'sfxVolume', label: 'SFX Volume', type: 'range', min: 0, max: 1, step: 0.05, default: 0.5 },
        ];
    }
    static getControlsSchema() {
        const move = (action, label, code, pad) => ({ action, label, defaultBindings: [{ type: 'keyboard', code }, { type: 'gamepad', code: pad }] });
        return [
            move('grid_left', 'Left', 'ArrowLeft', 14), move('grid_right', 'Right', 'ArrowRight', 15),
            ...(this.flat ? [] : [move('grid_up', 'Up', 'ArrowUp', 12), move('grid_down', 'Down', 'ArrowDown', 13)]),
            move('grid_dash', 'Dash to Next Hole', 'Space', 2), { action: 'grid_turbo', label: 'Turbo (hold)', defaultBindings: [{ type: 'keyboard', code: 'KeyR' }, { type: 'keyboard', code: 'ShiftLeft' }, { type: 'gamepad', code: 5 }] },
            { action: 'grid_start', label: 'Start / Again', defaultBindings: [{ type: 'keyboard', code: 'Space' }, { type: 'keyboard', code: 'Enter' }, { type: 'gamepad', code: 0 }] },
        ];
    }
}
