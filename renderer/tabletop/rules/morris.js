/** Nine (six, twelve) men's morris. */
import { playAlphaBeta } from '../core/search.js';

const NAMES = ['White', 'Black'];
/** Points as [x, z] on a 7 x 7 lattice centred at 0, neighbour pairs and mills. */
function makeBoard(rings, diagonals) {
    const points = [], links = [], mills = [], at = (r, i) => r * 8 + (i + 8) % 8, DIR = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]];
    for (let r = 0; r < rings; r++) for (let i = 0; i < 8; i++) { points.push([DIR[i][0] * (rings - r), DIR[i][1] * (rings - r)]); links.push([at(r, i), at(r, i + 1)]); if (r && (i % 2 || diagonals)) links.push([at(r - 1, i), at(r, i)]); }
    for (let r = 0; r < rings; r++) for (let i = 0; i < 8; i += 2) mills.push([at(r, i), at(r, i + 1), at(r, i + 2)]);
    if (rings === 3) for (let i = 0; i < 8; i++) if (i % 2 || diagonals) mills.push([at(0, i), at(1, i), at(2, i)]);
    const near = points.map((_, p) => links.filter(l => l.includes(p)).map(l => l[0] === p ? l[1] : l[0]));
    return { points, links, mills, near, through: points.map((_, p) => mills.filter(m => m.includes(p))) };
}
export const BOARDS = { 6: makeBoard(2, false), 9: makeBoard(3, false), 12: makeBoard(3, true) };

const inMill = (B, b, p) => { for (const m of B.through[p]) if (b[m[0]] === b[p] && b[m[1]] === b[p] && b[m[2]] === b[p]) return true; return false; };
function moves(s) {
    const B = BOARDS[s.men], me = s.turn + 1, out = [];
    if (s.remove) { const foes = []; s.b.forEach((v, i) => { if (v === 3 - me) foes.push(i); }); const loose = foes.filter(i => !inMill(B, s.b, i)); return (loose.length ? loose : foes).map(to => ({ to, take: true })); }
    if (s.hand[s.turn]) { s.b.forEach((v, to) => { if (!v) out.push({ to }); }); return out; }
    const fly = s.fly && s.left[s.turn] === 3;
    s.b.forEach((v, from) => { if (v === me) { if (fly) s.b.forEach((w, to) => { if (!w) out.push({ from, to }); }); else for (const to of B.near[from]) if (!s.b[to]) out.push({ from, to }); } });
    return out;
}
function play(s, m) {
    const n = { ...s, b: s.b.slice(), hand: s.hand.slice(), left: s.left.slice(), remove: false, winner: null }, me = s.turn + 1;
    if (m.take) { n.b[m.to] = 0; n.left[1 - s.turn]--; n.quiet = 0; n.turn = 1 - s.turn; if (n.left[n.turn] < 3) n.winner = s.turn; }
    else {
        if (m.from === undefined) { n.hand[s.turn]--; n.quiet = 0; } else { n.b[m.from] = 0; n.quiet = s.quiet + 1; }
        n.b[m.to] = me;
        if (inMill(BOARDS[s.men], n.b, m.to)) n.remove = true; else n.turn = 1 - s.turn;
    }
    if (n.winner === null && !n.remove && n.quiet >= 100) n.winner = -1;
    return n;
}
const game = {
    emptyLoses: true, moves, play, hint: (s, m) => m.take ? 3 : 0, id: m => (m.from ?? 30) * 64 + m.to + (m.take ? 4096 : 0),
    key: s => `${s.b.join('')}${s.turn}${s.remove ? 'r' : ''}${s.hand[0]}${s.hand[1]}`,
    noisy: s => s.remove ? moves(s) : [],
    value(s) {
        const B = BOARDS[s.men], v = [0, 0];
        for (const m of B.mills) { let a = 0, b = 0; for (const p of m) { if (s.b[p] === 1) a++; else if (s.b[p] === 2) b++; } if (a === 3) v[0] += 22; else if (b === 3) v[1] += 22; else if (a === 2 && !b) v[0] += 14; else if (b === 2 && !a) v[1] += 14; }
        s.b.forEach((o, p) => { if (o) { let free = 0; for (const q of B.near[p]) if (!s.b[q]) free++; v[o - 1] += free * 5 + B.near[p].length; } });
        for (const i of [0, 1]) v[i] += s.left[i] * 90 + (s.fly && s.left[i] === 3 && !s.hand[i] ? 60 : 0);
        return v[s.turn] - v[1 - s.turn] + (s.remove ? 70 : 0);
    },
};
const pack = s => ({ b: s.board, hand: s.hand, left: s.left, turn: s.turn, remove: s.remove, quiet: s.quiet, men: s.men, fly: s.fly, winner: s.winner });

export default {
    id: 'morris', title: "Men's Morris", group: 'Board', seats: () => 2, sides: true, names: NAMES,
    description: 'Close mills of three and take the opposing men. Boards for six, nine and twelve.',
    settings: [
        { key: 'men', label: 'Men per player', type: 'select', options: [{ value: '6', label: 'Six' }, { value: '9', label: 'Nine' }, { value: '12', label: 'Twelve, with diagonals' }], default: '9' },
        { key: 'fly', label: 'Fly with three men left', type: 'toggle', default: true },
    ],
    create(s) { const men = Number(s.men); return { men, fly: s.fly, board: Array(BOARDS[men].points.length).fill(0), hand: [men, men], left: [men, men], turn: 0, remove: false, quiet: 0, winner: null, last: null, message: 'White places a man.' }; },
    legal: s => s.winner === null ? moves(pack(s)) : [],
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        const m = this.legal(s).find(x => x.to === a.to && x.from === a.from); if (!m) return false;
        const n = play(pack(s), m); Object.assign(s, { board: n.b, hand: n.hand, left: n.left, turn: n.turn, remove: n.remove, quiet: n.quiet, winner: n.winner, last: m });
        if (s.winner === null && !moves(n).length) s.winner = 1 - s.turn;
        const w = NAMES[s.turn];
        s.message = s.winner === null ? (s.remove ? `Mill! ${w} removes a man.` : s.hand[s.turn] ? `${w} places a man (${s.hand[s.turn]} left).` : `${w} moves.`) : s.winner < 0 ? 'Draw: no mill for a long time.' : `${NAMES[s.winner]} wins.`;
        return true;
    },
    scores: s => s.left,
    think: (s, { level, random }) => playAlphaBeta(game, pack(s), level, random, { time: 1600, spread: 35 }),
};
