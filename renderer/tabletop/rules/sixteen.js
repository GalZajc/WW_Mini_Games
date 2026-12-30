/** Four traits: every piece differs in height, colour, shape and top; hand your opponent the piece to place. */
import { alphaBeta, pickSloppy, slipChance, thinkTime } from '../core/search.js';

const linesOf = (n, square) => {
    const out = [], row = Array.from({ length: n }, (_, i) => i);
    for (const i of row) out.push(row.map(j => i * n + j), row.map(j => j * n + i)); out.push(row.map(i => i * n + i), row.map(i => i * n + n - 1 - i));
    if (square) for (let r = 0; r + 1 < n; r++) for (let c = 0; c + 1 < n; c++) out.push([r * n + c, r * n + c + 1, (r + 1) * n + c, (r + 1) * n + c + 1]);
    return out;
};
const cache = new Map(), lines = s => { const k = `${s.n}${s.square}`; if (!cache.has(k)) cache.set(k, linesOf(s.n, s.square)); return cache.get(k); };
const wins = (s, b, at = -1) => { const full = 2 ** s.traits - 1; for (const l of lines(s)) { if (at >= 0 && !l.includes(at)) continue; let one = full, zero = full; for (const c of l) { if (b[c] < 0) { one = zero = 0; break; } one &= b[c]; zero &= ~b[c]; } if (one | zero) return l; } return null; };
const free = s => { const used = new Set(s.board.filter(v => v >= 0)); if (s.held >= 0) used.add(s.held); return Array.from({ length: 2 ** s.traits }, (_, i) => i).filter(i => !used.has(i)); };
/** An action places the held piece (to) and hands over the next one (give). */
function moves(s) {
    if (s.held < 0) return free(s).map(give => ({ give }));
    const out = [], rest = free(s), cells = s.board.flatMap((v, i) => v < 0 ? [i] : []);
    for (const to of cells) { const b = s.board.slice(); b[to] = s.held; if (wins(s, b, to)) return [{ to, give: -1 }]; }
    for (const to of cells) { if (!rest.length || cells.length === 1) out.push({ to, give: -1 }); else for (const give of rest) out.push({ to, give }); }
    return out;
}
function play(s, m) {
    const n = { ...s, board: s.board.slice(), held: m.give ?? -1, turn: 1 - s.turn, winner: null };
    if (m.to !== undefined) { n.board[m.to] = s.held; if (wins(s, n.board, m.to)) n.winner = s.turn; else if (!n.board.includes(-1)) n.winner = -1; }
    return n;
}
const game = {
    moves, play, id: m => (m.to ?? 63) * 64 + m.give, key: s => `${s.board.join()}|${s.held}|${s.turn}`,
    value(s) { // number of harmless pieces left decides who runs out first
        let safe = 0; for (const p of free(s)) { let bad = false; for (let i = 0; i < s.board.length && !bad; i++) if (s.board[i] < 0) { s.board[i] = p; if (wins(s, s.board, i)) bad = true; s.board[i] = -1; } if (!bad) safe++; }
        return safe % 2 ? 3 : -3;
    },
};
export default {
    id: 'sixteen', title: 'Four Traits', group: 'Board', seats: () => 2,
    description: 'Shared pieces with shared traits. Complete a line alike in one trait, but your opponent picks your piece.',
    settings: [
        { key: 'traits', label: 'Traits and board size', type: 'number', domainMin: 3, domainMax: 5, default: 4 },
        { key: 'square', label: '2 × 2 squares also win', type: 'toggle', default: false },
    ],
    create: s => ({ n: s.traits, traits: s.traits, square: s.square, board: Array(s.traits ** 2).fill(-1), held: -1, turn: 0, winner: null, line: null, last: null, message: 'Choose a piece for your opponent.' }),
    legal: s => s.winner === null ? moves(s) : [],
    /** The person places first and hands over a piece afterwards, so both halves arrive as separate actions. */
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        if (a.to !== undefined) {
            if (s.held < 0 || s.board[a.to] !== -1) return false;
            s.board[a.to] = s.held; s.held = -1; s.last = a.to; s.line = wins(s, s.board, a.to);
            if (s.line) { s.winner = seat; s.message = `Player ${seat + 1} completes a line and wins.`; return true; }
            if (!s.board.includes(-1)) { s.winner = -1; s.message = 'The board is full. Draw.'; return true; }
            s.message = 'Now choose a piece for the opponent.';
            if (a.give === undefined || a.give < 0) return true;
        }
        if (a.give === undefined || s.held >= 0 || !free(s).includes(a.give)) return false;
        s.held = a.give; s.turn = 1 - seat; s.message = `Player ${s.turn + 1} places the chosen piece.`; return true;
    },
    think(s, { level, random }) {
        let list = moves(s); if (s.held >= 0) list = list.map(m => m.give < 0 ? { to: m.to } : m); if (list.length === 1) return list[0];
        if (s.board.filter(v => v >= 0).length < 2) return list[Math.floor(random() * list.length)];
       
        if (random() < slipChance(level)) return pickSloppy(list.map(m => { const n = play(s, m); let v = 0; if (n.winner === s.turn) v = 5; else if (n.held >= 0) { const first = moves(n)[0]; if (first && first.give === -1 && play(n, first).winner !== null && play(n, first).winner >= 0) v = -5; } return { move: m, value: v }; }), 0.7 * (11 - level), random);
        const r = alphaBeta(game, s, { time: thinkTime(level, 1800) });
        return r.move.give < 0 ? { to: r.move.to } : r.move;
    },
};
