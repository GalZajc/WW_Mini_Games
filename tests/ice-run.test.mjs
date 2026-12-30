import test from 'node:test';
import assert from 'node:assert/strict';
import { ICE, Sled, Track, motion, validateIceRun } from '../renderer/games/ice-run/physics.js';
import { perfect } from '../renderer/games/ice-run/perfect.js';

/** A person with keys only, who sees everything with a delay. */
function person(T, delay) {
    const s = new Sled(T), seen = []; while (!s.out && !s.finished && s.time < 200) { seen.push([s.s, s.phi, s.w, s.v]); const [x, phi, w, v] = seen[Math.max(0, seen.length - 1 - Math.round(delay * 60))], rest = -Math.atan(v * v * T.at('kh', x + v * (delay + 0.15)) / ICE.g) * 0.85, e = (rest - phi) * 1.2 - w * 0.4; s.step(1 / 60, Math.abs(e) < 0.2 ? 0 : Math.sign(e)); } return s;
}

test('the equations are Newton\'s law in space: gravity, the ice, the losses and the steering', () => {
    const T = new Track({}, 3), o = new Float64Array(6), h = 2e-3; let worst = 0;
    const rate = q => { motion(T, q[4], q[0], q[1], q[2], q[3], q[3], o); return [o[0], o[1], o[2], 0, o[4]]; }, flow = (y, dt) => { const add = (k, c) => y.map((v, i) => v + k[i] * c), a = rate(y), b = rate(add(a, dt / 2)), c = rate(add(b, dt / 2)), d = rate(add(c, dt)); return y.map((v, i) => v + dt / 6 * (a[i] + 2 * b[i] + 2 * c[i] + d[i])); };
    for (let s = 20.5; s < 1100; s += 3) {
        const y = [Math.sin(s * 7) * 1.1, Math.sin(s * 3) * 5, 18 + 8 * Math.sin(s), Math.sin(s * 5), s], at = q => T.ice(q[4], q[0]).p, p = at(y), a = at(flow(y, h)), b = at(flow(y, -h)), vel = p.map((_, i) => (a[i] - b[i]) / 2 / h), { n, e, f } = T.ice(s, y[0]); rate(y);
        const N = o[5], V = Math.hypot(...vel), D = T.friction * 0.5 * (N + Math.sqrt(N * N + 1)) + ICE.drag * V * V + ICE.scrub * y[3] ** 2; worst = Math.max(worst, Math.hypot(...p.map((v, i) => (a[i] - 2 * v + b[i]) / h / h - ((i === 1 ? -ICE.g : 0) + N * n[i] - D * vel[i] / V + T.steering * y[3] * (e[i] * y[2] - f.T[i] * y[1]) / V - ICE.damping * y[1] * e[i]))));
    }
    assert.ok(worst < 0.1, `largest error ${worst} m/s²`);
});
test('steering only turns the sled: wriggling never gains speed', () => { const T = new Track({}, 1), a = new Float64Array(6), b = new Float64Array(6); for (const u of [-1, -0.4, 0.7, 1]) for (const w of [-6, 0, 5]) { motion(T, 100, 0.3, w, 20, u, u, a); motion(T, 100, 0.3, w, 20, 0, 0, b); assert.ok(20 * a[2] + w * a[1] <= 20 * b[2] + w * b[1] + 1e-9); } });
test('every track is another one, goes down, keeps clear of itself and has a lip everywhere', () => {
    const ends = new Set(); for (let seed = 1; seed <= 25; seed++) { const T = new Track({}, seed); ends.add(T.x[T.n].toFixed(2)); assert.ok(T.curves.length >= 6); for (let i = 1; i <= T.length; i++) { assert.ok(T.y[i] < T.y[i - 1]); assert.ok(Math.abs(T.kh[i]) * ICE.R < 0.5); assert.ok(T.lipLeft[i] >= ICE.lipLow && T.lipRight[i] >= ICE.lipLow); } for (let i = 0; i <= T.n; i += 6) for (let j = i + 90; j <= T.n; j += 6) assert.ok(Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]) >= ICE.clearance); } assert.equal(ends.size, 25); assert.deepEqual(new Track({}, 9).x, new Track({}, 9).x);
});
test('the perfect run is the same from every first guess and can really be driven', () => {
    for (const seed of [4, 21]) { const T = new Track({}, seed), p = perfect(T, { all: true }); assert.ok(p.found.length >= 3); assert.ok(Math.max(...p.found) - Math.min(...p.found) < 1e-3, p.found.join(' ')); const s = new Sled(T); while (!s.out && !s.finished) s.step(ICE.step, p.U[Math.min(T.length - 1, Math.floor(s.s))]); assert.ok(Math.abs(s.finished - p.time) < 0.02, `${s.finished} and ${p.time}`); }
});
test('small changes of the perfect steering never make it faster', () => {
    const T = new Track({ length: 500 }, 6), p = perfect(T), drive = U => { const s = new Sled(T); while (!s.out && !s.finished) s.step(ICE.step, U[Math.min(T.length - 1, Math.floor(s.s))]); return s.out ? Infinity : s.finished; }, base = drive(p.U);
    for (let k = 0; k < 160; k++) { const U = Float64Array.from(p.U), at = (k * 37) % 470, wide = 4 + (k * 13) % 40, by = (k % 2 ? 1 : -1) * (0.03 + (k % 5) * 0.08); for (let i = at; i < Math.min(500, at + wide); i++) U[i] += by * Math.sin(Math.PI * (i - at) / wide); assert.ok(drive(U) > base - 2e-4, `change ${k}`); }
});
test('people get down, the quicker ones nearer to the perfect run; without steering the sled usually flies out', () => {
    let quick = 0, slow = 0, out = 0; for (let seed = 1; seed <= 8; seed++) { const T = new Track({}, seed), p = perfect(T).time, a = person(T, 0.1), b = person(T, 0.25), c = new Sled(T); assert.ok(a.finished > p && b.finished > p, `track ${seed}`); quick += a.finished - p; slow += b.finished - p; while (!c.out && !c.finished) c.step(1 / 60, 0); out += c.out ? 1 : 0; } assert.ok(quick < slow, `${quick} ${slow}`); assert.ok(out >= 5, `${out} of 8`);
});
test('impossible settings are refused', () => { for (const bad of [{ length: 50 }, { slope: 0 }, { friction: 0.09 }, { steering: 0 }, { startSpeed: -1 }, { tightness: 9 }]) assert.throws(() => validateIceRun(bad)); });
test('extreme settings still give a track with a perfect run', () => { for (const o of [{ length: 200 }, { slope: 25, tightness: 4 }, { slope: 4 }, { startSpeed: 25 }, { steering: 15, tightness: 5 }]) { const p = perfect(new Track({ length: 600, ...o }, 2)); assert.ok(p.time > 3 && p.time < 200, JSON.stringify(o)); } });
