import test from 'node:test';
import assert from 'node:assert/strict';
import { ColloidWorld, FREE, MICROBE, MODEL, lump, validateColloid } from '../renderer/games/colloid-climb/world.js';
import { play, seeded } from './colloid-player.mjs';

const show = process.env.SHOW ? console.log : () => {};
/** A world that watches one height: the "player" is held there. */
function held(y, seconds, surface = false, seed = 1, settings = {}) {
    const w = new ColloidWorld(settings, seeded(seed), { surface }); w._inside = w._microbe = () => { w.player.y = y; }; w.ride = null; w.player.y = w.centre.y = y; w.particles = []; w._fill(y - w.half, y + w.half); w.step(seconds); return w;
}
function layer(w, y, seconds = 5) {
    let n = 0, samples = 0; const v = [0, 0, 0], k = w.half * 0.25; for (let t = 0; t < seconds; t += 0.25) { w.step(0.25); samples++; for (const p of w.particles) { if (Math.abs(p.y - y) > k || p.inPipe) continue; n++; v[0] += p.vx; v[1] += p.vy; v[2] += p.vz; } } return { velocity: v.map(s => s / n), density: n / samples / (4 * w.half ** 2 * 2 * k) };
}
const at = (w, y, r = 2, x = 0, z = 0) => { const p = w._add(w.player.x + x, y, w.player.z + z, r); p.vx = p.vy = p.vz = p.wx = p.wy = p.wz = 0; return p; };
/** Only the particle under the player, at rest. */
function alone(surface = false) { const w = new ColloidWorld({ gradient: 0, speed: 0 }, seeded(3), { surface }); w.particles = [w.ride]; w._enter = () => {}; w.ride.wx = w.ride.wy = w.ride.wz = 0; w._suck = () => {}; return w; }

test('between two impacts a particle flies straight with constant velocity', () => {
    const w = held(150, 1), before = new Map(w.particles.map(p => [p.id, [p.vx, p.vy, p.vz, p.hit]])); let same = 0, changed = 0; w.step(1.5);
    for (const p of w.particles) { const b = before.get(p.id); if (!b) continue; if (p.hit === b[3]) { assert.deepEqual([p.vx, p.vy, p.vz], b.slice(0, 3)); same++; } else { assert.notEqual(p.vx, b[0]); changed++; } } show(same, changed); assert.ok(same > 50 && changed > 0);
});
test('free: no mean motion at the start, further up the stream falls faster and is thinner', () => {
    const m = [0, 100, 250].map(y => { const w = held(y, 14), l = layer(w, y); show(y, l, w.stream(y), w.density(y)); return l; });
    assert.ok(Math.abs(m[0].velocity[1]) < 0.35 * FREE.speed); assert.ok(m[1].velocity[1] < -4 * m[0].velocity[1] * -1 && m[2].velocity[1] < 1.8 * m[1].velocity[1]); for (const l of m) assert.ok(Math.abs(l.velocity[0]) < 0.9 && Math.abs(l.velocity[2]) < 0.9); assert.ok(m[0].density > 2 * m[1].density && m[1].density > 1.5 * m[2].density);
});
test('pipes keep the density around the start bounded for minutes', () => { for (const surface of [false, true]) { const w = held(0, 50, surface), n = w.particles.length; w.step(60); const l = layer(w, 0); show(surface, n, w.particles.length, l, l.density / w.n0, 'pump', w.pump, w.sucked); assert.ok(l.density < 1.5 * w.n0 && l.density > 0.5 * w.n0); assert.ok(w.particles.length < 1.25 * n && w.sucked > 50); } });
test('sizes spread over the whole range, evenly for small and large ones', () => { const w = held(0, 0.1), r = w.particles.map(p => p.r).sort((a, b) => a - b), middle = Math.sqrt(FREE.minRadius * FREE.maxRadius); assert.ok(r[0] < 1.1 * FREE.minRadius && r.at(-1) > 0.95 * FREE.maxRadius); assert.ok(Math.abs(r[r.length >> 1] / middle - 1) < 0.2); });

test('free: whatever can be seen can be reached, further away nothing happens', () => {
    const w = alone(), near = at(w, FREE.visibility + 1.5), far = at(w, -FREE.visibility - 3); assert.equal(w.leap(far), false); assert.equal(w.pick(w.player, { x: 0, y: 1, z: 0 }), near); assert.ok(w.leap(near)); w.step(2); assert.equal(w.ride, near); assert.ok(Math.abs(w.height - FREE.visibility - 1.5) < 1e-6);
});
test('the first particle in the line of sight is chosen, a near miss is forgiven', () => { const w = alone(), a = at(w, 10), b = at(w, 30); assert.equal(w.pick(w.player, { x: 0, y: 1, z: 0 }), a); const c = at(w, 0, 1, 40); assert.equal(w.pick(w.player, { x: 1, y: 0, z: 0 }), c); const l = Math.hypot(1, 0.04); assert.equal(w.pick(w.player, { x: 1 / l, y: 0.04 / l, z: 0 }), c); assert.equal(w.pick(w.player, { x: 0, y: 0, z: 1 }), null); assert.ok(b); });

