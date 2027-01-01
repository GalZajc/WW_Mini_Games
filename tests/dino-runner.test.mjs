import test from 'node:test';
import assert from 'node:assert/strict';
import { DINO_LANES_DEFAULTS, DINO_RUNNER_DEFAULTS, DinoRun, MODEL, validateDinoRunnerSettings } from '../renderer/games/dino-runner/rules.js';

/** Looks ahead with every possible key and keeps the states that live; a course is fair when somebody gets through. */
const KEEP = ['distance', 'time', 'y', 'vy', 'onGround', 'ducking', 'diving', 'lane', 'side', 'wanted', 'sprint', 'sprinting', 'slip', 'held'];
function search(run, metres, width = 60) {
    const H = 1 / 60, take = s => Object.fromEntries(KEEP.map(k => [k, s[k]])), put = s => { Object.assign(run, s); run.dead = null; };
    let front = [take(run)], best = 0; run.events = { push() {} };
    while (front.length && best < metres) {
        const next = new Map();
        for (const s of front) { put(s); const ledge = run.lanes > 1 && run.ledge, fast = Boolean(run.chasm); for (const act of run.lanes > 1 ? ['none', 'jump', 'duck', 'left', 'right'] : ['none', 'jump', 'duck']) {
            if (act === 'jump' && !s.onGround || !ledge && (act === 'left' || act === 'right') && Math.abs(s.side - s.lane) > 0.5) continue;
            // on a ledge the key towards the wall may be held while jumping or ducking
            for (const held of ledge ? (act === 'jump' || act === 'duck' ? [0, ledge.wall] : [act === 'left' ? -1 : act === 'right' ? 1 : 0]) : [0]) {
                put(s); run.run(fast); run.duck(act === 'duck'); if (act === 'jump') run.jump(); if (!ledge && act === 'left') run.steer(-1); if (!ledge && act === 'right') run.steer(1); run.lean(held);
                for (let i = 0; i < 4 && !run.dead; i++) run.step(H / 4 * 2); if (run.dead) continue;
                const key = `${run.lane},${Math.round(run.side * 4)},${Math.round(run.y * 6)},${Math.round(run.vy / 2)},${run.ducking}`; if (!next.has(key)) next.set(key, take(run));
            }
        } }
        front = [...next.values()]; if (front.length > width) front = front.sort((a, b) => a.y - b.y || a.vy - b.vy).filter((_, i) => i % Math.ceil(front.length / width) === 0); if (front.length) best = Math.max(...front.map(s => s.distance));
    }
    return best;
}
/** A narrow search may lose the only way through, so a wider one has the last word. */
const passable = (make, metres) => search(make(), metres) >= metres || search(make(), metres, 400) >= metres;
const SIDE = { metres: 420, seeds: 10 }, LANES = { metres: 420, seeds: 6 };
test('side view: every course can be run, chasms included', () => { let chasms = 0; for (let seed = 1; seed <= SIDE.seeds; seed++) { assert.ok(passable(() => new DinoRun({}, { seed }), SIDE.metres), `seed ${seed}`); chasms += count({}, { seed }, SIDE.metres, 'chasm'); } assert.ok(chasms > SIDE.seeds, `${chasms} chasms`); });
test('lanes: every course can be run, chasms and ledges included', () => { let chasms = 0, ledges = 0; for (let seed = 1; seed <= LANES.seeds; seed++) { assert.ok(passable(() => new DinoRun({}, { lanes: true, seed }), LANES.metres), `seed ${seed}`); chasms += count({}, { lanes: true, seed }, LANES.metres, 'chasm'); ledges += count({}, { lanes: true, seed }, LANES.metres, 'ledge'); } assert.ok(chasms > 4 && ledges > 4, `${chasms} chasms, ${ledges} ledges`); });
test('lanes: also when it has become fast', () => { for (let seed = 1; seed <= 4; seed++) assert.ok(passable(() => new DinoRun({ runningSpeed: 15, meanObstacleGap: 18 }, { lanes: true, seed }), 400), `seed ${seed}`); });
function count(settings, options, metres, type) { const run = new DinoRun(settings, options); run.distance = metres - 120; run._spawn(); return run.lands.filter(l => l.type === type && l.x1 < metres).length; }

