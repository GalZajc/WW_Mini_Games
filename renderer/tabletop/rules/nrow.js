/** N in a row in an upright rack: classic gravity, turning racks and edge shots. */
import { LineEngine, cachedLines, findLine } from '../core/lines.js';
import { draw } from '../core/rng.js';
import { alphaBeta, shallowScores, pickSloppy, slipChance, thinkTime, WIN_VALUE } from '../core/search.js';

const NAMES = ['Red', 'Yellow'];
export const VARIANTS = [
    { value: 'classic', label: 'Classic: pieces fall' }, { value: 'rotate', label: 'Rack turns after every move' }, { value: 'random', label: 'Rack turns at random' },
    { value: 'shoot', label: 'Shoot in from any edge' }, { value: 'push', label: 'Push in from any edge' },
];

/** Cells from an entry edge inwards. Sides: 0 top, 1 right, 2 bottom, 3 left. */
export function entryLine(s, side, index) {
    const out = [], { columns: C, rows: R } = s;
    if (side % 2 === 0) for (let i = 0; i < R; i++) out.push((side === 0 ? i : R - 1 - i) * C + index);
    else for (let i = 0; i < C; i++) out.push(index * C + (side === 3 ? i : C - 1 - i));
    return out;
}
function turnRack(s, dir) {
    if (!dir) return;
    const { columns: C, rows: R, board: b } = s, next = Array(C * R);
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) next[dir > 0 ? c * R + (R - 1 - r) : (C - 1 - c) * R + r] = b[r * C + c];
    s.board = next; s.columns = R; s.rows = C;
}
function settle(s) {
    const { columns: C, rows: R, board: b } = s;
    for (let c = 0; c < C; c++) { let w = R - 1; for (let r = R - 1; r >= 0; r--) { const v = b[r * C + c]; if (v) { b[r * C + c] = 0; b[w * C + c] = v; w--; } } }
}
/** Pieces are numbered so the display can follow them: value = id * 2 + seat + 1. */
const owner = v => v ? (v - 1) % 2 + 1 : 0;

function moves(s) {
    const out = [], sides = s.variant === 'shoot' || s.variant === 'push' ? [0, 1, 2, 3] : [0];
    for (const side of sides) for (let i = 0; i < (side % 2 ? s.rows : s.columns); i++) {
        const line = entryLine(s, side, i);
        if (s.variant === 'push' ? line.some(c => !s.board[c]) : !s.board[line[0]]) out.push({ side, index: i });
    }
    return out;
}
function place(s, m) {
    const line = entryLine(s, m.side, m.index), value = s.count * 2 + s.turn + 1; s.count++;
    if (s.variant === 'push') { // the new piece packs everything ahead of it against the far wall
        const packed = [value, ...line.map(c => s.board[c]).filter(Boolean)], start = line.length - packed.length;
        line.forEach((c, i) => { s.board[c] = i < start ? 0 : packed[i - start]; }); return line[start];
    }
    let k = 0; while (k + 1 < line.length && !s.board[line[k + 1]]) k++;
    s.board[line[k]] = value; return line[k];
}
function judge(s) {
    const flat = s.board.map(owner), lines = cachedLines(s.columns, s.rows, 1, s.k), a = findLine(flat, lines, 1), b = findLine(flat, lines, 2);
    s.lines = [a, b].filter(Boolean);
    if (a && b) s.winner = -1; else if (a || b) s.winner = a ? 0 : 1; else if (!s.board.includes(0)) s.winner = -1; else s.turn = 1 - s.turn;
}
const copy = s => ({ ...s, board: s.board.slice() });
function advance(s, m, dir) { const n = copy(s); place(n, m); if (n.variant === 'rotate' || n.variant === 'random') { turnRack(n, dir); if (dir) settle(n); } judge(n); return n; }

function value(s) {
    const lines = cachedLines(s.columns, s.rows, 1, s.k), me = s.turn + 1; let v = 0;
    for (const l of lines) { let a = 0, b = 0; for (const c of l) { const o = owner(s.board[c]); if (o === me) a++; else if (o) b++; if (a && b) break; } if (a && !b) v += 7 ** Math.max(0, a - s.k + 4); else if (b && !a) v -= 7 ** Math.max(0, b - s.k + 4); }
    return v;
}
const game = { moves, play: (s, m) => advance(s, m, 1), value, id: m => m.side * 64 + m.index, key: s => `${s.turn}${s.columns}:${String.fromCharCode(...s.board.map(v => owner(v) + 1))}`, hint: (s, m) => -Math.abs(m.index - ((m.side % 2 ? s.rows : s.columns) - 1) / 2) };

