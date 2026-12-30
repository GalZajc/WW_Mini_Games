/** Chinese checkers on the six-pointed star. Axial coordinates (q, r); arms hold triangles of `size` rows. */
import { pickSloppy, slipChance, thinkTime, alphaBeta } from '../core/search.js';

const NAMES = ['Red', 'Blue', 'Gold', 'Green', 'Violet', 'Orange'], DIRS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]], boards = new Map();
export function starBoard(size) {
    if (!boards.has(size)) {
        const n = size, cells = [], index = new Map(), inA = (q, r) => { const s = -q - r; return q >= -n && r >= -n && s >= -n, [q, r, s].filter(v => v > n).length === 0 || [q, r, s].filter(v => v < -n).length === 0; };
        for (let q = -2 * n; q <= 2 * n; q++) for (let r = -2 * n; r <= 2 * n; r++) { const s = -q - r; if (Math.abs(s) > 2 * n || !inA(q, r)) continue; index.set(`${q},${r}`, cells.length); cells.push({ q, r, s, x: q + r / 2, z: r * Math.sqrt(3) / 2 }); }
        // Arms counter-clockwise from the bottom: the coordinate beyond +-n decides.
        const arm = [c => c.r > n, c => c.q < -n, c => c.s > n, c => c.r < -n, c => c.q > n, c => c.s < -n].map(f => cells.flatMap((c, i) => f(c) ? [i] : []));
        const near = cells.map(c => DIRS.map(([a, b]) => index.get(`${c.q + a},${c.r + b}`) ?? -1)), tips = arm.map(a => a.reduce((best, i) => { const d = j => Math.hypot(cells[j].x, cells[j].z); return d(i) > d(best) ? i : best; }, a[0]));
        const dist = tips.map(t => cells.map(c => Math.max(Math.abs(c.q - cells[t].q), Math.abs(c.r - cells[t].r), Math.abs(c.s - cells[t].s))));
        const off = tips.map(t => cells.map(c => { const a = cells[t], l = Math.hypot(a.x, a.z); return Math.abs(c.x * a.z - c.z * a.x) / l; }));
        boards.set(size, { cells, near, arm, dist, off });
    }
    return boards.get(size);
}
const ARMS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };

function reach(B, b, from) { // chain of jumps by breadth-first search; path kept for the animation
    const out = new Map(), queue = [from]; const v = b[from]; b[from] = 0;
    while (queue.length) { const i = queue.shift(); for (let d = 0; d < 6; d++) { const m = B.near[i][d]; if (m < 0 || !b[m]) continue; const j = B.near[m][d]; if (j < 0 || b[j] || out.has(j) || j === from) continue; out.set(j, i); queue.push(j); } }
    b[from] = v; for (const m of B.near[from]) if (m >= 0 && !b[m] && !out.has(m)) out.set(m, from); return out;
}
function moves(s, seat = s.turn) {
    const B = starBoard(s.size), out = [], goal = (s.arms[seat] + 3) % 6, inGoal = s.goalSet?.[seat] ?? new Set(B.arm[goal]);
    s.board.forEach((v, from) => { if (v !== seat + 1) return; const inside = inGoal.has(from); for (const to of reach(B, s.board, from).keys()) if (!inside || inGoal.has(to)) out.push({ from, to }); });
    return out;
}
const done = (s, seat) => { const goal = starBoard(s.size).arm[(s.arms[seat] + 3) % 6]; return goal.every(i => s.board[i]) && goal.some(i => s.board[i] === seat + 1); };
/** Negative effort still needed by a seat. */
function effort(s, seat) {
    const B = starBoard(s.size), g = (s.arms[seat] + 3) % 6, d = B.dist[g], o = B.off[g]; let v = 0, worst = 0;
    s.board.forEach((x, i) => { if (x === seat + 1) { v -= d[i] * 10 + o[i] * 1.6; worst = Math.max(worst, d[i]); } }); return v - worst * 7;
}
const play = (s, m) => { const n = { ...s, board: s.board.slice() }; n.board[m.to] = n.board[m.from]; n.board[m.from] = 0; n.winner = done(n, s.turn) ? s.turn : null; n.turn = (s.turn + 1) % s.players; return n; };
const gainOf = (s, m) => { const B = starBoard(s.size), g = (s.arms[s.turn] + 3) % 6; return (B.dist[g][m.from] - B.dist[g][m.to]) * 10 + (B.off[g][m.from] - B.off[g][m.to]) * 1.6; };
const game = { play, value: s => effort(s, s.turn) - effort(s, 1 - s.turn), id: m => m.from * 512 + m.to, key: s => s.board.join('') + s.turn, moves(s) { const list = moves(s).map(m => [gainOf(s, m), m]).filter(x => x[0] > -8).sort((a, b) => b[0] - a[0]).slice(0, 16).map(x => x[1]); return list.length ? list : moves(s); } };

