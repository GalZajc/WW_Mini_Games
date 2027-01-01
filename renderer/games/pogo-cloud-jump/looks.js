/** How Pogo Jump looks: the furry hopper on its spring board, the planks up in space and the sky there. No rules of the game are in here. */
import { HOPPER, drawSprite } from '../../core/sprites.js';
import { seeded, sheet } from '../../core/scenery2d.js';

const UNIT = 36; // pixels of the game per unit of the sculpture (1.6 units from the hips to the crown)
const EYES = [[0.217, 1.31], [0.48, 1.31]], EYE = 0.135; // middles and radius, in units; printed by tools/models/hopper.py
const LEG = 3.4; // thickness of the legs
const ARM = Object.freeze({ long: 31, shoulder: [3, -25], apart: 9, rest: [0.5, -0.62], bend: 0.35 }); // pixels; rest: angle of the front and back arm from hanging straight down
const SPRING = Object.freeze({ turns: 7, wide: 12, wire: 3.6, tilt: 2.4 });

function spring(ctx, top, bottom) {
    const { turns, wide, wire, tilt } = SPRING, n = 14, metal = ctx.createLinearGradient(-wide, 0, wide, 0); for (const [t, c] of [[0, '#6f7b8a'], [0.24, '#f7fafc'], [0.5, '#c3ccd7'], [0.78, '#8b97a6'], [1, '#56606d']]) metal.addColorStop(t, c);
    const half = (i, edge) => { ctx.beginPath(); for (let j = 0; j <= n; j++) { const a = (i + j / n) * Math.PI, t = (i + j / n) / (2 * turns); const x = Math.cos(a) * wide, y = top + (bottom - top) * t + Math.sin(a) * tilt; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.lineWidth = wire + (edge ? 1.8 : 0); ctx.strokeStyle = edge || (i % 2 ? '#7d8998' : metal); ctx.stroke(); };
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; for (let i = 1; i < 2 * turns; i += 2) { half(i, '#39424e'); half(i); } for (let i = 0; i < 2 * turns; i += 2) { half(i, '#39424e'); half(i); }
}

/** One arm: a black stick with an elbow and a hand. */
function arm(ctx, x, angle) { const [, y] = ARM.shoulder, l = ARM.long / 2, a = angle, b = angle + ARM.bend, ex = x + Math.sin(a) * l, ey = y + Math.cos(a) * l, hx = ex + Math.sin(b) * l, hy = ey + Math.cos(b) * l; ctx.strokeStyle = ctx.fillStyle = '#14161b'; ctx.lineWidth = LEG; ctx.lineCap = ctx.lineJoin = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(ex, ey); ctx.lineTo(hx, hy); ctx.stroke(); ctx.beginPath(); ctx.arc(hx, hy, LEG * 0.95, 0, 7); ctx.fill(); }

/** Arms that keep the angular momentum: in the air they turn against the body, on a plank they calm down. Only for the eye. */
export class Arms {
    constructor() { this.turn = 0; this.speed = 0; this.last = null; }
    /** body: angle of the body; ratio: moment of inertia of the body divided by that of the arms. */
    tick(dt, body, standing, ratio = 3.4) { const by = this.last === null ? 0 : body - this.last; this.last = body; if (dt <= 0) return this.turn; if (!standing) { const w = -(ratio + 1) * by / dt; this.speed += (w - this.speed) * Math.min(1, dt * 30); } else this.speed += (-60 * Math.atan2(Math.sin(this.turn), Math.cos(this.turn)) - 11 * this.speed) * dt; this.speed = Math.max(-26, Math.min(26, this.speed)); this.turn += this.speed * dt; return this.turn; }
}

/** hip, feet, tip: heights of the hips, the board and the tip of the spring below the middle of the hopper; knee: how far forward the knees are; rise: upward speed in m/s. */
export function drawHopper(ctx, { hip, feet, tip, knee, rise = 0, crashed = false, time = 0, arms = 0 }) {
    const middle = (hip + feet - 8) / 2;
    spring(ctx, feet + 6, tip - 4);
    // rubber foot; it touches the plank where the tip of the spring does
    ctx.fillStyle = '#2b2f38'; ctx.beginPath(); ctx.roundRect(-7.5, tip - 3.2, 15, 6.7, 3); ctx.fill(); ctx.fillStyle = '#ff8a2a'; ctx.fillRect(-6.8, tip - 2.1, 13.6, 1.8); ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(-5, tip - 2.1, 4, 1.8);
    // legs: plain black sticks with flat feet
    ctx.strokeStyle = '#14161b'; ctx.lineWidth = LEG; ctx.lineCap = ctx.lineJoin = 'round';
    for (const x of [-7, 6]) { ctx.beginPath(); ctx.moveTo(x, hip - 4); ctx.lineTo(x + knee, middle); ctx.lineTo(x, feet - LEG / 2 - 0.6); ctx.lineTo(x + 7, feet - LEG / 2 - 0.6); ctx.stroke(); }
    // the board he stands on, and the cup that holds the spring
    const plate = ctx.createLinearGradient(0, feet, 0, feet + 5.5); plate.addColorStop(0, '#f4f7fa'); plate.addColorStop(0.45, '#aab4c0'); plate.addColorStop(1, '#66707d'); ctx.fillStyle = plate; ctx.strokeStyle = '#39424e'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.roundRect(-18, feet - 0.4, 36, 4.8, 2.2); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.roundRect(-8, feet + 4, 16, 3.6, 1.6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffc83a'; for (const x of [-15.2, 13.2]) { ctx.beginPath(); ctx.arc(x + 1, feet + 2, 1.1, 0, 7); ctx.fill(); }
    // the body swings a little against the movement
    ctx.save(); ctx.translate(0, hip - 1); const pull = Math.max(-1, Math.min(1, rise / 9)), lift = crashed ? 0 : Math.max(0, -pull) * 1.5; ctx.scale(1 - 0.035 * pull, 1 + 0.05 * pull); arm(ctx, ARM.shoulder[0] - ARM.apart, ARM.rest[1] - lift + arms); drawSprite(ctx, 'hopper', HOPPER, UNIT); arm(ctx, ARM.shoulder[0] + ARM.apart, ARM.rest[0] + lift + arms);
    const blink = time % 3.7 > 3.57 && !crashed, r = EYE * UNIT;
    for (const [x, y] of EYES) {
        ctx.save(); ctx.translate(x * UNIT, -y * UNIT);
        if (blink) { ctx.fillStyle = '#f2bd1c'; ctx.beginPath(); ctx.arc(0, 0, r + 0.5, 0, 7); ctx.fill(); ctx.strokeStyle = '#6e4c08'; ctx.lineWidth = 1.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(0, -r * 0.5, r, 0.6, Math.PI - 0.6); ctx.stroke(); }
        else if (crashed) { const a = r * 0.5; ctx.strokeStyle = '#a3222b'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-a, -a); ctx.lineTo(a, a); ctx.moveTo(a, -a); ctx.lineTo(-a, a); ctx.stroke(); }
        else { ctx.translate(r * 0.34, -pull * r * 0.3); ctx.fillStyle = '#17131f'; ctx.beginPath(); ctx.arc(0, 0, r * 0.56, 0, 7); ctx.fill(); ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-r * 0.18, -r * 0.2, r * 0.18, 0, 7); ctx.fill(); }
        ctx.restore();
    }
    ctx.restore();
}

