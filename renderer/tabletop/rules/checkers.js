/** Checkers / draughts on any board: 1 man, 2 king; positive pieces belong to seat 0 and move up. */
import { playAlphaBeta } from '../core/search.js';

const NAMES = ['White', 'Black'];
const own = (p, seat) => seat ? p < 0 : p > 0;

/** opts: { n, fly, back, force } */
export function checkersMoves(b, turn, forced, o) {
    const { n } = o, captures = [], quiet = [], up = turn ? 1 : -1;
    const scan = i => {
        const p = b[i]; if (!own(p, turn)) return;
        const king = p === 2 || p === -2, r = Math.floor(i / n), c = i % n;
        for (const dr of [-1, 1]) for (const dc of [-1, 1]) {
            const forward = king || dr === up, long = king && o.fly;
            let rr = r + dr, cc = c + dc, reach = 1;
            while (long && rr >= 0 && rr < n && cc >= 0 && cc < n && !b[rr * n + cc]) { if (forced < 0) quiet.push({ from: i, to: rr * n + cc }); rr += dr; cc += dc; reach++; }
            if (rr < 0 || rr >= n || cc < 0 || cc >= n) continue;
            const mid = rr * n + cc;
            if (!b[mid]) { if (forward && forced < 0) quiet.push({ from: i, to: mid }); continue; }
            if (own(b[mid], turn) || !(forward || o.back)) continue;
            rr += dr; cc += dc;
            while (rr >= 0 && rr < n && cc >= 0 && cc < n && !b[rr * n + cc]) { captures.push({ from: i, to: rr * n + cc, capture: mid }); if (!long) break; rr += dr; cc += dc; }
        }
    };
    if (forced >= 0) scan(forced); else for (let i = 0; i < b.length; i++) if (b[i]) scan(i);
    if (forced >= 0) return captures;
    return o.force ? (captures.length ? captures : quiet) : [...captures, ...quiet];
}

function play(s, m) {
    const b = s.b.slice(), { n } = s.o, p = b[m.from], row = Math.floor(m.to / n);
    b[m.from] = 0; b[m.to] = p; if (m.capture !== undefined) b[m.capture] = 0;
    const crowned = Math.abs(p) === 1 && row === (s.turn ? n - 1 : 0); if (crowned) b[m.to] = p * 2;
    const again = m.capture !== undefined && !crowned && checkersMoves(b, s.turn, m.to, s.o).length > 0;
    const quiet = m.capture !== undefined || Math.abs(p) === 1 ? 0 : s.quiet + 1;
    return { b, o: s.o, quiet, turn: again ? s.turn : 1 - s.turn, forced: again ? m.to : -1, winner: quiet >= 80 ? -1 : null };
}

const game = {
    emptyLoses: true,
    moves: s => checkersMoves(s.b, s.turn, s.forced, s.o),
    play,
    noisy: s => checkersMoves(s.b, s.turn, s.forced, s.o).filter(m => m.capture !== undefined),
    hint: (s, m) => m.capture !== undefined ? 5 : 0,
    id: m => m.from * 512 + m.to,
    key: s => String.fromCharCode(...s.b.map(p => p + 3), s.turn + 1, s.forced + 2),
    value(s) {
        const { n, fly } = s.o; let v = 0, men = 0, lead = 0;
        for (let i = 0; i < s.b.length; i++) {
            const p = s.b[i]; if (!p) continue;
            const sign = p > 0 ? 1 : -1, r = Math.floor(i / n), c = i % n, centre = 4 - Math.min(4, Math.abs(c - (n - 1) / 2));
            men++;
            if (p === 1 || p === -1) { const adv = p > 0 ? n - 1 - r : r; v += sign * (100 + adv * 3 + centre + (adv === 0 ? 9 : 0)); lead += sign; }
            else { v += sign * ((fly ? 260 : 150) + centre * 3 - (r === 0 || r === n - 1 ? 4 : 0)); lead += sign * 2; }
        }
        v += lead * 160 / Math.max(4, men); // trade down when ahead
        return s.turn ? -v : v;
    },
};
const pack = (state, settings) => ({ b: state.board, turn: state.turn, forced: state.forced, winner: state.winner, quiet: state.quiet, o: state.o ?? settings });

export default {
    id: 'checkers', title: 'Checkers', group: 'Board', seats: () => 2, sides: true, names: NAMES,
    description: 'Draughts on any board size, with optional flying kings and backward captures.',
    settings: [
        { key: 'size', label: 'Board size', type: 'number', domainMin: 4, domainMax: 20, default: 8 },
        { key: 'rows', label: 'Starting rows', type: 'number', domainMin: 1, domainMax: 9, default: 3 },
        { key: 'fly', label: 'Flying kings', type: 'toggle', default: false },
        { key: 'back', label: 'Men capture backwards', type: 'toggle', default: false },
        { key: 'force', label: 'Captures are compulsory', type: 'toggle', default: true },
    ],
    validate(s) { if (s.rows * 2 >= s.size) throw new Error('Leave at least one empty row between the two sides.'); },
    create(s) {
        const n = s.size, board = Array(n * n).fill(0);
        for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if ((r + c) % 2) { if (r < s.rows) board[r * n + c] = -1; else if (r >= n - s.rows) board[r * n + c] = 1; }
        return { board, o: { n, fly: s.fly, back: s.back, force: s.force }, turn: 0, forced: -1, quiet: 0, winner: null, last: null, taken: [0, 0], message: 'White to move.' };
    },
    legal: state => state.winner === null ? checkersMoves(state.board, state.turn, state.forced, state.o) : [],
    apply(state, action, seat) {
        if (state.winner !== null || seat !== state.turn) return false;
        const m = this.legal(state).find(x => x.from === action.from && x.to === action.to); if (!m) return false;
        const next = play(pack(state), m), crowned = next.b[m.to] !== state.board[m.from];
        state.board = next.b; state.quiet = next.quiet; state.forced = next.forced; state.turn = next.turn; state.last = m;
        if (m.capture !== undefined) state.taken[seat]++;
        if (next.winner === -1) { state.winner = -1; state.message = 'Draw: forty quiet moves each.'; }
        else if (!this.legal(state).length) { state.winner = 1 - state.turn; state.message = `${NAMES[state.winner]} wins.`; }
        else state.message = next.forced >= 0 ? `${NAMES[seat]} must jump again.` : `${crowned ? 'Crowned! ' : ''}${NAMES[state.turn]} to move.`;
        return true;
    },
    think: (state, { level, random }) => playAlphaBeta(game, pack(state), level, random, { time: 1600, spread: 45 }),
};
