/**
 * Cliff Bumpers: what stands in the way around an arena, or on it. No drawing here; the worlds draw it at the same places.
 *   posts  round things { x, z, r, top, from, kind, turn }: a car whose underside is lower than `top` (m above the arena) and not lower than `from` bounces off
 *   wall   { out(x, z), normal(x, z), below }: the end of the world, out > 0 is behind it; whoever is lower than `below` m passes
 *   deck   { z, rise, front }: behind z the floor is `rise` m higher, with a wall that only a flying car gets over; its carvings stand out by `front`
 *   river  { middle(z), half(z), bank(x, z) }: water between two banks; whoever comes too near to a bank meets the giant (giant.js)
 */
const TAU = Math.PI * 2, wave = (z, a) => Math.sin(z * 0.043 + a) * 0.6 + Math.sin(z * 0.101 + a * 2.3) * 0.4;
/** A place at an angle in degrees (0 is straight ahead at the start, 90 to the right) and a distance. */
const at = (degrees, d) => ({ x: d * Math.sin(degrees * TAU / 360), z: -d * Math.cos(degrees * TAU / 360) });
const around = r => ({ out: (x, z) => Math.hypot(x, z) - r, normal: (x, z) => { const d = Math.hypot(x, z) || 1; return { x: x / d, z: z / d }; } });