test('microbe: from below it cannot leap up through its own particle, from the top it can', () => {
    const w = alone(true), goal = at(w, 45, 4); assert.ok(w.reachable(goal)); Object.assign(w.normal, { x: 0, y: -1, z: 0 }); w.step(1 / 60); assert.equal(w.leap(goal), false); assert.equal(w.pick({ x: w.player.x, y: w.player.y - 2, z: w.player.z }, { x: 0, y: 1, z: 0 }), null);
    // It walks back up around the particle; the way is known from the walking speed.
    w.normal.x = 0.02; let t = 0; while (w.normal.y < 0.99 && t < 20) { w.step(1 / 60, { x: 0, y: 1, z: 0 }); t += 1 / 60; assert.ok(Math.abs(Math.hypot(w.player.x - w.ride.x, w.player.y - w.ride.y, w.player.z - w.ride.z) - w.ride.r) < 1e-9); } show('walk', t, Math.PI * w.ride.r / MICROBE.walkSpeed); assert.ok(t < 3 * Math.PI * w.ride.r / MICROBE.walkSpeed);
    assert.ok(w.leap(goal)); w.step(2); assert.equal(w.ride, goal); assert.ok(w.normal.y < -0.9, 'it lands on the lower side'); assert.ok(!w.dead);
});
test('microbe: another particle in the way of the leap catches it', () => { const w = alone(true), goal = at(w, 60, 4), between = at(w, 30, 4, 2); w.leap(goal); w.step(2); assert.equal(w.ride, between); });
test('microbe: squashed under an approaching particle, safe after a few steps aside; walking against one does no harm', () => {
    const attack = walk => { const w = alone(true), q = at(w, w.ride.r + 22, 4); q.vy = -7; w._impact = () => {}; let warned = false; for (let i = 0; i < 260 && !w.dead; i++) { w.step(1 / 60, walk && w.threat ? { x: 1, y: 0, z: 0 } : null); warned ||= w.threat?.particle === q; if (q.y < w.ride.r + q.r) q.vy = 0; } return [w, warned]; };
    const [still, warned] = attack(false); assert.equal(still.cause, 'crush'); assert.ok(warned); const [moving] = attack(true); assert.equal(moving.dead, false);
    const w = alone(true), q = at(w, w.ride.r * 0.7, 4); q.x += (w.ride.r + 4) * 0.72; w._impact = () => {}; w.step(4, { x: 1, y: 0, z: 0 }); assert.equal(w.dead, false);
});
test('microbe: who neither walks nor leaps ends sooner or later', () => { const ends = [1, 2, 3, 4].map(seed => { const w = new ColloidWorld({}, seeded(seed), { surface: true }); while (!w.dead && w.time < 240) w.step(0.5); return [w.cause, Math.round(w.time)]; }); show('idle', ends); assert.ok(ends.every(e => e[0])); });

test('free: quick players get higher than slow ones, and nobody climbs for ever', () => balance(false));
test('microbe: quick players get higher than slow ones, and nobody climbs for ever', () => balance(true));
function balance(surface) { const mean = (reaction, skill) => { const h = [1, 2].map(s => play(s, { surface, reaction, skill, limit: 60 }).maxHeight); show(surface, reaction, h.map(Math.round)); return (h[0] + h[1]) / 2; }, slow = mean(1.5, 0.3), quick = mean(0.45, 0.9); assert.ok(slow > 50 && quick > 1.3 * slow && quick < 1000); }

test('particles are lumpy, but only a little', () => { const r = seeded(1); for (let i = 0; i < 400; i++) { const a = r() * 6.283, u = r() * 2 - 1, k = Math.sqrt(1 - u * u), v = lump(i % 3, Math.cos(a) * k, u, Math.sin(a) * k); assert.ok(v > 0.89 && v < 1.11); } });
test('impossible settings are refused', () => {
    for (const s of [{ spacing: 0 }, { spacing: 1 }, { gradient: -1 }, { minRadius: 4, maxRadius: 1 }, { visibility: 0 }, { visibility: 400 }, { speed: 'x' }, { maxRadius: 12 }]) assert.throws(() => validateColloid(s), undefined, JSON.stringify(s)); for (const s of [{ minRadius: 0.5 }, { walkSpeed: 0 }]) assert.throws(() => validateColloid(s, true)); assert.ok(MODEL.body > MODEL.crush);
});

test('crowd: the concentration doubles as set, nothing appears in sight and there is no leaping', () => {
    const w = new ColloidWorld({ doubling: 20 }, seeded(5), { surface: true, crowd: true }); w._die = () => {}; const known = new Set(w.particles.map(p => p.id)), start = w.concentration;
    while (w.time < 40) { w.step(1 / 60); for (const p of w.particles) if (!known.has(p.id)) { known.add(p.id); assert.ok(w.distance(p) > w.visibility - 1, `appeared at ${w.distance(p)}`); } }
    assert.ok(Math.abs(w.concentration / start - 4) < 0.05); assert.ok(Math.abs(w.filled / w.concentration - 1) < 0.15, `${w.filled} instead of ${w.concentration}`); assert.ok(w.particles.every(p => !w.reachable(p))); assert.ok(!w.leap(w.particles[5]));
});
test('crowd: who stands still is squashed soon, who dodges lasts longer', () => {
    const mean = o => { let t = 0; for (const seed of [1, 2, 3]) t += play(seed, { surface: true, crowd: true, limit: 70, ...o }).time; return t / 3; }, idle = mean({ dodge: false }), quick = mean({ reaction: 0.3 }); assert.ok(idle < 45, `idle ${idle}`); assert.ok(quick > idle * 1.4, `quick ${quick}, idle ${idle}`);
});
