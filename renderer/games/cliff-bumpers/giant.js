/**
 * Cliff Bumpers: the giant of the jungle. No drawing here. It lives in the woods on both banks of the river, and whoever
 * is about to land there is caught out of the air and thrown into the water. One car at a time; meanwhile the others bounce off the trees.
 * `phase`: 'wait' in the woods, 'rush' towards the bank, 'hold' the car up, 'throw' it (it lets go in the middle of the swing), 'leave' again.
 */
export const GIANT = Object.freeze({
    see: 11, grab: 3.2,                     // m from the bank at which it comes out, and at which it has the car
    hide: 13, stand: 1.5,                   // m behind the bank where it hides, and where it stands
    rush: 0.55, hold: 1.05, swing: 0.7, leave: 1.6, // s
    hand: 8.6, reach: 5,                    // m above the ground where it holds a car, m from its body towards the river
    far: 9, up: 5.5,                       // m from the bank where the car goes into the water, m/s upwards when it is let go
});
const ease = t => t * t * (3 - 2 * t);
export class Giant {
    constructor(arena) { this.arena = arena; this.river = arena.solids.river; this.phase = 'wait'; this.t = 0; this.x = this.z = 0; this.nx = 1; this.nz = 0; this.car = null; this.back = 0; this.roars = this.throws = 0; }
    /** Where the hand with the car is, for a share s of the swing. */
    hand(s = 0) { const G = GIANT, a = s * 2.3, d = -G.reach * (0.62 * Math.cos(a) + Math.sin(a)); return { x: this.x + this.nx * d, y: G.hand + 3.2 * Math.sin(a) ** 2, z: this.z + this.nz * d }; }
    step(h) {
        const G = GIANT, A = this.arena, R = this.river; this.t += h;
        if (this.phase === 'wait') for (const c of A.cars) { if (c.state !== 'drive' || A.shape.out(c.x, c.z) < 1) continue; const e = R.bank(c.x, c.z), n = R.side(c.x, c.z); if (e < -G.see || c.vx * n.x + c.vz * n.z < 1) continue; this.phase = 'rush'; this.t = 0; this.prey = c; this.nx = n.x; this.nz = n.z; this.roars++; break; }
        if (this.phase === 'rush') {
            const c = this.prey, e = R.bank(c.x, c.z), k = Math.min(1, this.t / G.rush); this.x = c.x + this.nx * (G.stand - e); this.z = c.z + this.nz * (G.stand - e); this.back = (1 - ease(k)) * G.hide;
            if (c.state !== 'drive' || e < -G.see - 4) { this._go('leave'); return; } if (k >= 1 && e > -G.grab || e > -0.8) { this.car = c; this.from = [c.x, c.y, c.z]; A.seize(c); this.back = 0; this._go('hold'); }
        }
        if (this.phase === 'hold') { const p = this.hand(), k = ease(Math.min(1, this.t / 0.45)), c = this.car, f = this.from; c.x = f[0] + (p.x - f[0]) * k; c.y = f[1] + (p.y - f[1]) * k; c.z = f[2] + (p.z - f[2]) * k; c.a += 0.6 * h; c.edge.tip = 0.5 * k + 0.12 * Math.sin(this.t * 13) * k; if (this.t > G.hold) this._go('throw'); }
        if (this.phase === 'throw') { const c = this.car, k = this.t / G.swing; if (c) { const p = this.hand(-0.42 * Math.sin(Math.min(1, k * 2.4) * Math.PI / 2) + Math.max(0, k - 0.42) * 2.4); c.x = p.x; c.y = p.y; c.z = p.z; if (k > 0.72) { const fall = G.up + Math.sqrt(G.up ** 2 + 2 * 9.81 * (c.y + A.place.deep)), v = 9.81 * (G.far - 4) / fall; A.toss(c, -this.nx * v, G.up, -this.nz * v); this.car = null; this.throws++; } } if (k >= 1) this._go('leave'); }
        if (this.phase === 'leave') { this.back = Math.min(1, this.t / G.leave) * G.hide; if (this.t > G.leave) { this.phase = 'wait'; this.prey = null; } }
    }
    _go(phase) { this.phase = phase; this.t = 0; }
}
