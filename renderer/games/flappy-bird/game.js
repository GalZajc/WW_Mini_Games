import { BIRD, drawSprite } from '../../core/sprites.js';
import { Beat } from '../flappy/beat.js';
import { BaseGame } from '../../core/BaseGame.js';
import { forests } from '../../core/forests.js';
import { SANS, SERIF, message, stats } from '../../core/scenery2d.js';
import { requireFiniteNumber, requirePositiveNumber } from '../../core/SettingsValidation.js';

// Gameplay always runs in this fixed logical space. Window resizing only
// changes the render scale, so it cannot alter pipe openings or their heights.
const FLAPPY_MODEL = Object.freeze({
    worldHeight: 720,
    gravity: 1400,
    jumpVelocity: -420,
    pipeSpeed: 220,
    pipeWidth: 56,
    birdRadius: 14,
    spawnInterval: 1.6,
    pipeMargin: 80,
});

/** The greens of the original pipes. */
const PIPE = Object.freeze({ green: '#73bf2e', light: '#d3f57e', bright: '#9be04a', dark: '#4c8d1c', deep: '#2f5f10', line: '#24470f' });
/** Only for the eyes: the mouth of a pipe is a little wider than the pipe. */
const WOODS = 4200; // length of a forest in pixels of the game
const PIPE_LIP = Object.freeze({ out: 4, tall: 26 });

/**
 * Flappy Bird — Tap to flap, avoid the pipes.
 *
 * Settings:
 *   gravity  — non-negative gravity multiplier (default 1.0)
 *   gap      — positive gap between top and bottom pipe in px; the logical
 *              world leaves an 80 px margin at both ends (default 180)
 */
export default class FlappyBirdGame extends BaseGame {

    init() {
        const s = this.settings;
        this.gravityMultiplier = requireFiniteNumber(s.gravity ?? 1.0, 'Gravity multiplier', { minimum: 0 });
        this.pipeGap = requirePositiveNumber(s.gap ?? 180, 'Pipe gap', {
            maximum: FLAPPY_MODEL.worldHeight - 2 * FLAPPY_MODEL.pipeMargin,
        });

        this.GRAVITY = FLAPPY_MODEL.gravity * this.gravityMultiplier;
        this.JUMP_VEL = FLAPPY_MODEL.jumpVelocity;
        this.PIPE_SPEED = FLAPPY_MODEL.pipeSpeed;
        this.PIPE_WIDTH = FLAPPY_MODEL.pipeWidth;
        this.BIRD_R = FLAPPY_MODEL.birdRadius;
        this.SPAWN_INTERVAL = FLAPPY_MODEL.spawnInterval;

        // State
        this.birdX   = 0;
        this.birdY   = 0;
        this.birdVel = 0;
        this.birdRot = 0;
        this.pipes   = [];
        this.score   = 0;
        this.highScore = 0;
        this.spawnT  = 0;

        // A record belongs to this exact settings snapshot. The request token
        // prevents a slower lookup from an earlier restart overwriting it.
        this._highScoreRequest = (this._highScoreRequest || 0) + 1;
        this._loadHighScore(this._highScoreRequest);

        this.phase = 'ready'; // 'ready' | 'playing' | 'dead'

        this._resetBird();
    }

    preparePauseSettings(settings) {
        requireFiniteNumber(settings.gravity ?? 1.0, 'Gravity multiplier', { minimum: 0 });
        requirePositiveNumber(settings.gap ?? 180, 'Pipe gap', {
            maximum: FLAPPY_MODEL.worldHeight - 2 * FLAPPY_MODEL.pipeMargin,
        });
        return settings;
    }

    _resetBird() {
        this.birdX = this._logicalWidth() * 0.25;
        this.birdY = FLAPPY_MODEL.worldHeight * 0.45;
        this.birdVel = 0;
        this.birdRot = 0;
    }

    _renderScale() {
        return this.h / FLAPPY_MODEL.worldHeight;
    }

    _logicalWidth() {
        return this.w / Math.max(1e-6, this._renderScale());
    }

    _loadHighScore(requestId) {
        if (!this.app?.records) return;

        this.app.records.getBest('flappy-bird', { ...this.settings }, 'score')
            .then(record => {
                if (requestId !== this._highScoreRequest) return;
                const storedHighScore = Number(record?.results?.score);
                if (Number.isFinite(storedHighScore)) {
                    this.highScore = Math.max(this.highScore, storedHighScore);
                }
            })
            .catch(error => console.warn('Could not load Flappy Bird highscore:', error));
    }

    _die() {
        if (this.phase === 'dead') return;
        this.phase = 'dead';
        this.highScore = Math.max(this.highScore, this.score);
        this.submitScore({ score: this.score });
        this.audio.playTone(200, 0.3, 'sawtooth', 0.3);
    }

    /* ── Update ──────────────────────────────────────────────── */

