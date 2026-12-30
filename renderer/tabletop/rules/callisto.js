/** Callisto-type tile laying: three pillars per player, tiles must touch the player's own colour along a side. */
import { orientations, transform } from '../core/polyomino.js';
import { pickBySkill } from '../core/search.js';
import { KALISTO_SHAPES, isKalistoPlayableCell, isKalistoPillarForbiddenCell } from '../../games/classic-board/board-model.js';

const NAMES = ['Red', 'Blue', 'Gold', 'Green'], SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const SHAPES = KALISTO_SHAPES;
export const playable = (s, r, c) => isKalistoPlayableCell({ size: s.n, playerCount: s.players }, r, c);
export const central = (s, r, c) => isKalistoPillarForbiddenCell({ size: s.n }, r, c);
const field = s => { const out = new Uint8Array(s.n * s.n); for (let r = 0; r < s.n; r++) for (let c = 0; c < s.n; c++) if (playable(s, r, c)) out[r * s.n + c] = 1; return out; };

const pillarSpots = s => { const f = field(s), out = []; for (let i = 0; i < f.length; i++) if (f[i] && !s.board[i] && !central(s, Math.floor(i / s.n), i % s.n)) out.push({ pillar: i }); return out; };
export function tilePlacements(s, seat, stopAfter = Infinity) {
    const { n, board: b } = s, f = field(s), me = seat + 1, border = [], out = [], used = new Set();
    for (let i = 0; i < b.length; i++) if (f[i] && !b[i]) { const r = Math.floor(i / n), c = i % n; if (SIDE.some(([a, d]) => r + a >= 0 && r + a < n && c + d >= 0 && c + d < n && b[(r + a) * n + c + d] === me)) border.push([r, c]); }
    for (const tile of s.left[seat]) {
        const id = JSON.stringify(SHAPES[tile]); if (used.has(id)) continue; used.add(id);
        for (const o of orientations(SHAPES[tile])) { const seen = new Set(); for (const [r, c] of border) for (const [a, d] of o.cells) { const r0 = r - a, c0 = c - d, k = r0 * 64 + c0; if (seen.has(k)) continue; seen.add(k); if (o.cells.every(([x, y]) => { const p = r0 + x, q = c0 + y, i = p * n + q; return p >= 0 && q >= 0 && p < n && q < n && f[i] && !b[i]; })) { out.push({ tile, turns: o.turns, flip: o.flip, r: r0, c: c0 }); if (out.length >= stopAfter) return out; } } }
    }
    return out;
}
const cellsOf = (s, m) => transform(SHAPES[m.tile], m.turns, m.flip).map(([r, c]) => (r + m.r) * s.n + c + m.c);
export const fits = (s, m, seat = s.turn) => tilePlacements(s, seat).some(p => p.tile === m.tile || JSON.stringify(SHAPES[p.tile]) === JSON.stringify(SHAPES[m.tile]) ? cellsOf(s, p).join() === cellsOf(s, m).join() : false);
const penalty = (s, seat) => s.left[seat].reduce((v, t) => v + SHAPES[t].length, 0);
function advance(s) {
    if (s.phase === 'pillars') { if (s.pillars.length < s.players * 2) { s.turn = (s.turn + 1) % s.players; s.message = `${NAMES[s.turn]} places a pillar.`; return; } s.phase = 'tiles'; s.turn = s.players - 1; }
    for (let k = 1; k <= s.players; k++) { const t = (s.turn + k) % s.players; if (!s.out[t] && (tilePlacements(s, t, 1).length || (s.stock[t] && pillarSpots(s).length))) { s.turn = t; s.message = `${NAMES[t]} places a tile${s.stock[t] ? ' or the last pillar' : ''}.`; return; } s.out[t] = true; }
    const p = s.left.map((_, i) => penalty(s, i)), best = Math.min(...p); s.winner = p.lastIndexOf(best); s.message = `${NAMES[s.winner]} wins with ${best} penalty points.`; // ties go to the later starter
}
/** Region a seat reaches before anybody else. */
function influence(s, seat) {
    const { n, board: b } = s, f = field(s), d = new Int16Array(n * n).fill(99), who = new Int8Array(n * n), q = []; b.forEach((v, i) => { if (v) { d[i] = 0; who[i] = v; q.push(i); } });
    for (let h = 0; h < q.length; h++) { const i = q[h], r = Math.floor(i / n), c = i % n; for (const [a, e] of SIDE) { const x = r + a, y = c + e, j = x * n + y; if (x < 0 || y < 0 || x >= n || y >= n || !f[j] || b[j]) continue; if (d[j] > d[i] + 1) { d[j] = d[i] + 1; who[j] = who[i]; q.push(j); } else if (d[j] === d[i] + 1 && who[j] !== who[i]) who[j] = 0; } }
    let mine = 0, rest = 0; for (let i = 0; i < d.length; i++) if (d[i] && d[i] < 6 && who[i]) who[i] === seat + 1 ? mine++ : rest++; return mine - rest / Math.max(1, s.players - 1);
}

