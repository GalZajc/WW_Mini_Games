/** Reversi / Othello on any even board. Seat 0 is black and moves first. */
import { playAlphaBeta } from '../core/search.js';

const NAMES = ['Black', 'White'];
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

/** Per-size tables: rays from every cell and positional weights. */
const tables = new Map();
function table(n) {
    if (!tables.has(n)) {
        const rays = Array.from({ length: n * n }, (_, i) => DIRS.map(([dr, dc]) => { const out = []; let r = Math.floor(i / n) + dr, c = i % n + dc; while (r >= 0 && r < n && c >= 0 && c < n) { out.push(r * n + c); r += dr; c += dc; } return out; }).filter(x => x.length > 1));
        const e = n - 1, weight = Array.from({ length: n * n }, (_, i) => {
            const r = Math.floor(i / n), c = i % n, a = Math.min(r, e - r), b = Math.min(c, e - c), lo = Math.min(a, b), hi = Math.max(a, b);
            if (hi === 0) return 100; if (lo === 1 && hi === 1) return -45; if (lo === 0 && hi === 1) return -22; if (lo === 0) return hi === 2 ? 11 : 6; if (lo === 1) return -3; return hi === 2 && lo === 2 ? 2 : 0;
        });
        tables.set(n, { rays, weight, corners: [0, e, n * e, n * n - 1] });
    }
    return tables.get(n);
}

export function reversiFlips(b, n, i, me) {
    if (b[i]) return [];
    const out = [];
    for (const ray of table(n).rays[i]) {
        let k = 0; while (k < ray.length && b[ray[k]] === 3 - me) k++;
        if (k && k < ray.length && b[ray[k]] === me) for (let j = 0; j < k; j++) out.push(ray[j]);
    }
    return out;
}
const can = (b, n, i, me) => {
    if (b[i]) return false;
    for (const ray of table(n).rays[i]) { let k = 0; while (k < ray.length && b[ray[k]] === 3 - me) k++; if (k && k < ray.length && b[ray[k]] === me) return true; }
    return false;
};
const list = (b, n, me) => { const out = []; for (let i = 0; i < b.length; i++) if (!b[i] && can(b, n, i, me)) out.push(i); return out; };
const any = (b, n, me) => { for (let i = 0; i < b.length; i++) if (!b[i] && can(b, n, i, me)) return true; return false; };
const count = b => { let x = 0, y = 0; for (const v of b) { if (v === 1) x++; else if (v === 2) y++; } return [x, y]; };

function play(s, i) {
    const b = s.b.slice(), me = s.turn + 1; for (const j of reversiFlips(b, s.n, i, me)) b[j] = me; b[i] = me;
    let turn = 1 - s.turn, winner = null, passed = false;
    if (!any(b, s.n, turn + 1)) { if (any(b, s.n, s.turn + 1)) { turn = s.turn; passed = true; } else { const [x, y] = count(b); winner = x === y ? -1 : ((x > y) !== s.anti ? 0 : 1); } }
    return { b, n: s.n, anti: s.anti, turn, winner, passed };
}
const game = {
    moves: s => list(s.b, s.n, s.turn + 1), play,
    hint: (s, i) => table(s.n).weight[i] * (s.anti ? -1 : 1) / 10,
    key: s => String.fromCharCode(...s.b, s.turn + 5),
    value(s) {
        const me = s.turn + 1, op = 3 - me, { weight, corners } = table(s.n); let v = 0, a = 0, d = 0, empty = 0, frontier = 0;
        for (let i = 0; i < s.b.length; i++) {
            const x = s.b[i];
            if (!x) { empty++; if (can(s.b, s.n, i, me)) a++; if (can(s.b, s.n, i, op)) d++; continue; }
            let w = weight[i];
            if (w < 0) { // squares next to a corner are harmless once the corner is taken
                const n = s.n, near = corners[(Math.floor(i / n) * 2 >= n ? 2 : 0) + (i % n * 2 >= n ? 1 : 0)]; if (s.b[near]) w = s.b[near] === x ? 8 : 0;
            }
            v += x === me ? w : -w; frontier += x === me ? 1 : -1;
        }
        const late = 1 - Math.min(1, empty / (s.n * s.n * 0.75));
        const total = v * 1.1 + 78 * (a - d) / (a + d + 2) + frontier * (late > 0.8 ? 1.5 : -0.7);
        return s.anti ? -total : total;
    },
};

export default {
    id: 'reversi', title: 'Reversi', group: 'Board', seats: () => 2, sides: true, names: NAMES,
    description: 'Outflank and turn the opposing discs; corners are gold.',
    settings: [
        { key: 'size', label: 'Board size (even)', type: 'number', domainMin: 4, domainMax: 20, domainStep: 2, default: 8 },
        { key: 'anti', label: 'Fewest discs win', type: 'toggle', default: false },
    ],
    validate(s) { if (s.size % 2) throw new Error('The board size must be even.'); },
    create(s) {
        const n = s.size, board = Array(n * n).fill(0), m = n / 2;
        board[(m - 1) * n + m - 1] = board[m * n + m] = 2; board[(m - 1) * n + m] = board[m * n + m - 1] = 1;
        return { board, n, anti: s.anti, turn: 0, winner: null, last: null, message: 'Black to move.' };
    },
    legal: s => s.winner === null ? list(s.board, s.n, s.turn + 1).map(to => ({ to })) : [],
    apply(s, action, seat) {
        if (s.winner !== null || seat !== s.turn || !can(s.board, s.n, action.to, seat + 1)) return false;
        const next = play({ b: s.board, n: s.n, anti: s.anti, turn: s.turn }, action.to);
        s.flipped = reversiFlips(s.board, s.n, action.to, seat + 1); s.board = next.b; s.turn = next.turn; s.winner = next.winner; s.last = action.to;
        const [x, y] = count(s.board);
        s.message = s.winner === null ? (next.passed ? `${NAMES[1 - seat]} has no move, ${NAMES[seat]} plays again.` : `${NAMES[s.turn]} to move.`) : s.winner < 0 ? `Draw, ${x} : ${y}.` : `${NAMES[s.winner]} wins ${Math.max(x, y)} : ${Math.min(x, y)}.`;
        return true;
    },
    scores: s => count(s.board),
    think(s, { level, random }) { return { to: playAlphaBeta(game, { b: s.board, n: s.n, anti: s.anti, turn: s.turn, winner: s.winner }, level, random, { time: 1600, spread: 25 }) }; },
};
