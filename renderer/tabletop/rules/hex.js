/** Hex: seat 0 joins top and bottom, seat 1 joins left and right. The opponent is a Monte Carlo tree search with RAVE. */
import { pickSloppy, slipChance, thinkTime } from '../core/search.js';

const NAMES = ['Red', 'Blue'], STEP = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, -1], [-1, 1]], tables = new Map();
function table(n) {
    if (!tables.has(n)) {
        const near = [], bridges = [];
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) near.push(STEP.map(([a, b]) => [r + a, c + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n).map(([a, b]) => a * n + b));
        // For every cell: pairs of bridge carriers — if one is taken the other must answer.
        for (let i = 0; i < n * n; i++) { const list = []; for (const a of near[i]) for (const b of near[i]) if (a !== b && !near[a].includes(b)) { const mid = near[a].filter(x => near[b].includes(x) && x !== i); for (const m of mid) list.push([a, b, m]); } bridges.push(list); }
        tables.set(n, { near, bridges });
    }
    return tables.get(n);
}
export function hexPath(b, n, p) {
    const { near } = table(n), from = new Int32Array(n * n).fill(-2), queue = [];
    for (let i = 0; i < n; i++) { const s = p === 1 ? i : i * n; if (b[s] === p) { from[s] = -1; queue.push(s); } }
    for (let h = 0; h < queue.length; h++) { const i = queue[h]; if (p === 1 ? i >= n * (n - 1) : i % n === n - 1) { const path = []; for (let x = i; x >= 0; x = from[x]) path.push(x); return path; } for (const j of near[i]) if (b[j] === p && from[j] === -2) { from[j] = i; queue.push(j); } }
    return null;
}
/** Shortest connection distance through empty cells (0-1 BFS). */
function distance(b, n, p) {
    const { near } = table(n), d = new Int16Array(n * n).fill(999); let layer = []; let k = 0;
    const flood = (i, out) => { const stack = [i]; while (stack.length) { const x = stack.pop(); for (const j of near[x]) if (b[j] === p && d[j] > k) { d[j] = k; stack.push(j); out.push(j); } } };
    for (let i = 0; i < n; i++) { const s = p === 1 ? i : i * n; if (b[s] === p && d[s]) { d[s] = 0; layer.push(s); flood(s, layer); } }
    let next = []; for (let i = 0; i < n; i++) { const s = p === 1 ? i : i * n; if (!b[s]) { d[s] = 1; next.push(s); } }
    for (const i of layer) for (const j of near[i]) if (!b[j] && d[j] > 1) { d[j] = 1; next.push(j); }
    for (k = 1; next.length; k++) { layer = [...next]; for (const i of next) flood(i, layer); next = []; for (const i of layer) for (const j of near[i]) if (!b[j] && d[j] > k + 1) { d[j] = k + 1; next.push(j); } }
    let best = 999; for (let i = 0; i < n; i++) best = Math.min(best, d[p === 1 ? n * (n - 1) + i : i * n + n - 1]); return best;
}

function mcts(b0, n, turn, time, random) {
    const size = n * n, { near, bridges } = table(n), end = performance.now() + time;
    const node = () => ({ n: 0, kids: null, w: null, v: null, rw: null, rv: null, moves: null });
    const root = node(), b = new Uint8Array(size), fill = new Uint8Array(size), stack = new Int32Array(size), seen = new Uint8Array(size);
    const expand = (nd, p) => {
        const moves = []; for (let i = 0; i < size; i++) if (!b[i]) moves.push(i);
        nd.moves = moves; const m = moves.length; nd.kids = Array(m); nd.v = new Float64Array(m); nd.w = new Float64Array(m); nd.rv = new Float64Array(m); nd.rw = new Float64Array(m);
        moves.forEach((i, k) => { // prior knowledge: bridges, blocks and the centre
            const r = Math.floor(i / n), c = i % n; let good = 6 + 3 * (1 - (Math.abs(r - (n - 1) / 2) + Math.abs(c - (n - 1) / 2)) / n), own = 0, foe = 0;
            for (const j of near[i]) { if (b[j] === p) own++; else if (b[j]) foe++; }
            for (const [a, q, mid] of bridges[i]) { if (b[a] && b[a] === b[q] && !b[mid]) good += 0; if (b[a] && b[a] !== p && b[a] === b[q] && b[mid] === p) good += 3; if (b[a] === p && b[q] === p && b[mid] === 3 - p) good += 6; }
            good += own && foe ? 2 : own > 2 ? -3 : 0; nd.rv[k] = 14; nd.rw[k] = Math.max(1, Math.min(13, good));
        });
    };
    let rounds = 0;
    while ((rounds++ & 31) || performance.now() < end) {
        b.set(b0); let p = turn + 1, nd = root; const path = [];
        for (;;) {
            if (!nd.moves) { expand(nd, p); break; }
            if (!nd.moves.length) break;
            let best = -1, top = -1;
            for (let k = 0; k < nd.moves.length; k++) { const v = nd.v[k], rv = nd.rv[k], beta = rv / (rv + v + rv * v * 0.0025 + 1e-9), q = v ? nd.w[k] / v : 0.5, u = (1 - beta) * q + beta * nd.rw[k] / rv; if (u > top) { top = u; best = k; } }
            path.push([nd, best, p]); b[nd.moves[best]] = p; p = 3 - p; const kid = nd.kids[best] ||= node(); nd = kid; if (!nd.n++) { expand(nd, p); break; }
        }
        // Playout: random filling that answers bridge intrusions.
        const free = []; for (let i = 0; i < size; i++) if (!b[i]) free.push(i);
        for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)), t = free[i]; free[i] = free[j]; free[j] = t; }
        let reply = -1;
        for (let k = 0; k < free.length;) {
            let i = reply; reply = -1; if (i < 0 || b[i]) { i = free[k++]; if (b[i]) continue; }
            b[i] = p; const foe = 3 - p;
            for (const [x, y, m] of bridges[i]) if (b[x] === foe && b[y] === foe && !b[m]) { reply = m; break; }
            p = foe;
        }
        seen.fill(0); let top = 0, win = 2; for (let i = 0; i < n; i++) if (b[i] === 1) { seen[i] = 1; stack[top++] = i; }
        while (top) { const i = stack[--top]; if (i >= size - n) { win = 1; break; } for (const j of near[i]) if (b[j] === 1 && !seen[j]) { seen[j] = 1; stack[top++] = j; } }
        for (const [q, k, who] of path) { const r = who === win ? 1 : 0; q.v[k]++; q.w[k] += r; for (let m = 0; m < q.moves.length; m++) if (b[q.moves[m]] === who) { q.rv[m]++; q.rw[m] += r; } }
        const last = path.length ? null : root; if (last) for (let m = 0; m < last.moves.length; m++) if (b[last.moves[m]] === turn + 1) { last.rv[m]++; last.rw[m] += win === turn + 1 ? 1 : 0; }
        if (rounds > 400000) break;
    }
    return root.moves.map((move, k) => ({ move, value: root.v[k] })).sort((a, c) => c.value - a.value);
}

