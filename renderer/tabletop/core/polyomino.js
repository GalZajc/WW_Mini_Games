/** Polyomino helpers for the tile laying games. A shape is a list of [row, column] cells. */
const normal = cells => { const r0 = Math.min(...cells.map(c => c[0])), c0 = Math.min(...cells.map(c => c[1])); return cells.map(([r, c]) => [r - r0, c - c0]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); };
export function transform(shape, turns = 0, flip = false) { let cells = shape.map(([r, c]) => [r, flip ? -c : c]); for (let i = 0; i < ((turns % 4) + 4) % 4; i++) cells = cells.map(([r, c]) => [c, -r]); return normal(cells); }
const cache = new Map();
/** All different orientations: [{ turns, flip, cells }]. */
export function orientations(shape) {
    const id = JSON.stringify(shape);
    if (!cache.has(id)) { const seen = new Set(), out = []; for (const flip of [false, true]) for (let turns = 0; turns < 4; turns++) { const cells = transform(shape, turns, flip), key = JSON.stringify(cells); if (!seen.has(key)) { seen.add(key); out.push({ turns, flip, cells }); } } cache.set(id, out); }
    return cache.get(id);
}
/** Every free polyomino with exactly `size` cells. */
export function polyominoes(size) {
    let list = [[[0, 0]]]; const canon = s => orientations(s).map(o => JSON.stringify(o.cells)).sort()[0];
    for (let n = 1; n < size; n++) { const next = new Map(); for (const s of list) { const have = new Set(s.map(String)); for (const [r, c] of s) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!have.has(`${r + a},${c + b}`)) { const t = [...s, [r + a, c + b]], k = canon(t); if (!next.has(k)) next.set(k, JSON.parse(k)); } } list = [...next.values()]; }
    return list;
}
