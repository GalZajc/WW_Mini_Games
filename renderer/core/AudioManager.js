/**
 * AudioManager — Simple Web Audio API wrapper.
 *
 * Provides:
 *  • playBeep(freq, duration)  – procedural beep (for reaction-time game)
 *  • playTone(freq, duration, type) – any oscillator waveform
 *
 * Future: loadSound / playSound for file-based audio.
 */
export class AudioManager {

    constructor() {
        /** @type {AudioContext|null} */
        this._ctx = null;
        this._channels = null;
        this.volumes = { music: 1, effects: 1 };
        try {
            const saved = JSON.parse(globalThis.localStorage?.getItem('ww-audio-volumes') || '{}');
            for (const channel of Object.keys(this.volumes)) {
                if (Number.isFinite(saved[channel])) this.volumes[channel] = Math.max(0, Math.min(1, saved[channel]));
            }
        } catch {}
        /** @type {Map<string, AudioBuffer>} */
        this._soundBuffers = new Map();
        /** @type {Map<string, Promise<AudioBuffer>>} */
        this._soundLoads = new Map();
        /** @type {Map<string, AudioBuffer>} */
        this._tetrisImpactBuffers = new Map();
    }

    /** White noise passed through a filter: curves are lists of values spread evenly over the duration. */
    _noiseSweep({ duration, type = 'bandpass', frequency, q = 1, gain }) {
        const ctx = this._ensureCtx(), now = ctx.currentTime;
        if (!this._whiteNoise) { this._whiteNoise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = this._whiteNoise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
        const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), level = ctx.createGain(); source.buffer = this._whiteNoise; source.loop = true; filter.type = type; filter.Q.value = q;
        filter.frequency.setValueCurveAtTime(new Float32Array(frequency), now, duration); level.gain.setValueCurveAtTime(new Float32Array(gain), now, duration);
        source.connect(filter); filter.connect(level); level.connect(this._channels.effects); source.start(now, Math.random()); source.stop(now + duration + 0.02);
    }

    /** Swish of a stick swung fast through the air: the pitch rises and falls with its speed. */
    playWhoosh(volume = 0.5, duration = 0.34) {
        this._noiseSweep({ duration, frequency: [260, 420, 900, 1750, 1500, 760, 380], q: 1.5, gain: [0, 0.10, 0.45, 1.5, 0.95, 0.25, 0].map(v => v * volume) });
        this._noiseSweep({ duration: duration * 0.8, frequency: [1200, 2400, 5200, 4200, 1800], q: 0.8, gain: [0, 0.03, 0.26, 0.12, 0].map(v => v * volume) });
    }

    /** Compressed air bursts out of a nozzle: a hard crack, then a roaring hiss. */
    playAirBlast(volume = 0.5) {
        this._noiseSweep({ duration: 0.62, type: 'highpass', frequency: [900, 1500, 2600, 3800], q: 0.6, gain: [1.1, 0.85, 0.4, 0].map(v => v * volume) });
        this._noiseSweep({ duration: 0.5, type: 'lowpass', frequency: [700, 420, 180], q: 0.6, gain: [1.5, 0.7, 0].map(v => v * volume) });
    }

    /** Continuous rush of air or runners on ice: set(volume, pitch in Hz) while it lasts, then stop(). */
    playRush() {
        const ctx = this._ensureCtx(); this._noiseSweep({ duration: 0.02, frequency: [400, 400], gain: [0, 0] });
        const source = ctx.createBufferSource(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), body = ctx.createGain(), air = ctx.createGain(), level = ctx.createGain(); source.buffer = this._whiteNoise; source.loop = true; low.type = 'lowpass'; low.Q.value = 0.8; high.type = 'bandpass'; high.Q.value = 0.7; body.gain.value = 1; air.gain.value = 0.35; level.gain.value = 0;
        source.connect(low); source.connect(high); low.connect(body); high.connect(air); body.connect(level); air.connect(level); level.connect(this._channels.effects); source.start();
        return { set: (volume, pitch) => { const t = ctx.currentTime; level.gain.setTargetAtTime(volume, t, 0.06); low.frequency.setTargetAtTime(pitch, t, 0.06); high.frequency.setTargetAtTime(pitch * 5, t, 0.06); }, stop: () => { level.gain.setTargetAtTime(0, ctx.currentTime, 0.05); source.stop(ctx.currentTime + 0.3); } };
    }