export default {
    id: 'halma', title: 'Chinese Checkers', group: 'Board', seats: s => s?.players ? Number(s.players) : 2, names: NAMES,
    description: 'Hop across the star in long chains of jumps. Two to six players.',
    settings: [
        { key: 'players', label: 'Players', type: 'number', domainMin: 2, domainMax: 6, default: 2 },
        { key: 'size', label: 'Rows of marbles', type: 'number', domainMin: 2, domainMax: 6, default: 4 },
    ],
    create(s) { const B = starBoard(s.size), arms = ARMS[s.players], board = Array(B.cells.length).fill(0); arms.forEach((a, seat) => B.arm[a].forEach(i => { board[i] = seat + 1; })); return { size: s.size, players: s.players, arms, board, turn: 0, winner: null, last: null, moves: 0, message: 'Red to move.' }; },
    legal: s => s.winner === null ? moves(s) : [],
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn || s.board[a.from] !== seat + 1 || !moves(s).some(m => m.from === a.from && m.to === a.to)) return false;
        const from = reach(starBoard(s.size), s.board, a.from), path = [a.to]; while (path[0] !== a.from) path.unshift(from.get(path[0]));
        s.board[a.to] = seat + 1; s.board[a.from] = 0; s.last = { ...a, path }; s.moves++;
        if (done(s, seat)) { s.winner = seat; s.message = `${NAMES[seat]} is home and wins.`; return true; }
        for (let k = 1; k <= s.players; k++) { s.turn = (seat + k) % s.players; if (moves(s).length) break; }
        s.message = `${NAMES[s.turn]} to move.`; if (s.moves > 400 * s.players) { s.winner = -1; s.message = 'Draw: nobody gets home.'; } return true;
    },
    think(s, { level, random }) {
        const list = moves(s); if (list.length === 1) return list[0];
        const quick = list.map(m => { const n = play(s, m); return { move: m, value: n.winner === s.turn ? 1e6 : effort(n, s.turn), n }; });
        const strip = m => ({ from: m.from, to: m.to });
        if (random() < slipChance(level)) return strip(pickSloppy(quick, 4 * (11 - level), random));
        if (s.players === 2) return strip(alphaBeta(game, s, { time: thinkTime(level, 1500), moves: game.moves(s) }).move);
        // With more players everybody minds their own way: look two own moves ahead.
        let beam = quick.filter(q => q.value < 1e5).map(q => ({ first: q.move, s: { ...q.n, turn: s.turn }, value: q.value })), best = quick.reduce((a, b) => b.value > a.value ? b : a);
        if (best.value > 1e5) return strip(best.move); best = null;
        for (let d = 0; d < 5 && beam.length; d++) {
            beam = beam.sort((a, b) => b.value - a.value).slice(0, 30); best = beam[0]; const next = new Map();
            for (const b of beam) for (const m of game.moves(b.s)) { const n = { ...play(b.s, m), turn: s.turn }, value = n.winner !== null ? 1e6 - d : effort(n, s.turn), key = n.board.join(''); if (!next.has(key)) next.set(key, { first: b.first, s: n, value }); }
            const won = [...next.values()].filter(x => x.value > 9e5); if (won.length) return strip(won[0].first); beam = [...next.values()];
        }
        return strip(best.first);
    },
};
