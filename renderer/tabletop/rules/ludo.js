/** Ludo for 2-6 players. Position -1 yard, 0..track-1 track (relative), then the home column; the last field is the goal. */
import { drawInt } from '../core/rng.js';
import { pickBySkill } from '../core/search.js';

const NAMES = ['Red', 'Blue', 'Yellow', 'Green', 'Violet', 'Orange'];
export const globalField = (s, seat, pos) => pos < 0 || pos >= s.track ? null : (Math.floor(seat * s.track / s.players) + pos) % s.track;
const goal = s => s.track + s.home - 1, isSafe = (s, f) => s.safe && Array.from({ length: s.players }, (_, i) => globalField(s, i, 0)).includes(f);
/** In the home column the tokens fill the fields from the far end, one per field. */
function moves(s, seat = s.turn, die = s.die) {
    if (die === null) return [];
    const mine = s.tokens[seat], taken = p => mine.includes(p), out = [];
    mine.forEach((p, i) => {
        if (p < 0) { if (die === s.entry && !taken(0)) out.push({ token: i, to: 0 }); return; }
        const to = p + die; if (to > goal(s) || taken(to) || (s.exact && p >= s.track && mine.some(q => q > p && q < to))) return;
        out.push({ token: i, to });
    });
    return out;
}
const finished = (s, seat) => s.tokens[seat].every(p => p >= s.track) && s.tokens[seat].length <= s.home;
const hits = (s, seat, to) => { const f = globalField(s, seat, to), out = []; if (f === null || isSafe(s, f)) return out; s.tokens.forEach((list, o) => { if (o !== seat) list.forEach((p, i) => { if (globalField(s, o, p) === f) out.push([o, i, p]); }); }); return out; };
/** Chance that some opponent hits field f next round. */
function danger(s, seat, pos) {
    const f = globalField(s, seat, pos); if (f === null || pos < 0 || isSafe(s, f)) return 0; let safe = 1;
    s.tokens.forEach((list, o) => { if (o === seat) return; const shots = new Set(); for (const p of list) for (let d = 1; d <= s.sides; d++) { if (p < 0 ? d === s.entry && globalField(s, o, 0) === f : p + d < s.track && globalField(s, o, p + d) === f) shots.add(d); } safe *= 1 - shots.size / s.sides; });
    return 1 - safe;
}

export default {
    id: 'ludo', title: 'Ludo', group: 'Dice', seats: s => s?.players ?? 4, names: NAMES,
    description: 'Race your tokens around the cross and chase the others back home. Two to six players.',
    settings: [
        { key: 'players', label: 'Players', type: 'number', domainMin: 2, domainMax: 6, default: 4 },
        { key: 'track', label: 'Fields between two starts', type: 'number', domainMin: 6, domainMax: 20, default: 10 },
        { key: 'tokens', label: 'Tokens per player', type: 'number', domainMin: 1, domainMax: 6, default: 4 },
        { key: 'sides', label: 'Sides of the die', type: 'number', domainMin: 4, domainMax: 12, default: 6 },
        { key: 'entry', label: 'Roll needed to enter', type: 'number', domainMin: 1, domainMax: 12, default: 6 },
        { key: 'again', label: 'Highest roll plays again', type: 'toggle', default: true },
        { key: 'hitAgain', label: 'Capture plays again', type: 'toggle', default: false },
        { key: 'safe', label: 'Start fields are safe', type: 'toggle', default: true },
        { key: 'three', label: 'Three rolls with all tokens at home', type: 'toggle', default: true },
    ],
    validate(s) { if (s.entry > s.sides) throw new Error('The entry roll must exist on the die.'); if (s.track % 2) throw new Error('The number of fields between two starts must be even.'); },
    create: (s, seed) => ({ players: s.players, track: s.track * s.players, home: s.tokens, sides: s.sides, entry: s.entry, again: s.again, hitAgain: s.hitAgain, safe: s.safe, three: s.three, tokens: Array.from({ length: s.players }, () => Array(s.tokens).fill(-1)), die: null, tries: 0, rolls: 0, rng: seed, turn: 0, winner: null, last: null, message: 'Red rolls the die.' }),
    legal: s => s.winner !== null ? [] : s.die === null ? [{ roll: true }] : moves(s),
    automatic: s => s.die === null ? { roll: true } : null,
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false; const next = () => { s.turn = (seat + 1) % s.players; s.tries = 0; s.message = `${NAMES[s.turn]} rolls the die.`; };
        if (a.roll) {
            if (s.die !== null) return false; const die = drawInt(s, s.sides) + 1; s.rolled = die; s.rolls++; s.last = null; s.die = die;
            if (!moves(s).length) { s.die = null; const idle = s.tokens[seat].every(p => p < 0 || p >= s.track); s.tries++; if ((s.again && die === s.sides) || (s.three && idle && s.tries < 3)) s.message = `${NAMES[seat]} rolled ${die} and rolls again.`; else { next(); s.message = `${NAMES[seat]} rolled ${die}, no move. ${s.message}`; } }
            else s.message = `${NAMES[seat]} rolled ${die}. Move a token.`; return true;
        }
        const m = moves(s).find(x => x.token === a.token); if (!m) return false; const from = s.tokens[seat][m.token], hit = hits(s, seat, m.to), die = s.die;
        s.tokens[seat][m.token] = m.to; for (const [o, i] of hit) s.tokens[o][i] = -1; s.last = { seat, token: m.token, from, to: m.to, hit }; s.die = null; s.tries = 3;
        if (finished(s, seat)) { s.winner = seat; s.message = `${NAMES[seat]} is home and wins.`; return true; }
        if ((s.again && die === s.sides) || (s.hitAgain && hit.length)) s.message = `${NAMES[seat]} rolls again.`; else next(); return true;
    },
    scores: s => s.tokens.map(t => t.filter(p => p >= s.track).length),
    think(s, { level, seat, random }) {
        const scored = moves(s).map(m => {
            const from = s.tokens[seat][m.token], n = { ...s, tokens: s.tokens.map(t => t.slice()) }; let v = 0;
            for (const [o, i, p] of hits(s, seat, m.to)) { v += p + 14; n.tokens[o][i] = -1; } n.tokens[seat][m.token] = m.to;
            v += (danger(s, seat, from) * (from + 12)) - danger(n, seat, m.to) * (m.to + 12); if (from < 0) v += 16; if (m.to >= s.track && from < s.track) v += 13; if (from >= s.track) v -= 3; v += m.to * 0.05;
            const f = globalField(s, seat, m.to); if (f !== null) for (let o = 0; o < s.players; o++) if (o !== seat) for (const p of s.tokens[o]) { const g = globalField(s, o, p); if (g !== null) { const gap = (g - f + s.track) % s.track; if (gap > 0 && gap <= s.sides) v += (p + 10) / s.sides * 0.35; } }
            return { move: { token: m.token }, value: v };
        });
        return pickBySkill(scored, level, 3, random);
    },
};
