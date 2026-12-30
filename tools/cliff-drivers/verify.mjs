/** Plays games with random pedals by the real rules and writes them for verify.py. node verify.mjs file */
import { writeFileSync } from 'node:fs';
import { Learned } from '../../renderer/games/cliff-bumpers/brain.js';
import { Arena, seeded, toggleLift, MODEL } from '../../renderer/games/cliff-bumpers/rules.js';
const r = seeded(5), pick = L => L[Math.floor(r() * L.length)], games = [], F = ['x', 'z', 'a', 'vx', 'vz', 'w', 'y', 'vy', 'air'];
for (let g = 0; g < 24; g++) {
    const S = { bumps: 0, cars: 2 + Math.floor(r() * 5), radius: 9 + 10 * r(), scenery: pick(['volcano', 'city', 'desert', 'ice', 'jungle']), friction: pick([0.2, 0.7, 1.2, 3]), topSpeed: 6 + 12 * r(), thrust: 15 + 50 * r(), tank: 0.5 + 3 * r(), refill: 3 + 6 * r(), height: 1.5 + 2 * r(), bounce: 0.4 + 0.6 * r(), carLength: 2 + r(), carWidth: 1.2 + 0.4 * r() }, A = new Arena(S, seeded(g + 1)), all = () => A.cars.map(c => [...F.map(k => c[k]), c.state === 'drive' ? 1 : 0]), start = all(), acts = [], states = [], seen = [], eye = new Learned();
    for (let t = 0; t < 100; t++) { const act = A.cars.map(() => [pick([0, 2, 2, 2]), Math.floor(r() * 5), r() < 0.3 ? 1 : 0, r() < 0.12 ? 1 : 0]); acts.push(act); A.cars.forEach((c, i) => { if (c.state !== 'drive') return; const [a, b, k, f] = act[i]; c.throttle = a - 1; c.steer = [-1, -0.4, 0, 0.4, 1][b]; c.boost = !!k; if (f && !c.hover || !f && c.hover) toggleLift(c); }); for (let s = 0; s < 6; s++) A._step(MODEL.step); states.push(all()); if (t % 5 === 4) seen.push({ t, cars: A.cars.map(c => { if (c.state !== 'drive') return null; const n = eye.see(A, c); return { me: [...eye.me], others: [...eye.others.slice(0, n * 18)] }; }) }); }
    games.push({ scenery: S.scenery, posts: A.solids.posts.length, S: { size: A.shape.size, top: A.topSpeed, fr: A.friction, thrust: A.thrust, tank: A.tank, refill: A.refill, height: A.height, bounce: A.bounce, l: A.l, w: A.w }, planes: (A.shape.planes || []).map(p => [p.x, p.z, p.h / A.shape.size]), start, acts, states, seen });
}
writeFileSync(process.argv[2], JSON.stringify(games));
