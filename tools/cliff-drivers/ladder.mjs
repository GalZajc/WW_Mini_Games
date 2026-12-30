/**
 * How strong drivers of different kinds are, on one scale (Elo), by the real rules in all places: node ladder.mjs [seconds] [seed] kind kind …
 * A kind is a level of the game (1-10), or m:seconds late:looseness for a learned driver. Every game mixes six random kinds; whoever stays
 * longer beats those who fall before. Half of the games have the usual arena, half a wide and fast one. The first kind is 0.
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'; import os from 'node:os';
import { Arena, DEFAULTS, seeded } from '../../renderer/games/cliff-bumpers/rules.js'; import { Driver } from '../../renderer/games/cliff-bumpers/driver.js'; import { Learned } from '../../renderer/games/cliff-bumpers/brain.js'; import { PLACES } from '../../renderer/games/cliff-bumpers/places.js';
const WORKERS = 6, CARS = 6, LIMIT = 60, WIDE = { radius: 25, friction: 1.2, topSpeed: 15 };
os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
if (isMainThread) {
    const [seconds, seed, ...kinds] = process.argv.slice(2), K = kinds.length, W = kinds.map(() => new Array(K).fill(0)), falls = new Array(K).fill(0), seats = new Array(K).fill(0); let games = 0, left = WORKERS;
    for (let i = 0; i < WORKERS; i++) new Worker(new URL(import.meta.url), { workerData: { kinds, seconds: +seconds, seed: +seed * 1000 + i } }).on('message', m => {
        games += m.games; m.W.forEach((q, a) => q.forEach((v, b) => W[a][b] += v)); m.falls.forEach((v, a) => falls[a] += v); m.seats.forEach((v, a) => seats[a] += v); if (--left) return;
        const R = new Array(K).fill(0); for (let n = 0; n < 5000; n++) for (let a = 0; a < K; a++) { let d = 0, all = 1; for (let b = 0; b < K; b++) { const s = W[a][b] + W[b][a]; if (a !== b && s) { d += W[a][b] - s / (1 + 10 ** ((R[b] - R[a]) / 400)); all += s; } } R[a] += 200 * d / all; }
        console.log(`${games} games`); kinds.forEach((k, a) => { const n = W[a].reduce((s, v, b) => s + v + W[b][a], 0); console.log(`${k.padEnd(14)} ${(R[a] - R[0]).toFixed(0).padStart(5)} +- ${(350 / Math.sqrt(n)).toFixed(0)}   falls in ${(100 * falls[a] / seats[a]).toFixed(0)} % of games`); });
    });
} else {
    const { kinds, seconds, seed } = workerData, K = kinds.length, W = kinds.map(() => new Array(K).fill(0)), falls = new Array(K).fill(0), seats = new Array(K).fill(0), end = Date.now() + seconds * 1000; let games = 0;
    const make = (kind, r) => { const [m, late, loose] = kind.split(':'); if (m === 'm') return new Learned(undefined, { late: +late, loose: +loose }, r); const d = new Driver(r); return { update: (A, c, dt) => d.update(A, c, dt, +m) }; };
    for (let g = 0; Date.now() < end; g++) {
        const r = seeded(seed * 9973 + g * 71 + 5), A = new Arena({ ...DEFAULTS, ...(g % 2 ? WIDE : {}), cars: CARS, scenery: PLACES[Math.floor(r() * PLACES.length)].key }, r), who = A.cars.map(() => Math.floor(r() * K)), D = who.map(k => make(kinds[k], r)), fell = who.map(() => Infinity);
        while (A.now < LIMIT) { A.cars.forEach((c, i) => D[i].update(A, c, 1 / 60)); A.step(1 / 60); let on = 0; A.cars.forEach((c, i) => { if (c.state === 'drive') on++; else if (fell[i] === Infinity) fell[i] = A.now; }); if (on <= 1) break; }
        games++; who.forEach((a, i) => { seats[a]++; if (fell[i] < Infinity) falls[a]++; who.forEach((b, j) => { if (a !== b && fell[i] > fell[j]) W[a][b]++; }); });
    }
    parentPort.postMessage({ games, W, falls, seats });
}
