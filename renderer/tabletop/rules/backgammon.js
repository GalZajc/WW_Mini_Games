/** Backgammon. Points 0-23 from seat 0's view (moves downwards to 0); seat 1 moves upwards. Positive counts belong to seat 0. */
import { drawInt } from '../core/rng.js';
import { pickSloppy, slipChance, thinkTime } from '../core/search.js';

const NAMES = ['White', 'Black'], START = [[23, 2], [12, 5], [7, 3], [5, 5]];
const clone = s => ({ pts: s.pts.slice(), bar: s.bar.slice(), off: s.off.slice() });
/** Work in the mover's own direction: point 23 is far away, 0 is the last home point. */
const real = (seat, p) => seat ? 23 - p : p, sign = seat => seat ? -1 : 1;
const mine = (s, seat, p) => Math.max(0, s.pts[real(seat, p)] * sign(seat));
function step(s, seat, from, die) { // from 24 = bar; returns target or null
    if (from === 24 ? !s.bar[seat] : s.bar[seat] || !mine(s, seat, from)) return null;
    const to = from - die; if (to >= 0) return mine(s, 1 - seat, 23 - to) > 1 ? null : to;
    if (s.bar[seat]) return null; for (let p = 23; p > 5; p--) if (mine(s, seat, p)) return null;
    if (to < -1) for (let p = 5; p > from; p--) if (mine(s, seat, p)) return null; return -1;
}
function move(s, seat, from, to) {
    const g = sign(seat); if (from === 24) s.bar[seat]--; else s.pts[real(seat, from)] -= g;
    if (to < 0) { s.off[seat]++; return false; } const i = real(seat, to); let hit = false; if (s.pts[i] * g === -1) { s.pts[i] = 0; s.bar[1 - seat]++; hit = true; } s.pts[i] += g; return hit;
}
/** All maximal sequences; the rules demand using as many dice as possible (and the larger one if only one fits). */
function sequences(s, seat, dice) {
    const out = [], seen = new Set(); let longest = 0;
    const walk = (st, left, path) => {
        let any = false;
        for (const [k, die] of left.entries()) { if (left.indexOf(die) !== k) continue; for (let f = 24; f >= 0; f--) { const to = step(st, seat, f, die); if (to === null) continue; any = true; const n = clone(st); move(n, seat, f, to); walk(n, left.filter((_, j) => j !== k), [...path, { from: f, to, die }]); } }
        if (!any) { longest = Math.max(longest, path.length); const key = `${path.length}|${st.pts}|${st.bar}|${path.map(p => p.die).sort()}`; if (!seen.has(key)) { seen.add(key); out.push({ path, s: st }); } }
    };
    walk(clone(s), dice, []); let list = out.filter(o => o.path.length === longest);
    if (longest === 1 && dice.length === 2 && dice[0] !== dice[1]) { const hi = Math.max(...dice); const big = list.filter(o => o.path[0].die === hi); if (big.length) list = big; }
    return longest ? list : [];
}
const pips = (s, seat) => { let v = s.bar[seat] * 25; for (let p = 0; p < 24; p++) v += mine(s, seat, p) * (p + 1); return v; };
/** Hand-made evaluation in points of equity for `seat`, who has just moved. */
function evaluate(s, seat) {
    const foe = 1 - seat; if (s.off[seat] === 15) return s.off[foe] ? 1 : 2;
    let myBack = -1, foeBack = -1; for (let p = 0; p < 24; p++) { if (mine(s, seat, p)) myBack = p; if (mine(s, foe, p)) foeBack = p; } if (s.bar[seat]) myBack = 24; if (s.bar[foe]) foeBack = 24;
    const a = pips(s, seat), b = pips(s, foe), race = myBack + foeBack < 23;
    if (race) { let w = 0; for (const [q, g] of [[seat, 1], [foe, -1]]) { let crowd = 0; for (let p = 0; p < 6; p++) if (!mine(s, q, p)) crowd++; w -= g * (crowd * 0.6 + (mine(s, q, 0) * 1.2)); w += g * s.off[q] * 1.1; } return Math.tanh((b - a - 4 + w * 0.8) / (6 + Math.min(a, b) * 0.09)); }
    let v = (b - a) * 0.0042;
    for (const [q, g] of [[seat, 1], [foe, -1]]) {
        const o = 1 - q; let block = 0, run = 0, home = 0;
        for (let p = 0; p < 12; p++) { if (mine(s, q, p) > 1) { run++; block = Math.max(block, run); if (p < 6) home++; } else run = 0; }
        const behind = (() => { let n = s.bar[o]; for (let p = 18; p < 24; p++) n += mine(s, o, p); return n; })();
        v += g * (home * 0.045 + (block > 2 ? (block - 2) * 0.07 * Math.min(2, 0.5 + behind * 0.5) : 0) + (mine(s, q, 4) > 1 ? 0.045 : 0) + (mine(s, q, 6) > 1 ? 0.03 : 0) + (mine(s, q, 5) > 5 ? -0.02 * (mine(s, q, 5) - 5) : 0));
        for (let p = 18; p < 23; p++) if (mine(s, q, p) > 1) v += g * 0.055 * (p < 21 ? 1.4 : 1); v -= g * s.bar[q] * (0.09 + (() => { let h = 0; for (let p = 0; p < 6; p++) if (mine(s, o, p) > 1) h++; return h * 0.05; })());
        for (let p = 0; p < 3; p++) if (mine(s, q, p) > 2) v -= g * 0.025 * (mine(s, q, p) - 2);
    }
    // Blots under direct or indirect fire from the player to move next.
    let strong = 0; for (let p = 0; p < 6; p++) if (mine(s, foe, p) > 1) strong++;
    for (let p = 0; p < 24; p++) if (mine(s, seat, p) === 1) {
        let shots = 0; const at = 23 - p; // in foe's direction
        for (let i = 1; i <= 6; i++) for (let j = 1; j <= 6; j++) { let hit = false; for (let q = at + 1; q <= 24 && !hit; q++) { if (q === 24 ? !s.bar[foe] : !mine(s, foe, q)) continue; const d = q - at; if (d === i || d === j) hit = true; else if (d === i + j && ((q - i >= 0 && mine(s, seat, 23 - (q - i)) < 2) || mine(s, seat, 23 - (q - j)) < 2)) hit = true; else if (i === j && (d === 3 * i || d === 4 * i) && mine(s, seat, 23 - (q - i)) < 2 && mine(s, seat, 23 - (q - 2 * i)) < 2) hit = true; } if (hit) shots++; }
        v -= shots / 36 * ((24 - p) * 0.0075 + 0.05 + strong * 0.035);
    }
    return Math.max(-1.9, Math.min(1.9, v));
}
const ROLLS = []; for (let i = 1; i <= 6; i++) for (let j = i; j <= 6; j++) ROLLS.push([i === j ? [i, i, i, i] : [j, i], i === j ? 1 : 2]);