    update(dt) {
        if (this.phase === 'ready') {
            // Idle bob
            this.birdY = FLAPPY_MODEL.worldHeight * 0.45 + Math.sin(Date.now() / 300) * 8;
            if (this.input.isActionJustDown('jump')) {
                this.phase = 'playing';
                this.birdVel = this.JUMP_VEL;
                this.audio.playClick();
            }
            return;
        }

        if (this.phase === 'dead') {
            // Fall off screen
            this.birdVel += this.GRAVITY * dt;
            this.birdY   += this.birdVel * dt;
            this.birdRot  = Math.min(this.birdRot + dt * 8, Math.PI / 2);

            if (this.input.isActionJustDown('jump')) {
                this.restart();
            }
            return;
        }

        // ── Playing ────────────

        // Jump
        if (this.input.isActionJustDown('jump')) {
            this.birdVel = this.JUMP_VEL;
            this.audio.playClick();
        }

        // Physics
        this.birdVel += this.GRAVITY * dt;
        this.birdY   += this.birdVel * dt;

        // Bird rotation follows velocity
        this.birdRot = Math.max(-0.5, Math.min(Math.PI / 2, this.birdVel / 400));

        // Spawn pipes
        this.spawnT += dt;
        if (this.spawnT >= this.SPAWN_INTERVAL) {
            this.spawnT = 0;
            const minimumCenter = FLAPPY_MODEL.pipeMargin + this.pipeGap * 0.5;
            const maximumCenter = FLAPPY_MODEL.worldHeight - FLAPPY_MODEL.pipeMargin - this.pipeGap * 0.5;
            const gapCenter = maximumCenter > minimumCenter
                ? minimumCenter + Math.random() * (maximumCenter - minimumCenter)
                : FLAPPY_MODEL.worldHeight * 0.5;
            this.pipes.push({ x: this._logicalWidth() + this.PIPE_WIDTH, gapCenter, scored: false });
        }

        // Move pipes
        for (const p of this.pipes) {
            p.x -= this.PIPE_SPEED * dt;

            // Score
            if (!p.scored && p.x + this.PIPE_WIDTH < this.birdX) {
                p.scored = true;
                this.score++;
                this.highScore = Math.max(this.highScore, this.score);
                this.audio.playBeep(660, 0.08, 0.2);
            }

            // Collision
            if (this._collides(p)) {
                this._die();
                return;
            }
        }

        // Remove off-screen
        this.pipes = this.pipes.filter(p => p.x + this.PIPE_WIDTH > -10);

        // Floor / ceiling death
        if (this.birdY - this.BIRD_R > FLAPPY_MODEL.worldHeight || this.birdY + this.BIRD_R < 0) {
            this._die();
        }
    }

    _collides(pipe) {
        const bx = this.birdX, by = this.birdY, r = this.BIRD_R;
        const pw = this.PIPE_WIDTH, gap = this.pipeGap;
        const topBot    = pipe.gapCenter - gap / 2; // bottom edge of top pipe
        const bottomTop = pipe.gapCenter + gap / 2; // top edge of bottom pipe

        // Horizontal overlap?
        if (bx + r < pipe.x || bx - r > pipe.x + pw) return false;
        // Vertical overlap with either pipe?
        if (by - r < topBot || by + r > bottomTop) return true;
        return false;
    }

    /* ── Render ──────────────────────────────────────────────── */

    render() {
        const ctx = this.ctx;
        const pixelWidth = this.w;
        const pixelHeight = this.h;
        const renderScale = this._renderScale();
        const w = this._logicalWidth();
        const h = FLAPPY_MODEL.worldHeight;

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, pixelWidth, pixelHeight);

        this.scroll = (this.scroll || 0) + (this.phase === 'playing' ? Math.min(0.05, (performance.now() - (this.paintedAt ?? performance.now())) / 1000) * this.PIPE_SPEED * renderScale : 0); this.paintedAt = performance.now(); forests(ctx, pixelWidth, pixelHeight, { x: this.scroll, t: performance.now() / 1000, stage: this.scroll / renderScale / WOODS, better: !!this.settings.better });
        ctx.setTransform(renderScale, 0, 0, renderScale, 0, 0);

        // Pipes
        for (const p of this.pipes) {
            this._drawPipe(ctx, p, w, h);
        }

