import { BaseGame } from '../../core/BaseGame.js';
import { INK, desk, paper, text, title } from '../../core/backdrop2d.js';
import { requireFiniteNumber, requireInteger } from '../../core/SettingsValidation.js';

export const NUMBER_MEMORY_DEFAULTS = Object.freeze({
    visibleTime: 0.72,
    blankTime: 0.18,
    startingDigits: 1,
    digitsAddedPerRound: 1,
});

const clamp = (value, minimum, maximum) => Math.max(minimum, Math.min(maximum, value));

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

export function readNumberMemorySettings(settings = {}, { strict = false } = {}) {
    const source = { ...NUMBER_MEMORY_DEFAULTS, ...(settings || {}) };
    if (strict) validateNumberMemorySettings(source);
    const number = (value, fallback, minimum, maximum) => {
        const parsed = Number.isFinite(Number(value)) ? Number(value) : fallback;
        return strict ? parsed : Math.max(minimum, Math.min(maximum, parsed));
    };
    const integer = (value, fallback, minimum, maximum) => Math.round(number(value, fallback, minimum, maximum));
    return Object.freeze({
        visibleTime: number(source.visibleTime, NUMBER_MEMORY_DEFAULTS.visibleTime, 0.15, 2.5),
        blankTime: number(source.blankTime, NUMBER_MEMORY_DEFAULTS.blankTime, 0.03, 1),
        startingDigits: integer(source.startingDigits, NUMBER_MEMORY_DEFAULTS.startingDigits, 1, 12),
        digitsAddedPerRound: integer(source.digitsAddedPerRound, NUMBER_MEMORY_DEFAULTS.digitsAddedPerRound, 1, 6),
    });
}

export function validateNumberMemorySettings(settings = {}) {
    requireFiniteNumber(settings.visibleTime ?? NUMBER_MEMORY_DEFAULTS.visibleTime, 'Digit visible time', { minimum: 0 });
    requireFiniteNumber(settings.blankTime ?? NUMBER_MEMORY_DEFAULTS.blankTime, 'Blank gap between digits', { minimum: 0 });
    requireInteger(settings.startingDigits ?? NUMBER_MEMORY_DEFAULTS.startingDigits, 'Starting sequence length', { minimum: 1 });
    requireInteger(settings.digitsAddedPerRound ?? NUMBER_MEMORY_DEFAULTS.digitsAddedPerRound, 'Digits added each round', { minimum: 1 });
}

export default class NumberMemoryGame extends BaseGame {
    init() {
        this.wantsPointerLock = false;
        validateNumberMemorySettings(this.settings || {});
        this.parameters = readNumberMemorySettings(this.settings, { strict: true });
        this.bestDigits = 0;
        this._loadBest();
        this._resetSession();
        this._onKeyDown = event => {
            if (this.app?._isPaused || event.repeat) return;
            if (this.phase === 'input' && /^\d$/.test(event.key)) {
                this._digitQueue.push(event.key);
                event.preventDefault();
            } else if (this.phase === 'input' && event.key === 'Backspace') {
                this._backspaceQueued = true;
                event.preventDefault();
            }
        };
        window.addEventListener('keydown', this._onKeyDown);
    }

    preparePauseSettings(settings) {
        validateNumberMemorySettings(settings);
        return settings;
    }

    _resetSession(seed = makeSeed()) {
        this.seed = seed >>> 0;
        this.random = seededRandom(this.seed);
        this.sequence = [];
        this.round = 1;
        this.completedDigits = 0;
        this.phase = 'ready';
        this.phaseElapsed = 0;
        this.answer = '';
        this.failedAnswer = '';
        this._digitQueue = [];
        this._backspaceQueued = false;
    }

    async _loadBest() {
        try {
            const record = await this.app?.records?.getBest(
                'number-memory',
                this.getRecordSettings(this.settings),
                'digits',
            );
            const value = Number(record?.results?.digits);
            if (Number.isFinite(value)) this.bestDigits = value;
        } catch (error) {
            console.warn('Could not load Number Memory record:', error);
        }
    }

    _requiredLength() {
        return this.parameters.startingDigits
            + (this.round - 1) * this.parameters.digitsAddedPerRound;
    }

    _startSequence() {
        while (this.sequence.length < this._requiredLength()) {
            this.sequence.push(Math.floor(this.random() * 10));
        }
        this.answer = '';
        this.failedAnswer = '';
        this.phase = 'showing';
        this.phaseElapsed = -0.38;
        this.audio.playClick?.();
    }

    _visibleDigit() {
        if (this.phase !== 'showing' || this.phaseElapsed < 0) return null;
        const cycle = this.parameters.visibleTime + this.parameters.blankTime;
        const index = Math.floor(this.phaseElapsed / cycle);
        if (index >= this._requiredLength()) return null;
        const withinCycle = this.phaseElapsed - index * cycle;
        return withinCycle < this.parameters.visibleTime ? this.sequence[index] : null;
    }