test('a chasm is too wide for every usual jump, but not for one at a sprint; the sprint is at its fastest after one and a half mean gaps between obstacles', () => {
    for (const lanes of [false, true]) for (const s of [{}, { runningSpeed: 12 }, { jumpSpeed: 14, gravity: 30 }, { sprintBoost: 30 }]) {
        const start = new DinoRun(s, { lanes, seed: 4 }); while (!start.lands.some(l => l.type === 'chasm')) { start.distance = start.nextX; start._spawn(); } const pit = start.lands.find(l => l.type === 'chasm'), gaps = start.p.meanObstacleGap * (start._speedAt(pit.x0) / start.p.runningSpeed) ** 0.7;
        const over = (held, leap) => { const run = new DinoRun(s, { lanes, seed: 4 }); run.lands = [pit]; run.obstacles = []; run.nextX = 1e9; run.distance = pit.x0 - 2.65 - held; run.run(held > 0); let gone = false; while (run.x < pit.x1 + 3 && !run.dead) { if (!gone && run.x > pit.x0 - leap) { run.jump(); gone = true; } run.step(1 / 240); } return !run.dead; }, best = held => { for (let leap = -0.28; leap < 3; leap += 0.1) if (over(held, leap)) return true; return false; };
        assert.equal(best(0), false, 'without'); assert.equal(best(gaps * 1.5), true, 'one and a half gaps are enough'); const free = new DinoRun(s, { lanes, seed: 4 }); free.lands = []; free.obstacles = []; free.nextX = 1e9; const from = free.distance; free.run(true); while (free.sprint < 1) free.step(1 / 240); assert.ok(Math.abs((free.distance - from) / free.p.meanObstacleGap - 1.5) < 0.08, 'fastest after one and a half gaps'); assert.equal(best(pit.x0 - pit.sign), true, 'from the sign on'); assert.ok((pit.x0 - pit.sign) / gaps < 4.5);
    }
});
test('a ledge: who lets go slides into the abyss, who holds the key towards the wall stays on the path', () => {
    for (let seed = 1; seed < 9; seed++) { const make = () => { const run = new DinoRun({ duckOnlyBirds: 0, chasmEvery: 0 }, { lanes: true, seed }); while (!run.lands.length) { run.distance = run.nextX; run._spawn(); } const l = run.lands[0]; run.obstacles = []; run.nextX = 1e9; run.distance = l.x0 - 4; run.lane = run.side = l.lane; return [run, l]; };
        const [a, l] = make(); while (a.x < l.x1 + 2 && !a.dead) a.step(1 / 240); assert.equal(a.dead, l); const [b, m] = make(); b.lean(m.wall); while (b.x < m.x1 + 2 && !b.dead) b.step(1 / 240); assert.equal(b.dead, null); assert.equal(b.lane, m.lane); const [c, q] = make(); c.lean(-q.wall); while (c.x < q.x1 + 2 && !c.dead) c.step(1 / 240); assert.ok(c.dead); }
});

