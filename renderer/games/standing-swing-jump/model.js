/** Standing swing: the rider pumps by squatting and standing up, then jumps off as far as possible. */
export const DEFAULTS = Object.freeze({
    pace: 1.15, gravity: 9.81, ropeLength: 4.2, riderHeight: 1.75, squat: 0.5, legSpeed: 2.6, damping: 0.03, airDrag: 0.004,
    startAngle: 20, swings: 7, jumpPush: 1.7, tuck: 2.6, twist: 1.1,
});
export const WORLD = Object.freeze({ step: 1 / 240, clearance: 0.55, upright: 0.42, stumble: 0.95 });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** Height of the centre of mass above the seat for a given squat (0 = standing, 1 = deep squat). */
export const comHeight = (p, squat) => p.riderHeight * 0.56 * (1 - p.squat * squat);
export const pivot = p => p.ropeLength + WORLD.clearance;

export function create(p) { const a = -p.startAngle * Math.PI / 180; const s = { p, phase: 'ready', angle: a, spin: 0, squat: 0, time: 0, crossings: 0, x: 0, y: 0, vx: 0, vy: 0, body: a, turn: 0, turned: 0, flight: 0, peak: 0, peakAngle: Math.abs(a), distance: 0, landing: '', events: [] }; place(s); return s; }
function place(s) { const l = s.p.ropeLength - comHeight(s.p, s.squat); s.x = l * Math.sin(s.angle); s.y = pivot(s.p) - l * Math.cos(s.angle); s.body = s.angle; }
export const energyAngle = s => { const l = s.p.ropeLength - comHeight(s.p, s.squat), c = Math.cos(s.angle) - l * s.spin * s.spin / (2 * s.p.gravity); return c <= -1 ? Math.PI : Math.acos(Math.min(1, c)); };

/** input: { squat, jump, lean: -1..1 } */
export function step(s, dt, input) {
    const p = s.p; s.events.length = 0; if (s.phase === 'ready') { if (!input.squat) return; s.phase = 'swing'; } if (s.phase === 'over') return; s.time += dt;
    const rate = p.legSpeed / Math.max(0.05, p.riderHeight * 0.56 * p.squat), goal = input.squat ? 1 : 0, before = s.squat; s.squat += clamp(goal - s.squat, -rate * dt, rate * dt);
    if (s.phase === 'swing') {
        // Angular momentum about the pivot changes only by gravity and damping, so standing up at the bottom adds speed.
        const l0 = p.ropeLength - comHeight(p, before), l = p.ropeLength - comHeight(p, s.squat), was = s.angle; let m = l0 * l0 * s.spin; m += (-p.gravity * l * Math.sin(s.angle) - p.damping * l * l * s.spin) * dt; s.spin = m / (l * l); if (Math.abs(s.angle) > 1.5 && s.angle * s.spin > 0) s.spin *= 1 - 2.5 * dt; s.angle += s.spin * dt; if (Math.abs(s.angle) > 2) { s.angle = 2 * Math.sign(s.angle); s.spin = 0; }
        place(s); const dl = (l - l0) / dt, c = Math.cos(s.angle), q = Math.sin(s.angle); s.vx = l * s.spin * c + dl * q; s.vy = l * s.spin * q - dl * c; if (was * s.angle < 0) { s.crossings++; s.events.push('bottom'); if (s.crossings % 2 === 0) s.peakAngle = 0; } s.peakAngle = Math.max(s.peakAngle, Math.abs(s.angle));
        const out = p.swings > 0 && s.crossings >= p.swings * 2; if (input.jump || out && s.angle > 0.6) { const push = p.jumpPush * s.squat + p.jumpPush * 0.35; s.vx += -q * push; s.vy += c * push; s.phase = 'fly'; s.turn = s.spin; s.takeoff = s.angle; s.peak = s.y; s.events.push('jump'); }
    } else {
        s.flight += dt; const v = Math.hypot(s.vx, s.vy); s.vx -= p.airDrag * v * s.vx * dt; s.vy -= (p.gravity + p.airDrag * v * s.vy) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.peak = Math.max(s.peak, s.y);
        // A tucked body turns faster; the arms can add a little turning of their own.
        s.turn += p.twist * (input.lean || 0) * dt * -1; const speed = s.turn * (1 + (p.tuck - 1) * s.squat); s.body += speed * dt; s.turned += speed * dt; const tilt = wrap(s.body), leg = comHeight(p, s.squat), low = Math.max(0.24, leg * Math.max(0, Math.cos(tilt)));
        if (s.y <= low && s.vy < 0) { s.y = low; const off = Math.abs(tilt), feet = s.x + leg * Math.sin(tilt); s.landing = off < WORLD.upright ? 'clean' : off < WORLD.stumble ? 'stumble' : 'fall'; s.distance = Math.max(0, s.landing === 'clean' ? feet : s.landing === 'stumble' ? Math.min(feet, s.x) : s.x - 0.6); s.flips = Math.round(Math.abs(s.turned) / (2 * Math.PI)); s.tilt = tilt; s.phase = 'over'; s.events.push('land'); }
    }
}
/** Landing point of the body when jumping now. */
export function forecast(s) { const c = { ...s, p: s.p, events: [] }, out = []; for (let i = 0; i < 1500 && c.phase !== 'over'; i++) { step(c, 1 / 120, { squat: false, jump: c.phase === 'swing', lean: 0 }); if (i % 8 === 0) out.push([c.x, c.y]); } return { path: out, distance: c.distance, landing: c.landing }; }
/** Rhythm that adds the most energy: down at the turning points, up at the bottom. */
export const shouldSquat = s => s.angle * s.spin < 0;