    /** A wall bursts: hard crack, deep boom that rolls away, pieces of metal. */
    playExplosion(volume = 0.5) {
        const ctx = this._ensureCtx(), now = ctx.currentTime;
        this._noiseSweep({ duration: 1.7, type: 'lowpass', frequency: [6500, 2200, 900, 420, 220, 130, 90], q: 0.5, gain: [1.5, 1.05, 0.6, 0.34, 0.17, 0.07, 0].map(v => v * volume) });
        this._noiseSweep({ duration: 0.12, type: 'highpass', frequency: [1800, 900], q: 0.6, gain: [0.9, 0.3, 0].map(v => v * volume) });
        const boom = ctx.createOscillator(), level = ctx.createGain(); boom.frequency.setValueAtTime(125, now); boom.frequency.exponentialRampToValueAtTime(30, now + 0.7); level.gain.setValueAtTime(1.1 * volume, now); level.gain.exponentialRampToValueAtTime(0.001, now + 1.1); boom.connect(level); level.connect(this._channels.effects); boom.start(now); boom.stop(now + 1.15);
        for (let i = 0; i < 9; i++) { const t = now + 0.12 + Math.random() ** 1.5 * 1.1, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = 700 + Math.random() * 2600; g.gain.setValueAtTime(0.0001, now); g.gain.setValueAtTime((0.05 + Math.random() * 0.07) * volume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09 + Math.random() * 0.16); o.connect(g); g.connect(this._channels.effects); o.start(t); o.stop(t + 0.3); }
    }

