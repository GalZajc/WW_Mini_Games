/** Go with area scoring on rectangles and on the surface of a cuboid. */
import { GoBoard, areaScore, chooseGo, goGraph, ownership } from '../core/go-engine.js';

const NAMES = ['Black', 'White'];
const hash = cells => { let a = 5381, b = 52711; for (const v of cells) { a = Math.imul(a, 33) + v | 0; b = Math.imul(b, 31) ^ v + 7; } return `${a}:${b}`; };
const tryMove = (s, p, c) => { const b = new GoBoard(goGraph(s)).load(s.board, s.ko); if (!b.legal(p, c)) return null; const taken = b.place(p, c), cells = Array.from(b.c); return s.seen.includes(hash(cells)) ? null : { cells, taken, ko: b.ko }; };

export default {
    id: 'go', title: 'Go', group: 'Board', seats: () => 2, sides: true, names: NAMES,
    description: 'Surround territory on any rectangle, or wrap the game around a cuboid.',
    settings: [
        { key: 'shape', label: 'Board', type: 'select', options: [{ value: 'rectangle', label: 'Rectangle' }, { value: 'cuboid', label: 'Surface of a cuboid' }], default: 'rectangle' },
        { key: 'nx', label: 'Lines across', type: 'number', domainMin: 3, domainMax: 25, default: 9 },
        { key: 'ny', label: 'Lines down', type: 'number', domainMin: 3, domainMax: 25, default: 9 },
        { key: 'nz', label: 'Lines deep (cuboid)', type: 'number', domainMin: 3, domainMax: 13, default: 7 },
        { key: 'komi', label: 'Komi for White', type: 'number', real: true, default: 6.5 },
        { key: 'handicap', label: 'Handicap stones', type: 'number', domainMin: 0, domainMax: 9, default: 0 },
    ],
    validate(s) {
        if (s.shape === 'cuboid' && Math.max(s.nx, s.ny) > 13) throw new Error('A cuboid may have at most 13 lines per edge.');
        if (s.handicap && s.handicap > goGraph(s).stars.length) throw new Error('This board has too few star points for that handicap.');
    },
    create(s) {
        const g = goGraph(s), board = Array(g.n).fill(0); g.stars.slice(0, s.handicap).forEach(p => { board[p] = 1; });
        return { shape: s.shape, nx: s.nx, ny: s.ny, nz: s.nz, komi: s.komi, board, turn: s.handicap ? 1 : 0, ko: -1, seen: [], taken: [0, 0], passes: 0, winner: null, last: null, territory: null, area: null, message: `${s.handicap ? 'White' : 'Black'} to move.` };
    },
    legal: s => s.winner !== null ? [] : [...s.board.flatMap((v, to) => v || !tryMove(s, to, s.turn + 1) ? [] : [{ to }]), { pass: true }],
    canPlay: (s, p) => s.winner === null && !s.board[p] && Boolean(tryMove(s, p, s.turn + 1)),
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        if (a.pass) {
            s.last = null; s.ko = -1; s.turn = 1 - seat; if (++s.passes < 2) { s.message = `${NAMES[seat]} passes. ${NAMES[s.turn]} to move.`; return true; }
            const g = goGraph(s), own = ownership(g, s.board, 1, 160, 12345); s.dead = [];
            s.board = s.board.map((v, p) => { if ((v === 1 && own[p] < 0.25) || (v === 2 && own[p] > 0.75)) { s.dead.push(p); return 0; } return v; });
            const { area, territory } = areaScore(g, s.board); s.area = [area[0], area[1] + s.komi]; s.territory = Array.from(territory);
            s.winner = s.area[0] === s.area[1] ? -1 : s.area[0] > s.area[1] ? 0 : 1; s.message = `${s.winner < 0 ? 'Draw' : `${NAMES[s.winner]} wins`}, ${s.area[0]} : ${s.area[1]}${s.dead.length ? ` (${s.dead.length} dead stones removed)` : ''}.`; return true;
        }
        const r = !s.board[a.to] && tryMove(s, a.to, seat + 1); if (!r) return false;
        s.board = r.cells; s.ko = r.ko; s.taken[seat] += r.taken; s.seen.push(hash(r.cells)); s.last = a.to; s.passes = 0; s.turn = 1 - seat; s.message = `${NAMES[s.turn]} to move.`; return true;
    },
    scores: s => s.area ?? s.taken,
    think(s, { level, random }) {
        const g = goGraph(s), banned = new Set(); if (s.ko < 0 && s.taken[0] + s.taken[1] > 1) s.board.forEach((v, p) => { if (!v && g.near[p].some(q => s.board[q]) && !tryMove(s, p, s.turn + 1)) banned.add(p); });
        const p = chooseGo(g, s.board, s.ko, s.turn + 1, s.komi, s.last ?? -1, s.passes > 0, banned, level, random); return p < 0 ? { pass: true } : { to: p };
    },
};
