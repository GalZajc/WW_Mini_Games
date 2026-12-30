/** Corner Tiles: polyominoes of one colour may touch only at corners. */
import { orientations, polyominoes, transform } from '../core/polyomino.js';
import { pickBySkill } from '../core/search.js';

const NAMES = ['Red', 'Blue', 'Gold', 'Green'];
const sets = new Map();
export const tileSet = max => { if (!sets.has(max)) sets.set(max, Array.from({ length: max }, (_, i) => polyominoes(i + 1)).flat()); return sets.get(max); };
const SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]], DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

export function startCell(s, seat) { const n = s.n, e = n - 1; if (s.players === 2) { const a = Math.round(n * 0.29); return seat ? [e - a, e - a] : [a, a]; } return [[0, 0], [0, e], [e, e], [e, 0]][seat]; }
/** Free corner squares a seat may build from, and the squares it may not touch. */
function survey(s, seat) {
    const { n, board: b } = s, me = seat + 1, open = [], blocked = new Uint8Array(n * n);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const i = r * n + c; if (b[i]) { blocked[i] = 1; continue; }
        let side = false, corner = false; for (const [a, d] of SIDE) if (b[(r + a) * n + c + d] === me && c + d >= 0 && c + d < n && r + a >= 0 && r + a < n) side = true;
        if (side) { blocked[i] = 1; continue; } for (const [a, d] of DIAG) if (r + a >= 0 && r + a < n && c + d >= 0 && c + d < n && b[(r + a) * n + c + d] === me) corner = true;
        if (corner) open.push([r, c]);
    }
    if (!s.started[seat]) { const [r, c] = startCell(s, seat); return { open: b[r * n + c] ? [] : [[r, c]], blocked }; }
    return { open, blocked };
}
export function placements(s, seat, stopAfter = Infinity, sizes = null) {
    const { n } = s, { open, blocked } = survey(s, seat), out = [], T = tileSet(s.max);
    for (const tile of [...s.left[seat]].sort((a, b) => T[b].length - T[a].length)) {
        if (sizes && T[tile].length < sizes) continue;
        for (const o of orientations(T[tile])) {
            const seen = new Set();
            for (const [r, c] of open) for (const [a, d] of o.cells) {
                const r0 = r - a, c0 = c - d, key = r0 * 64 + c0; if (seen.has(key)) continue; seen.add(key);
                let ok = true; for (const [x, y] of o.cells) { const p = r0 + x, q = c0 + y; if (p < 0 || q < 0 || p >= n || q >= n || blocked[p * n + q]) { ok = false; break; } }
                if (ok) { out.push({ tile, turns: o.turns, flip: o.flip, r: r0, c: c0 }); if (out.length >= stopAfter) return out; }
            }
        }
    }
    return out;
}
const cellsOf = (s, m) => transform(tileSet(s.max)[m.tile], m.turns, m.flip).map(([r, c]) => (r + m.r) * s.n + c + m.c);
export const fits = (s, m, seat = s.turn) => { const { open, blocked } = survey(s, seat); const cells = transform(tileSet(s.max)[m.tile], m.turns, m.flip).map(([r, c]) => [r + m.r, c + m.c]); return cells.every(([r, c]) => r >= 0 && c >= 0 && r < s.n && c < s.n && !blocked[r * s.n + c]) && cells.some(([r, c]) => open.some(([a, d]) => a === r && d === c)); };
const put = (s, m, seat) => { for (const i of cellsOf(s, m)) s.board[i] = seat + 1; s.left[seat] = s.left[seat].filter(t => t !== m.tile); s.started[seat] = true; };
/** How much space the open corners of a seat can still reach. */
function room(s, seat) {
    const { n } = s, { open, blocked } = survey(s, seat), d = new Int8Array(n * n), q = []; let v = 0;
    for (const [r, c] of open) { const i = r * n + c; d[i] = 1; q.push(i); }
    for (let h = 0; h < q.length; h++) { const i = q[h], r = Math.floor(i / n), c = i % n; v += [0, 3, 2, 1.4, 1, 0.6][d[i]]; if (d[i] < 5) for (const [a, b] of SIDE) { const x = r + a, y = c + b, j = x * n + y; if (x >= 0 && y >= 0 && x < n && y < n && !d[j] && !blocked[j]) { d[j] = d[i] + 1; q.push(j); } } }
    return v;
}

