/**
 * Bulkhead: bodies made of several cubes, for the two shape modes. No drawing here.
 *
 * A cell is [x, z, d]: to the right, up and forward, in whole cells from the pivot cube [0, 0, 0].
 * A flat body (polyomino) has d = 0 everywhere. What has to fit through a hole is the silhouette:
 * the cells [x, z] that the body covers when seen along the flight.
 */

/** Quarter turns as the player sees them from behind; `turn` is [axis of the picture, sign] for the drawing. */
export const TURNS = Object.freeze({
    left: { of: ([x, z, d]) => [-z, x, d], turn: ['z', 1] }, right: { of: ([x, z, d]) => [z, -x, d], turn: ['z', -1] },
    yawLeft: { of: ([x, z, d]) => [-d, z, x], turn: ['y', 1] }, yawRight: { of: ([x, z, d]) => [d, z, -x], turn: ['y', -1] },
    tipAway: { of: ([x, z, d]) => [x, -d, z], turn: ['x', -1] }, tipBack: { of: ([x, z, d]) => [x, d, -z], turn: ['x', 1] },
});
const FLAT_TURNS = ['left', 'right'];
const clean = v => v === 0 ? 0 : v; // no negative zeros
export const turned = (cells, name) => cells.map(c => TURNS[name].of(c).map(clean));
const order = (a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] || 0) - (b[2] || 0);
/** The same text for the same form, wherever it stands. */
export function keyOf(cells) { const low = cells[0].map((_, k) => Math.min(...cells.map(c => c[k]))); return cells.map(c => c.map((v, k) => v - low[k])).sort(order).join(';'); }
export const silhouette = cells => { const seen = new Map(); for (const [x, z] of cells) seen.set(x + ',' + z, [x, z]); return [...seen.values()]; };
/** Lowest and highest value of every coordinate. */
export const extent = cells => cells[0].map((_, k) => [Math.min(...cells.map(c => c[k])), Math.max(...cells.map(c => c[k]))]);

const SIDES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
/** The cube nearest to the middle becomes the pivot. */
function aboutPivot(cells) {
    const middle = [0, 1, 2].map(k => cells.reduce((s, c) => s + c[k], 0) / cells.length), far = c => c.reduce((s, v, k) => s + (v - middle[k]) ** 2, 0), pivot = cells.reduce((a, b) => far(b) < far(a) - 1e-9 ? b : a);
    return cells.map(c => c.map((v, k) => v - pivot[k]));
}
const shadow = (cells, k) => new Set(cells.map(c => c.filter((_, i) => i !== k).join())).size;
/** A random connected body of n cubes. In space it has depth, width and height, as soon as n allows it, and from 6 cubes on it covers at least 4 cells from every side, so the holes are not all alike. */
export function grow(n, solid, random = Math.random) {
    for (;;) {
        const cells = [[0, 0, 0]], taken = new Set(['0,0,0']);
        while (cells.length < n) {
            const from = cells[Math.floor(random() * cells.length)], side = SIDES[Math.floor(random() * (solid ? 6 : 4))], c = from.map((v, k) => v + side[k]), key = c.join();
            if (!taken.has(key)) { taken.add(key); cells.push(c); }
        }
        if (!solid || n < 4 || extent(cells).every(([a, b]) => b > a) && (n < 6 || SIDES.every((_, k) => k % 2 || shadow(cells, k / 2) > 3))) return aboutPivot(cells);
    }
}
/** All different ways to hold the body: up to 4 in the plane, up to 24 in space. */
export function orientations(cells, solid) {
    const found = new Map([[keyOf(cells), cells]]), names = solid ? Object.keys(TURNS) : FLAT_TURNS;
    for (const c of found.values()) for (const name of names) { const t = turned(c, name), key = keyOf(t); if (!found.has(key)) found.set(key, t); }
    return [...found.values()];
}
/** Whether any of the silhouettes fits into the hole, wherever it is put. */
export function passes(silhouettes, hole) {
    const open = new Set(hole.map(c => c.join()));
    return silhouettes.some(s => s.length <= hole.length && hole.some(([hx, hz]) => s.every(([x, z]) => open.has(`${x - s[0][0] + hx},${z - s[0][1] + hz}`))));
}
/**
 * Orientations whose silhouette does not contain the silhouette of another one. Only they are used for
 * holes; otherwise a stick held end-on would pass through everything.
 */
export function tightest(cells, solid) {
    const all = orientations(cells, solid), shadows = new Map(); for (const o of all) { const s = silhouette(o); shadows.set(keyOf(s), s); }
    const list = [...shadows.values()], tight = new Set([...shadows].filter(([, s]) => !passes(list.filter(o => o.length < s.length), s)).map(([key]) => key));
    return all.filter(o => tight.has(keyOf(silhouette(o))));
}
const connected = cells => { const left = new Map(cells.map(c => [c.join(), c])), go = [cells[0]]; left.delete(cells[0].join()); while (go.length) { const [x, z] = go.pop(); for (const k of [`${x + 1},${z}`, `${x - 1},${z}`, `${x},${z + 1}`, `${x},${z - 1}`]) if (left.has(k)) { go.push(left.get(k)); left.delete(k); } } return !left.size; };
/** Holes that look like the right one but let the body through in no orientation: its mirror image, or one cell moved. */
export function decoys(cells, solid) {
    const shadows = orientations(cells, solid).map(silhouette), found = new Map(), add = hole => { const key = keyOf(hole); if (!found.has(key) && connected(hole) && !passes(shadows, hole)) found.set(key, hole); };
    for (const s of tightest(cells, solid).map(silhouette)) {
        add(s.map(([x, z]) => [clean(-x), z]));
        for (let i = 0; i < s.length; i++) { const rest = s.filter((_, k) => k !== i), full = new Set(s.map(c => c.join())); for (const [x, z] of rest) for (const [dx, dz] of SIDES.slice(0, 4)) if (!full.has(`${x + dx},${z + dz}`)) add([...rest, [x + dx, z + dz]]); }
    }
    return [...found.values()];
}
/** Which old cube goes where in the new body, so that the cubes travel a short way together. Returns an index into `from` for each new cell. */
export function pairing(from, to) {
    const far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2, pick = to.map((_, i) => i);
    for (let better = true; better;) { better = false; for (let i = 0; i < pick.length; i++) for (let k = i + 1; k < pick.length; k++) if (far(from[pick[i]], to[k]) + far(from[pick[k]], to[i]) < far(from[pick[i]], to[i]) + far(from[pick[k]], to[k])) { [pick[i], pick[k]] = [pick[k], pick[i]]; better = true; } }
    return pick;
}