/** A landing pad for the planks above the clouds; `part`: from 0 (not there) to 1. */
export function drawPad(ctx, x, y, w, h, part, time) {
    ctx.save(); ctx.globalAlpha = part; const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#dfe7f2'); g.addColorStop(0.3, '#8b98ad'); g.addColorStop(1, '#2c3448'); ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x, y, w, h, 5); ctx.fill(); ctx.strokeStyle = '#161b2a'; ctx.lineWidth = 1.2; ctx.stroke();
    const glow = 0.6 + 0.25 * Math.sin(time * 2.4 + x); ctx.fillStyle = `rgba(90,232,255,${glow * 0.28})`; ctx.fillRect(x + 7, y + h * 0.42, w - 14, 7); ctx.fillStyle = `rgba(160,246,255,${glow})`; ctx.fillRect(x + 9, y + h * 0.5, w - 18, 2.6); ctx.fillStyle = '#4a556d'; for (let i = x + w / 4; i < x + w - 4; i += w / 4) ctx.fillRect(i, y + 2, 1.4, h - 4);
    for (const q of [x + 12, x + w - 24]) { const f = ctx.createLinearGradient(0, y + h, 0, y + h + 15); f.addColorStop(0, `rgba(120,225,255,${glow})`); f.addColorStop(1, 'rgba(80,120,255,0)'); ctx.fillStyle = '#39435a'; ctx.fillRect(q, y + h - 1, 12, 3.5); ctx.fillStyle = f; ctx.beginPath(); ctx.moveTo(q + 1, y + h + 2); ctx.lineTo(q + 11, y + h + 2); ctx.lineTo(q + 6, y + h + 15); ctx.fill(); } ctx.restore();
}

