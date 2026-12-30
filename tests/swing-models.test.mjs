// Rules of motion of Tarzan Swing and Swing Jump, played by simple bots.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as Tarzan from '../renderer/games/tarzan-swing/model.js';
import * as Swing from '../renderer/games/standing-swing-jump/model.js';

function travel(seed, frames = Infinity) {
    const s = Tarzan.create({ ...Tarzan.DEFAULTS }, seed); let input = Tarzan.autopilot(s);
    for (let i = 0; i < 240 * 200 && s.phase !== 'over' && s.caught < 25 && i < frames; i++) { if (i % 4 === 0) input = Tarzan.autopilot(s); if (s.phase === 'ready') input.hold = true; Tarzan.step(s, Tarzan.WORLD.step, input); } return s;
}
test('Tarzan: every seeded forest can be crossed', () => { for (let seed = 1; seed <= 25; seed++) assert.equal(travel(seed).caught, 25, `seed ${seed}`); });
test('Tarzan: the same seed gives the same journey', () => { const a = travel(7, 5000), b = travel(7, 5000); assert.deepEqual([a.x, a.y, a.caught], [b.x, b.y, b.caught]); });
test('Tarzan: never letting go never falls', () => { const s = Tarzan.create({ ...Tarzan.DEFAULTS }, 4); for (let i = 0; i < 240 * 20; i++) Tarzan.step(s, Tarzan.WORLD.step, { hold: true, push: 0, climb: 0 }); assert.equal(s.phase, 'swing'); });

function ride({ set = {}, lag = 0, pump = true, aim = 0.7 } = {}) {
    const s = Swing.create({ ...Swing.DEFAULTS, ...set }), want = []; let peak = 0; Swing.step(s, Swing.WORLD.step, { squat: true, jump: false, lean: 0 });
    for (let i = 0; i < 240 * 120 && s.phase !== 'over'; i++) { want.push(Swing.shouldSquat(s)); const last = s.p.swings > 0 && s.crossings >= s.p.swings * 2 - 1; if (s.phase === 'swing') peak = Math.max(peak, Swing.energyAngle(s)); Swing.step(s, Swing.WORLD.step, { squat: s.phase === 'swing' && pump && want[Math.max(0, want.length - 1 - lag)], jump: last && s.angle > aim && s.spin > 0, lean: 0 }); if (!pump && i > 240 * 20) break; } return { s, peak };
}
test('Swing Jump: squatting at the ends and standing up below adds height', () => { const good = ride(), lazy = ride({ pump: false }); assert.ok(good.peak > 1.2, `peak ${good.peak}`); assert.ok(lazy.peak < 0.5, `lazy ${lazy.peak}`); });
test('Swing Jump: a quarter of a second of human delay still works', () => assert.ok(ride({ lag: 60 }).peak > 0.6));
test('Swing Jump: a jump lands ahead of the swing', () => { const { s } = ride(); assert.equal(s.phase, 'over'); assert.ok(s.distance > 4, `distance ${s.distance}`); });
