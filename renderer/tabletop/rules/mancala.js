/** Mancala (Kalah rules) with any number of houses and seeds. Pits: 0..n-1 seat 0, n store 0, n+1..2n seat 1, 2n+1 store 1. */
import { playAlphaBeta } from '../core/search.js';

const NAMES = ['South', 'North'];
export function sow(p, n, turn, i, capture) {
    const size = 2 * n + 2, skip = turn ? n : 2 * n + 1, store = turn ? 2 * n + 1 : n, path = []; let hand = p[i], at = i; p[i] = 0;
    while (hand--) { at = (at + 1) % size; if (at === skip) at = (at + 1) % size; p[at]++; path.push(at); }
    const mine = turn ? at > n && at <= 2 * n : at < n; let taken = null;
    if (capture && mine && p[at] === 1) { const other = 2 * n - at; if (p[other]) { taken = [at, other]; p[store] += p[other] + 1; p[at] = p[other] = 0; } }
    let a = 0, b = 0; for (let k = 0; k < n; k++) { a += p[k]; b += p[n + 1 + k]; }
    const over = !a || !b; let swept = null;
    if (over) { swept = p.slice(); for (let k = 0; k < n; k++) { p[n] += p[k]; p[2 * n + 1] += p[n + 1 + k]; p[k] = p[n + 1 + k] = 0; } }
    return { path, taken, swept, over, turn: at === store && !over ? turn : 1 - turn };
}
const moves = s => { const out = [], o = s.turn ? s.n + 1 : 0; for (let k = s.n - 1; k >= 0; k--) if (s.p[o + k]) out.push(o + k); return out; };
const game = {
    moves, key: s => String.fromCharCode(...s.p, s.turn + 1),
    play(s, i) { const p = s.p.slice(), r = sow(p, s.n, s.turn, i, s.capture), d = p[s.n] - p[2 * s.n + 1]; return { p, n: s.n, capture: s.capture, turn: r.turn, winner: r.over || Math.abs(d) > s.total - p[s.n] - p[2 * s.n + 1] ? (d ? (d > 0 ? 0 : 1) : -1) : null, total: s.total }; },
    value(s) { let side = 0; for (let k = 0; k < s.n; k++) side += s.p[k] - s.p[s.n + 1 + k]; const v = (s.p[s.n] - s.p[2 * s.n + 1]) * 10 + side * 2; return s.turn ? -v : v; },
};

export default {
    id: 'mancala', title: 'Mancala', group: 'Board', seats: () => 2, sides: true, names: NAMES,
    description: 'Sow the seeds around the carved board, earn extra turns and capture (Kalah rules).',
    settings: [
        { key: 'pits', label: 'Houses per player', type: 'number', domainMin: 2, domainMax: 12, default: 6 },
        { key: 'seeds', label: 'Seeds per house', type: 'number', domainMin: 1, domainMax: 12, default: 4 },
        { key: 'capture', label: 'Capture from an empty house', type: 'toggle', default: true },
    ],
    create(s) { const n = s.pits, pits = Array(2 * n + 2).fill(s.seeds); pits[n] = pits[2 * n + 1] = 0; return { pits, n, capture: s.capture, total: 2 * n * s.seeds, turn: 0, winner: null, trace: null, message: 'South to move.' }; },
    legal: s => s.winner === null ? moves({ p: s.pits, n: s.n, turn: s.turn }).map(to => ({ to })) : [],
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn || !this.legal(s).some(m => m.to === a.to)) return false;
        const before = s.pits.slice(), r = sow(s.pits, s.n, seat, a.to, s.capture); s.trace = { from: a.to, before, path: r.path, taken: r.taken, swept: r.swept }; s.turn = r.turn;
        const x = s.pits[s.n], y = s.pits[2 * s.n + 1];
        if (r.over) { s.winner = x === y ? -1 : x > y ? 0 : 1; s.message = x === y ? `Draw, ${x} : ${y}.` : `${NAMES[s.winner]} wins ${Math.max(x, y)} : ${Math.min(x, y)}.`; }
        else s.message = r.turn === seat ? `${NAMES[seat]} sows again.` : `${NAMES[s.turn]} to move.`;
        return true;
    },
    scores: s => [s.pits[s.n], s.pits[2 * s.n + 1]],
    think: (s, { level, random }) => ({ to: playAlphaBeta(game, { p: s.pits, n: s.n, capture: s.capture, turn: s.turn, winner: null, total: s.total }, level, random, { time: 1300, spread: 22 }) }),
};