/* Planets and clouds of stars. from: height in metres at which they stand in the middle of the picture; size in parts of the width. */
const HEAVENS = [{ from: 78, x: 0.78, size: 0.13, kind: 'moon' }, { from: 104, x: 0.2, size: 0.17, kind: 'ringed' }, { from: 132, x: 0.84, size: 0.2, kind: 'blue' }, { from: 165, x: 0.24, size: 0.12, kind: 'red' }, { from: 200, x: 0.7, size: 0.24, kind: 'ringed' }, { from: 240, x: 0.25, size: 0.2, kind: 'blue' }];
const LOOK = { moon: ['#fdf6e0', '#cfc4aa', '#a89a80'], ringed: ['#ffe0a8', '#e2a35c', '#a5602f'], blue: ['#bff0ff', '#4aa0e0', '#1f4f9c'], red: ['#ffb894', '#d8603c', '#7e2a20'] }, kept = new Map();
function planet(kind) {
    if (kept.has(kind)) return kept.get(kind); const S = 320, R = 100, r = seeded(kind.length * 7 + 3), [light, mid, dark] = LOOK[kind];
    const made = sheet(S, S, c => {
        c.translate(S / 2, S / 2); const ring = front => { if (kind !== 'ringed') return; c.save(); c.rotate(-0.35); c.scale(1, 0.28); for (const [q, w, a] of [[142, 13, 0.75], [126, 8, 0.5], [154, 4, 0.5]]) { c.strokeStyle = `rgba(244,214,164,${a})`; c.lineWidth = w; c.beginPath(); c.arc(0, 0, q, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); c.stroke(); } c.restore(); };
        const halo = c.createRadialGradient(0, 0, R * 0.9, 0, 0, R * 1.45); halo.addColorStop(0, `${light}55`); halo.addColorStop(1, `${light}00`); c.fillStyle = halo; c.fillRect(-S / 2, -S / 2, S, S); ring(false);
        c.save(); c.beginPath(); c.arc(0, 0, R, 0, 7); c.clip(); c.fillStyle = mid; c.fillRect(-R, -R, 2 * R, 2 * R);
        if (kind === 'ringed') for (let y = -R; y < R; y += 9 + r() * 12) { c.fillStyle = r() < 0.5 ? `${light}66` : `${dark}55`; c.beginPath(); c.ellipse(0, y, R * 1.2, 4 + r() * 6, -0.06, 0, 7); c.fill(); }
        else if (kind === 'blue') for (let i = 0; i < 26; i++) { c.fillStyle = i % 2 ? 'rgba(255,255,255,.34)' : 'rgba(94,186,110,.5)'; c.beginPath(); c.ellipse((r() - 0.5) * 190, (r() - 0.5) * 190, 12 + r() * 34, 5 + r() * 11, (r() - 0.5) * 0.9, 0, 7); c.fill(); }
        else for (let i = 0; i < 24; i++) { const x = (r() - 0.5) * 180, y = (r() - 0.5) * 180, q = 4 + r() * 15; c.fillStyle = `${dark}88`; c.beginPath(); c.arc(x, y, q, 0, 7); c.fill(); c.fillStyle = `${light}66`; c.beginPath(); c.arc(x + q * 0.16, y + q * 0.2, q * 0.82, 0, 7); c.fill(); }
        const shade = c.createRadialGradient(-R * 0.45, -R * 0.5, R * 0.1, -R * 0.15, -R * 0.15, R * 1.25); shade.addColorStop(0, `${light}99`); shade.addColorStop(0.45, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(6,6,26,.86)'); c.fillStyle = shade; c.fillRect(-R, -R, 2 * R, 2 * R); c.restore(); ring(true);
    }); kept.set(kind, made); return made;
}
function nebula() {
    if (!kept.has('nebula')) { const r = seeded(21); kept.set('nebula', sheet(512, 512, c => { for (let i = 0; i < 70; i++) { const t = r(), x = 512 * t + (r() - 0.5) * 120, y = 430 - 350 * t + (r() - 0.5) * 130, q = 30 + r() * 80, g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, ['rgba(150,96,220,.10)', 'rgba(70,140,230,.10)', 'rgba(236,110,160,.08)'][i % 3]); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 512, 512); } for (let i = 0; i < 420; i++) { const t = r(); c.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.5})`; c.fillRect(512 * t + (r() - 0.5) * 190, 430 - 350 * t + (r() - 0.5) * 190, 1, 1); } })); } return kept.get('nebula');
}
export function drawHeavens(ctx, w, h, altitude) {
    const clear = Math.max(0, Math.min(1, (altitude - 70) / 45)); if (clear > 0) { ctx.globalAlpha = clear; const k = Math.max(w, h) * 1.15; ctx.drawImage(nebula(), (w - k) / 2, (h - k) / 2, k, k); ctx.globalAlpha = 1; }
    for (const p of HEAVENS) { const s = p.size * w * 1.6, y = h * 0.42 + (altitude - p.from) * h / 34; if (y < -s || y > h + s) continue; ctx.globalAlpha = Math.max(0, Math.min(1, (altitude - 55) / 15)); ctx.drawImage(planet(p.kind), p.x * w - s / 2, y - s / 2, s, s); } ctx.globalAlpha = 1;
}