/** The stadium in the crater: m from the arena to the wall in front of the seats, and who stands before it. */
export const CRATER = Object.freeze({ moat: 21, stand: 15.5, champions: [-150, -98, -46, 1, 74, 126, 172], beasts: [-124, -72, 40, 100, 149], titan: -20, lava: [-111, -33, 57, 87, 160] });
/** River around the island of the jungle. */
export function river(shape) {
    const middle = z => { const f = Math.max(0, Math.min(1, (-z - 60) / 220)), g = Math.max(0, Math.min(1, (z - 50) / 110)); return 41 * f * f * (3 - 2 * f) + 26 * Math.sin(z / 95) * g * g * (3 - 2 * g); }, half = z => { const f = Math.max(0, Math.min(1, (Math.abs(z) - 70) / 130)); return shape.size * 0.8 + 21 + 2.6 * wave(z, 1.3) - 8 * f * f * (3 - 2 * f); };
    return { middle, half, bank: (x, z) => Math.max(Math.abs(x - middle(z)) - half(z), Math.abs(z) - shape.outer - 62), side: (x, z) => { const s = x < middle(z) ? -1 : 1, end = Math.abs(z) - shape.outer - 62 > Math.abs(x - middle(z)) - half(z); return end ? { x: 0, z: Math.sign(z) } : { x: s, z: 0 }; } };
}
const LAYOUT = {
    volcano(shape) { const P = shape.outer + CRATER.stand, posts = [...CRATER.champions.map(deg => ({ ...at(deg, P), r: 3.4, top: 17, kind: 'champion' })), ...CRATER.beasts.map(deg => ({ ...at(deg, P + 0.8), r: 2.6, top: 8, kind: 'beast' })), { ...at(CRATER.titan, P + 0.6), r: 3.6, top: 12, kind: 'titan' }]; return { posts, wall: around(shape.outer + CRATER.moat) }; },
    dome(shape, spot) { return { wall: around(shape.outer + spot.wall) }; },
    /** Falcons on the corners of the pyramid, just outside the arena. */
    desert(shape) { const d = shape.inner + 1.9; return { posts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: a * d, z: b * d, r: 1.1, top: 3.9, kind: 'falcon' })) }; },
    jungle(shape) { const R = river(shape); return { river: R, wall: { out: (x, z) => R.bank(x, z) - 1.5, normal: R.side } }; },
    /** Masts, a capstan, and what holds a car at the edge: the ropes of the masts, a rack at each boat, the lanterns, the flag and the bowsprit. */
    ship(shape, spot) {
        const L = shape.outer, z0 = spot.deck.from * L, half = z => shape.half(z), mast = (share, core, top, kind) => ({ x: 0, z: share * L, r: core * 1.26, core, top, kind }), masts = [mast(-0.44, 0.5, 40, 'mast'), mast(0.13, 0.6, 46, 'mast'), mast(0.79, 0.4, 34, 'mizzen')], posts = [...masts, { x: 0, z: -0.17 * L, r: 0.8, core: 0.8, top: 1.1, kind: 'capstan' }];
        for (const k of [-1, 1]) {
            for (const m of masts) { const up = m.z > z0 ? spot.deck.rise : 0; for (const [from, x, r, list] of [[-0.3, 0.2, 0.7, [-1.5, -0.5, 0.5, 1.5]], [0.5, -0.7, 0.8, [-1.1, 0, 1.1]], [1.5, -1.5, 0.9, [-1.2, 0, 1.2]]]) for (const u of list) { const z = m.z + 0.4 + u; posts.push({ x: k * (half(z) + x), z, r, from: from + up, top: 40, kind: 'ropes' }); } } // the ropes lean in, the higher the more
            const s = Math.min(1.25, 0.04 * L), z = -0.17 * L; for (const u of [-1.75, -1.05, -0.35, 0.35, 1.05, 1.75]) posts.push({ x: k * (half(z + u * s) + 0.2), z: z + u * s, r: 0.44 * Math.max(1, s), from: -0.3, top: 2.9, kind: 'rack', k, s });
        }
        const w = half(L * 0.985), y = spot.deck.rise; for (const x of [-0.8, 0, 0.8]) posts.push({ x: x * w, z: L + 0.6, r: 0.5, from: y - 0.3, top: y + 2.4, kind: 'lantern' }); posts.push({ x: 0.4 * w, z: L + 0.5, r: 0.2, from: y - 0.3, top: y + 7, kind: 'flag' }, { x: 0, z: -L - 1.9, r: 0.3, from: -0.3, top: 1, kind: 'bowsprit' });
        return { deck: { z: z0, rise: spot.deck.rise, front: 0.38 }, posts };
    },
};
/** The nearest towers: direction in degrees, m from the arena, height of the roof (the arena is at 0), half width, crown. */
export const CROWNS = Object.freeze([[-9, 62, -19, 12, 'guardian'], [15, 78, -15, 14, 'halo'], [38, 56, -14, 13, 'garden'], [62, 74, -17, 15, 'dome'], [86, 58, -12, 12, 'pad'], [108, 80, -18, 15, 'lotus'], [131, 58, -15, 13, 'pyramid'], [154, 76, -16, 14, 'pool'], [177, 60, -19, 12, 'guardian'], [-160, 78, -14, 14, 'crystal'], [-137, 57, -13, 13, 'garden'], [-113, 76, -17, 15, 'dome'], [-90, 58, -12, 12, 'pad'], [-66, 79, -16, 14, 'halo'], [-44, 57, -15, 13, 'lotus'], [-27, 92, -13, 14, 'pool']]);
LAYOUT.city = shape => ({ posts: CROWNS.map(([deg, d, y, w]) => ({ ...at(deg, shape.outer + d), r: w * 1.1, top: y, kind: 'tower' })) });
/** The underground city: halls on islands of rock { deg, m from the arena, half width, storeys, height of the ground }. */
export const HALLS = Object.freeze([[20, 92, 25, 3], [47, 118, 22, 2], [84, 88, 24, 3], [118, 122, 21, 2], [157, 90, 26, 3], [-158, 118, 21, 2], [-122, 90, 23, 3], [-84, 120, 24, 2], [-49, 86, 22, 3], [-24, 128, 20, 2]].map(([deg, d, w, n]) => Object.freeze({ deg, d, w, n, y: 7 * ((deg * 7 + 900) % 3) - 1 })));
/** Moves a round thing of radius r until it touches the edge from outside. */
const touching = (shape, x, z, r) => { for (let i = 0; i < 6; i++) { const { x: nx, z: nz } = shape.normal(x, z), d = r - shape.out(x, z); x += nx * d; z += nz * d; } return { x, z }; };
/** Five groups of crystals carry the arena and rise beyond its edge, so nobody falls there; spikes of rock stand in the lake. */
LAYOUT.cavern = (shape, spot) => {
    const s = Math.max(0.6, Math.min(1.5, shape.outer / 15)), grips = [36, 108, 180, 252, 324].flatMap((deg, g) => { const p = at(deg, shape.reach(((deg - 90) * TAU / 360 + TAU) % TAU)), t = deg * TAU / 360; return [-1, 0, 1].map(k => { const r = (k ? 0.8 + 0.3 * some(g * 3 + k) : 1.45) * s; return { ...touching(shape, p.x + k * 2.3 * s * Math.cos(t), p.z + k * 2.3 * s * Math.sin(t), r), r, top: (k ? 3 + 2.4 * some(g * 5 + k + 9) : 6.4 + 1.8 * some(g + 60)) * s, kind: 'crystal', g, k }; }); });
    const halls = HALLS.map(h => ({ ...at(h.deg, shape.outer + h.d), r: h.w * 1.3, top: h.y + 40, kind: 'hall' })), hoard = { ...at(63, shape.outer + 40), r: 13, top: 0, kind: 'hoard' }, smiths = [144, -73, -142].map((deg, i) => ({ ...at(deg, shape.outer + 45), r: 8, top: 13, kind: 'smith', i })), spikes = Array.from({ length: 48 }, (_, i) => { const w = 2.2 + 4.6 * some(i + 11); return { ...at((i + some(i + 200)) / 48 * 360, shape.outer + 40 + 110 * some(i + 300)), r: w * 0.62, w, tall: 9 + 34 * some(i + 400) ** 1.6, kind: 'spike', i }; }).filter(p => [...halls, hoard, ...smiths].every(h => Math.hypot(p.x - h.x, p.z - h.z) > h.r + p.w + (h === hoard ? 6 : 0))); for (const p of spikes) p.top = p.tall * 0.55 - spot.deep;
    return { posts: [...grips, ...halls, hoard, ...smiths, ...spikes] };
};
export const STATION = Object.freeze({ gap: 46 }); // m of open space between the deck and the works on both sides
/** Christmas: candy canes, stalls, snowmen and the soldiers along the way to the gate (at 6 degrees). */
const clear = (deg, list) => list.every(([a, w]) => Math.abs(((deg - a) % 360 + 540) % 360 - 180) > w), some = i => Math.abs(Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1;
LAYOUT.factory = shape => { const R = shape.outer, n = Math.max(14, Math.round((R + 13) * 0.42)), ring = (m, d, kind, r, top, not) => Array.from({ length: m }, (_, i) => (i + 0.5 * (some(i + m) - 0.5)) / m * 360).filter(deg => clear(deg, not)).map((deg, i) => ({ ...at(deg, d + 2 * some(i + 40)), r, top, kind, i })), street = [20, 38, 56, 88].flatMap(d => [-1, 1].map(k => { const p = at(6, R + d), t = 6 * TAU / 360; return { x: p.x + k * 8.5 * Math.cos(t), z: p.z + k * 8.5 * Math.sin(t), r: d === 88 ? 2.6 : 1.7, top: d === 88 ? 15 : 9, kind: 'soldier', k, d }; })); const posts = [...Array.from({ length: n }, (_, i) => ({ ...at(i / n * 360, R + 13), r: 0.42, top: 6, kind: 'cane', i })), ...ring(16, R + 21, 'stall', 2.5, 3, [[6, 13], [-95, 24]]), ...ring(11, R + 16.6, 'snowman', 1.25, 2.9, [[6, 14]]), ...street];
    // Bears stand where the snowmen and the canes leave them the most room.
    const free = deg => { let best = null, most = -1; for (let o = -13; o <= 13; o++) { const p = at(deg + o, R + 14.8), room = Math.min(...posts.map(q => Math.hypot(q.x - p.x, q.z - p.z) - q.r)); if (room > most) { most = room; best = p; } } return best; };
    return { posts: [...posts, ...[-41, 66, 148, -134].map((deg, i) => ({ ...free(deg), r: 1.35, top: 2.4, kind: 'bear', i }))], wall: around(R + 31) }; };
/** Floes that drift just off the edge of the ice. */
LAYOUT.ice = shape => ({ posts: Array.from({ length: 17 }, (_, i) => { const r = 2 + 3.4 * some(i + 5), deg = (i + 0.4 * some(i + 90)) / 17 * 360, a = (deg - 90) * TAU / 360; return { ...at(deg, shape.reach((a + TAU) % TAU) + r + 3.5 + 8 * some(i + 31)), r, top: -0.06, kind: 'floe', i }; }) });
LAYOUT.station = shape => ({ wall: { out: x => Math.abs(x) - shape.band - STATION.gap, normal: x => ({ x: x < 0 ? -1 : 1, z: 0 }), below: -14 } });
export const solidsOf = (spot, shape) => ({ posts: [], wall: null, deck: null, river: null, ...LAYOUT[spot.key]?.(shape, spot) });

/** Finds the posts near a place quickly: squares of CELL m, each with those that a car of half length `reach` in it could touch. */
const CELL = 4, NONE = [];
export function gridOf(posts, reach) {
    const cells = new Map(), key = (i, j) => i * 65536 + j, of = v => Math.floor(v / CELL) + 32768; for (const p of posts) { const d = p.r + reach; for (let i = of(p.x - d); i <= of(p.x + d); i++) for (let j = of(p.z - d); j <= of(p.z + d); j++) { const k = key(i, j), list = cells.get(k); if (list) list.push(p); else cells.set(k, [p]); } }
    return (x, z) => cells.get(key(of(x), of(z))) || NONE;
}
/** Is a post in the way of a car at the height y? */
export const meets = (p, y) => y < p.top && !(y < p.from);
/** Keeps a car (half sizes l, w) out of a post; returns how hard it hit. */
export function ram(c, p, l, w, bounce) {
    const dx = p.x - c.x, dz = p.z - c.z, reach = p.r + Math.hypot(l, w); if (dx * dx + dz * dz > reach * reach) return 0; const s = Math.sin(c.a), k = Math.cos(c.a), a = dx * s - dz * k, b = dx * k + dz * s, ca = Math.max(-l, Math.min(l, a)), cb = Math.max(-w, Math.min(w, b)), ea = a - ca, eb = b - cb, d = Math.hypot(ea, eb); if (d >= p.r) return 0;
    let na, nb, depth; if (d > 1e-6) { na = ea / d; nb = eb / d; depth = p.r - d; } else { const pa = l - Math.abs(a), pb = w - Math.abs(b); if (pa < pb) { na = Math.sign(a) || 1; nb = 0; depth = pa + p.r; } else { na = 0; nb = Math.sign(b) || 1; depth = pb + p.r; } } // its middle is inside the car: the shortest way out
    const nx = na * s + nb * k, nz = -na * k + nb * s, rx = ca * s + cb * k, rz = -ca * k + cb * s; c.x -= nx * depth; c.z -= nz * depth; const vn = (c.vx - c.w * rz) * nx + (c.vz + c.w * rx) * nz; if (vn <= 0) return 0;
    const inertia = (l * l + w * w) / 3, rn = rx * nz - rz * nx, j = (1 + bounce) * vn / (1 + rn * rn / inertia); c.vx -= j * nx; c.vz -= j * nz; c.w -= rn * j / inertia; return vn;
}
/** The wall of the raised deck: over it only from high enough, and down from it at any time. Returns how hard a car hit it. */
export function step(c, deck, l, w, h) {
    if (c.deck) { if (c.z < deck.z) { c.deck = 0; c.y += deck.rise; } return 0; } const over = c.z + Math.abs(l * Math.cos(c.a)) + Math.abs(w * Math.sin(c.a)) - deck.z + deck.front; if (over <= 0) return 0;
    // High enough: onto the deck, or, with only a part over it, its floor carries that part and a car without jets slides off.
    if (c.y >= deck.rise - 0.35) { if (c.z >= deck.z) { c.deck = 1; c.y = Math.max(0, c.y - deck.rise); } else if (over > deck.front && c.y < deck.rise) { c.y = Math.min(deck.rise, c.y + 6 * h); c.vy = Math.max(0, c.vy); if (!c.hover) c.vz -= 14 * h; } return 0; } c.z -= Math.min(over, 0.02 + 9 * h); const v = c.vz; if (v <= 0) return 0; c.vz = -0.4 * v; c.w *= 0.8; return v;
}
