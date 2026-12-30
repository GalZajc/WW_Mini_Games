import test from 'node:test';
import assert from 'node:assert/strict';
import { GridFlight, validateGrid } from '../renderer/games/bulkhead/rules.js';
import { trimRecords } from '../renderer/core/RecordsManager.js';

// The tests name every setting they need, so new defaults cannot change them.
const SMALL = { cols: 3, rows: 3, startSpeed: 6, acceleration: 0.15, gapMin: 7, gapMax: 12, wallThickness: 0.5, holdRepeat: false, das: 130, arr: 40, turbo: 3, dashTime: 300 };
class Flight extends GridFlight { constructor(settings, random) { super({ ...SMALL, ...settings }, random); } }
const seeded = seed => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Clicks towards the next hole, one click per frame. */
function autopilot(f) { const w = f.inside ? null : f.nextWall; if (!w) return []; const d = w.x < f.x ? 'left' : w.x > f.x ? 'right' : w.z < f.z ? 'down' : w.z > f.z ? 'up' : null; return d ? [{ t: 0, direction: d, down: true }, { t: 0, direction: d, down: false }] : []; }

test('position follows s = v0 t + a t^2 / 2 whatever the frame rate', () => {
    for (const fps of [30, 60, 144]) { const f = new Flight({ cols: 3, rows: 3, startSpeed: 5, acceleration: 2, gapMin: 400, gapMax: 400 }, seeded(1)); for (let i = 0; i < fps * 3; i++) f.step(1 / fps); assert.ok(Math.abs(f.y - 24) < 1e-6, `${fps}: ${f.y}`); assert.ok(Math.abs(f.speed - 11) < 1e-9); }
});
test('walls: distances within the limits, hole inside the grid and never twice in the same cell', () => {
    const f = new Flight({ cols: 4, rows: 2, gapMin: 3, gapMax: 9 }, seeded(2)), seen = new Set(); let previous = f.wall(0);
    for (let i = 1; i < 3000; i++) { const w = f.wall(i), gap = w.y - previous.y - f.thickness; assert.ok(gap >= 3 - 1e-9 && gap <= 9 + 1e-9); assert.ok(w.x >= 0 && w.x < 4 && w.z >= 0 && w.z < 2); assert.ok(w.x !== previous.x || w.z !== previous.z); seen.add(w.x + 4 * w.z); previous = w; }
    assert.equal(seen.size, 8);
});
test('a cube in the wrong cell stops exactly at the wall, also at enormous speed', () => {
    for (const startSpeed of [3, 5000]) { const f = new Flight({ startSpeed, acceleration: 0 }, seeded(3)); const w = f.wall(0); w.x = 0; w.z = 0; for (let i = 0; i < 2000 && !f.dead; i++) f.step(1 / 60); assert.ok(f.dead); assert.equal(f.score, 0); assert.equal(f.y, w.y - 0.5); }
});
test('single clicks steer through every wall, one cell per click', () => {
    for (const [cols, rows, flat] of [[3, 3], [6, 5], [7, 1, true], [1, 4]]) { const f = new Flight({ cols, rows, flat, acceleration: 0.1, startSpeed: 5 }, seeded(4)); while (!f.dead && f.score < 60) f.step(1 / 60, autopilot(f)); assert.equal(f.score, 60, `${cols}x${rows}`); }
});
test('the cube never leaves the grid', () => { const f = new Flight({ gapMin: 99, gapMax: 99 }, seeded(5)); for (const d of ['left', 'left', 'left', 'up', 'up', 'up']) f.press(d); assert.deepEqual([f.x, f.z], [0, 2]); });
test('without repeat a held key moves only once', () => { const f = new Flight({ cols: 9, gapMin: 99, gapMax: 99 }, seeded(6)); f.step(1, [{ t: 0, direction: 'right', down: true }]); assert.equal(f.x, 5); });
test('DAS and ARR: first move at once, the second after DAS, further ones every ARR', () => {
    const at = ms => { const f = new Flight({ cols: 41, gapMin: 99, gapMax: 99, holdRepeat: true, das: 130, arr: 40 }, seeded(7)); f.step(ms / 1000, [{ t: 0, direction: 'right', down: true }]); return f.x - 20; };
    assert.deepEqual([1, 125, 135, 165, 175, 215, 335].map(at), [1, 1, 2, 2, 3, 4, 7]);
    const f = new Flight({ cols: 41, gapMin: 99, gapMax: 99, holdRepeat: true, das: 100, arr: 0 }, seeded(7)); f.step(0.12, [{ t: 0, direction: 'right', down: true }]); assert.equal(f.x, 40);
    const g = new Flight({ cols: 41, gapMin: 99, gapMax: 99, holdRepeat: true, das: 100, arr: 10 }, seeded(7)); g.step(1, [{ t: 0, direction: 'right', down: true }, { t: 0.05, direction: 'right', down: false }]); assert.equal(g.x, 21);
});
test('a click inside the hole waits and counts right after the wall', () => {
    const f = new Flight({ cols: 3, rows: 1, startSpeed: 2, acceleration: 0, wallThickness: 1 }, seeded(8)), w = f.wall(0); w.x = 1; w.z = 0; f.x = 1; while (!f.inside) f.step(0.01); f.press('right'); f.release('right'); f.step(0.1); assert.equal(f.x, 1); while (f.inside) f.step(0.01); assert.equal(f.x, 2); assert.equal(f.score, 1);
});
test('dash: lands exactly in the middle of the hole at the speed it would have without it, whatever the width of the hump', () => {
    for (const dashTime of [60, 300, 900]) for (const acceleration of [0, 0.4, 5]) for (const fps of [30, 144]) {
        const make = () => { const f = new Flight({ gapMin: 50, gapMax: 50, startSpeed: 9, acceleration, dashTime }, seeded(9)), w = f.wall(0); f.x = w.x; f.z = w.z; f.step(0.7); return f; };
        const slow = make(), quick = make(), middle = quick.wall(0).y + 0.25; while (slow.y < middle) slow.step(1e-4);
        assert.ok(quick.dash()); let peak = 0, steps = 0; while (quick.dashing && steps++ < 1000) { const before = quick.y; quick.step(Math.min(1 / fps, quick.dashing.T - quick.dashing.t)); assert.ok(quick.y > before); peak = Math.max(peak, quick.speed); }
        assert.ok(Math.abs(quick.y - middle) < 1e-9, `${quick.y} ${middle}`); assert.ok(Math.abs(quick.base - slow.base) < 2e-3); assert.equal(quick.score, 1); assert.ok(!quick.dead); assert.ok(Math.abs(quick.time - 0.7 - dashTime / 1000) < 1e-6);
    }
});
test('dash: the hump is a full period of a cosine whose height follows from its width', () => {
    const f = new Flight({ gapMin: 50, gapMax: 50, dashTime: 400 }, seeded(9)), D = f.wall(0).y + 0.25, w = Math.sqrt(36 + 0.3 * D); f.dash(); const { A, T } = f.dashing; assert.ok(Math.abs(A - (2 * D / T - 6 - w)) < 1e-9); f.x = f.wall(0).x; f.z = f.wall(0).z; f.step(T / 2); assert.ok(Math.abs(f.speed - ((6 + w) / 2 + A)) < 1e-6);
});
test('dash into a closed part of the wall is a crash', () => { const f = new Flight({}, seeded(3)), w = f.wall(0); f.x = (w.x + 1) % 3; f.dash(); f.step(1); assert.ok(f.dead); assert.equal(f.score, 0); });
test('turbo shortens ARR, but not DAS', () => {
    const at = (ms, turbo) => { const f = new Flight({ cols: 81, gapMin: 99, gapMax: 99, holdRepeat: true, das: 100, arr: 60 }, seeded(7)); f.step(ms / 1000, [{ t: 0, direction: 'turbo', down: turbo }, { t: 0, direction: 'right', down: true }]); return f.x - 40; };
    assert.equal(at(95, true), 1); assert.equal(at(95, false), 1); assert.equal(at(710, false), 12); assert.equal(at(710, true), 32);
});
test('impossible settings are refused', () => {
    for (const s of [{ cols: 0 }, { cols: 2.5 }, { cols: 1, rows: 1 }, { startSpeed: 0 }, { acceleration: -1 }, { gapMin: 1 }, { gapMin: 9, gapMax: 5 }, { wallThickness: 0 }, { das: -1 }, { arr: 'x' }, { turbo: 0.5 }, { dashTime: 0 }]) assert.throws(() => validateGrid({ ...SMALL, ...s }), undefined, JSON.stringify(s));
});
test('old records may go, the best one of each combination of settings stays', () => {
    const make = (k, score) => ({ settingsKey: k, results: { score } }), list = [make('a', 90), make('b', 7), ...Array.from({ length: 700 }, (_, i) => make('a', i % 50))], kept = trimRecords(list, 500);
    assert.ok(kept.includes(list[0]) && kept.includes(list[1]) && kept.length < 505); assert.deepEqual(kept.slice(-500), list.slice(-500));
});