const facing = (obstacle, settings = {}, lanes = false) => { const run = new DinoRun(settings, { lanes, seed: 3 }); run.obstacles = [{ id: 0, lane: run.lane, span: 1, ...obstacle(run), x: 12 }]; run.nextX = 1e9; run.lands = []; return run; };
const flock = run => run._flock();
test('a flock can only be ducked under: no jump at any moment clears it, whatever the jump is like', () => {
    for (const s of [{}, { jumpSpeed: 25, gravity: 10 }, { jumpSpeed: 5, gravity: 40 }]) {
        const duck = facing(flock, s); duck.duck(true); while (duck.x < 15 && !duck.dead) duck.step(1 / 240); assert.equal(duck.dead, null);
        for (let at = 0; at < 12; at += 0.12) { const run = facing(flock, s); let gone = false; while (run.x < 15 && !run.dead) { if (!gone && run.x >= at) { run.jump(); gone = true; } run.step(1 / 240); } assert.ok(run.dead, `jump at ${at}`); }
    }
});
test('lanes: what fills a lane to the top can only be passed on another lane', () => {
    const wall = () => ({ type: 'wall', y: 0, width: 0.9, height: 3.2 }); for (const act of [r => r.duck(true), () => {}]) { const run = facing(wall, {}, true); act(run); while (run.x < 15 && !run.dead) run.step(1 / 240); assert.ok(run.dead); }
    for (const way of [-1, 1]) { const run = facing(wall, {}, true); run.steer(way); while (run.x < 15 && !run.dead) run.step(1 / 240); assert.equal(run.dead, null); }
});
test('lanes: the dinosaur stays on the track and needs the set time for a lane', () => { const run = new DinoRun({}, { lanes: true, seed: 1 }); run.obstacles = []; run.lands = []; run.nextX = 1e9; for (let i = 0; i < 9; i++) run.steer(1); assert.equal(run.lane, 4); const t = run.time; while (run.side !== 4) run.step(1 / 240); assert.ok(Math.abs(run.time - t - 2 * DINO_LANES_DEFAULTS.laneTime) < 0.01); });
test('without duck-only birds the side view has the obstacles it always had', () => { for (let seed = 0; seed < 20; seed++) { const run = new DinoRun({ duckOnlyBirds: 0, chasmEvery: 0 }, { seed }); run.distance = 400; run._spawn(); assert.ok(run.obstacles.every(o => o.type === 'cactus' || o.type === 'bird') && !run.lands.length); } });
test('the share of duck-only birds is as set', () => { const run = new DinoRun({ duckOnlyBirds: 40 }, { seed: 9 }); run.distance = 40000; run._spawn(); const n = run.obstacles.filter(o => o.type === 'flock').length / run.obstacles.length; assert.ok(Math.abs(n - 0.4) < 0.03, `${n}`); });
test('the same seed gives the same course; a jump pressed shortly before landing counts', () => {
    const a = new DinoRun({}, { lanes: true, seed: 5 }), b = new DinoRun({}, { lanes: true, seed: 5 }); assert.deepEqual(a.obstacles, b.obstacles);
    const run = new DinoRun({}, { seed: 2 }); run.obstacles = []; run.lands = []; run.nextX = 1e9; run.jump(); while (run.y > 0.5 || run.vy > 0 || run.onGround) run.step(1 / 240); run.jump(); let jumps = 0; for (let i = 0; i < 60; i++) { run.step(1 / 240); } jumps = run.events.filter(e => e === 'jump').length; assert.equal(jumps, 2);
});
test('impossible settings are refused', () => { for (const s of [{ jumpSpeed: 0 }, { gravity: -1 }, { duckOnlyBirds: 101 }, { chasmEvery: -1 }, { sprintBoost: 0 }]) assert.throws(() => validateDinoRunnerSettings(s)); for (const s of [{ lanes: 1 }, { lanes: 2.5 }, { laneTime: 0 }]) assert.throws(() => validateDinoRunnerSettings(s, { lanes: true })); assert.ok(DINO_RUNNER_DEFAULTS.duckOnlyBirds > 0 && MODEL.flockBottom > MODEL.dinosaurCrouchHeight); });

test('the sign of a chasm or ledge is set long before it comes into view', () => {
    for (const [settings, lanes, view] of [[{}, false, 26], [{ runningSpeed: 14, meanObstacleGap: 14 }, false, 26], [{ meanObstacleGap: 25 }, false, 26], [{}, true, 75]]) for (let seed = 1; seed < 7; seed++) {
        const run = new DinoRun(settings, { lanes, seed }), known = new Set(run.lands); let seen = 0;
        while (run.distance < 1200) { run.distance += 0.5; run._spawn(); for (const l of run.lands) if (!known.has(l)) { known.add(l); seen++; assert.ok(l.sign - run.x > view, `${l.type} seed ${seed}: sign ${(l.sign - run.x).toFixed(1)} m ahead`); } } assert.ok(seen > 0);
    }
});

test('lanes: a held key repeats after DAS every ARR, a tap moves one lane, and the run stops where the key is let go', () => {
    const hold = (settings, seconds, more = 1) => { const run = new DinoRun({ lanes: 9, ...settings }, { lanes: true, seed: 2 }); run.obstacles = []; run.lands = []; run.nextX = 1e9; run._next = () => {}; run.toChasm = run.toLedge = Infinity; run.lane = run.side = 0; run.steer(1); run.lean(1); for (let t = 0; t < seconds - 1e-9; t += 1 / 1000) run.step(1 / 1000); const then = run.lane; run.lean(0); for (let t = 0; t < more; t += 1 / 1000) run.step(1 / 1000); assert.equal(run.lane, then); assert.equal(run.side, then); return then; };
    const s = { das: 200, arr: 100 }; assert.equal(hold(s, 0.05), 1); assert.equal(hold(s, 0.19), 1); assert.equal(hold(s, 0.25), 2); assert.equal(hold(s, 0.35), 3); assert.equal(hold(s, 0.55), 5); assert.equal(hold(s, 3), 8); assert.equal(hold({ das: 200, arr: 0 }, 0.21), 8); assert.equal(hold({ das: 400, arr: 100 }, 0.35), 1);
    assert.throws(() => new DinoRun({ das: -1 }, { lanes: true })); assert.throws(() => new DinoRun({ arr: -1 }, { lanes: true }));
});