/** Random turns: expected value over the three equally likely outcomes. */
function expect(s, time) {
    const end = performance.now() + time, T = {}; let best = moves(s).map(move => ({ move, value: 0 }));
    const look = (n, d) => {
        if (performance.now() > end) throw T;
        if (n.winner !== null) return n.winner < 0 ? 0 : n.winner === n.turn ? 1e4 : -1e4;
        if (!d) return Math.max(-5e3, Math.min(5e3, value(n)));
        let top = -Infinity; for (const m of moves(n)) top = Math.max(top, chance(n, m, d - 1)); return top;
    };
    const chance = (n, m, d) => { let sum = 0; for (const dir of [-1, 0, 1]) { const c = advance(n, m, dir); sum += c.winner !== null ? (c.winner < 0 ? 0 : c.winner === n.turn ? 1e4 : -1e4) : -look(c, d); } return sum / 3; };
    try { for (let d = 0; d < 6; d++) best = moves(s).map(move => ({ move, value: chance(s, move, d) })); } catch (e) { if (e !== T) throw e; }
    return best;
}

export default {
    id: 'nrow', title: 'N in a Row', group: 'Board', seats: () => 2, sides: true, names: NAMES,
    description: 'Four in a row and its wilder relatives: turning racks and shots from every edge.',
    settings: [
        { key: 'variant', label: 'Movement', type: 'select', options: VARIANTS, default: 'classic' },
        { key: 'columns', label: 'Columns', type: 'number', domainMin: 3, domainMax: 20, default: 7 },
        { key: 'rows', label: 'Rows', type: 'number', domainMin: 3, domainMax: 20, default: 6 },
        { key: 'length', label: 'In a row to win', type: 'number', domainMin: 3, domainMax: 20, default: 4 },
    ],
    validate(s) { if (s.length > Math.max(s.columns, s.rows)) throw new Error('The winning row does not fit in the rack.'); },
    create: (s, seed) => ({ variant: s.variant, columns: s.columns, rows: s.rows, k: s.length, board: Array(s.columns * s.rows).fill(0), count: 0, rng: seed, turn: 0, winner: null, lines: [], trace: null, message: 'Red to move.' }),
    legal: s => s.winner === null ? moves(s) : [],
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        const m = moves(s).find(x => x.side === a.side && x.index === a.index); if (!m) return false;
        const cell = place(s, m); s.trace = { ...m, cell, placed: s.board.slice(), columns: s.columns, rows: s.rows, dir: 0 };
        if (s.variant === 'rotate' || s.variant === 'random') { const dir = s.variant === 'rotate' ? 1 : Math.floor(draw(s) * 3) - 1; turnRack(s, dir); s.trace.dir = dir; s.trace.turned = s.board.slice(); if (dir) settle(s); }
        judge(s);
        s.message = s.winner === null ? `${NAMES[s.turn]} to move.` : s.winner < 0 ? (s.lines.length ? 'Both sides have a line. Draw.' : 'The rack is full. Draw.') : `${NAMES[s.winner]} wins.`;
        return true;
    },
    think(s, { level, random }) {
        if (s.variant === 'random') { if (random() < slipChance(level)) return pickSloppy(expect(s, 40), 30 * (11 - level), random); const e = expect(s, thinkTime(level, 1200)); return e.reduce((a, b) => b.value > a.value ? b : a).move; }
        if (s.variant === 'classic' || s.variant === 'shoot') {
            const { columns: C } = s, flat = s.board.map(owner), entries = new Map();
            const playable = e => {
                const out = new Set(); entries.clear();
                for (const side of s.variant === 'classic' ? [0] : [0, 1, 2, 3]) for (let i = 0; i < (side % 2 ? s.rows : C); i++) {
                    const line = entryLine(s, side, i); if (e.b[line[0]]) continue;
                    let k = 0; while (k + 1 < line.length && !e.b[line[k + 1]]) k++; if (!out.has(line[k])) { out.add(line[k]); entries.set(line[k], { side, index: i }); }
                }
                return [...out];
            };
            const engine = new LineEngine(flat.length, cachedLines(C, s.rows, 1, s.k), s.k, flat, { playable }), cell = engine.choose(s.turn, level, random, 1800);
            playable(engine); return entries.get(cell);
        }
        const list = moves(s);
        if (random() < slipChance(level)) return pickSloppy(shallowScores(game, s, 1), 12 * (11 - level), random);
        const r = alphaBeta(game, s, { time: thinkTime(level, 1500) }); return r.value < WIN_VALUE - 1000 || r.move ? r.move : list[0];
    },
};
