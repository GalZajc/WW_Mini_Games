/**
 * Cliff Bumpers: the outline of an arena; a circle, a regular polygon, an irregular convex rock, or a band. No drawing here.
 * All of them but a band and a place with `grow` have the area of a circle with the radius `size`, so that the same settings give as much room everywhere.
 * A band is `band` sizes to each side wide and endless in z: it closes to a ring of the radius `ring`, and what is drawn on it
 * repeats `tiles` times. z is measured along the ring; `bend` gives the place in space with the ring standing on z = `zero`.
 * `hull`: the deck of a ship, so many times longer than wide, bow at -z; half(z) is half its width there.
 * `grow`: a place that has more room than the others by this factor (of the radius).
 * `long`: how much longer than wide a rock is; its length lies along z.
 * Angles are measured from +x towards +z. `turn` of a polygon is the angle of a corner from +z towards +x, as in three.js.
 */
const TAU = Math.PI * 2;
export class Shape {
    constructor(size, { sides = 0, turn = 0, rock = 0, seed = 1, long = 1, band = 0, ring = 1500, tiles = 74, hull = 0, grow = 1 } = {}) {
        size *= grow; this.size = size; this.long = long; this.planes = null; this.outer = this.inner = size; this.n = { x: 1, z: 0 }; if (band) { this.band = this.inner = band * size; this.ring = ring; this.loop = TAU * ring; this.tile = this.loop / tiles; } if (hull) return this._hull(size, hull); if (!sides && !rock) return;
        let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; for (let i = 0; i < 5; i++) r(); const n = sides || rock, P = Array.from({ length: n }, (_, i) => { const a = sides ? Math.PI / 2 - turn + (i + 0.5) * TAU / n : (i + 0.55 * (r() - 0.5)) * TAU / n; return { x: Math.cos(a), z: Math.sin(a), h: (sides ? 1 : 1 + 0.2 * (r() - 0.5) / long ** 2) * Math.hypot(Math.cos(a) / Math.sqrt(long), Math.sin(a) * Math.sqrt(long)) }; });
        let C = corners(P); for (;;) { let worst = -1, low = 0.12; P.forEach((p, i) => { const [x, z] = C[(i + P.length - 1) % P.length], [u, v] = C[i], long = (v - z) * p.x - (u - x) * p.z; if (long < low) { low = long; worst = i; } }); if (worst < 0) break; P.splice(worst, 1); C = corners(P); } // sides that others cut off
        let area = 0; C.forEach(([x, z], i) => { const [u, v] = C[(i + 1) % C.length]; area += (x * v - u * z) / 2; }); const k = size * Math.sqrt(Math.PI / area); for (const p of P) p.h *= k; this.planes = P; this.outer = Math.max(...C.map(c => Math.hypot(...c))) * k; this.inner = Math.min(...P.map(p => p.h));
    }
    /** The deck of a ship: the bow at -z, `hull` times as long as wide. */
    _hull(size, hull) {
        const wide = t => t > 0 ? 1 - 0.3 * t ** 2.2 : (1 - (-t) ** 2.5) ** 0.72, n = 11, side = Array.from({ length: n + 1 }, (_, i) => { const t = 1 - 2 * (i / n) ** 0.9; return [wide(t) / hull, t]; }), C = [...side, ...side.slice(0, -1).reverse().map(([x, z]) => [-x, z])]; C.splice(n, 1, [0.02, -1]); C.splice(n + 1, 0, [-0.02, -1]);
        let area = 0; C.forEach(([x, z], i) => { const [u, v] = C[(i + 1) % C.length]; area += (x * v - u * z) / 2; }); const k = size * Math.sqrt(Math.PI / Math.abs(area)), P = C.map(([x, z], i) => { const [u, v] = C[(i + 1) % C.length], l = Math.hypot(u - x, v - z), nx = -(v - z) / l, nz = (u - x) / l; return { x: nx, z: nz, h: k * (nx * x + nz * z) }; });
        this.hull = hull; this.planes = P.reverse(); this.outer = k; this.inner = Math.min(...P.map(p => p.h)); this.half = z => { let lo = 0, hi = k; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (this.out(m, z) > 0) hi = m; else lo = m; } return lo; };
    }
    /** Distance beyond the edge in m, negative inside. */
    out(x, z) { if (this.band) return Math.abs(x) - this.band; const P = this.planes; if (!P) return Math.hypot(x, z) - this.size; let d = -Infinity; for (let i = 0; i < P.length; i++) { const v = P[i].x * x + P[i].z * z - P[i].h; if (v > d) d = v; } return d; }
    /** Direction out over the nearest edge; the same object every time. */
    normal(x, z) { const P = this.planes, n = this.n; if (this.band) { n.x = x < 0 ? -1 : 1; n.z = 0; return n; } if (!P) { const r = Math.hypot(x, z) || 1; n.x = x / r; n.z = z / r; return n; } let d = -Infinity; for (let i = 0; i < P.length; i++) { const v = P[i].x * x + P[i].z * z - P[i].h; if (v > d) { d = v; n.x = P[i].x; n.z = P[i].z; } } return n; }
    /** Changes a point (and a turn) from metres along the ring to its place in space. */
    bend(p, q, zero = 0) { const a = (p.z - zero) / this.ring, r = this.ring - p.y; p.y = this.ring - r * Math.cos(a); p.z = r * Math.sin(a); if (q) { const s = Math.sin(-a / 2), c = Math.cos(a / 2), { x, y, z, w } = q; q.set(c * x + s * w, c * y - s * z, c * z + s * y, c * w - s * x); } return p; }
    /** And back. */
    straight(p, zero = 0) { const y = this.ring - p.y, r = Math.hypot(y, p.z), a = Math.atan2(p.z, y); p.y = this.ring - r; p.z = a * this.ring + zero; return p; }
    /** How far the edge is from the middle in a direction. */
    reach(a) { if (!this.planes) return this.size; const x = Math.cos(a), z = Math.sin(a); let d = Infinity; for (const p of this.planes) { const v = p.x * x + p.z * z; if (v > 1e-6) d = Math.min(d, p.h / v); } return d; }
    /** Points of the outline, `inset` m inside the edge. */
    outline(inset = 0) { return this.planes ? corners(this.planes.map(p => ({ ...p, h: p.h - inset }))) : Array.from({ length: 180 }, (_, i) => [(this.size - inset) * Math.cos(i / 180 * TAU), (this.size - inset) * Math.sin(i / 180 * TAU)]); }
    /** n places evenly along the edge: { x, z, nx, nz }. */
    along(n, inset = 0) { const C = this.outline(inset), L = C.map(([x, z], i) => Math.hypot(C[(i + 1) % C.length][0] - x, C[(i + 1) % C.length][1] - z)), whole = L.reduce((a, b) => a + b, 0), list = []; let i = 0, at = 0; for (let k = 0; k < n; k++) { const s = (k + 0.5) / n * whole; while (s > at + L[i]) at += L[i++]; const [x, z] = C[i], [u, v] = C[(i + 1) % C.length], t = (s - at) / L[i]; list.push({ x: x + (u - x) * t, z: z + (v - z) * t, nx: (v - z) / L[i], nz: -(u - x) / L[i] }); } return list; }
}
/** Where each plane meets the next one. */
function corners(P) { return P.map((p, i) => { const q = P[(i + 1) % P.length], d = p.x * q.z - q.x * p.z; return [(p.h * q.z - q.h * p.z) / d, (p.x * q.h - q.x * p.h) / d]; }); }
