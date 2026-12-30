/**
 * Cup and ball in space. The hand is a pose (position, velocity, up direction); the ball is free,
 * tied by a string and really touches the bowl, its rim and the handle. Units are toy lengths.
 */
export const DEFAULTS = Object.freeze({ gravity: 8.8, ropeLength: 1.7, ballRadius: 0.26, cupRadius: 0.34, bounce: 0.25, handleLength: 0.95, ropeAt: 0.72, wall: 0.045, handleRadius: 0.1, airDrag: 0.02, grip: 9, holdTime: 0.2, showTime: 0.55 });
export const STEP = 1 / 600;
export const V = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: a => Math.hypot(a[0], a[1], a[2]), scale: (a, k) => [a[0] * k, a[1] * k, a[2] * k], unit: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t] };

export function create(p) { const s = { p, pos: [0, 0, 0], vel: [0, 0, 0], up: [0, 1, 0], ball: [0, 0, 0], ballVel: [0, 0, 0], guide: null, phase: 'play', trying: false, rest: 0, show: 0, streak: 0, time: 0, events: [] }; hang(s); return s; }
export const cup = s => V.add(s.pos, s.up, s.p.handleLength), ring = s => V.add(s.pos, s.up, s.p.handleLength * s.p.ropeAt);
export function hang(s) { s.ball = V.add(ring(s), [0, -1, 0], s.p.ropeLength * 0.999); s.ballVel = [...s.vel]; s.trying = false; s.rest = 0; s.show = 0; }