export default {
    id: 'backgammon', title: 'Backgammon', group: 'Dice', seats: () => 2, sides: true, names: NAMES,
    description: 'Race, block and hit on an inlaid board. The computer looks at every possible roll.',
    settings: [{ key: 'points', label: 'Match length [points]', type: 'number', domainMin: 1, domainMax: 25, default: 1 }],
    create(s, seed) { const st = { target: s.points, score: [0, 0], rng: seed, winner: null }; this.deal(st); st.turn = drawInt(st, 2); st.message = `${NAMES[st.turn]} starts.`; return st; },
    deal(s) { s.pts = Array(24).fill(0); for (const [p, n] of START) { s.pts[p] += n; s.pts[23 - p] -= n; } s.bar = [0, 0]; s.off = [0, 0]; s.dice = null; s.rolled = null; s.last = null; s.rolls = 0; },
    /** Actions are single checker moves; `plans` keeps only starts of maximal sequences. */
    legal(s) { if (s.winner !== null) return []; if (!s.dice) return [{ roll: true }]; const out = new Map(); for (const q of sequences(s, s.turn, s.dice)) for (const m of q.path) { if (step(s, s.turn, m.from, m.die) === null) continue; const rest = s.dice.slice(); rest.splice(rest.indexOf(m.die), 1); if (q.path[0] === m) out.set(`${m.from},${m.die}`, { ...m }); } return [...out.values()]; },
    automatic: s => s.dice ? null : { roll: true },
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        if (a.roll) { if (s.dice) return false; const x = drawInt(s, 6) + 1, y = drawInt(s, 6) + 1; s.rolled = [x, y]; s.rolls++; s.dice = x === y ? [x, x, x, x] : [Math.max(x, y), Math.min(x, y)]; s.last = null; s.message = `${NAMES[seat]} rolled ${x} and ${y}.`; if (!sequences(s, seat, s.dice).length) { s.dice = null; s.turn = 1 - seat; s.message += ' No legal move.'; } return true; }
        const m = this.legal(s).find(x => x.from === a.from && x.to === a.to && (a.die === undefined || x.die === a.die)); if (!m) return false;
        s.dice.splice(s.dice.indexOf(m.die), 1); const hit = move(s, seat, m.from, m.to); s.last = { seat, from: m.from, to: m.to, hit };
        if (s.off[seat] === 15) {
            const foe = 1 - seat, points = s.off[foe] ? 1 : (s.bar[foe] || [18, 19, 20, 21, 22, 23].some(p => mine(s, foe, p))) ? 3 : 2; s.score[seat] += points; const kind = ['', '', ' a gammon', ' a backgammon'][points];
            if (s.score[seat] >= s.target) { s.winner = seat; s.message = `${NAMES[seat]} wins${kind}${s.target > 1 ? ` and the match ${s.score[0]} : ${s.score[1]}` : ''}.`; } else { this.deal(s); s.turn = foe; s.message = `${NAMES[seat]} wins${kind}. The match stands ${s.score[0]} : ${s.score[1]}.`; } return true;
        }
        if (!s.dice.length || !sequences(s, seat, s.dice).length) { s.dice = null; s.turn = 1 - seat; s.message = `${NAMES[s.turn]} rolls.`; } return true;
    },
    scores: s => s.target > 1 ? s.score : [pips(s, 0), pips(s, 1)],
    think(s, { level, seat, random }) {
        const list = sequences(s, seat, s.dice).map(q => ({ move: q.path[0], value: evaluate(q.s, seat), s: q.s })).sort((a, b) => b.value - a.value);
        if (random() < slipChance(level)) return pickSloppy(list, 0.035 * (11 - level), random);
        const end = performance.now() + thinkTime(level, 1500); let best = null; const top = list.slice(0, level > 6 ? 10 : 4).filter(x => x.value > list[0].value - 0.25);
        for (const x of top) { if (best && performance.now() > end) break; let sum = 0; for (const [dice, w] of ROLLS) { const r = sequences(x.s, 1 - seat, dice); let v = r.length ? -Infinity : evaluate(x.s, 1 - seat); for (const q of r) v = Math.max(v, evaluate(q.s, 1 - seat)); sum -= v * w; } const value = sum / 36; if (!best || value > best.value) best = { move: x.move, value }; }
        return best.move;
    },
};
