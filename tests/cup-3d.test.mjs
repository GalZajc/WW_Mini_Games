import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, Hand, STEP, V, create, cup, ring, step } from '../renderer/games/cup-and-ball/model-3d.js';
/** Plays like a careful person: jerk up, move under the ball, yield while it lands. Phone input arrives 60 times a second. */
function play(phone, lean, seconds = 40) {
    const p = { ...DEFAULTS }, s = create(p), h = new Hand(p); let low = false, ph = 0, order = null, worst = 0; for (let i = 0; i < seconds / STEP && s.phase === 'play'; i++) { ph += STEP; const c = cup(s); let to; if (s.show > 0) { ph = 0; to = [0, -0.4, 0]; } else if (!s.trying) { low = false; to = ph % 2.2 < 1.5 ? [0, -0.55, 0] : [0, 0.75, 0]; } else { if (s.ballVel[1] < 0 && s.ball[1] - c[1] < 0.75) low = true; to = [s.ball[0] + s.ballVel[0] * 0.08 - s.up[0] * p.handleLength, low ? -0.5 : 0.15, s.ball[2] + s.ballVel[2] * 0.08]; }
        if (i % 10 === 0) { const a = lean * Math.sin(i * STEP * 2), up = [Math.sin(a), Math.cos(a), 0]; if (phone) { const f = V.add(V.scale(V.sub(to, h.pos), 300), h.vel, -34), l = V.len(f); order = { up, accel: V.scale(f, Math.min(1, 130 / l)) }; } else order = { up, target: to }; }
        h.step(STEP, order); step(s, h); if (!s.show) worst = Math.max(worst, V.len(V.sub(s.ball, ring(s))) - p.ropeLength); assert.ok(s.ball.every(Number.isFinite)); } return { streak: s.streak, worst };
}
test('the ball can be caught again and again by mouse and by phone', () => { const a = play(false, 0), b = play(true, 0), c = play(true, 0.12); console.log('catches', a.streak, b.streak, c.streak); assert.ok(a.streak >= 3 && b.streak >= 3 && c.streak >= 3); for (const r of [a, b, c]) assert.ok(r.worst < 0.12, `string stretched by ${r.worst}`); });
test('a ball resting in the cup stays in it and a hanging ball does not count', () => { const s = create({ ...DEFAULTS }), h = { pos: [0, 0, 0], vel: [0, 0, 0], up: [0, 1, 0] }; for (let i = 0; i < 1200; i++) step(s, h); assert.equal(s.streak, 0); assert.equal(s.phase, 'play'); s.ball = V.add(cup(s), [0, 0.5, 0]); s.ballVel = [0, 0, 0]; for (let i = 0; i < 900 && !s.streak; i++) step(s, h); assert.equal(s.streak, 1); });
