/** Seeded random numbers and simple players with a reaction time, for tests and for balancing Colloid Climb. */
import { ColloidWorld } from '../renderer/games/colloid-climb/world.js';

export const seeded = seed => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Leaps to one of the highest particles in reach; the microbe walks up first and steps aside when something approaches. */
export function play(seed, { surface = false, crowd = false, reaction = 0.6, skill = 1, limit = 120, dodge = true, settings = {} } = {}) {
    const r = seeded(seed + 100), w = new ColloidWorld(settings, seeded(seed), { surface, crowd }), h = 1 / 30; let wait = reaction;
    while (!w.dead && w.time < limit) {
        let walk = null; if (surface && w.ride) { const t = w.threat; if (dodge && t && t.time < 1.1 - reaction * 0.5) { const q = t.particle, a = w.player; walk = { x: a.x - q.x, y: a.y - q.y, z: a.z - q.z }; const l = Math.hypot(walk.x, walk.y, walk.z); walk.x /= l; walk.y /= l; walk.z /= l; } else if (!crowd && w.normal.y < 0.9) walk = { x: 0, y: 1, z: 0 }; }
        w.step(h, walk); if (w.jump) { wait = reaction; continue; } wait -= h; if (wait > 0 || crowd) continue;
        const c = w.particles.filter(p => w.reachable(p) && p.y > w.player.y + 3 && p.r > w.minRadius * 1.3).sort((a, b) => b.y - a.y); if (c.length) w.leap(c[Math.floor(r() * Math.min(c.length, 1 + (1 - skill) * c.length))]); wait = c.length ? reaction : 0.1;
    }
    return w;
}
