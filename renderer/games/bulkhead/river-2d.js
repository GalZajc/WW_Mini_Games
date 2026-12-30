/** Bulkhead 2D: the same rules from above. A crate runs up a winding river through dams with one gap. */
import { foliage, glow, message, mixColour, seeded, sheet, stats } from '../../core/scenery2d.js';
import { requireFiniteNumber } from '../../core/SettingsValidation.js';
import { GridFlightBase } from './base.js';
import { GRID_DEFAULTS } from './rules.js';

const LOOK = Object.freeze({ behind: 2.4, width: 0.8, tile: 2048, trees: 12 });
const VIEW = 26;

/** Paints a sheet that repeats downwards without a seam: draw() is called for every copy. */
const down = (c, T, y, r, draw) => { for (const o of [-T, 0, T]) if (y + o + r > 0 && y + o - r < T) { c.save(); c.translate(0, y + o); draw(); c.restore(); } };

export default class River2D extends GridFlightBase {
    static title = 'River';
    static flat = true;
    static defaults = { ...GRID_DEFAULTS, cols: 11, startSpeed: 10, gapMin: 18, gapMax: 30 };

    build() { this.onResize(window.innerWidth, window.innerHeight); }
    preparePauseSettings(settings) { requireFiniteNumber(settings.viewDistance ?? VIEW, 'Visible distance', { minimum: 2 }); return super.preparePauseSettings(settings); }
    onReset() { this.chips = null; this.free = 0; }

    onResize(w, h) {
        this.ratio = Math.min(2, window.devicePixelRatio || 1); this.canvas.width = Math.round(w * this.ratio); this.canvas.height = Math.round(h * this.ratio); this.wide = w; this.high = h;
        this.ahead = Number(this.settings.viewDistance ?? VIEW);
        this.cell = Math.min(h / (this.ahead + LOOK.behind + 1), w * LOOK.width / this.flight.cols); this.left = (w - this.cell * this.flight.cols) / 2;
        // Lower edge of the cube; a wide grid is centred, so the visible distance does not depend on the window.
        this.base = h - (h - (this.ahead + LOOK.behind + 1) * this.cell) / 2 - LOOK.behind * this.cell; this._paint();
    }
    _sheet(w, h, draw) { const k = this.ratio, s = sheet(w * k, h * k, c => { c.scale(k, k); draw(c); }); s.w = w; s.h = h; return s; }

