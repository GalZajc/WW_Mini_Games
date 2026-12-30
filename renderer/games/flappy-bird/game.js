import { BaseGame } from '../../core/BaseGame.js';
import { meadow } from '../../core/backdrop2d.js';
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

        this.scroll = (this.scroll || 0) + (this.phase === 'playing' ? Math.min(0.05, (performance.now() - (this.paintedAt ?? performance.now())) / 1000) * this.PIPE_SPEED * renderScale : 0); this.paintedAt = performance.now(); meadow(ctx, pixelWidth, pixelHeight, { x: this.scroll, t: performance.now() / 1000, ground: 0.93 });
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
        const gap = this.pipeGap;
        const topH = pipe.gapCenter - gap / 2;
        const botY = pipe.gapCenter + gap / 2;

        const x = pipe.x, W = this.PIPE_WIDTH, bark = ctx.createLinearGradient(x, 0, x + W, 0); bark.addColorStop(0, '#3f2512'); bark.addColorStop(0.25, '#a06c3a'); bark.addColorStop(0.42, '#c08a4e'); bark.addColorStop(0.7, '#7d4d26'); bark.addColorStop(1, '#341c0c');
        for (const [y, tall, cut] of [[0, topH, topH], [botY, h - botY, botY]]) { if (tall <= 0) continue; ctx.fillStyle = bark; ctx.fillRect(x, y, W, tall); ctx.strokeStyle = 'rgba(40,20,8,.38)'; ctx.lineWidth = 1.1; for (let i = 0; i < 6; i++) { const u = x + W * (0.1 + i * 0.155); ctx.beginPath(); for (let q = 0; q <= tall; q += 22) ctx.lineTo(u + Math.sin((q + y) * 0.03 + i * 2.3) * 2.2, y + q); ctx.stroke(); } const band = ctx.createLinearGradient(x - 3, 0, x + W + 3, 0); band.addColorStop(0, '#5d3d10'); band.addColorStop(0.3, '#ffe9ac'); band.addColorStop(0.55, '#c99334'); band.addColorStop(1, '#4b2f0a'); const inner = cut === topH ? topH - 11 : botY; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(x, cut === topH ? inner - 3 : inner + 11, W, 3); ctx.fillStyle = band; ctx.beginPath(); ctx.roundRect(x - 3, inner, W + 6, 11, 3); ctx.fill(); }
    }

    _drawBird(ctx) {
        ctx.save();
        ctx.translate(this.birdX, this.birdY);
        ctx.rotate(this.birdRot);

        const r = this.BIRD_R, flap = this.phase === 'dead' ? 0.5 : Math.sin(performance.now() / (this.birdRot < 0 ? 45 : 110)), body = ctx.createRadialGradient(-r * 0.2, -r * 0.5, r * 0.1, 0, 0, r * 1.25); body.addColorStop(0, '#fff0a8'); body.addColorStop(0.55, '#f5bf37'); body.addColorStop(1, '#c97a18');
        ctx.fillStyle = '#c97a18'; ctx.beginPath(); ctx.moveTo(-r * 0.8, -r * 0.1); ctx.lineTo(-r * 1.75, -r * 0.5); ctx.lineTo(-r * 1.5, 0); ctx.lineTo(-r * 1.7, r * 0.4); ctx.lineTo(-r * 0.7, r * 0.35); ctx.fill(); ctx.fillStyle = body; ctx.beginPath(); ctx.ellipse(0, 0, r + 2, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = 'rgba(255,248,220,.7)'; ctx.beginPath(); ctx.ellipse(r * 0.15, r * 0.45, r * 0.65, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
        ctx.save(); ctx.translate(-r * 0.2, -r * 0.05); ctx.rotate(flap * 0.55); ctx.fillStyle = '#d98d20'; ctx.beginPath(); ctx.moveTo(r * 0.4, 0); ctx.quadraticCurveTo(-r * 0.2, -r * 0.95 * (0.55 + 0.45 * -flap), -r * 1.25, -r * 0.15); ctx.quadraticCurveTo(-r * 0.4, r * 0.55, r * 0.4, 0); ctx.fill(); ctx.strokeStyle = 'rgba(110,60,8,.45)'; ctx.lineWidth = 0.9; for (const q of [0.35, 0.65]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-r * 1.1 * q - r * 0.2, -r * 0.22 + q * r * 0.3); ctx.stroke(); } ctx.restore();
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * 0.5, -r * 0.33, r * 0.33, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#24160c'; ctx.beginPath(); ctx.arc(r * 0.6, -r * 0.31, r * 0.18, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(r * 0.66, -r * 0.38, r * 0.06, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ef7b2a'; ctx.beginPath(); ctx.moveTo(r * 0.92, -r * 0.22); ctx.quadraticCurveTo(r * 1.5, -r * 0.12, r * 1.72, r * 0.08); ctx.quadraticCurveTo(r * 1.3, r * 0.26, r * 0.9, r * 0.22); ctx.fill(); ctx.strokeStyle = '#a8480f'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(r * 0.95, r * 0.02); ctx.lineTo(r * 1.66, r * 0.08); ctx.stroke();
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
