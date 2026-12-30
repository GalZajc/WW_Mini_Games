import { BaseGame } from '../../core/BaseGame.js';
import { INK, PANEL, desk, text, title } from '../../core/backdrop2d.js';
import { requireFiniteNumber, requireInteger, requirePositiveNumber } from '../../core/SettingsValidation.js';

export const CUP_SHUFFLE_DEFAULTS = Object.freeze({
    cupCount: 10,
    shuffleMoves: 10,
    ballCount: 1,
    revealTime: 1.5,
    shuffleSpeed: 2.15,
});

export const CUP_SHUFFLE_SPEED = Object.freeze({
    step: 0.05,
    default: 1.25,
    successIncrement: 0.15,
});

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

function makeSeed() {
    if (globalThis.crypto?.getRandomValues) {
        return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];
    }
    return Date.now() >>> 0;
}

function seededRandom(seed) {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

export function readCupShuffleSettings(settings = {}, { strict = false } = {}) {
    const source = { ...CUP_SHUFFLE_DEFAULTS, ...(settings || {}) };
    if (strict) {
        // The live path is deliberately lossless: validation has already
        // established that every value is finite and physically meaningful.
        // Never repair an accepted value here, because doing so would make
        // the settings UI lie about what the game is using.
        const validated = validateCupShuffleSettings(source);
        return Object.freeze({
            cupCount: validated.cupCount,
            shuffleMoves: validated.shuffleMoves,
            ballCount: validated.ballCount,
            revealTime: validated.revealTime,
            shuffleSpeed: validated.shuffleSpeed,
        });
    }
    // This reader is also used by old deterministic logic tests and exports.
    // The live game calls validateCupShuffleSettings first, so UI-entered
    // values are rejected before this compatibility normalization is reached.
    const cupCount = Math.max(2, Math.round(Number.isFinite(Number(source.cupCount)) ? Number(source.cupCount) : CUP_SHUFFLE_DEFAULTS.cupCount));
    const shuffleSpeed = Number(source.shuffleSpeed);
    return Object.freeze({
        cupCount,
        // Preserve the historical fallback semantics only for callers of the
        // old exported compatibility reader.  The live game uses strict=true.
        shuffleMoves: Math.max(1, Math.round(Number.isFinite(Number(source.shuffleMoves)) ? Number(source.shuffleMoves) : CUP_SHUFFLE_DEFAULTS.shuffleMoves)),
        ballCount: Math.max(1, Math.min(Math.max(1, cupCount - 1), Math.round(Number.isFinite(Number(source.ballCount)) ? Number(source.ballCount) : CUP_SHUFFLE_DEFAULTS.ballCount))),
        revealTime: Math.max(0, Number.isFinite(Number(source.revealTime)) ? Number(source.revealTime) : CUP_SHUFFLE_DEFAULTS.revealTime),
        shuffleSpeed: Number.isFinite(shuffleSpeed) && shuffleSpeed > 0 ? shuffleSpeed : CUP_SHUFFLE_DEFAULTS.shuffleSpeed,
    });
}

export function validateCupShuffleSettings(settings = {}) {
    const source = { ...CUP_SHUFFLE_DEFAULTS, ...(settings || {}) };
    const cupCount = requireInteger(source.cupCount, 'Number of cups', { minimum: 2 });
    requireInteger(source.shuffleMoves, 'Number of shuffle moves', { minimum: 0 });
    requireInteger(source.ballCount, 'Number of hidden balls', { minimum: 1, maximum: cupCount });
    requireFiniteNumber(source.revealTime, 'Initial reveal time', { minimum: 0 });
    requirePositiveNumber(source.shuffleSpeed, 'Shuffle speed');
    return source;
}

export function generateCupShuffle(parameters, seed) {
    const random = seededRandom(seed);
    const cupIds = Array.from({ length: parameters.cupCount }, (_, index) => index);
    const shuffledForBalls = [...cupIds];
    for (let index = shuffledForBalls.length - 1; index > 0; index--) {
        const other = Math.floor(random() * (index + 1));
        [shuffledForBalls[index], shuffledForBalls[other]] = [
            shuffledForBalls[other], shuffledForBalls[index],
        ];
    }
    const ballCupIds = shuffledForBalls.slice(0, parameters.ballCount).sort((a, b) => a - b);
    const moves = [];
    let previousKey = '';
    for (let index = 0; index < parameters.shuffleMoves; index++) {
        let first;
        let second;
        let key;
        do {
            first = Math.floor(random() * parameters.cupCount);
            second = Math.floor(random() * (parameters.cupCount - 1));
            if (second >= first) second++;
            key = first < second ? `${first}:${second}` : `${second}:${first}`;
        } while (key === previousKey && parameters.cupCount > 2);
        previousKey = key;
        moves.push([first, second]);
    }
    return { ballCupIds, moves };
}

export function resolveCupShuffle(parameters, generated) {
    const cupAtSlot = Array.from({ length: parameters.cupCount }, (_, index) => index);
    for (const [first, second] of generated.moves) {
        [cupAtSlot[first], cupAtSlot[second]] = [cupAtSlot[second], cupAtSlot[first]];
    }
    return Object.fromEntries(cupAtSlot.map((cupId, slot) => [cupId, slot]));
}

export default class CupShuffleGame extends BaseGame {
    init() {
        this.wantsPointerLock = false;
        this.preparePauseSettings(this.settings || {});
        this.parameters = readCupShuffleSettings(this.settings, { strict: true });
        this.shuffleSpeed = this.parameters.shuffleSpeed;
        this.bestSpeed = 0;
        this._loadBest();
        this._createSpeedControl();
        this._resetRound();
    }

    _resetRound() {
        this.phase = 'ready';
        this.phaseElapsed = 0;
        this.seed = 0;
        this.cups = Array.from({ length: this.parameters.cupCount }, (_, id) => ({
            id,
            slot: id,
            hasBall: false,
        }));
        this.moves = [];
        this.moveIndex = 0;
        this.moveElapsed = 0;
        this.activeMove = null;
        this.selected = new Set();
        this.correct = null;
        this.roundSpeed = this.shuffleSpeed;
        this._syncSpeedControl();
    }

    async _loadBest() {
        try {
            const record = await this.app?.records?.getBest(
                'cup-shuffle', this.getRecordSettings(this.settings), 'speed',
            );
            const value = Number(record?.results?.speed);
            if (Number.isFinite(value)) this.bestSpeed = value;
        } catch (error) {
            console.warn('Could not load Cup Shuffle record:', error);
        }
    }

    _createSpeedControl() {
        if (typeof document === 'undefined') return;
        this.speedControl?.remove();
        const root = document.createElement('div');
        root.className = 'cup-shuffle-speed-control';
        root.dataset.recordIndependent = 'true';
        root.style.cssText = `position:fixed;right:12px;top:26px;z-index:7;width:168px;padding:6px 9px;${PANEL};white-space:nowrap;font-size:11px;user-select:none`;
        root.innerHTML = `<div style="display:flex;justify-content:space-between;gap:10px">
            <span>Shuffle speed</span><strong data-speed-value style="font-weight:600;color:#f0cb84"></strong></div>
            <input data-speed-slider type="number" step="${CUP_SHUFFLE_SPEED.step}" value="${this.shuffleSpeed}" aria-label="Shuffle speed in swaps per second" style="box-sizing:border-box;width:100%;padding:3px 6px;border:1px solid rgba(220,174,94,.4);border-radius:4px;background:rgba(0,0,0,.28);color:#f7ead0;font-size:11px;margin:5px 0 1px">
            <div data-speed-error role="alert" style="color:#ff9a7a;font-size:10px"></div>`;
        this.speedSlider = root.querySelector('[data-speed-slider]');
        this.speedValue = root.querySelector('[data-speed-value]');
        this.speedError = root.querySelector('[data-speed-error]');
        this._onSpeedInput = () => {
            const value = Number(this.speedSlider.value);
            if (!Number.isFinite(value) || value <= 0) {
                this.speedSlider.setCustomValidity('Shuffle speed must be a finite number greater than zero.');
                this.speedError.textContent = 'Enter a finite speed greater than zero.';
                this.speedSlider.setAttribute('aria-invalid', 'true');
                return;
            }
            this.speedSlider.setCustomValidity('');
            this.speedError.textContent = '';
            this.speedSlider.removeAttribute('aria-invalid');
            this.shuffleSpeed = value;
            this.settings.shuffleSpeed = value;
            this.app?.settingsManager?.save?.('cup-shuffle', this.settings).catch?.(() => {});
            this._syncSpeedControl();
        };
        this.speedSlider.addEventListener('input', this._onSpeedInput);
        for (const type of ['mousedown', 'mouseup', 'click']) {
            root.addEventListener(type, event => event.stopPropagation());
        }
        (this.canvas?.parentElement || document.body).appendChild(root);
        this.speedControl = root;
        this._syncSpeedControl();
    }

    _syncSpeedControl() {
        if (!this.speedControl) return;
        this.speedValue.textContent = `${this.shuffleSpeed.toFixed(2)} swaps/s`;
        if (document.activeElement !== this.speedSlider) this.speedSlider.value = String(this.shuffleSpeed);
        this.speedSlider.disabled = ['reveal', 'shuffle'].includes(this.phase);
        this.speedControl.style.opacity = this.speedSlider.disabled ? '0.72' : '1';
    }

    _startRound(seed = makeSeed()) {
        this.seed = seed >>> 0;
        this.roundSpeed = this.shuffleSpeed;
        const generated = generateCupShuffle(this.parameters, this.seed);
        this.moves = generated.moves;
        this.cups.forEach(cup => {
            cup.slot = cup.id;
            cup.hasBall = generated.ballCupIds.includes(cup.id);
        });
        this.selected.clear();
        this.correct = null;
        this.moveIndex = 0;
        this.moveElapsed = 0;
        this.activeMove = null;
        this.phase = 'reveal';
        this.phaseElapsed = 0;
        this._syncSpeedControl();
        this.audio.playClick?.();
    }

    _beginMove() {
        if (this.moveIndex >= this.moves.length) {
            this.phase = 'select';
            this.activeMove = null;
            this._syncSpeedControl();
            return;
        }
        const [firstSlot, secondSlot] = this.moves[this.moveIndex];
        const firstCup = this.cups.find(cup => cup.slot === firstSlot);
        const secondCup = this.cups.find(cup => cup.slot === secondSlot);
        this.activeMove = {
            firstCup,
            secondCup,
            firstSlot,
            secondSlot,
        };
        this.moveElapsed = 0;
    }

    _completeMove() {
        const move = this.activeMove;
        move.firstCup.slot = move.secondSlot;
        move.secondCup.slot = move.firstSlot;
        this.moveIndex++;
        this.activeMove = null;
        this.audio.playPlasticImpact?.(0.1);
        this._beginMove();
    }

    _layout() {
        const spacing = Math.min(148, (this.w - 90) / this.parameters.cupCount);
        return {
            spacing,
            cupWidth: clamp(spacing * 0.67, 34, 92),
            cupHeight: clamp(spacing * 0.78, 48, 108),
            centreX: this.w / 2,
            baseY: this.h * 0.61,
        };
    }

    _slotX(slot) {
        const layout = this._layout();
        return layout.centreX
            + (slot - (this.parameters.cupCount - 1) / 2) * layout.spacing;
    }

    _displayPose(cup) {
        const layout = this._layout();
        if (!this.activeMove || (cup !== this.activeMove.firstCup && cup !== this.activeMove.secondCup)) {
            const lift = this.phase === 'reveal' || this.phase === 'result' ? -layout.cupHeight * 0.72 : 0;
            return { x: this._slotX(cup.slot), y: layout.baseY + lift, upper: false };
        }
        const duration = 1 / this.roundSpeed;
        const t = clamp(this.moveElapsed / duration, 0, 1);
        const smooth = t * t * (3 - 2 * t);
        const first = cup === this.activeMove.firstCup;
        const start = first ? this.activeMove.firstSlot : this.activeMove.secondSlot;
        const end = first ? this.activeMove.secondSlot : this.activeMove.firstSlot;
        const arc = Math.sin(Math.PI * t);
        return {
            x: this._slotX(start + (end - start) * smooth),
            y: layout.baseY + (first ? -1 : 0.22) * layout.cupHeight * 0.72 * arc,
            upper: first,
        };
    }

    _cupAtMouse() {
        const mouse = this.input.getMousePos?.() || { x: -1, y: -1 };
        const layout = this._layout();
        return this.cups.find(cup => {
            const pose = this._displayPose(cup);
            return Math.abs(mouse.x - pose.x) <= layout.cupWidth * 0.58
                && mouse.y >= pose.y - layout.cupHeight
                && mouse.y <= pose.y + 10;
        });
    }

    _judgeSelection() {
        this.correct = this.cups.every(cup => cup.hasBall === this.selected.has(cup.id));
        this.phase = 'result';
        this.phaseElapsed = 0;
        if (this.correct) {
            this.bestSpeed = Math.max(this.bestSpeed, this.roundSpeed);
            this.submitScore({
                speed: Number(this.roundSpeed.toFixed(3)),
                swapsPerSecond: Number(this.roundSpeed.toFixed(3)),
                seed: this.seed,
            });
            this.shuffleSpeed = this.roundSpeed + CUP_SHUFFLE_SPEED.successIncrement;
            this.settings.shuffleSpeed = this.shuffleSpeed;
            this.audio.playSuccess?.();
        } else {
            this.audio.playPlasticImpact?.(0.32);
        }
        this._syncSpeedControl();
    }

    update(dt) {
        const delta = Math.min(0.05, Number(dt) || 0);
        this.phaseElapsed += delta;
        const click = Boolean(this.input.isMouseJustDown?.(0));
        const start = click || Boolean(this.input.isActionJustDown?.('start'));
        if (this.phase === 'ready') {
            if (start) this._startRound();
            return;
        }
        if (this.phase === 'result') {
            if (start) this._startRound();
            return;
        }
        if (this.phase === 'reveal') {
            if (this.phaseElapsed >= this.parameters.revealTime) {
                this.phase = 'shuffle';
                this.phaseElapsed = 0;
                this._beginMove();
                this._syncSpeedControl();
            }
            return;
        }
        if (this.phase === 'shuffle') {
            if (!this.activeMove) this._beginMove();
            if (!this.activeMove) return;
            this.moveElapsed += delta;
            if (this.moveElapsed >= 1 / this.roundSpeed) this._completeMove();
            return;
        }
        if (this.phase === 'select' && click) {
            const cup = this._cupAtMouse();
            if (!cup) return;
            if (this.selected.has(cup.id)) this.selected.delete(cup.id);
            else if (this.selected.size < this.parameters.ballCount) this.selected.add(cup.id);
            this.audio.playClick?.();
            if (this.selected.size === this.parameters.ballCount) this._judgeSelection();
        }
    }

    _drawBall(ctx, x, y, radius) {
        ctx.fillStyle = 'rgba(10,4,0,.45)'; ctx.beginPath(); ctx.ellipse(x + radius * 0.25, y + radius * 0.9, radius * 1.15, radius * 0.3, 0, 0, Math.PI * 2); ctx.fill();
        const g = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.05, x, y, radius); g.addColorStop(0, '#ffd9c4'); g.addColorStop(0.18, '#e2523c'); g.addColorStop(0.75, '#a01d14'); g.addColorStop(1, '#5e0d08'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    }

    /** Turned wooden cup with brass bands, painted once per size. */
    _cupPicture(width, height, selected) {
        const key = `${Math.round(width)}:${Math.round(height)}:${selected}`; this.cupPictures ??= new Map(); if (this.cupPictures.has(key)) return this.cupPictures.get(key); const m = width * 0.35, k = Math.min(2, window.devicePixelRatio || 1), o = document.createElement('canvas'); o.width = Math.ceil((width * 1.2 + 2 * m) * k); o.height = Math.ceil((height * 1.2 + 2 * m) * k); const c = o.getContext('2d'); c.scale(k, k); c.translate(m + width * 0.6, m + height);
        const top = 0.39 * width, low = 0.53 * width, lip = height * 0.075, side = t => (top + (low - top) * t + Math.sin(t * Math.PI) * width * 0.02), shape = () => { c.beginPath(); c.moveTo(-top * 0.86, -height); c.quadraticCurveTo(-top, -height, -top, -height * 0.95); for (let i = 0; i <= 12; i++) c.lineTo(-side(i / 12), -height * 0.95 * (1 - i / 12)); c.quadraticCurveTo(0, height * 0.13, side(1), 0); for (let i = 12; i >= 0; i--) c.lineTo(side(i / 12), -height * 0.95 * (1 - i / 12)); c.quadraticCurveTo(top, -height, top * 0.86, -height); c.closePath(); };
        c.fillStyle = 'rgba(8,3,0,.5)'; c.filter = `blur(${width * 0.05}px)`; c.beginPath(); c.ellipse(width * 0.1, height * 0.04, low * 1.08, height * 0.09, 0, 0, Math.PI * 2); c.fill(); c.filter = 'none'; if (selected) { c.save(); c.shadowColor = '#ffd98a'; c.shadowBlur = width * 0.28; c.fillStyle = '#e8b45c'; shape(); c.fill(); c.restore(); }
        shape(); c.save(); c.clip(); let g = c.createLinearGradient(-low, 0, low, 0); g.addColorStop(0, '#4c210c'); g.addColorStop(0.24, '#b5622c'); g.addColorStop(0.36, '#e09a58'); g.addColorStop(0.55, '#a9572a'); g.addColorStop(1, '#3a1708'); c.fillStyle = g; c.fillRect(-low, -height, low * 2, height * 1.2); for (let i = 0; i < 34; i++) { const u = (i / 33 - 0.5) * 2; c.strokeStyle = i % 3 ? 'rgba(60,22,6,.22)' : 'rgba(255,190,120,.14)'; c.lineWidth = 0.7 + (i * 7 % 5) * 0.25; c.beginPath(); c.moveTo(u * top, -height); c.bezierCurveTo(u * top + Math.sin(i * 2.1) * 3, -height * 0.6, u * low - Math.sin(i * 1.3) * 4, -height * 0.3, u * low, height * 0.1); c.stroke(); }
        const band = (t, size) => { const y = -height * 0.95 * (1 - t), r = side(t) + 1, b = c.createLinearGradient(-r, 0, r, 0); b.addColorStop(0, '#5d3d10'); b.addColorStop(0.3, '#ffe9ac'); b.addColorStop(0.55, '#c99334'); b.addColorStop(1, '#4b2f0a'); c.strokeStyle = b; c.lineWidth = size; c.beginPath(); c.moveTo(-r, y); c.quadraticCurveTo(0, y + height * 0.13 * (0.35 + t * 0.65), r, y); c.stroke(); }; band(0.16, lip * 0.5); band(0.24, lip * 0.22); band(0.86, lip * 0.7); c.restore();
        g = c.createRadialGradient(-top * 0.3, -height, 0, 0, -height, top); g.addColorStop(0, '#e8ab6c'); g.addColorStop(1, '#8a451d'); c.fillStyle = g; c.beginPath(); c.ellipse(0, -height * 0.985, top * 0.9, height * 0.035, 0, 0, Math.PI * 2); c.fill();
        const picture = { image: o, x: m + width * 0.6, y: m + height, w: o.width / k, h: o.height / k }; if (this.cupPictures.size > 8) this.cupPictures.clear(); this.cupPictures.set(key, picture); return picture;
    }

    _drawCup(ctx, cup) {
        const layout = this._layout(), pose = this._displayPose(cup), q = this._cupPicture(layout.cupWidth, layout.cupHeight, this.selected.has(cup.id)); ctx.drawImage(q.image, pose.x - q.x, pose.y - q.y, q.w, q.h);
    }

    render() {
        const ctx = this.ctx;
        desk(ctx, this.w, this.h);
        const layout = this._layout();
        const ballsVisible = this.phase === 'reveal' || this.phase === 'result';
        if (ballsVisible) {
            for (const cup of this.cups.filter(item => item.hasBall)) {
                this._drawBall(ctx, this._slotX(cup.slot), layout.baseY - 8, layout.cupWidth * 0.18);
            }
        }
        const ordered = [...this.cups].sort((a, b) => Number(this._displayPose(a).upper) - Number(this._displayPose(b).upper));
        for (const cup of ordered) this._drawCup(ctx, cup);

        const heading = this.phase === 'ready'
            ? 'Cup Shuffle'
            : (this.phase === 'reveal'
                ? `Remember ${this.parameters.ballCount === 1 ? 'the ball' : 'all balls'}`
                : (this.phase === 'shuffle'
                    ? `Swap ${Math.min(this.moveIndex + 1, this.parameters.shuffleMoves)} / ${this.parameters.shuffleMoves}`
                    : (this.phase === 'select'
                        ? `Choose ${this.parameters.ballCount} cup${this.parameters.ballCount === 1 ? '' : 's'}`
                        : (this.correct ? 'Correct' : 'Wrong cups'))));
        title(ctx, heading, this.w / 2, this.h * 0.14, 27, this.phase === 'result' ? (this.correct ? INK.goodLight : INK.badLight) : INK.cream);
        if (this.phase === 'ready') text(ctx, 'Click or press Space to see where the balls are.', this.w / 2, this.h * 0.2);
        if (this.phase === 'result') text(ctx, this.correct ? `${this.roundSpeed.toFixed(2)} swaps/s recorded, the next round is faster.` : 'The hidden balls are shown. Click to try again.', this.w / 2, this.h * 0.2);
        text(ctx, `Best ${this.bestSpeed.toFixed(2)} swaps/s`, 16, 20, 12, INK.dim, 'left');
    }

    onPause() { if (this.speedControl) this.speedControl.style.visibility = 'hidden'; }
    onResume() { if (this.speedControl) this.speedControl.style.visibility = ''; }
    destroy() {
        this.speedSlider?.removeEventListener('input', this._onSpeedInput);
        this.speedControl?.remove();
        this.speedControl = null;
    }

    getRecordSettings(settings = this.settings) {
        const { shuffleSpeed: _shuffleSpeed, ...recordSettings } = readCupShuffleSettings(settings, { strict: true });
        return recordSettings;
    }

    static getSettingsSchema() {
        const d = CUP_SHUFFLE_DEFAULTS;
        return [
            { key: 'cupCount', label: 'Number of cups', type: 'range', min: 2, max: 12, step: 1, default: d.cupCount },
            { key: 'shuffleMoves', label: 'Number of shuffle moves', type: 'range', min: 1, max: 80, step: 1, default: d.shuffleMoves },
            { key: 'ballCount', label: 'Number of hidden balls', type: 'range', min: 1, max: 11, step: 1, default: d.ballCount },
            { key: 'revealTime', label: 'Initial reveal time [s]', type: 'range', min: 0, step: 0.1, default: d.revealTime },
        ];
    }

    preparePauseSettings(settings) {
        validateCupShuffleSettings(settings);
        return settings;
    }

    static getControlsSchema() {
        return [{
            action: 'start',
            label: 'Start / next shuffle',
            defaultBindings: [{ type: 'keyboard', code: 'Space' }],
        }];
    }
}
