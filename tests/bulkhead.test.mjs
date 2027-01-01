import test from 'node:test';
import assert from 'node:assert/strict';
import { GridFlight, validateGrid } from '../renderer/games/bulkhead/rules.js';
import { ShapeFlight, validateShapes } from '../renderer/games/bulkhead/shape-rules.js';
import { TURNS, extent, grow, keyOf, orientations, pairing, passes, silhouette, tightest, turned } from '../renderer/games/bulkhead/shapes.js';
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

/* The shape modes. */
const SHAPES = { cols: 9, rows: 8, startSpeed: 8, acceleration: 0, gapMin: 40, gapMax: 50, wallThickness: 1, cubes: 5, traps: 1, changeShape: true, holdRepeat: false };
const shapes = (settings, seed = 1) => new ShapeFlight({ ...SHAPES, ...settings }, seeded(seed));
/** The shortest list of turns after which the silhouette is the one of the hole. */
function turnsTo(cells, goal, solid) {
    const want = keyOf(silhouette(goal)), seen = new Set([keyOf(cells)]), queue = [[cells, []]];
    for (const [c, way] of queue) { if (keyOf(silhouette(c)) === want) return way; for (const name of solid ? Object.keys(TURNS) : ['left', 'right']) { const t = turned(c, name), key = keyOf(t); if (!seen.has(key)) { seen.add(key); queue.push([t, [...way, name]]); } } }
    return null;
}
const KEY = { left: 'rollLeft', right: 'rollRight' };
/** Turns the body and moves it in front of the hole, using only keys. */
function solve(f) {
    const w = f.nextWall, way = turnsTo(f.cells, w.goal, f.solid); assert.ok(way, 'no way to hold the body'); for (const name of way) { f.press(KEY[name] || name); f.release(KEY[name] || name); }
    const low = (list, k) => Math.min(...list.map(c => c[k]));
    for (let i = 0; i < 60; i++) { const dx = low(w.hole, 0) - low(f.cells, 0) - f.x, dz = low(w.hole, 1) - low(f.cells, 1) - f.z, d = dx < 0 ? 'left' : dx > 0 ? 'right' : dz < 0 ? 'down' : dz > 0 ? 'up' : null; if (!d) return way.length; f.press(d); f.release(d); }
    assert.fail('the hole cannot be reached');
}
test('shapes: four equal turns give the old body, opposite turns cancel, in space there are 24 ways', () => {
    const cells = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 2, 0], [0, 0, 1]]; for (const name of Object.keys(TURNS)) { let c = cells; for (let i = 0; i < 4; i++) c = turned(c, name); assert.deepEqual(c, cells, name); }
    for (const [a, b] of [['left', 'right'], ['yawLeft', 'yawRight'], ['tipAway', 'tipBack']]) assert.deepEqual(turned(turned(cells, a), b), cells); assert.equal(orientations(cells, true).length, 24);
});
test('shapes: the turns go the way the keys promise', () => {
    assert.deepEqual(turned([[1, 0, 0]], 'left'), [[0, 1, 0]]); assert.deepEqual(turned([[0, 0, 1]], 'yawLeft'), [[-1, 0, 0]]); assert.deepEqual(turned([[0, 1, 0]], 'tipAway'), [[0, 0, 1]]);
});
test('shapes: every wall can be passed with the keys, in the plane and in space, for every number of cubes', () => {
    for (const solid of [false, true]) for (const cubes of [1, 2, 3, 4, 5, 6, 7]) for (const changeShape of [true, false]) { const f = shapes({ solid, cubes, changeShape, traps: 2 }, 10 * cubes + Number(solid)); while (!f.dead && f.score < 25) { if (!f.inside && !f.dashing) { solve(f); assert.ok(f.fits(f.nextWall)); f.dash(); } f.step(1 / 60); } assert.equal(f.score, 25, `${solid} ${cubes}`); }
});
test('shapes: holes have as many cells as the body shows, lie in the grid, and traps let it through in no orientation', () => {
    for (const solid of [false, true]) { const f = shapes({ solid, traps: 3, cols: 14, rows: 11 }, 5); let traps = 0, turns = 0; for (let i = 0; i < 150; i++) {
        const w = f.wall(i), shadows = orientations(w.shape, solid).map(silhouette); assert.equal(w.shape.length, 5); assert.equal(w.hole.length, silhouette(w.goal).length); assert.ok(passes(shadows, w.hole)); if (!solid) assert.equal(w.hole.length, 5);
        for (const [x, z] of [...w.hole, ...w.traps.flat()]) assert.ok(x >= 0 && x < 14 && z >= 0 && z < 11);
        for (const t of w.traps) { assert.ok(!passes(shadows, t)); assert.equal(t.length, w.hole.length); for (const [x, z] of t) for (const o of [w.hole, ...w.traps.filter(o => o !== t)]) for (const [a, b] of o) assert.ok(Math.max(Math.abs(a - x), Math.abs(b - z)) > 1); }
        // All openings together give no other way through.
        assert.ok(!passes(shadows, [...w.open].filter(c => !w.hole.some(([x, z]) => x + 14 * z === c)).map(c => [c % 14, Math.floor(c / 14)]))); traps += w.traps.length; turns += turnsTo(w.shape, w.goal, solid).length > 0;
    } assert.ok(traps > 300, `${traps} traps`); assert.ok(turns > 120, `${turns} walls need a turn`); }
});
test('shapes: in space the body has all three dimensions and no silhouette of a hole can be passed end-on', () => {
    for (let s = 0; s < 60; s++) { const c = grow(5, true, seeded(s)), all = orientations(c, true).map(silhouette); assert.ok(extent(c).every(([a, b]) => b > a)); for (const o of tightest(c, true)) { const hole = silhouette(o); assert.ok(!all.some(x => x.length < hole.length && passes([x], hole))); } }
});
test('shapes: a turn at the edge pushes the body back into the grid; the body never leaves it', () => {
    const f = shapes({ solid: true, gapMin: 900, gapMax: 900 }, 8), r = seeded(77), keys = ['left', 'right', 'up', 'down', 'rollLeft', 'rollRight', 'yawLeft', 'yawRight', 'tipAway', 'tipBack'];
    for (let i = 0; i < 4000; i++) { const k = keys[Math.floor(r() * keys.length)]; f.press(k); f.release(k); for (const [x, z] of f.cells) assert.ok(f.x + x >= 0 && f.x + x < 9 && f.z + z >= 0 && f.z + z < 8); }
});
test('shapes: a turn pressed inside a hole waits until the body is out, and the new body never touches the old wall', () => {
    for (const solid of [false, true]) { const f = shapes({ solid }, 21); solve(f); f.dash(); while (!f.inside) f.step(1 / 240); const wall = f.inside, old = f.cells; f.press('rollLeft'); f.release('rollLeft'); assert.equal(f.cells, old); while (f.inside) f.step(1 / 240); assert.deepEqual(f.cells, turned(f.nextWall.shape, 'left')); assert.ok(f.y - f.back >= wall.y + f.thickness - 1e-6); assert.deepEqual(f.changes.slice(-2).map(c => c.turn || 'new'), ['new', 'left']); }
});
test('shapes: a body in the wrong orientation or in a trap crashes with its front on the wall', () => {
    const f = shapes({ solid: true }, 31), w = f.wall(0); while (!f.dead) f.step(1 / 60); assert.equal(f.score, 0); assert.ok(Math.abs(f.y + f.front - w.y) < 1e-9);
});
test('shapes: the cubes of the old body are all used once in the new one', () => { for (let s = 0; s < 30; s++) assert.deepEqual(pairing(grow(6, true, seeded(s)), grow(6, true, seeded(s + 99))).slice().sort(), [0, 1, 2, 3, 4, 5]); });
test('shapes: impossible settings are refused', () => { for (const [s, solid] of [[{ cubes: 0 }, false], [{ cubes: 2.5 }, false], [{ traps: -1 }, false], [{ cubes: 9 }, false], [{ gapMin: 10 }, true]]) assert.throws(() => validateShapes({ ...SHAPES, ...s }, { solid })); });