export default {
    id: 'corners', title: 'Corner Tiles', group: 'Board', seats: s => s?.players ?? 2, names: NAMES,
    description: 'Lay every polyomino so that your own tiles meet only at their corners.',
    settings: [
        { key: 'players', label: 'Players', type: 'number', domainMin: 2, domainMax: 4, default: 2 },
        { key: 'size', label: 'Board size', type: 'number', domainMin: 8, domainMax: 26, default: 14 },
        { key: 'max', label: 'Largest tile [squares]', type: 'number', domainMin: 3, domainMax: 6, default: 5 },
    ],
    create(s) { const T = tileSet(s.max); return { n: s.size, players: s.players, max: s.max, board: Array(s.size ** 2).fill(0), left: Array.from({ length: s.players }, () => T.map((_, i) => i)), started: Array(s.players).fill(false), out: Array(s.players).fill(false), tiles: [], turn: 0, winner: null, message: 'Red starts on the marked square.' }; },
    legal: s => s.winner === null ? placements(s, s.turn) : [],
    apply(s, m, seat) {
        if (s.winner !== null || seat !== s.turn || !s.left[seat].includes(m.tile) || !fits(s, m, seat)) return false;
        put(s, m, seat); s.tiles.push({ seat, tile: m.tile, turns: m.turns, flip: m.flip, r: m.r, c: m.c });
        for (let k = 1; k <= s.players; k++) { const t = (seat + k) % s.players; if (!s.out[t] && placements(s, t, 1).length) { s.turn = t; s.message = `${NAMES[t]} to move.`; return true; } s.out[t] = true; }
        const sc = this.scores(s), best = Math.max(...sc), w = sc.flatMap((v, i) => v === best ? [i] : []); s.winner = w.length > 1 ? -1 : w[0]; s.message = w.length > 1 ? `Draw with ${best} squares.` : `${NAMES[w[0]]} wins with ${best} squares.`; return true;
    },
    scores(s) { const v = Array(s.players).fill(0); for (const x of s.board) if (x) v[x - 1]++; return v; },
    think(s, { level, seat, random }) {
        let list = placements(s, seat); const T = tileSet(s.max), big = Math.max(...list.map(m => T[m.tile].length)); if (list.length > 400) list = list.filter(m => T[m.tile].length >= big - (level > 7 ? 1 : 0));
        if (list.length > 900) list = list.filter(() => random() < 900 / list.length);
        const foes = Array.from({ length: s.players }, (_, i) => i).filter(i => i !== seat && !s.out[i]), scored = list.map(m => { const n = { ...s, board: s.board.slice(), left: s.left.map(l => l.slice()), started: s.started.slice() }; put(n, m, seat); let v = T[m.tile].length * 9 + room(n, seat) * 0.55; for (const f of foes) v -= room(n, f) * (0.5 / foes.length); return { move: m, value: v, n }; }).sort((a, b) => b.value - a.value);
        if (level >= 5) for (const x of scored.slice(0, 10)) { // the opponent's best reply
            const f = foes[0]; if (f === undefined) break; const replies = placements(x.n, f, 160); let worst = replies.length ? Infinity : x.value + 30;
            for (const r of replies.slice(0, 40)) { const k = { ...x.n, board: x.n.board.slice(), left: x.n.left.map(l => l.slice()), started: x.n.started.slice() }; put(k, r, f); worst = Math.min(worst, room(k, seat) * 0.55 - room(k, f) * 0.5 - T[r.tile].length * 4); } x.value = T[x.move.tile].length * 9 + (replies.length ? worst : x.value);
        }
        return pickBySkill(level >= 5 ? scored.slice(0, 10) : scored, level, 9, random);
    },
};
