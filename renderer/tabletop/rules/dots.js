/** Dots and Boxes. Edges: horizontal (rows+1)*cols first, then vertical rows*(cols+1). */
import { alphaBeta, pickSloppy, slipChance, thinkTime } from '../core/search.js';

const NAMES = ['Red', 'Blue', 'Gold', 'Green'];
const tables = new Map();
export function dotsTable(C, R) {
    const key = `${C},${R}`;
    if (!tables.has(key)) {
        const H = (R + 1) * C, h = (r, c) => r * C + c, v = (r, c) => H + r * (C + 1) + c, boxes = [], total = H + R * (C + 1), of = Array.from({ length: total }, () => []);
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const e = [h(r, c), h(r + 1, c), v(r, c), v(r, c + 1)]; e.forEach(x => of[x].push(boxes.length)); boxes.push(e); }
        const ends = Array.from({ length: total }, (_, i) => i < H ? [[i % C, Math.floor(i / C)], [i % C + 1, Math.floor(i / C)]] : [[(i - H) % (C + 1), Math.floor((i - H) / (C + 1))], [(i - H) % (C + 1), Math.floor((i - H) / (C + 1)) + 1]]);
        tables.set(key, { boxes, of, total, ends });
    }
    return tables.get(key);
}
const sides = (T, e, b) => { let k = 0; for (const x of T.boxes[b]) if (e[x]) k++; return k; };
const finishing = (T, e, i) => T.of[i].filter(b => sides(T, e, b) === 3).length;
const safe = (T, e, i) => !e[i] && T.of[i].every(b => sides(T, e, b) < 2);
/** Greedily collectable boxes after opening edge i. */
function opened(T, e0, i) {
    const e = e0.slice(); e[i] = 1; const line = []; let more = true;
    while (more) { more = false; for (let x = 0; x < T.total; x++) if (!e[x]) { const f = finishing(T, e, x); if (f) { e[x] = 1; line.push(x); more = true; } } }
    let n = 0; for (let b = 0; b < T.boxes.length; b++) if (sides(T, e0, b) < 4 && sides(T, e, b) === 4) n++;
    return n;
}
const game = T => ({
    moves(s) { // boxes are always worth taking except in the double-dealing trick, so keep all moves but try takes first
        const out = [], seen = new Set();
        for (let i = 0; i < T.total; i++) if (!s.e[i]) { const f = finishing(T, s.e, i); if (f === 2) return [i]; const key = f ? `t${T.of[i].find(b => sides(T, s.e, b) === 3)}` : i; if (!seen.has(key)) { seen.add(key); out.push(i); } }
        return out;
    },
    play(s, i) { const f = finishing(T, s.e, i), e = s.e.slice(); e[i] = 1; const left = s.left - f, d = s.d + (s.turn ? -f : f); return { e, d, left, turn: f ? s.turn : 1 - s.turn, winner: Math.abs(d) > left || !left ? (d ? (d > 0 ? 0 : 1) : -1) : null }; },
    hint: (s, i) => finishing(T, s.e, i) ? 4 : safe(T, s.e, i) ? 2 : 0,
    value: s => (s.turn ? -s.d : s.d) * 10, key: s => s.e.join('') + s.turn + s.d,
});

export default {
    id: 'dots', title: 'Dots and Boxes', group: 'Board', seats: s => s.players ?? 2, names: NAMES,
    description: 'Draw the fourth side to claim a box, but mind the long chains.',
    settings: [
        { key: 'columns', label: 'Columns', type: 'number', domainMin: 1, domainMax: 16, default: 6 },
        { key: 'rows', label: 'Rows', type: 'number', domainMin: 1, domainMax: 16, default: 5 },
        { key: 'players', label: 'Players', type: 'number', domainMin: 2, domainMax: 4, default: 2 },
    ],
    create(s) { return { columns: s.columns, rows: s.rows, players: s.players, edges: Array(dotsTable(s.columns, s.rows).total).fill(0), owner: Array(s.columns * s.rows).fill(0), scores: Array(s.players).fill(0), turn: 0, winner: null, last: null, message: 'Red draws a line.' }; },
    legal: s => s.winner !== null ? [] : s.edges.flatMap((v, to) => v ? [] : [{ to }]),
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn || s.edges[a.to] !== 0) return false;
        const T = dotsTable(s.columns, s.rows); s.edges[a.to] = seat + 1; s.last = a.to; let n = 0;
        for (const b of T.of[a.to]) if (sides(T, s.edges, b) === 4) { s.owner[b] = seat + 1; n++; }
        s.scores[seat] += n; if (!n) s.turn = (seat + 1) % s.players;
        if (!s.edges.includes(0)) { const m = Math.max(...s.scores), w = s.scores.flatMap((v, i) => v === m ? [i] : []); s.winner = w.length > 1 ? -1 : w[0]; s.message = w.length > 1 ? 'Draw.' : `${NAMES[w[0]]} wins with ${m} boxes.`; }
        else s.message = n ? `${NAMES[seat]} claims ${n === 2 ? 'two boxes' : 'a box'} and continues.` : `${NAMES[s.turn]} draws a line.`;
        return true;
    },
    scores: s => s.scores,
    think(s, { level, random }) {
        const T = dotsTable(s.columns, s.rows), e = s.edges.map(v => v ? 1 : 0), free = e.flatMap((v, i) => v ? [] : [i]), rnd = list => list[Math.floor(random() * list.length)];
        const take = free.filter(i => finishing(T, e, i)), calm = free.filter(i => safe(T, e, i));
        if (random() < slipChance(level)) return { to: pickSloppy(free.map(i => ({ move: i, value: finishing(T, e, i) * 3 + (safe(T, e, i) ? 2 : 0) })), 0.35 * (11 - level), random) };
        const d = s.scores[s.turn] - Math.max(...s.scores.filter((_, i) => i !== s.turn));
        if (s.players === 2 && (free.length <= 24 || calm.length <= 6)) { // the endgame of chains is solved or searched deeply
            const root = { e, d: s.turn ? -d : d, left: T.boxes.length - s.scores[0] - s.scores[1], turn: s.turn, winner: null }, r = alphaBeta(game(T), root, { time: thinkTime(level, 2200) });
            if (free.length <= 24 || r.depth >= 6) return { to: r.move };
        }
        if (take.length) {
            // Leave the last two boxes of a long chain when that keeps control of the next one.
            const chainEnd = take.length === 1 && !calm.length ? take[0] : -1;
            if (chainEnd >= 0 && s.players === 2) {
                const x = e.slice(); x[chainEnd] = 1; const next = free.filter(i => i !== chainEnd && finishing(T, x, i));
                if (next.length === 1 && finishing(T, x, next[0]) >= 1) { const y = x.slice(); y[next[0]] = 1; const more = free.some(i => !y[i] && finishing(T, y, i)); const rest = free.filter(i => !y[i]); if (!more && rest.length && Math.min(...rest.map(i => opened(T, y, i))) > 2) return { to: next[0] }; }
            }
            return { to: rnd(take) };
        }
        if (calm.length) return { to: rnd(calm) };
        const cost = free.map(i => ({ i, n: opened(T, e, i) })), least = Math.min(...cost.map(c => c.n)); return { to: rnd(cost.filter(c => c.n === least)).i };
    },
};