/** Advances by STEP. hand: { pos, vel, up } at the end of the step. */
export function step(s, hand) {
    const p = s.p, dt = STEP, oldUp = s.up; s.events.length = 0; if (s.phase !== 'play') return; s.time += dt; s.pos = hand.pos; s.vel = hand.vel; s.up = V.unit(hand.up); const turn = V.scale(V.sub(s.up, oldUp), 1 / dt), c = cup(s), a = ring(s), velAt = u => V.add(s.vel, turn, u), r = p.ballRadius, R = p.cupRadius;
    if (s.show > 0) { // a caught ball is shown for a moment, then lifted out to hang again
        s.show -= dt; const t = 1 - s.show / p.showTime, seat = V.add(c, s.up, -Math.max(0, R - r)); if (t < 0.45) s.ball = seat; else { const u = (t - 0.45) / 0.55, side = Math.abs(s.up[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1], over = V.add(V.add(c, s.up, r * 1.6), side, R + r * 1.8), low = V.add(a, [0, -1, 0], p.ropeLength * 0.999); s.ball = V.mix(V.mix(seat, over, u), V.mix(over, low, u), u); } if (s.show <= 0) hang(s); return;
    }
    s.ballVel = V.add(V.scale(s.ballVel, 1 - p.airDrag * V.len(s.ballVel) * dt), [0, -p.gravity, 0], dt); s.ball = V.add(s.ball, s.ballVel, dt);
    const push = (n, depth, u, bounce) => { s.ball = V.add(s.ball, n, depth); const rel = V.sub(s.ballVel, velAt(u)), v = V.dot(rel, n); if (v < 0) { if (v < -0.35) s.events.push(['hit', -v]); s.ballVel = V.add(s.ballVel, n, -v * (1 + (v < -0.35 ? bounce : 0))); const slide = V.add(rel, n, -v); s.ballVel = V.add(s.ballVel, slide, -Math.min(1, p.grip * dt)); } };
    // String: only pulls, does not stretch.
    let d = V.sub(s.ball, a), l = V.len(d); if (l > p.ropeLength) { const n = V.scale(d, 1 / l); s.ball = V.add(a, n, p.ropeLength); const v = V.dot(V.sub(s.ballVel, velAt(p.handleLength * p.ropeAt)), n); if (v > 0) { if (v > 1.2) s.events.push(['tug', v]); s.ballVel = V.add(s.ballVel, n, -v); } }
    // A ball pulled up from below swings out beside the toy instead of knocking against its underside.
    { const g = V.sub(s.ball, s.pos), k = V.dot(g, s.up), side = V.add(g, s.up, -k), sl = V.len(side), clear = R + r + p.wall * 1.6, rel = V.sub(s.ballVel, velAt(k)), rise = V.dot(rel, s.up), left = p.handleLength - k;
      if (rise > 0.8 && left > 0 && sl < clear) { s.guide = sl > 0.04 ? V.scale(side, 1 / sl) : s.guide || V.unit([s.up[1], -s.up[0], 0.35]); const lateral = V.add(rel, s.up, -rise), want = V.scale(s.guide, Math.min((clear - sl) * rise / Math.max(0.03, left * 0.8), 9)); s.ballVel = V.add(s.ballVel, V.sub(want, lateral), Math.min(1, 60 * dt)); if (left < 0.6) { const o = Math.max(0, clear * (1 - left / 0.6) - sl); s.ball = V.add(s.ball, s.guide, Math.min(o, 0.03)); } }
      else if (s.guide) { if (left <= 0 && rise > 0) s.ballVel = V.add(V.add(velAt(k), s.up, rise), s.guide, -0.16 * rise); s.guide = null; } }
    // Bowl (a hemisphere open towards up), its rim and the handle.
    d = V.sub(s.ball, c); const h = V.dot(d, s.up), out = V.add(d, s.up, -h), w = V.len(out); l = V.len(d);
    if (h < 0 && l < R + r + p.wall) { const n = l > 1e-6 ? V.scale(d, 1 / l) : [0, 1, 0]; if (l < R) { if (l > R - r && R > r) push(V.scale(n, -1), l - (R - r), p.handleLength, p.bounce); } else push(n, R + r + p.wall - l, p.handleLength, p.bounce); }
    const edge = w > 1e-6 ? V.add(c, out, (R + p.wall / 2) / w) : V.add(c, [0, 0, 0]); if (w > 1e-6) { const e = V.sub(s.ball, edge), q = V.len(e), min = r + p.wall / 2; if (q < min && q > 1e-6 && !(h < 0 && l < R)) push(V.scale(e, 1 / q), min - q, p.handleLength, p.bounce); }
    const g = V.sub(s.ball, s.pos), k = V.dot(g, s.up), side = V.add(g, s.up, -k), sl = V.len(side); if (!s.guide && k > -r && k < p.handleLength - R && sl < r + p.handleRadius && sl > 1e-6) push(V.scale(side, 1 / sl), r + p.handleRadius - sl, k, p.bounce);
    // Scoring: once the ball rises above the cup it has to stay there.
    const height = V.dot(V.sub(s.ball, c), s.up), rise = s.ball[1] - c[1]; if (!s.trying && rise > r * 0.6) { s.trying = true; s.events.push(['up', 0]); }
    const calm = V.len(V.sub(s.ballVel, velAt(p.handleLength))), inside = V.len(out) < R * 0.6 && height < r * 1.1 && height > -R && s.up[1] > 0.25; s.rest = s.trying && inside && calm < 0.9 ? s.rest + dt : 0;
    if (s.rest > p.holdTime) { s.streak++; s.trying = false; s.rest = 0; s.show = p.showTime; s.events.push(['catch', s.streak]); }
    else if (s.trying && s.ball[1] < a[1] - r) { s.phase = 'over'; s.events.push(['miss', 0]); }
}

/** Hand driven by a wished position (mouse, keys) or by accelerations of the phone. */
export class Hand {
    constructor(p, o = {}) { Object.assign(this, { p, pos: [0, 0, 0], vel: [0, 0, 0], up: [0, 1, 0], reach: 1.5, follow: 26, home: 3.2, drag: 3.2, turn: 24, ...o }); }
    step(dt, { target = null, accel = null, up }) {
        const f = target ? V.add(V.scale(V.sub(target, this.pos), this.follow ** 2), this.vel, -2 * this.follow) : V.add(V.add(accel || [0, 0, 0], this.pos, -(this.home ** 2)), this.vel, -this.drag);
        this.vel = V.add(this.vel, f, dt); this.pos = V.add(this.pos, this.vel, dt); const l = V.len(this.pos); if (l > this.reach) { const n = V.scale(this.pos, 1 / l), v = V.dot(this.vel, n); this.pos = V.scale(n, this.reach); if (v > 0) this.vel = V.add(this.vel, n, -v); } this.up = V.unit(V.mix(this.up, up, 1 - Math.exp(-this.turn * dt))); return this;
    }
}