    /** Tone with a list of [time, frequency] and an exponential fall; `at` is the delay in s. */
    _ring({ type = 'sine', from, to = from, glide = 0.2, gain, fade, at = 0, attack = 0.003 }) {
        const ctx = this._ensureCtx(), t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(from, t); if (to !== from) o.frequency.exponentialRampToValueAtTime(to, t + glide); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + attack + fade); o.connect(g); g.connect(this._channels.effects); o.start(t); o.stop(t + attack + fade + 0.02);
    }

    /** Two cars hit each other: a thump of the bodies, crushed sheet metal that rings, and broken glass after hard hits. `hard` is 0 to 1. */
    playCrash(volume = 0.5, hard = 0.5) {
        const v = 0.62 * volume * (0.35 + 0.65 * hard), size = 0.85 + 0.3 * Math.random(), base = (250 + 190 * Math.random()) * (1.15 - 0.3 * hard);
        this._ring({ from: 150 * size, to: 42, glide: 0.13, gain: 1.15 * v, fade: 0.16 + 0.22 * hard });
        this._noiseSweep({ duration: 0.09 + 0.16 * hard, type: 'lowpass', frequency: [5200, 2100, 800, 320], q: 0.7, gain: [1.25, 0.8, 0.3, 0].map(x => x * v) });
        this._noiseSweep({ duration: 0.16 + 0.3 * hard, frequency: [2900 * size, 1500 * size, 2300 * size, 1100 * size, 900], q: 2.2, gain: [0.7, 0.28, 0.42, 0.12, 0].map(x => x * v) });
        [1, 1.51, 2.13, 2.87, 3.71, 4.93].forEach((k, i) => this._ring({ type: i < 2 ? 'triangle' : 'sine', from: base * k * (0.98 + 0.04 * Math.random()), to: base * k * 0.96, glide: 0.1, gain: 0.16 * v / (1 + i * 0.45), fade: (0.1 + 0.3 * hard) / (1 + i * 0.25) }));
        if (hard > 0.5) for (let i = 0; i < 4 + 9 * hard; i++) this._ring({ from: 3100 + Math.random() * 4600, gain: 0.045 * v * (0.4 + Math.random()), fade: 0.04 + 0.1 * Math.random(), at: 0.05 + 0.42 * Math.random() ** 1.6, attack: 0.001 });
    }

    /** Tyres that slide: set(volume, pitch in Hz) while it lasts, then stop(). The screech wavers by itself. */
    playSkid() {
        const ctx = this._ensureCtx(); this._noiseSweep({ duration: 0.02, frequency: [400, 400], gain: [0, 0] });
        const source = ctx.createBufferSource(), wander = ctx.createBufferSource(), sway = ctx.createGain(), level = ctx.createGain(); source.buffer = wander.buffer = this._whiteNoise; source.loop = wander.loop = true; wander.playbackRate.value = 0.0004; level.gain.value = 0; wander.connect(sway); sway.gain.value = 70; level.connect(this._channels.effects);
        const voices = [[1, 16, 2.6], [1.49, 14, 1.5], [2.26, 11, 0.8], [0.42, 1.1, 0.5]].map(([k, q, gain]) => { const f = ctx.createBiquadFilter(), g = ctx.createGain(); f.type = 'bandpass'; f.Q.value = q; f.frequency.value = 900 * k; g.gain.value = gain; source.connect(f); sway.connect(f.frequency); f.connect(g); g.connect(level); return [f, k]; }); source.start(0, Math.random()); wander.start(0, Math.random());
        return { set: (volume, pitch) => { const t = ctx.currentTime; level.gain.setTargetAtTime(volume, t, volume > 0.01 ? 0.03 : 0.07); for (const [f, k] of voices) f.frequency.setTargetAtTime(pitch * k, t, 0.09); }, stop: () => { const t = ctx.currentTime; level.gain.setTargetAtTime(0, t, 0.04); source.stop(t + 0.3); wander.stop(t + 0.3); } };
    }

    /** Warm brass: a list of [delay, length, volume, ...frequencies]. */
    playBrass(chords, volume = 0.5) {
        const ctx = this._ensureCtx(); for (const [at, length, loud, ...notes] of chords) for (const note of notes) { const t = ctx.currentTime + at, f = ctx.createBiquadFilter(), g = ctx.createGain(), top = 0.13 * loud * volume; f.type = 'lowpass'; f.Q.value = 0.9; f.frequency.setValueAtTime(note * 1.3, t); f.frequency.linearRampToValueAtTime(note * 5, t + 0.09); f.frequency.exponentialRampToValueAtTime(note * 1.6, t + length); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(top, t + 0.045); g.gain.setValueAtTime(top, t + length * 0.55); g.gain.exponentialRampToValueAtTime(0.0001, t + length + 0.12); f.connect(g); g.connect(this._channels.effects); for (const d of [-6, 5]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = note; o.detune.value = d; o.connect(f); o.start(t); o.stop(t + length + 0.15); } }
    }

    /** A long fall: rushing air and a tone that sinks. Returns stop(). */
    playFall(volume = 0.5, duration = 3) {
        const ctx = this._ensureCtx(), t = ctx.currentTime, rush = this.playRush(), o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(720, t); o.frequency.exponentialRampToValueAtTime(120, t + duration); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16 * volume, t + 0.25); g.gain.linearRampToValueAtTime(0.0001, t + duration); o.connect(g); g.connect(this._channels.effects); o.start(t); o.stop(t + duration + 0.05); rush.set(0.55 * volume, 900); const end = setTimeout(() => rush.stop(), duration * 1000);
        return () => { clearTimeout(end); rush.stop(); g.gain.cancelScheduledValues(ctx.currentTime); g.gain.setTargetAtTime(0, ctx.currentTime, 0.04); };
    }

    /** Something heavy falls into lava: a deep blow, a spray, and bubbles afterwards. */
    playLavaSplash(volume = 0.5) {
        this._ring({ from: 95, to: 28, glide: 0.5, gain: 1.2 * volume, fade: 1 }); this._noiseSweep({ duration: 1.5, type: 'lowpass', frequency: [3800, 1900, 1100, 650, 380, 240], q: 0.6, gain: [0.2, 1.1, 0.75, 0.4, 0.16, 0].map(x => x * volume) }); this._noiseSweep({ duration: 1.9, type: 'highpass', frequency: [2600, 3400, 4200, 5000], q: 0.5, gain: [0, 0.3, 0.16, 0].map(x => x * volume) });
        for (let i = 0; i < 9; i++) { const f = 70 + 120 * Math.random(); this._ring({ from: f, to: f * 2.1, glide: 0.09, gain: 0.3 * volume * Math.random(), fade: 0.1, at: 0.4 + 1.4 * Math.random(), attack: 0.02 }); }
    }

    /** End of a long fall into lava, water, sand, snow, open air or space. */
    playLanding(into, volume = 0.5) {
        const v = volume, sweep = (duration, type, frequency, gain, q = 0.6) => this._noiseSweep({ duration, type, frequency, q, gain: gain.map(x => x * v) });
        if (into === 'lava') this.playLavaSplash(v);
        else if (into === 'water') { this._ring({ from: 120, to: 38, glide: 0.3, gain: 0.9 * v, fade: 0.5 }); sweep(1.3, 'bandpass', [900, 2600, 1900, 1300, 900, 600], [0.1, 1.3, 0.8, 0.4, 0.15, 0]); sweep(1.7, 'highpass', [3000, 4200, 5200, 6000], [0, 0.4, 0.2, 0]); for (let i = 0; i < 10; i++) { const f = 380 + 700 * Math.random(); this._ring({ from: f, to: f * 1.7, glide: 0.05, gain: 0.12 * v * Math.random(), fade: 0.06, at: 0.35 + 1.1 * Math.random(), attack: 0.004 }); } }
        else if (into === 'sand') { this._ring({ from: 105, to: 40, glide: 0.12, gain: 1.1 * v, fade: 0.26 }); sweep(1.1, 'bandpass', [1100, 1500, 1900, 2400], [0.2, 0.8, 0.3, 0]); }
        else if (into === 'snow') { this._ring({ from: 88, to: 44, glide: 0.14, gain: 0.8 * v, fade: 0.24, attack: 0.012 }); sweep(0.7, 'lowpass', [700, 1100, 600, 300], [0.1, 0.9, 0.35, 0]); for (let i = 0; i < 6; i++) this._ring({ from: 1500 + 900 * Math.random(), gain: 0.02 * v, fade: 0.02, at: 0.08 + 0.4 * Math.random(), attack: 0.002 }); }
        else if (into === 'space') { this._ring({ from: 66, to: 33, glide: 2.4, gain: 0.55 * v, fade: 2.2, attack: 0.5 }); this._ring({ from: 392, to: 261, glide: 2.2, gain: 0.07 * v, fade: 2, attack: 0.4 }); }
        else sweep(1.8, 'bandpass', [900, 600, 380, 240], [0, 0.6, 0.25, 0]);
    }

    /** Deep growl of a very large animal; `high` raises it. */
    playGrowl(volume = 0.5, high = 1) {
        const ctx = this._ensureCtx(), t = ctx.currentTime, long = 1.25, out = ctx.createGain(), beat = ctx.createOscillator(), deep = ctx.createGain(), rough = ctx.createGain(); out.gain.setValueAtTime(0.0001, t); out.gain.linearRampToValueAtTime(0.5 * volume, t + 0.12); out.gain.setValueAtTime(0.5 * volume, t + 0.6); out.gain.exponentialRampToValueAtTime(0.0001, t + long); out.connect(this._channels.effects); beat.frequency.setValueAtTime(23, t); beat.frequency.linearRampToValueAtTime(15, t + long); deep.gain.value = 0.55; rough.gain.value = 0.5; beat.connect(deep); deep.connect(rough.gain); rough.connect(out); beat.start(t); beat.stop(t + long);
        for (const [f, q, g] of [[260, 3, 1], [620, 5, 0.6], [1150, 6, 0.25]]) { const b = ctx.createBiquadFilter(), v = ctx.createGain(); b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f * high * 0.7, t); b.frequency.linearRampToValueAtTime(f * high * 1.25, t + 0.3); b.frequency.linearRampToValueAtTime(f * high * 0.6, t + long); v.gain.value = g * 1.6; b.connect(v); v.connect(rough); for (const d of [0.5, 1, 1.02]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70 * d * high, t); o.frequency.linearRampToValueAtTime(96 * d * high, t + 0.25); o.frequency.exponentialRampToValueAtTime(48 * d * high, t + long); o.connect(b); o.start(t); o.stop(t + long); } }
        this._noiseSweep({ duration: long, type: 'bandpass', frequency: [350, 700, 500, 260], q: 0.7, gain: [0, 0.5, 0.35, 0].map(x => x * volume) });
    }

    /** Far thunder of an eruption or a flash. */
    playRumble(volume = 0.3, duration = 4) { const n = 9, wave = Array.from({ length: n }, (_, i) => volume * (i === 0 || i === n - 1 ? 0 : (0.5 + Math.random()) * Math.sin(Math.PI * (i / (n - 1)) ** 0.6))); this._noiseSweep({ duration, type: 'lowpass', frequency: [150, 190, 130, 95, 70], q: 0.8, gain: wave.map(x => x * 2.4) }); this._ring({ from: 46, to: 27, glide: duration * 0.7, gain: 0.7 * volume, fade: duration * 0.7, attack: 0.25 }); }

    /** Lazily create AudioContext (browsers require user gesture). */
    _ensureCtx() {
        if (!this._ctx) {
            const AudioContextClass = window.AudioContext || window.webkitAudioContext;
            try {
                this._ctx = new AudioContextClass({ latencyHint: 'interactive' });
            } catch (_error) {
                this._ctx = new AudioContextClass();
            }
        }
        if (!this._channels) {
            this._channels = {};
            for (const channel of Object.keys(this.volumes)) {
                const gain = this._ctx.createGain();
                gain.gain.value = this.volumes[channel];
                gain.connect(this._ctx.destination);
                this._channels[channel] = gain;
            }
        }
        // Resume if suspended (autoplay policy)
        if (this._ctx.state === 'suspended') {
            this._ctx.resume();
        }
        return this._ctx;
    }

    setVolume(channel, value) {
        if (!Object.hasOwn(this.volumes, channel) || !Number.isFinite(value)) return;
        this.volumes[channel] = Math.max(0, Math.min(1, value));
        this._channels?.[channel]?.gain.setValueAtTime(this.volumes[channel], this._ctx.currentTime);
        try { globalThis.localStorage?.setItem('ww-audio-volumes', JSON.stringify(this.volumes)); } catch {}
    }

    /**
     * Prepare the low-latency output path and short procedural buffers while a
     * user gesture is still active, rather than on the first gameplay impact.
     */
    warmUp() {
        const ctx = this._ensureCtx();
        this._tetrisNoiseBuffer(0.072, 4.2);
        this._tetrisNoiseBuffer(0.048, 5.4);
        return ctx.state === 'suspended'
            ? ctx.resume().catch(() => {})
            : Promise.resolve();
    }

    /**
     * Play a simple sine-wave beep.
     * @param {number} [freq=800]       Frequency in Hz.
     * @param {number} [duration=0.15]  Duration in seconds.
     * @param {number} [volume=0.4]     Volume (0–1).
     */
    playBeep(freq = 800, duration = 0.15, volume = 0.4) {
        this.playTone(freq, duration, 'sine', volume);
    }

    /**
     * Play a procedural tone.
     * @param {number} freq       Frequency in Hz.
     * @param {number} duration   Duration in seconds.
     * @param {OscillatorType} type  'sine'|'square'|'sawtooth'|'triangle'
     * @param {number} volume     Volume 0–1.
     */
    playTone(freq, duration, type = 'sine', volume = 0.4) {
        const ctx  = this._ensureCtx();
        const osc  = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type            = type;
        osc.frequency.value = freq;
        gain.gain.value     = volume;

        // Quick fade-out to avoid click
        gain.gain.setValueAtTime(volume, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(this._channels.effects);

        osc.start(ctx.currentTime);
        osc.stop(ctx.currentTime + duration + 0.01);
    }

    /**
     * Play a short UI click sound.
     */
    /** Two phenolic balls touching. */
    playBall(volume = 0.5) { this.playTone(2300, 0.045, 'triangle', 0.22 * volume); this.playTone(3900, 0.02, 'sine', 0.12 * volume); }

    playClick() {
        this.playTone(1200, 0.04, 'sine', 0.15);
    }

    /** Knock of a wooden or stone piece on the table; `pitch` near 1 is a chess man. */
    playWood(volume = 0.35, pitch = 1) {
        const ctx = this._ensureCtx(), now = ctx.currentTime, noise = ctx.createBufferSource();
        noise.buffer = this._tetrisNoiseBuffer(0.048, 5.4);
        const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 1500 * pitch; band.Q.value = 1.1;
        const gain = ctx.createGain(); gain.gain.setValueAtTime(volume * 0.8, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
        noise.connect(band); band.connect(gain); gain.connect(this._channels.effects); noise.start(now);
        for (const [f, a, d] of [[410, 0.5, 0.07], [890, 0.22, 0.045], [1730, 0.1, 0.03]]) {
            const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * pitch * (0.97 + Math.random() * 0.06);
            g.gain.setValueAtTime(volume * a, now); g.gain.exponentialRampToValueAtTime(0.0008, now + d); o.connect(g); g.connect(this._channels.effects); o.start(now); o.stop(now + d + 0.01);
        }
    }

    /** Soft swish of a playing card. */
    playCard(volume = 0.22) {
        const ctx = this._ensureCtx(), now = ctx.currentTime, noise = ctx.createBufferSource();
        noise.buffer = this._tetrisNoiseBuffer(0.072, 4.2); noise.playbackRate.value = 0.7 + Math.random() * 0.15;
        const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.setValueAtTime(1800, now); f.frequency.linearRampToValueAtTime(3600, now + 0.08);
        const g = ctx.createGain(); g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(volume, now + 0.015); g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        noise.connect(f); f.connect(g); g.connect(this._channels.effects); noise.start(now);
    }

    playTetrisRecovery(volume = 0.2) {
        if (!(volume > 0)) return;
        const ctx = this._ensureCtx();
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((frequency, index) => {
            const start = ctx.currentTime + index * 0.065;
            const oscillator = ctx.createOscillator(), gain = ctx.createGain();
            oscillator.type = 'sine'; oscillator.frequency.value = frequency;
            gain.gain.setValueAtTime(0, start);
            gain.gain.linearRampToValueAtTime(Math.min(1, volume) / notes.length, start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
            oscillator.connect(gain); gain.connect(this._channels.effects);
            oscillator.start(start); oscillator.stop(start + 0.32);
            oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
        });
    }

    /**
     * Short filtered impact resembling a light plastic counter landing on a
     * plastic board. It deliberately contains noise and a low transient rather
     * than a sustained pitched beep.
     */
    playPlasticImpact(volume = 0.34) {
        const ctx = this._ensureCtx();
        const now = ctx.currentTime;
        const duration = 0.075;
        const samples = Math.max(1, Math.ceil(ctx.sampleRate * duration));
        const buffer = ctx.createBuffer(1, samples, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let index = 0; index < samples; index++) {
            const progress = index / samples;
            data[index] = (Math.random() * 2 - 1) * Math.pow(1 - progress, 3.6);
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(1150, now);
        filter.Q.setValueAtTime(0.8, now);
        const noiseGain = ctx.createGain();
        noiseGain.gain.setValueAtTime(Math.max(0.001, volume), now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        source.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(this._channels.effects);

        const body = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(235, now);
        body.frequency.exponentialRampToValueAtTime(145, now + 0.055);
        bodyGain.gain.setValueAtTime(Math.max(0.001, volume * 0.42), now);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        body.connect(bodyGain);
        bodyGain.connect(this._channels.effects);

        source.start(now);
        source.stop(now + duration);
        body.start(now);
        body.stop(now + 0.065);
    }

    /** Soft, low plastic contact for the first supported Tetris frame. */
    playTetrisLanding(volume = 0.28) {
        this._playTetrisImpact({
            volume,
            duration: 0.072,
            filterType: 'lowpass',
            filterFrequency: 720,
            filterQ: 0.65,
            noiseMix: 0.42,
            noiseDecay: 4.2,
            bodyStart: 122,
            bodyEnd: 72,
            bodyMix: 0.48,
        });
    }

    /** Shorter, sharper mechanical snap for committing a Tetris piece. */
    playTetrisLock(volume = 0.36) {
        this._playTetrisImpact({
            volume,
            duration: 0.048,
            filterType: 'bandpass',
            filterFrequency: 1650,
            filterQ: 0.9,
            noiseMix: 0.78,
            noiseDecay: 5.4,
            bodyStart: 245,
            bodyEnd: 128,
            bodyMix: 0.3,
        });
    }

    _playTetrisImpact({
        volume,
        duration,
        filterType,
        filterFrequency,
        filterQ,
        noiseMix,
        noiseDecay,
        bodyStart,
        bodyEnd,
        bodyMix,
    }) {
        const level = Math.max(0, Number(volume) || 0);
        if (level <= 0) return;
        const ctx = this._ensureCtx();
        const now = ctx.currentTime;
        const buffer = this._tetrisNoiseBuffer(duration, noiseDecay);

        const noise = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const noiseGain = ctx.createGain();
        noise.buffer = buffer;
        filter.type = filterType;
        filter.frequency.setValueAtTime(filterFrequency, now);
        filter.Q.setValueAtTime(filterQ, now);
        noiseGain.gain.setValueAtTime(Math.max(0.001, level * noiseMix), now);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        noise.connect(filter);
        filter.connect(noiseGain);
        noiseGain.connect(this._channels.effects);

        const body = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(bodyStart, now);
        body.frequency.exponentialRampToValueAtTime(bodyEnd, now + duration);
        bodyGain.gain.setValueAtTime(Math.max(0.001, level * bodyMix), now);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        body.connect(bodyGain);
        bodyGain.connect(this._channels.effects);

        noise.start(now);
        noise.stop(now + duration);
        body.start(now);
        body.stop(now + duration + 0.004);
    }

    _tetrisNoiseBuffer(duration, decay) {
        const ctx = this._ensureCtx();
        const key = `${duration}:${decay}`;
        const cached = this._tetrisImpactBuffers.get(key);
        if (cached) return cached;
        const samples = Math.max(1, Math.ceil(ctx.sampleRate * duration));
        const buffer = ctx.createBuffer(1, samples, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let index = 0; index < samples; index++) {
            const progress = index / samples;
            data[index] = (Math.random() * 2 - 1) * Math.pow(1 - progress, decay);
        }
        this._tetrisImpactBuffers.set(key, buffer);
        return buffer;
    }

    /** A dry, compact drum hit used identically for playback and player taps. */
    playDrumHit(volume = 0.62) {
        const ctx = this._ensureCtx();
        const now = ctx.currentTime;
        const body = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        body.type = 'sine';
        body.frequency.setValueAtTime(165, now);
        body.frequency.exponentialRampToValueAtTime(64, now + 0.052);
        bodyGain.gain.setValueAtTime(Math.max(0.001, volume), now);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.068);
        body.connect(bodyGain);
        bodyGain.connect(this._channels.effects);

        const samples = Math.ceil(ctx.sampleRate * 0.032);
        const buffer = ctx.createBuffer(1, samples, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let index = 0; index < samples; index++) {
            const progress = index / samples;
            data[index] = (Math.random() * 2 - 1) * Math.pow(1 - progress, 4.5);
        }
        const attack = ctx.createBufferSource();
        const lowPass = ctx.createBiquadFilter();
        const attackGain = ctx.createGain();
        attack.buffer = buffer;
        lowPass.type = 'lowpass';
        lowPass.frequency.value = 1250;
        attackGain.gain.value = volume * 0.5;
        attack.connect(lowPass);
        lowPass.connect(attackGain);
        attackGain.connect(this._channels.effects);

        body.start(now);
        body.stop(now + 0.072);
        attack.start(now);
        attack.stop(now + 0.034);
    }

    /**
     * Fetch and decode a short sound once so later playback has low latency.
     * Repeated requests for the same id share one promise.
     */
    loadSound(id, url) {
        if (this._soundBuffers.has(id)) return Promise.resolve(this._soundBuffers.get(id));
        if (this._soundLoads.has(id)) return this._soundLoads.get(id);

        const request = fetch(url)
            .then(response => {
                if (!response.ok) throw new Error(`Could not load sound ${url}: ${response.status}`);
                return response.arrayBuffer();
            })
            .then(data => this._ensureCtx().decodeAudioData(data))
            .then(buffer => {
                this._soundBuffers.set(id, buffer);
                this._soundLoads.delete(id);
                return buffer;
            })
            .catch(error => {
                this._soundLoads.delete(id);
                throw error;
            });
        this._soundLoads.set(id, request);
        return request;
    }

    /** Play a decoded sound asset. If it is still loading, play it when ready. */
    playSound(id, { volume = 1, playbackRate = 1 } = {}) {
        const buffer = this._soundBuffers.get(id);
        if (!buffer) {
            const loading = this._soundLoads.get(id);
            if (loading) loading.then(() => this.playSound(id, { volume, playbackRate })).catch(() => {});
            return false;
        }

        const ctx = this._ensureCtx();
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        source.buffer = buffer;
        source.playbackRate.value = playbackRate;
        gain.gain.value = Math.max(0, volume);
        source.connect(gain);
        gain.connect(this._channels.effects);
        source.start(ctx.currentTime);
        return true;
    }

    /** Start a loaded track, optionally looping after an initial phrase; preserve pause position. */
    playLoop(id, { volume = 1, offset = 0, loop = true, loopStart = 0 } = {}) {
        const buffer = this._soundBuffers.get(id);
        if (!buffer || !buffer.duration) return null;
        const ctx = this._ensureCtx();
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const cycleStart = Math.max(0, Math.min(loopStart, buffer.duration));
        if (loop && cycleStart >= buffer.duration) return null;
        const wrap = position => position < buffer.duration ? position : cycleStart + (position-buffer.duration) % (buffer.duration-cycleStart);
        const begin = loop ? (offset >= 0 ? wrap(offset) : ((offset % buffer.duration) + buffer.duration) % buffer.duration) : Math.max(0, Math.min(offset, buffer.duration));
        if (!loop && begin >= buffer.duration) return null;
        const startedAt = ctx.currentTime;
        source.buffer = buffer;
        source.loop = loop;
        source.loopStart = cycleStart;
        source.loopEnd = buffer.duration;
        gain.gain.value = Math.max(0, volume);
        source.connect(gain);
        gain.connect(this._channels.music);
        source.start(startedAt, begin);
        let stopped = false, position = begin;
        const currentPosition = () => loop ? wrap(begin + ctx.currentTime - startedAt) : Math.min(buffer.duration, begin + ctx.currentTime - startedAt);
        source.onended = () => {
            if (stopped) return;
            position = buffer.duration;
            stopped = true;
            source.disconnect();
            gain.disconnect();
        };
        return {
            position: () => stopped ? position : currentPosition(),
            stop: () => {
                if (stopped) return;
                position = currentPosition();
                stopped = true;
                source.stop();
                source.disconnect();
                gain.disconnect();
            },
        };
    }

    /**
     * Play a success / score sound.
     */
    playSuccess() {
        const ctx = this._ensureCtx();
        [523, 659, 784].forEach((f, i) => {
            setTimeout(() => this.playTone(f, 0.12, 'sine', 0.25), i * 80);
        });
    }

    destroy() {
        this._soundBuffers.clear();
        this._soundLoads.clear();
        this._tetrisImpactBuffers.clear();
        if (this._ctx) {
            this._ctx.close().catch(() => {});
            this._ctx = null;
            this._channels = null;
        }
    }
}