export default {
    id: 'callisto', title: 'Callisto', group: 'Board', seats: s => s?.players ?? 2, names: NAMES,
    description: 'Three pillars, then grow connected areas and get rid of all your tiles.',
    settings: [
        { key: 'players', label: 'Players', type: 'number', domainMin: 2, domainMax: 4, default: 2 },
        { key: 'size', label: 'Board size', type: 'number', domainMin: 12, domainMax: 20, default: 16 },
        { key: 'tiles', label: 'Tiles per player', type: 'number', domainMin: 5, domainMax: SHAPES.length, default: SHAPES.length },
    ],
    create: s => ({ n: s.size, players: s.players, board: Array(s.size ** 2).fill(0), phase: 'pillars', pillars: [], tiles: [], stock: Array(s.players).fill(3), left: Array.from({ length: s.players }, () => SHAPES.map((_, i) => i).slice(-s.tiles)), out: Array(s.players).fill(false), turn: 0, winner: null, message: 'Red places a pillar.' }),
    legal: s => s.winner !== null ? [] : [...(s.stock[s.turn] ? pillarSpots(s) : []), ...(s.phase === 'tiles' ? tilePlacements(s, s.turn) : [])],
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        if (a.pillar !== undefined) { if (!s.stock[seat] || !pillarSpots(s).some(p => p.pillar === a.pillar)) return false; s.board[a.pillar] = seat + 1; s.stock[seat]--; s.pillars.push({ seat, i: a.pillar }); }
        else { if (s.phase !== 'tiles' || !s.left[seat].includes(a.tile) || !fits(s, a, seat)) return false; for (const i of cellsOf(s, a)) s.board[i] = seat + 1; s.left[seat] = s.left[seat].filter(t => t !== a.tile); s.tiles.push({ seat, tile: a.tile, turns: a.turns, flip: a.flip, r: a.r, c: a.c }); }
        advance(s); return true;
    },
    scores: s => s.left.map((_, i) => penalty(s, i)),
    think(s, { level, seat, random }) {
        const list = [...(s.stock[seat] ? pillarSpots(s) : []), ...(s.phase === 'tiles' ? tilePlacements(s, seat) : [])];
        let some = list; if (list.length > 700) some = list.filter(m => m.pillar !== undefined || random() < 700 / list.length);
        const own = s.pillars.filter(p => p.seat === seat).map(p => [Math.floor(p.i / s.n), p.i % s.n]);
        const scored = some.map(m => {
            const b = s.board.slice(), n = { ...s, board: b }; let v;
            if (m.pillar !== undefined) { b[m.pillar] = seat + 1; const r = Math.floor(m.pillar / s.n), c = m.pillar % s.n; v = influence(n, seat) - (s.phase === 'tiles' ? 26 : 0) + (own.length ? Math.min(6, ...own.map(([x, y]) => Math.abs(x - r) + Math.abs(y - c))) : 0); }
            else { for (const i of cellsOf(s, m)) b[i] = seat + 1; v = influence(n, seat) + SHAPES[m.tile].length * 7; }
            return { move: m, value: v };
        });
        return pickBySkill(scored, level, 5, random);
    },
};
