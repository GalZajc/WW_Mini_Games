/** Battleship. The computer aims at the most probable cell given everything it has seen. */
import { draw, drawInt } from '../core/rng.js';
import { pickBySkill } from '../core/search.js';

const FLEETS = { classic: [5, 4, 3, 3, 2], small: [4, 3, 2], large: [6, 5, 4, 4, 3, 3, 2, 2], subs: [4, 3, 3, 2, 2, 2, 1, 1, 1, 1] };
export const shipCells = (n, k) => Array.from({ length: k.len }, (_, i) => (k.v ? (k.y + i) * n + k.x : k.y * n + k.x + i));
const inside = (n, k) => k.x >= 0 && k.y >= 0 && (k.v ? k.x < n && k.y + k.len <= n : k.x + k.len <= n && k.y < n);
function free(n, fleet, k, skip, gap) {
    if (!inside(n, k)) return false; const mine = shipCells(n, k);
    return fleet.every((o, i) => i === skip || !shipCells(n, o).some(c => mine.some(m => { const dx = Math.abs(c % n - m % n), dy = Math.abs(Math.floor(c / n) - Math.floor(m / n)); return gap ? dx <= 1 && dy <= 1 : !dx && !dy; })));
}
function scatter(s, lens) {
    for (let attempt = 0; attempt < 400; attempt++) { const fleet = []; for (const len of lens) { let ok = false; for (let t = 0; t < 200 && !ok; t++) { const k = { len, v: draw(s) < 0.5, x: drawInt(s, s.n), y: drawInt(s, s.n) }; if (free(s.n, fleet, k, -1, s.gap)) { fleet.push(k); ok = true; } } if (!ok) break; } if (fleet.length === lens.length) return fleet; }
    throw new Error('This fleet does not fit on the sea.');
}
/** Weight of every unknown cell: how many placements of the remaining ships cover it. */
function heat(s, seat) {
    const { n } = s, shots = s.shots[seat], foe = s.afloat[1 - seat], w = new Float64Array(n * n), sunk = new Set(s.sunk[1 - seat].flatMap(k => shipCells(n, k))), open = [];
    shots.forEach((v, i) => { if (v === 2 && !sunk.has(i)) open.push(i); }); const near = new Set(); if (s.gap) for (const c of sunk) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const x = c % n + a, y = Math.floor(c / n) + b; if (x >= 0 && y >= 0 && x < n && y < n) near.add(y * n + x); }
    for (const len of foe) for (const v of len > 1 ? [false, true] : [false]) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = { len, v, x, y }; if (!inside(n, k)) continue; const cells = shipCells(n, k); let hits = 0, ok = true; for (const c of cells) { if (shots[c] === 1 || sunk.has(c) || near.has(c)) { ok = false; break; } if (shots[c] === 2) hits++; } if (!ok) continue; const g = open.length ? hits ? 60 ** hits : 0.001 : 1; for (const c of cells) if (!shots[c]) w[c] += g; }
    return w;
}
export default {
    id: 'battleship', title: 'Battleship', group: 'Family', seats: () => 2, hotseat: false, names: null,
    description: 'Hide a fleet and hunt the other one. The computer thinks in probabilities.',
    settings: [
        { key: 'size', label: 'Sea size', type: 'number', domainMin: 6, domainMax: 16, default: 10 },
        { key: 'fleet', label: 'Fleet', type: 'select', options: [{ value: 'classic', label: 'Classic: 5 4 3 3 2' }, { value: 'subs', label: 'Many small: 4 3 3 2 2 2 1 1 1 1' }, { value: 'small', label: 'Small: 4 3 2' }, { value: 'large', label: 'Large: 6 5 4 4 3 3 2 2' }], default: 'classic' },
        { key: 'gap', label: 'Ships may not touch', type: 'toggle', default: true }, { key: 'again', label: 'A hit shoots again', type: 'toggle', default: true }, { key: 'salvo', label: 'Shots per turn', type: 'number', domainMin: 1, domainMax: 6, default: 1 },
    ],
    validate(s) { const area = FLEETS[s.fleet].reduce((v, l) => v + (s.gap ? (l + 1) * 2 : l), 0); if (area > s.size * s.size * 0.72) throw new Error('This fleet is too large for the sea.'); },
    create(s, seed) { const st = { n: s.size, gap: s.gap, again: s.again, salvo: s.salvo, rng: seed, lens: FLEETS[s.fleet], phase: 'setup', ready: [false, false], turn: 0, left: s.salvo, winner: null, shots: [0, 1].map(() => Array(s.size ** 2).fill(0)), sunk: [[], []], last: null, message: 'Arrange your fleet.' }; st.fleet = [scatter(st, st.lens), scatter(st, st.lens)]; st.afloat = [[...st.lens], [...st.lens]]; return st; },
    canPlace: (s, seat, i, k) => free(s.n, s.fleet[seat], k, i, s.gap),
    legal: s => s.winner !== null ? [] : s.phase === 'setup' ? [{ ready: true }] : s.shots[s.turn].flatMap((v, to) => v ? [] : [{ to }]),
    automatic: s => s.phase === 'setup' ? { ready: true } : null,
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        if (s.phase === 'setup') {
            if (a.shuffle) { s.fleet[seat] = scatter(s, s.lens); return true; } if (a.ship !== undefined) { const k = { ...s.fleet[seat][a.ship], x: a.x, y: a.y, v: a.v }; if (!free(s.n, s.fleet[seat], k, a.ship, s.gap)) return false; s.fleet[seat][a.ship] = k; return true; }
            if (!a.ready) return false; s.ready[seat] = true; s.turn = 1 - seat; if (s.ready[0] && s.ready[1]) { s.phase = 'play'; s.turn = 0; s.message = 'Player 1 fires.'; } else s.message = 'Waiting for the other fleet.'; return true;
        }
        if (s.shots[seat][a.to] !== 0) return false; const foe = 1 - seat, i = s.fleet[foe].findIndex(k => shipCells(s.n, k).includes(a.to)); s.shots[seat][a.to] = i < 0 ? 1 : 2; s.last = { seat, to: a.to, hit: i >= 0, sunk: false }; let text = 'Miss.';
        if (i >= 0) { text = 'Hit!'; const k = s.fleet[foe][i]; if (shipCells(s.n, k).every(c => s.shots[seat][c] === 2)) { s.sunk[foe].push(k); s.afloat[foe].splice(s.afloat[foe].indexOf(k.len), 1); s.last.sunk = true; text = `A ship of ${k.len} is sunk!`; } if (!s.afloat[foe].length) { s.winner = seat; s.message = `Player ${seat + 1} has sunk the whole fleet.`; return true; } }
        if (!(i >= 0 && s.again)) { s.left--; if (s.left <= 0) { s.turn = foe; s.left = s.salvo; } } s.message = `${text} Player ${s.turn + 1} fires.`; return true;
    },
    view_for: (s, seat) => ({ ...s, rng: 0, fleet: s.fleet.map((f, i) => i === seat ? f : []) }),
    scores: s => s.afloat.map(a => a.length),
    think(s, { level, seat, random }) {
        const w = heat(s, seat), list = [], small = Math.min(...s.afloat[1 - seat]); s.shots[seat].forEach((v, to) => { if (!v) { const x = to % s.n, y = Math.floor(to / s.n); list.push({ move: { to }, value: Math.log(1e-9 + w[to]) + ((x + y) % Math.max(2, small) === 0 ? 0.12 : 0) + random() * 0.02 }); } });
        return pickBySkill(list, level, 0.35, random);
    },
};
