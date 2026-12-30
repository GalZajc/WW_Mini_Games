/** Mechanics of the vine swing: a pendulum of adjustable length, free flight and generous catching. */
import { seeded } from '../../core/scenery2d.js';

export const DEFAULTS = Object.freeze({
    pace: 1.3, gravity: 9.81, push: 3.4, climbSpeed: 2.2, leap: 1.2, catchReach: 1.15, flow: 0.6, drag: 0.035,
    firstGap: 70, lastGap: 110, growth: 25, vineLength: 5.2, vineSpread: 0.7, heightSpread: 0.6,
});
export const WORLD = Object.freeze({ step: 1 / 240, anchor: 10.6, ground: 0.55, start: -0.85, shortest: 1.5, amplitude: 1.08, limit: 1.75 });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Farthest horizontal distance to a vine that a good swing reaches without help. */
export function farthest(from, to, p) {
    let best = 0; const L = from.L, g = p.gravity, tip = to.y - to.L;
    for (let a = 0.35; a < WORLD.amplitude; a += 0.05) { const v = Math.sqrt(Math.max(0, 2 * g * L * (Math.cos(a) - Math.cos(WORLD.amplitude)))), vx = v * Math.cos(a), vy = v * Math.sin(a) + p.leap, x0 = L * Math.sin(a), y0 = from.y - L * Math.cos(a); const q = vy * vy - 2 * g * (tip + 0.35 - y0); if (q < 0) continue; const t = (vy + Math.sqrt(q)) / g; best = Math.max(best, x0 + vx * t); } return best;
}
export function create(p, seed) {
    const s = { p, seed: seed >>> 0, random: seeded(seed), vines: [], phase: 'ready', on: 0, L: 0, angle: WORLD.start, spin: 0, x: 0, y: 0, vx: 0, vy: 0, time: 0, air: 0, caught: 0, far: 0, last: -1, armed: true, events: [], blend: 0, bx: 0, by: 0 };
    s.vines.push({ id: 0, x: 0, y: WORLD.anchor, L: p.vineLength, a: WORLD.start, w: 0 }); s.L = p.vineLength - 0.35; extend(s); place(s); s.origin = s.x; return s;
}
function extend(s) {
    const { p, random } = s, normal = () => clamp(Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(6.283 * random()), -1.8, 1.8);
    while (s.vines.at(-1).id < s.caught + 7) { const q = s.vines.at(-1), id = q.id + 1, v = { id, L: clamp(p.vineLength + p.vineSpread * normal(), 3.2, 7.6), y: clamp(WORLD.anchor + p.heightSpread * normal(), WORLD.anchor - 1.4, WORLD.anchor + 1.4), a: (random() - 0.5) * 0.1, w: 0 }, share = p.firstGap + (p.lastGap - p.firstGap) * (1 - Math.exp(-(id - 1) / Math.max(0.01, p.growth))); v.L = Math.min(v.L, v.y - 2.4); const max = farthest(q, v, p); v.gap = Math.max(2.2, max * share / 100 * (0.92 + random() * 0.16)); v.x = q.x + v.gap; s.vines.push(v); } while (s.vines.length && s.vines[0].id < s.caught - 5) s.vines.shift();
}
const vine = (s, id) => s.vines.find(v => v.id === id);
function place(s) { const v = vine(s, s.on); s.x = v.x + Math.sin(s.angle) * s.L; s.y = v.y - Math.cos(s.angle) * s.L; }
/** Nearest point of a hanging vine; the hands may hold it anywhere between its top part and its end. */
export function nearest(v, x, y) { const ux = Math.sin(v.a), uy = -Math.cos(v.a), d = clamp((x - v.x) * ux + (y - v.y) * uy, WORLD.shortest, v.L - 0.1), px = v.x + ux * d, py = v.y + uy * d; return { d, x: px, y: py, gap: Math.hypot(x - px, y - py) }; }
/** One fixed step. input: { hold, push: -1..1, climb: -1..1 } */
export function step(s, dt, input) {
    const p = s.p; s.events.length = 0; if (s.phase === 'over') return; if (s.phase === 'ready') { if (!input.hold) return; s.phase = 'swing'; } s.time += dt; s.blend = Math.max(0, s.blend - dt / 0.16);
    for (const v of s.vines) if (v.id !== s.on || s.phase !== 'swing') { v.w += (-p.gravity / v.L * Math.sin(v.a) - 0.55 * v.w) * dt; v.a += v.w * dt; }
    if (s.phase === 'swing') {
        const v = vine(s, s.on), rate = p.climbSpeed * (input.climb || 0), L = clamp(s.L - rate * dt, WORLD.shortest, v.L - 0.1), dl = (L - s.L) / dt; s.L = L;
        let acc = -p.gravity / L * Math.sin(s.angle) - 2 * dl / L * s.spin - p.drag * s.spin + p.push * (input.push || 0) * Math.max(0, Math.cos(s.angle)) / L; if (Math.abs(s.angle) > 1.35 && s.angle * s.spin > 0) acc -= 3 * s.spin; s.spin += acc * dt; s.angle = clamp(s.angle + s.spin * dt, -WORLD.limit, WORLD.limit); v.a = s.angle; v.w = s.spin; place(s); const c = Math.cos(s.angle), q = Math.sin(s.angle); s.vx = s.spin * L * c + dl * q; s.vy = s.spin * L * q - dl * c;
        if (!input.hold) { s.phase = 'fly'; s.last = s.on; s.air = 0; s.vy += p.leap; s.armed = false; v.w *= 0.4; s.events.push('release'); }
    } else {
        s.air += dt; s.vy -= p.gravity * dt; s.x += s.vx * dt; s.y += s.vy * dt; if (!input.hold) s.armed = true;
        if (input.hold && s.armed) { let best = null, which = null; for (const v of s.vines) { if (v.id === s.last && s.air < 0.7) continue; const n = nearest(v, s.x, s.y); if (n.gap < p.catchReach && (!best || n.gap < best.gap)) { best = n; which = v; } } if (best) grab(s, which, best); }
        if (s.y < WORLD.ground) { s.y = WORLD.ground; s.phase = 'over'; s.events.push('fall'); }
    }
    s.far = Math.max(s.far, s.x - s.origin);
}
function grab(s, v, n) {
    const speed = Math.hypot(s.vx, s.vy), tx = Math.cos(v.a), ty = Math.sin(v.a), along = s.vx * tx + s.vy * ty; s.bx = s.x - n.x; s.by = s.y - n.y; s.blend = 1; s.phase = 'swing'; s.on = v.id; s.L = n.d; s.angle = v.a;
    // Part of the speed along the vine is turned into the swing, which keeps the run flowing.
    s.spin = Math.sign(along || 1) * (Math.abs(along) + s.p.flow * (speed - Math.abs(along))) / n.d; if (v.id > s.caught) { s.events.push('catch'); s.caught = v.id; } else s.events.push('regrab'); extend(s); place(s);
}
/** Path after letting go now: points and the vine it would reach (or null). */
export function forecast(s, points = 26) {
    const p = s.p, out = []; let x = s.x, y = s.y, vx = s.vx, vy = s.vy + (s.phase === 'swing' ? p.leap : 0), hit = null; const dt = 0.05; for (let i = 0; i < points; i++) { vy -= p.gravity * dt; x += vx * dt; y += vy * dt; if (y < WORLD.ground) break; out.push([x, y]); if (i > 3) for (const v of s.vines) if (v.id > s.on && nearest(v, x, y).gap < p.catchReach * 0.72) { hit = v; break; } if (hit) break; } return { path: out, hit };
}
/** Simple player used by the tests: swings until the flight path meets the next vine. */
export function autopilot(s) { if (s.phase === 'fly') { const near = s.vines.some(v => v.id > s.last && nearest(v, s.x, s.y).gap < s.p.catchReach * 0.8); return { hold: near, push: 0, climb: 0 }; } const f = s.spin > 0 && s.angle > 0.1 ? forecast(s) : null; return { hold: !f?.hit, push: Math.sign(s.spin || 1), climb: s.L < vine(s, s.on).L - 0.5 ? -1 : 0 }; }