    /** Water between the grid and the shore: a few waves of different length, whole numbers of them per sheet. */
    _shore(seed) {
        const r = seeded(seed), reach = Math.min(Math.max(46, this.cell * 2.2), this.left * 0.42), waves = [[1, 0.3], [2, 0.26], [3, 0.16], [5, 0.12], [9, 0.07], [17, 0.035], [31, 0.02]].map(([n, a]) => [n, a * (0.75 + r() * 0.5), r() * 6.28]);
        return y => { let v = 0.52; for (const [n, a, p] of waves) v += a * 0.62 * Math.sin(y / LOOK.tile * 6.28319 * n + p); return Math.max(5, reach * v); };
    }
    _paint() {
        const T = LOOK.tile, S = this.cell, W = this.flight.cols * S, L = this.left, shores = [this._shore(5), this._shore(23)]; this.river = this._sheet(this.wide, T, c => {
            const r = seeded(6), g = c.createLinearGradient(L - 60, 0, L + W + 60, 0); g.addColorStop(0, '#2f8697'); g.addColorStop(0.2, '#1f7597'); g.addColorStop(0.5, '#155f85'); g.addColorStop(0.8, '#1f7597'); g.addColorStop(1, '#2f8697'); c.fillStyle = g; c.fillRect(0, 0, this.wide, T); c.lineCap = 'round';
            const reach = Math.min(L, 120); for (let i = 0; i < (W + 2 * reach) * T / 1700; i++) { const x = L - reach + r() * (W + 2 * reach), y = r() * T, l = 14 + r() * 60, bend = (r() - 0.5) * 12, ink = r() < 0.55 ? `rgba(190,236,240,${0.05 + r() * 0.12})` : `rgba(3,38,62,${0.06 + r() * 0.12})`, thick = 0.8 + r() * 2.2; down(c, T, y, 90, () => { c.strokeStyle = ink; c.lineWidth = thick; c.beginPath(); c.moveTo(x, 0); c.quadraticCurveTo(x + bend, l / 2, x, l); c.stroke(); }); }
            c.fillStyle = 'rgba(214,244,244,.10)'; for (let i = 0; i <= this.flight.cols; i++) c.fillRect(L + i * S - 0.5, 0, 1, T);
            // Shallow, lighter water follows the shore.
            shores.forEach((shore, k) => { for (const [w, a] of [[70, 0.08], [44, 0.11], [24, 0.16]]) { c.strokeStyle = `rgba(120,214,200,${a})`; c.lineWidth = w; c.beginPath(); for (let y = -20; y <= T + 20; y += 6) c.lineTo(k ? L + W + shore(y) : L - shore(y), y); c.stroke(); } });
        });
        // Grass and trees are painted once in a few variants and then only stamped; blade by blade the start would take seconds.
        const G = 256, grass = this._sheet(G, G, c => { const r = seeded(31); c.fillStyle = '#6a9c3c'; c.fillRect(0, 0, G, G); c.globalAlpha = 0.4; for (let i = 0; i < G * G / 60; i++) { c.fillStyle = mixColour('#4c7d2a', '#a3c65c', r()); c.fillRect(r() * (G - 1.2), r() * (G - 8), 1.2, 3 + r() * 5); } });
        const R = 52, trees = Array.from({ length: LOOK.trees }, (_, i) => this._sheet(4 * R, 4 * R, c => { const o = seeded(40 + i); c.translate(2 * R, 2 * R); foliage(c, 0, 0, R, R, mixColour('#2c5a1d', '#3d6320', o()), mixColour('#8fc04a', '#c3c552', o()), o, 110, 0.2); }));
        const bank = k => this._sheet(L, T, c => {
            const r = seeded(k ? 27 : 12), shore = shores[k], edge = y => k ? shore(y) : L - shore(y), out = k ? 1 : -1, line = off => { c.beginPath(); for (let y = -8; y <= T + 8; y += 4) c.lineTo(edge(y) + out * off, y); }, land = off => { line(off); c.lineTo(k ? L + 9 : -9, T + 8); c.lineTo(k ? L + 9 : -9, -8); c.closePath(); };
            for (const w of [16, 10, 5]) { line(0); c.strokeStyle = 'rgba(2,24,34,.16)'; c.lineWidth = w; c.stroke(); } land(0); c.fillStyle = '#b39a66'; c.fill(); land(3); c.fillStyle = '#d9c48f'; c.fill(); c.save(); land(9); c.clip(); for (let y = 0; y < T; y += G) for (let x = 0; x < L; x += G) c.drawImage(grass, x, y, G, G);
            for (let i = 0; i < L * T / 26000; i++) { const x = r() * L, y = r() * T, a = 30 + r() * 80, dry = r() < 0.5; down(c, T, y, a, () => { const g = c.createRadialGradient(x, 0, 0, x, 0, a); g.addColorStop(0, dry ? 'rgba(176,186,88,.35)' : 'rgba(52,104,34,.35)'); g.addColorStop(1, 'rgba(90,140,50,0)'); c.fillStyle = g; c.fillRect(x - a, -a, 2 * a, 2 * a); }); } c.restore();
            line(9); c.strokeStyle = 'rgba(96,124,52,.8)'; c.lineWidth = 2; c.stroke();
            for (let i = 0; i < T / 15; i++) { const y = r() * T, a = 1.5 + r() ** 2 * 9, x = edge(y) + out * (r() * 12 - 5), v = r(); down(c, T, y, 14, () => { c.fillStyle = 'rgba(30,34,24,.4)'; c.beginPath(); c.ellipse(x + 1.5, 2, a, a * 0.75, 0, 0, 6.3); c.fill(); c.fillStyle = mixColour('#857f73', '#cfc7b4', v); c.beginPath(); c.ellipse(x, 0, a, a * 0.76, 0, 0, 6.3); c.fill(); c.fillStyle = 'rgba(255,255,255,.22)'; c.beginPath(); c.ellipse(x - a * 0.25, -a * 0.25, a * 0.45, a * 0.28, 0, 0, 6.3); c.fill(); }); }
            for (let i = 0; i < T / 46; i++) { const y = r() * T, x = edge(y) + out * (r() * 7 - 1), n = 5 + Math.floor(r() * 7), blades = Array.from({ length: n }, () => [(r() - 0.5) * 11, 8 + r() * 13, (r() - 0.5) * 10, r()]); down(c, T, y, 30, () => { c.lineCap = 'round'; for (const [a, l, b, t] of blades) { c.strokeStyle = mixColour('#3f6d24', '#a9bf56', t); c.lineWidth = 1.5; c.beginPath(); c.moveTo(x + a, 4); c.quadraticCurveTo(x + a, -l * 0.5, x + a + b, -l); c.stroke(); } }); }
            // Trees and bushes; some of them hang over the edge of the water.
            for (let i = 0; i < L * T / 9500; i++) { const s = r() < 0.4 ? 10 + r() * 12 : 22 + r() * 30, x = r() * L, y = r() * T, away = out * (x - edge(y)), q = Math.floor(r() * 1e9); if (away < s * 0.55 || (k ? x : L - x) < s * 1.25) continue; down(c, T, y, s * 2, () => { c.fillStyle = 'rgba(16,38,8,.32)'; c.beginPath(); c.ellipse(x + s * 0.35, s * 0.4, s * 1.05, s, 0, 0, 6.3); c.fill(); c.drawImage(trees[q % trees.length], x - 2 * s, -2 * s, 4 * s, 4 * s); }); }
        });
        this.banks = L > 12 ? [bank(0), bank(1)] : null;
        const D = this.flight.thickness * S, wood = (c, w, h, dark, light, seed) => { const r = seeded(seed), g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, mixColour(light, '#ffe2ac', 0.35)); g.addColorStop(0.2, light); g.addColorStop(1, dark); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 3 + h / 4; i++) { const y = r() * h, p = r() * 6; c.strokeStyle = r() < 0.6 ? 'rgba(40,16,4,.3)' : 'rgba(255,214,150,.2)'; c.lineWidth = 0.6 + r() * 1.3; c.beginPath(); for (let x = 0; x <= w; x += 8) c.lineTo(x, y + Math.sin(x / 30 + p) * 2); c.stroke(); } };
        this.beam = this._sheet(S, D, c => { const n = Math.max(1, Math.round(D / (S * 0.5))); for (let i = 0; i < n; i++) { c.save(); c.translate(0, i * D / n); wood(c, S, D / n, '#4a2813', '#9a6231', 5 + i); c.strokeStyle = 'rgba(24,10,2,.7)'; c.lineWidth = 1.2; c.strokeRect(0.6, 0.6, S - 1.2, D / n - 1.2); c.restore(); } c.fillStyle = '#d9a441'; const q = Math.min(2.6, S * 0.07); for (const x of [S * 0.16, S * 0.84]) for (let i = 0; i < n; i++) { c.beginPath(); c.arc(x, (i + 0.5) * D / n, q, 0, 6.3); c.fill(); } });
        this.crate = this._sheet(S, S, c => {
            c.beginPath(); c.roundRect(0.5, 0.5, S - 1, S - 1, S * 0.06); c.clip(); wood(c, S, S, '#b06a26', '#eab062', 8); c.strokeStyle = 'rgba(80,36,8,.55)'; c.lineWidth = Math.max(1, S * 0.025); for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(0, S * i / 4); c.lineTo(S, S * i / 4); c.stroke(); }
            const b = S * 0.13; for (const [x, y, w, h] of [[0, 0, S, b], [0, S - b, S, b], [0, 0, b, S], [S - b, 0, b, S]]) { c.fillStyle = '#8b4d1a'; c.fillRect(x, y, w, h); c.strokeStyle = 'rgba(255,220,150,.45)'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1); } c.fillStyle = '#ffdc86'; for (const x of [b / 2, S - b / 2]) for (const y of [b / 2, S - b / 2]) { c.beginPath(); c.arc(x, y, S * 0.028, 0, 6.3); c.fill(); }
        });
    }

    /** Screen height of a place on the river, y in cells. */
    _y(y) { return this.base - this.cell / 2 - (y - this.flight.y) * this.cell; }

    onCrash() { const r = Math.random; this.chips = Array.from({ length: 16 }, (_, i) => ({ x: this.left + (this.flight.x + (i % 4 + 0.5) / 4) * this.cell, y: this.base - (Math.floor(i / 4) + 0.5) / 4 * this.cell, vx: (r() - 0.5) * this.cell * 6, vy: (r() * 5 + 0.5) * this.cell, a: 0, w: (r() - 0.5) * 12, sx: i % 4, sy: 3 - Math.floor(i / 4) })); }
    update(dt) {
        super.update(dt); const f = this.flight, next = f.nextWall; if (f.inside) this.viewX = f.x;
        // Colour of the beam changes softly: 1 = the way is free, 0 = the next dam is in the way.
        const free = next.x === f.x || next.y > f.y + 0.5 + this.ahead ? 1 : 0; this.free = (this.free ?? 0) + (free - (this.free ?? 0)) * (1 - Math.exp(-dt * 16));
        if (this.phase === 'dead') for (const p of this.chips || []) { const drag = Math.exp(-dt * 2.4); p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.w * dt; p.vx *= drag; p.vy *= drag; p.w *= drag; }
    }
    /** The beam in front of the cube shines through every hole that fits and ends on the first dam that does not. */
    _beam(c, walls, horizon) {
        const S = this.cell, f = this.flight, x = this.left + this.viewX * S, top = this.base - S, stop = walls.find(w => w.index >= f.next && w.x !== f.x), end = this._y(stop ? stop.y : horizon), far = this._y(horizon), tone = [Math.round(255 - 95 * this.free), Math.round(176 + 70 * this.free), Math.round(110 + 40 * this.free)].join(',');
        const g = c.createLinearGradient(0, top, 0, far); g.addColorStop(0, `rgba(${tone},.46)`); g.addColorStop(0.55, `rgba(${tone},.24)`); g.addColorStop(1, `rgba(${tone},0)`); c.fillStyle = g; c.fillRect(x + 1, end, S - 2, Math.max(0, top - end));
        if (stop) this.spotAt = [x + S / 2, end, tone, Math.min(1, horizon - stop.y)]; else this.spotAt = null;
    }

    render() {
        const c = this.ctx, f = this.flight, S = this.cell, W = f.cols * S, L = this.left, T = LOOK.tile, D = f.thickness * S; c.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
        const run = (picture, x, shift) => { for (let y = ((shift % T) + T) % T - T; y < this.high; y += T) c.drawImage(picture, x, y, picture.w, T); }, shift = f.y * S;
        run(this.river, 0, shift);
        // Walls appear at the set distance, whatever the shape of the window.
        const horizon = f.y + 0.5 + this.ahead, shown = []; for (let i = f.first; f.wall(i).y < horizon; i++) if (this._y(f.wall(i).y) > -S && this._y(f.wall(i).y + f.thickness) < this.high) shown.push(f.wall(i));
        const cubeX = L + this.viewX * S, top = this.base - S, beside = this.banks ? Math.ceil(L * 0.5 / S) : 0; if (this.showAim && this.phase !== 'dead') this._beam(c, shown, horizon); else this.spotAt = null;
        for (const wall of shown) {
            const y = this._y(wall.y + f.thickness), x0 = -beside, x1 = f.cols + beside; c.globalAlpha = Math.min(1, horizon - wall.y);
            c.fillStyle = 'rgba(2,20,34,.4)'; for (const [a, b] of [[x0, wall.x], [wall.x + 1, x1]]) if (b > a) c.fillRect(L + a * S, y + D * 0.35, (b - a) * S, D * 0.65 + Math.min(9, S * 0.3));
            for (let x = x0; x < x1; x++) if (x !== wall.x) c.drawImage(this.beam, L + x * S, y, S, D);
            const p = Math.max(3, S * 0.09); for (const x of [L + wall.x * S - p, L + (wall.x + 1) * S]) { const g = c.createLinearGradient(x, 0, x + p, 0); g.addColorStop(0, '#8a5a12'); g.addColorStop(0.4, wall.index === f.next ? '#fff0ae' : '#e8bd62'); g.addColorStop(1, '#8a5a12'); c.fillStyle = g; c.fillRect(x, y - 2, p, D + 4); }
        }
        c.globalAlpha = 1; if (this.spotAt) { const [x, y, tone, a] = this.spotAt; glow(c, x, y, S * 1.1, `rgba(${tone},.9)`, 0.55 * a); }
        if (this.banks) { run(this.banks[0], 0, shift); run(this.banks[1], L + W, shift); }
        if (this.chips) for (const p of this.chips) { const q = this.crate, s = q.width / 4; c.save(); c.translate(p.x, p.y); c.rotate(p.a); c.drawImage(q, p.sx * s, p.sy * s, s, s, -S / 8, -S / 8, S / 4, S / 4); c.restore(); }
        else {
            const t = this.clock, rush = f.dashing ? Math.min(1, (f.speed / f.base - 1) / 5) : 0, wake = Math.min(1, f.base / 14); c.lineCap = 'round'; for (let i = 0; i < 6; i++) { const u = ((t * 2.2 + i / 6) % 1), l = 3 + rush * S * 2; c.strokeStyle = `rgba(228,250,250,${(0.5 + rush * 0.3) * (1 - u) * wake})`; c.lineWidth = 1 + S * 0.04; c.beginPath(); for (const side of [-1, 1]) { const a = cubeX + S * (0.5 + side * (0.36 + u * 0.35)), b = this.base + u * S * 1.9; c.moveTo(a, b); c.lineTo(a - side * S * 0.16, b + l); } c.stroke(); }
            c.fillStyle = 'rgba(2,20,34,.35)'; c.beginPath(); c.roundRect(cubeX + S * 0.05, top + S * 0.09, S, S, S * 0.08); c.fill(); if (rush > 0.05) { c.globalAlpha = 0.16 * rush; for (let i = 1; i < 6; i++) c.drawImage(this.crate, cubeX, top + i * S * 0.4, S, S); c.globalAlpha = 1; } c.drawImage(this.crate, cubeX, top, S, S);
        }
        const note = this.note(); stats(c, this.rows()); if (note) message(c, this.wide, this.high, ...note);
    }

    static getSettingsSchema() { const s = super.getSettingsSchema(); s.splice(6, 0, { key: 'viewDistance', label: 'Visible Distance (cells)', type: 'number', min: 4, max: 80, step: 1, default: VIEW }); return s; }
}
