/** Five dice poker (Yahtzee family): up to three rolls, then fill one of the categories. */
import { drawInt } from '../core/rng.js';
import { pickSloppy, slipChance } from '../core/search.js';

const NAMES = null;
const counts = d => { const c = Array(7).fill(0); for (const v of d) c[v]++; return c; };
const total = d => d.reduce((a, b) => a + b, 0), run = (c, n) => { let k = 0; for (let v = 1; v <= 6; v++) { k = c[v] ? k + 1 : 0; if (k >= n) return true; } return false; };
export const CATEGORIES = [
    ...['Ones', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes'].map((label, i) => ({ label, score: d => counts(d)[i + 1] * (i + 1), par: [2.1, 5.3, 8.6, 12.2, 15.7, 19.2][i] })),
    { label: 'Three of a kind', score: d => Math.max(...counts(d)) >= 3 ? total(d) : 0, par: 21.7 }, { label: 'Four of a kind', score: d => Math.max(...counts(d)) >= 4 ? total(d) : 0, par: 13.1 },
    { label: 'Full house', score: d => { const c = counts(d).filter(Boolean); return (c.length === 2 && c.includes(2)) || c.length === 1 ? 25 : 0; }, par: 22.6 },
    { label: 'Small straight', score: d => run(counts(d), 4) ? 30 : 0, par: 29.5 }, { label: 'Large straight', score: d => run(counts(d), 5) ? 40 : 0, par: 32.7 },
    { label: 'Five of a kind', score: d => Math.max(...counts(d)) === 5 ? 50 : 0, par: 16.9 }, { label: 'Chance', score: total, par: 22 },
];
const UPPER = 63, BONUS = 35, upper = row => row.slice(0, 6).reduce((a, b) => a + (b ?? 0), 0);
export const sumOf = row => row.reduce((a, b) => a + (b ?? 0), 0) + (upper(row) >= UPPER ? BONUS : 0);
/** Value of filling category c, relative to its usual yield, including the way to the bonus. */
const worth = (row, c, d) => { const v = CATEGORIES[c].score(d); let w = v - CATEGORIES[c].par; if (c < 6) w += (v - 3 * (c + 1)) * 0.75 + (c + 1) * 0.35; return w; };
const best = (row, d) => { let top = -Infinity, at = -1; for (let c = 0; c < 13; c++) if (row[c] === null) { const w = worth(row, c, d); if (w > top) { top = w; at = c; } } return [top, at]; };
const OUT = [[[[], 1]]]; for (let n = 1; n <= 5; n++) { const m = new Map(); for (const [d, p] of OUT[n - 1]) for (let v = 1; v <= 6; v++) { const k = [...d, v].sort(), id = k.join(''); const e = m.get(id); if (e) e[1] += p / 6; else m.set(id, [k, p / 6]); } OUT.push([...m.values()]); }
const KEEP = Array.from({ length: 32 }, (_, m) => [0, 1, 2, 3, 4].map(i => Boolean(m >> i & 1)));
/** Exact expected value of the rest of the turn; returns the scored ways to keep dice. */
function plan(row, dice, rolls) {
    const memo = new Map(), end = new Map(), final = d => { const k = d.join(''); if (!end.has(k)) end.set(k, best(row, d)[0]); return end.get(k); };
    const value = (kept, left) => { const k = kept.join('') + left; if (memo.has(k)) return memo.get(k); let v = 0; for (const [d, p] of OUT[5 - kept.length]) { const all = [...kept, ...d].sort(); v += p * (left ? Math.max(final(all), ...options(all, left).map(o => o.value)) : final(all)); } memo.set(k, v); return v; };
    const options = (all, left) => { const seen = new Set(), out = []; for (const mask of KEEP) { const kept = all.filter((_, i) => mask[i]), k = kept.join(''); if (seen.has(k) || kept.length === 5) continue; seen.add(k); out.push({ mask, value: value(kept, left - 1) }); } return out; };
    return options(dice, rolls);
}
export default {
    id: 'fivedice', title: 'Five Dice', group: 'Dice', seats: s => s?.players ?? 2, names: NAMES,
    description: 'Roll up to three times, keep what helps and fill the score sheet of thirteen rows.',
    settings: [{ key: 'players', label: 'Players', type: 'number', domainMin: 1, domainMax: 5, default: 2 }],
    create: (s, seed) => ({ players: s.players, rows: Array.from({ length: s.players }, () => Array(13).fill(null)), dice: [1, 2, 3, 4, 5], rolled: 0, rng: seed, turn: 0, winner: null, last: null, rolls: 0, message: 'Roll the dice.' }),
    legal: s => s.winner !== null ? [] : [...(s.rolled < 3 ? [{ keep: [false, false, false, false, false] }] : []), ...(s.rolled ? s.rows[s.turn].flatMap((v, fill) => v === null ? [{ fill }] : []) : [])],
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        if (a.keep) { if (s.rolled >= 3 || a.keep.length !== 5 || a.keep.every(Boolean)) return false; const keep = s.rolled ? a.keep.map(Boolean) : Array(5).fill(false); s.dice = s.dice.map((v, i) => keep[i] ? v : drawInt(s, 6) + 1); s.kept = keep; s.rolled++; s.rolls++; s.message = s.rolled < 3 ? `Roll ${s.rolled} of 3. Click dice to keep them.` : 'Fill a row of the score sheet.'; return true; }
        if (!s.rolled || s.rows[seat][a.fill] !== null) return false; const v = CATEGORIES[a.fill].score(s.dice); s.rows[seat][a.fill] = v; s.last = { seat, fill: a.fill }; s.rolled = 0; s.turn = (seat + 1) % s.players; s.message = `Player ${seat + 1}: ${v} for ${CATEGORIES[a.fill].label.toLowerCase()}.`;
        if (s.rows.every(r => r.every(x => x !== null))) { const t = s.rows.map(sumOf), top = Math.max(...t), w = t.flatMap((x, i) => x === top ? [i] : []); s.winner = w.length > 1 ? -1 : w[0]; s.message = s.players === 1 ? `Finished with ${top} points.` : w.length > 1 ? `Draw with ${top} points.` : `Player ${w[0] + 1} wins with ${top} points.`; }
        return true;
    },
    scores: s => s.rows.map(sumOf),
    think(s, { level, seat, random }) {
        if (!s.rolled) return { keep: Array(5).fill(false) }; const row = s.rows[seat], order = [0, 1, 2, 3, 4].sort((a, b) => s.dice[a] - s.dice[b]), dice = order.map(i => s.dice[i]);
        const fills = row.flatMap((v, fill) => v === null ? [{ move: { fill }, value: worth(row, fill, dice) }] : []);
        const keeps = s.rolled < 3 ? plan(row, dice, 3 - s.rolled).map(o => { const keep = Array(5).fill(false); o.mask.forEach((k, i) => { keep[order[i]] = k; }); return { move: { keep }, value: o.value }; }) : [];
        const all = [...fills, ...keeps]; return random() < slipChance(level) ? pickSloppy(all, 0.8 * (11 - level), random) : all.reduce((a, b) => b.value > a.value ? b : a).move;
    },
};