export default {
    id: 'hex', title: 'Hex', group: 'Board', seats: () => 2, sides: true, names: NAMES,
    description: 'Join your two sides of the rhombus. No draws, endlessly deep.',
    settings: [
        { key: 'size', label: 'Board size', type: 'number', domainMin: 3, domainMax: 19, default: 11 },
        { key: 'swap', label: 'Second player may swap', type: 'toggle', default: true },
    ],
    create: s => ({ n: s.size, swap: s.swap, board: Array(s.size * s.size).fill(0), turn: 0, moves: 0, winner: null, path: null, last: null, message: 'Red joins top and bottom.' }),
    legal: s => s.winner !== null ? [] : [...s.board.flatMap((v, to) => v ? [] : [{ to }]), ...(s.swap && s.moves === 1 ? [{ swap: true }] : [])],
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        if (a.swap) { if (!s.swap || s.moves !== 1) return false; const i = s.board.indexOf(1), r = Math.floor(i / s.n), c = i % s.n; s.board[i] = 0; s.board[c * s.n + r] = 2; s.last = c * s.n + r; }
        else { if (s.board[a.to] !== 0) return false; s.board[a.to] = seat + 1; s.last = a.to; }
        s.moves++; s.path = hexPath(s.board, s.n, seat + 1);
        if (s.path) { s.winner = seat; s.message = `${NAMES[seat]} is connected and wins.`; } else { s.turn = 1 - seat; s.message = a.swap ? 'Blue took over the first move. Red to move.' : `${NAMES[s.turn]} to move.`; }
        return true;
    },
    think(s, { level, random }) {
        const { n } = s, r = i => Math.floor(i / n), edge = i => Math.min(r(i), n - 1 - r(i)) + Math.min(i % n, n - 1 - i % n);
        if (s.moves === 0) return { to: s.swap ? (n > 3 ? n + 1 + Math.floor(random() * 2) : 0) : (n * n - 1) >> 1 };
        if (s.swap && s.moves === 1) { const i = s.board.indexOf(1); if (Math.min(r(i), n - 1 - r(i)) >= 1 && edge(i) >= Math.max(2, n * 0.3)) return { swap: true }; }
        const free = s.board.flatMap((v, i) => v ? [] : [i]), me = s.turn + 1, near = table(n).near;
        if (random() < slipChance(level)) {
            const b = s.board.slice(), scored = free.map(i => { b[i] = me; const v = distance(b, n, 3 - me) - 1.1 * distance(b, n, me) + near[i].filter(j => b[j]).length * 0.05; b[i] = 0; return { move: i, value: v }; });
            return { to: pickSloppy(scored, 0.12 * (11 - level), random) };
        }
        for (const p of [me, 3 - me]) { const b = s.board.slice(); for (const i of free) { b[i] = p; if (hexPath(b, n, p)) return { to: i }; b[i] = 0; } }
        return { to: mcts(Uint8Array.from(s.board), n, s.turn, thinkTime(level, 2600), random)[0].move };
    },
};