        // Bird
        this._drawBird(ctx);

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (this.phase === 'playing') { ctx.font = `600 38px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(40,22,8,.55)'; ctx.strokeText(this.score, pixelWidth / 2, 44); ctx.fillStyle = '#fff6df'; ctx.fillText(this.score, pixelWidth / 2, 44); }
        stats(ctx, [['Score', this.score], ['Best', this.highScore]]);
        if (this.phase === 'ready') message(ctx, pixelWidth, pixelHeight, 'Flappy Bird', ['Space or click flaps the wings.', 'Press Space to start.']);
        if (this.phase === 'dead') message(ctx, pixelWidth, pixelHeight, `Score ${this.score}`, ['Press Space to try again.']);
    }

    _drawPipe(ctx, pipe, w, h) {
        const gap = this.pipeGap, x = pipe.x, W = this.PIPE_WIDTH;
        const topH = pipe.gapCenter - gap / 2;
        const botY = pipe.gapCenter + gap / 2;
        const round = (from, wide) => { const g = ctx.createLinearGradient(from, 0, from + wide, 0); for (const [t, c] of [[0, PIPE.dark], [0.06, PIPE.green], [0.16, PIPE.bright], [0.25, PIPE.light], [0.34, PIPE.bright], [0.5, PIPE.green], [0.78, PIPE.dark], [1, PIPE.deep]]) g.addColorStop(t, c); return g; };
        const body = round(x, W), lip = round(x - PIPE_LIP.out, W + 2 * PIPE_LIP.out);
        // Shaft, mouth and the shade under the mouth; `to`: towards the gap.
        for (const [y, tall, mouth, to] of [[0, topH, topH, 1], [botY, h - botY, botY, -1]]) {
            if (tall <= 0) continue;
            ctx.lineWidth = 1.6; ctx.strokeStyle = PIPE.line; ctx.fillStyle = body; ctx.fillRect(x, y, W, tall);
            const shade = ctx.createLinearGradient(0, mouth - to * PIPE_LIP.tall, 0, mouth - to * (PIPE_LIP.tall + 16)); shade.addColorStop(0, 'rgba(18,44,6,.55)'); shade.addColorStop(1, 'rgba(18,44,6,0)'); ctx.fillStyle = shade; ctx.fillRect(x, Math.min(mouth - to * PIPE_LIP.tall, mouth - to * (PIPE_LIP.tall + 16)), W, 16);
            // Joints every so often, as on real pipes.
            for (let j = mouth - to * 120; j > y && j < y + tall; j -= to * 120) { ctx.fillStyle = body; ctx.beginPath(); ctx.roundRect(x - 2.5, j - 6, W + 5, 12, 3); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x, j - 4, W, 1.4); }
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + tall); ctx.moveTo(x + W, y); ctx.lineTo(x + W, y + tall); ctx.stroke();
            const top = to > 0 ? mouth - PIPE_LIP.tall : mouth; ctx.fillStyle = lip; ctx.beginPath(); ctx.roundRect(x - PIPE_LIP.out, top, W + 2 * PIPE_LIP.out, PIPE_LIP.tall, 4); ctx.fill(); ctx.stroke();
            ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(x - PIPE_LIP.out + 3, top + 2.2, W + 2 * PIPE_LIP.out - 6, 1.6); ctx.fillStyle = 'rgba(20,48,8,.35)'; ctx.fillRect(x - PIPE_LIP.out + 3, top + PIPE_LIP.tall - 4, W + 2 * PIPE_LIP.out - 6, 2.4);
        }
    }

    _drawBird(ctx) {
        const now = performance.now(), n = BIRD.frames, beat = this.beat ||= new Beat(); if (this.birdVel < (this.lastVel ?? 0) - 150) beat.press(); this.lastVel = this.birdVel;
        if (this.phase !== 'dead') beat.tick(Math.min(0.05, (now - (this.drawnAt ?? now)) / 1000)); this.drawnAt = now;
        ctx.save();
        ctx.translate(this.birdX, this.birdY); const light = ctx.createRadialGradient(0, 0, this.BIRD_R * 0.6, 0, 0, this.BIRD_R * 2.7); light.addColorStop(0, 'rgba(255,252,235,.24)'); light.addColorStop(1, 'rgba(255,252,235,0)'); ctx.fillStyle = light; ctx.fillRect(-this.BIRD_R * 3, -this.BIRD_R * 3, this.BIRD_R * 6, this.BIRD_R * 6); // stands out in front of the trees
        ctx.rotate(this.birdRot);
        drawSprite(ctx, 'bird', BIRD, this.BIRD_R * 1.08, Math.floor(beat.part * n) % n);
        ctx.restore();
    }

    _drawCenterText(ctx, text, x, y, size, color) {
        ctx.fillStyle = color;
        ctx.font = `${size}px Inter, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x, y);
    }

    /* ── Schema ──────────────────────────────────────────────── */

    static getSettingsSchema() {
        return [
            { key: 'better', label: 'Better Graphics (strong graphics card)', type: 'toggle', default: false },
            { key: 'gravity', label: 'Gravity',   type: 'range', min: 0.3, max: 2.0, step: 0.1, default: 1.0 },
            { key: 'gap',     label: 'Pipe Gap',   type: 'range', min: 80,  max: 400, step: 10,  default: 180 },
        ];
    }

    static getControlsSchema() {
        return [
            {
                action: 'jump',
                label: 'Jump / Flap',
                defaultBindings: [
                    { type: 'keyboard', code: 'Space' },
                    { type: 'mouse',    code: 0 },
                    { type: 'gamepad',  code: 0 },
                ],
            },
        ];
    }
}