    _finishAnswer() {
        const expected = this.sequence.slice(0, this._requiredLength()).join('');
        if (this.answer === expected) {
            this.completedDigits = this._requiredLength();
            this.bestDigits = Math.max(this.bestDigits, this.completedDigits);
            this.submitScore({
                digits: this.completedDigits,
                completedRounds: this.round,
                seed: this.seed,
            });
            this.round++;
            this.phase = 'correct';
            this.phaseElapsed = 0;
            this.audio.playSuccess?.();
            return;
        }
        this.failedAnswer = this.answer;
        this.phase = 'gameover';
        this.phaseElapsed = 0;
        this.submitScore({
            digits: this.completedDigits,
            completedRounds: this.round - 1,
            failedRound: this.round,
            seed: this.seed,
        });
        this.audio.playPlasticImpact?.(0.28);
    }

    update(dt) {
        const startPressed = Boolean(
            this.input.isActionJustDown?.('start')
                || this.input.isMouseJustDown?.(0),
        );
        this.phaseElapsed += Math.min(0.05, Number(dt) || 0);
        if (this.phase === 'ready' || this.phase === 'correct') {
            if (startPressed) this._startSequence();
            return;
        }
        if (this.phase === 'gameover') {
            if (startPressed) {
                this._resetSession();
                this._startSequence();
            }
            return;
        }
        if (this.phase === 'showing') {
            const cycle = this.parameters.visibleTime + this.parameters.blankTime;
            if (this.phaseElapsed >= this._requiredLength() * cycle) {
                this.phase = 'input';
                this.phaseElapsed = 0;
            }
            return;
        }
        if (this.phase !== 'input') return;
        if (this._backspaceQueued) this.answer = this.answer.slice(0, -1);
        this._backspaceQueued = false;
        while (this._digitQueue.length && this.answer.length < this._requiredLength()) {
            this.answer += this._digitQueue.shift();
        }
        if (this.answer.length >= this._requiredLength()) this._finishAnswer();
    }

    render() {
        const ctx = this.ctx;
        const { w, h } = this, n = this._requiredLength(), pw = Math.min(560, w - 50), ph = Math.min(270, h * 0.46), py = (h - ph) / 2; desk(ctx, w, h); paper(ctx, (w - pw) / 2, py, pw, ph);
        title(ctx, `Round ${this.round} · ${n} ${n === 1 ? 'digit' : 'digits'}`, w / 2, h * 0.15, 21); text(ctx, `Best ${this.bestDigits} digits`, w / 2, h * 0.86, 12.5);
        if (this.phase === 'showing') { const digit = this._visibleDigit(); if (digit !== null) title(ctx, String(digit), w / 2, h / 2 + 6, 128, INK.dark); }
        else if (this.phase === 'input') { title(ctx, Array.from({ length: n }, (_, i) => this.answer[i] ?? '·').join(' '), w / 2, h / 2, clamp(60 - n * 1.8, 20, 54), INK.blue); text(ctx, 'Type the digits. Backspace is allowed, there is no time limit.', w / 2, py + ph - 34, 12.5, INK.soft); }
        else { const lost = this.phase === 'gameover'; title(ctx, lost ? 'Sequence lost' : this.phase === 'correct' ? 'Correct' : 'Number Memory', w / 2, h / 2 - 30, 32, lost ? INK.bad : this.phase === 'correct' ? INK.good : INK.dark); if (lost) { text(ctx, `Correct: ${this.sequence.slice(0, n).join('')}`, w / 2, h / 2 + 14, 14, INK.soft); text(ctx, `You typed: ${this.failedAnswer}`, w / 2, h / 2 + 38, 14, INK.soft); } else text(ctx, 'Click or press Space when you are ready.', w / 2, h / 2 + 18, 13.5, INK.soft); }
    }

    destroy() {
        window.removeEventListener('keydown', this._onKeyDown);
    }

    getRecordSettings(settings = this.settings) {
        return { ...readNumberMemorySettings(settings, { strict: true }) };
    }

    static getSettingsSchema() {
        const d = NUMBER_MEMORY_DEFAULTS;
        return [
            { key: 'visibleTime', label: 'Digit visible time [s]', type: 'range', min: 0.15, max: 2.5, step: 0.05, default: d.visibleTime },
            { key: 'blankTime', label: 'Blank gap between digits [s]', type: 'range', min: 0.03, max: 1, step: 0.01, default: d.blankTime },
            { key: 'startingDigits', label: 'Starting sequence length', type: 'range', min: 1, max: 12, step: 1, default: d.startingDigits },
            { key: 'digitsAddedPerRound', label: 'Digits added each round', type: 'range', min: 1, max: 6, step: 1, default: d.digitsAddedPerRound },
        ];
    }

    static getControlsSchema() {
        return [{
            action: 'start',
            label: 'Show sequence / restart',
            defaultBindings: [{ type: 'keyboard', code: 'Space' }],
        }];
    }
}
