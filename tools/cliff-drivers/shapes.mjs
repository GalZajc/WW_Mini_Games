/** Writes shapes.json: outlines of size 1 for learning; those of the places of the game first (0 is the circle), then random ones. node shapes.mjs */
import { writeFileSync } from 'node:fs';
import { Shape } from '../../renderer/games/cliff-bumpers/shape.js';
import { PLACES } from '../../renderer/games/cliff-bumpers/places.js';
import { seeded } from '../../renderer/games/cliff-bumpers/rules.js';

const r = seeded(9), list = [{ planes: [], long: 1 }], add = (o, long = 1) => { const s = new Shape(1, o); list.push({ planes: s.planes.map(p => [p.x, p.z, p.h]), long }); };
const band = (half, far, turn = 0) => list.push({ planes: [[1, 0, half], [-1, 0, half], [0, 1, far], [0, -1, far]].map(([x, z, h]) => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn), h]), long: 1 });
for (const { shape } of PLACES) if (shape && !shape.grow) if (shape.band) for (const far of [3, 6, 12]) band(shape.band, far); else add(shape, shape.long || (shape.hull ? 2.2 : 1));
for (let sides = 3; sides <= 10; sides++) for (let i = 0; i < 3; i++) add({ sides, turn: r() * 6.283 });
for (let i = 0; i < 70; i++) { const long = r() < 0.5 ? 1 : 1 + 1.3 * r(); add({ rock: 5 + Math.floor(r() * 24), seed: 1 + Math.floor(r() * 1e6), long }, long); }
for (let i = 0; i < 6; i++) add({ hull: 2 + 1.6 * r() }, 2.2); for (let i = 0; i < 8; i++) band(0.6 + 0.4 * r(), 1.2 + 5 * r(), 0);
writeFileSync(new URL('shapes.json', import.meta.url), JSON.stringify(list.map(s => ({ ...s, planes: s.planes.map(p => p.map(v => +v.toFixed(9))) })))); console.log(list.length, 'shapes');
