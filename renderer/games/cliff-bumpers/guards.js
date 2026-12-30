/**
 * Cliff Bumpers: the patrol saucers of the space station. No drawing here.
 *
 * Its arena is the whole ring, so one could simply drive away from the others. Four saucers watch both ends of the stretch
 * in which the others are. Whoever leaves it gets company: they fly ahead of the player, turn, and ram the car back, and the
 * farther away it is the more of them come, the harder they push and the more from the side. Staying away is possible, but hard.
 */
export const PATROL = Object.freeze({
    count: 4, free: 3.4, more: 1.2,             // saucers; how far from the nearest other car nobody minds, and m for each further saucer (both in arena sizes)
    size: 1.7, high: 15,                        // radius in m for a car of 2.4 m, m above the ground on patrol
    ahead: 8, side: [3, 9], over: 0.07,         // m they turn ahead of the car, m to the side of it when close and far, growth per m of distance
    fast: 16, ram: 13, pull: 5,                 // m/s on patrol and above the speed of the car, m/s when ramming on top of that, how sharply they turn (1/s)
    push: [5, 10], spin: 2.6, rest: 1.3, tired: 1.4, // m/s given to the car, rad/s, s of pause after a hit, s after which a ram is given up
});
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Guards {
    constructor(arena) {
        this.arena = arena; this.scale = arena.l / 1.2; this.free = PATROL.free * arena.radius; this.rams = 0; this.away = 0; this.clock = 0;
        this.list = Array.from({ length: PATROL.count }, (_, i) => { const g = { i, end: i % 2 ? 1 : -1, mode: 'watch', t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }; Object.assign(g, this._post(g)); return g; });
    }
    /** Where a saucer watches: at the ends of the stretch, two on each. */
    _post(g) { const a = this.arena, t = this.clock * 0.5 + g.i * 1.7, x = (g.i < 2 ? -0.6 : 0.6) * a.radius; return { x: x + 2 * Math.sin(t), y: PATROL.high + 1.5 * Math.sin(t * 1.3), z: a.middle + g.end * this.free + 3 * Math.cos(t * 0.8) }; }
    step(h) {
        const a = this.arena, me = a.player; this.clock += h; let near = Infinity, from = 0; if (me.state === 'drive' && !a.won) for (const c of a.cars) if (c !== me && c.state === 'drive') { const d = Math.hypot(c.x - me.x, c.z - me.z); if (d < near) { near = d; from = c.z; } }
        const stray = this.away = Number.isFinite(near) ? near - this.free : -Infinity, want = stray > 0 ? Math.min(PATROL.count, 1 + Math.floor(stray / (PATROL.more * a.radius))) : stray > -0.12 * this.free ? this.busy || 0 : 0, out = Math.sign(me.z - from) || 1; let busy = 0; for (const g of this.list) if (g.mode !== 'watch' && busy++ >= want) { g.mode = 'watch'; busy--; }
        while (busy < want) { let best = null, low = Infinity; for (const g of this.list) if (g.mode === 'watch') { const d = Math.abs(g.z - me.z); if (d < low) { low = d; best = g; } } if (!best) break; best.mode = 'come'; best.t = 0; busy++; } this.busy = busy; for (const g of this.list) this._fly(g, h, me, out, Math.max(0, stray));
    }
    _fly(g, h, me, out, stray) {
        const P = PATROL, a = this.arena, k = this.scale, own = Math.hypot(me.vx, me.vz); g.t += h; let to, top = P.fast + own, pull = P.pull;
        if (g.mode === 'watch') to = this._post(g); else if (g.mode === 'back') { to = { x: g.x, y: me.y + 7, z: me.z + out * P.ahead * 1.4 * k }; if (g.t > P.rest) { g.mode = 'come'; g.t = 0; } }
        else if (g.mode === 'come') { const side = clamp(P.side[0] + P.over * stray, ...P.side) * k * (g.i % 2 ? 1 : -1) * (g.i < 2 ? 1 : 0.6); to = { x: clamp(me.x + side, -a.radius, a.radius), y: me.y + 1.1 * k, z: me.z + out * (P.ahead * k + (g.i >> 1) * 2) }; if (Math.hypot(to.x - g.x, to.y - g.y, to.z - g.z) < 2.6 && g.t > 0.35) { g.mode = 'ram'; g.t = 0; this.rams++; } }
        if (g.mode === 'ram') {
            const dx = me.x + me.vx * 0.12 - g.x, dz = me.z + me.vz * 0.12 - g.z, d = Math.hypot(dx, dz) || 1, v = P.ram, e = 1 - Math.exp(-h * 9); g.vx += (me.vx + dx / d * v - g.vx) * e; g.vz += (me.vz + dz / d * v - g.vz) * e; g.vy += ((me.y + 0.6 * k - g.y) * 8 - g.vy) * e;
            if (Math.hypot(me.x - g.x, me.z - g.z) < a.l + P.size * k * 0.75 && Math.abs(me.y - g.y) < 1.7 * k) this._hit(g, me, stray); else if (g.t > P.tired) { g.mode = 'back'; g.t = 0; }
        } else { const dx = to.x - g.x, dy = to.y - g.y, dz = to.z - g.z, d = Math.hypot(dx, dy, dz) || 1, v = Math.min(top, d * 3.2), e = 1 - Math.exp(-h * pull), with_ = g.mode === 'watch' ? 0 : 1; g.vx += (dx / d * v + with_ * me.vx - g.vx) * e; g.vy += (dy / d * v - g.vy) * e; g.vz += (dz / d * v + with_ * me.vz - g.vz) * e; }
        g.x += g.vx * h; g.y = Math.max(0.5 * k, g.y + g.vy * h); g.z += g.vz * h;
    }
    _hit(g, me, stray) {
        const P = PATROL, a = this.arena, dx = me.x - g.x, dz = me.z - g.z, d = Math.hypot(dx, dz) || 1, v = clamp(P.push[0] + P.over * stray, ...P.push) * Math.sqrt(Math.max(1, a.friction / 0.7)); me.vx += dx / d * v; me.vz += dz / d * v; me.w += (a.random() < 0.5 ? -1 : 1) * P.spin; if (me.y > 0.3) me.vy -= 2.5; g.vx = -dx / d * 4 + me.vx * 0.3; g.vz = -dz / d * 4 + me.vz * 0.3; g.vy = 6; g.mode = 'back'; g.t = 0; a.hits.push({ x: (me.x + g.x) / 2, z: (me.z + g.z) / 2, y: me.y, power: v * 0.8, p: me, guard: g });
    }
}
