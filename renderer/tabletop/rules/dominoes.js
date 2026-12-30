/** Dominoes (draw or block game) with double-N sets for 2-4 players. */
import { makeRng, shuffle } from '../core/rng.js';
import { monteCarlo, pickBySkill, thinkTime } from '../core/search.js';

const deck = n => { const out = []; for (let a = 0; a <= n; a++) for (let b = a; b <= n; b++) out.push([a, b]); return out; };
const pips = h => h.reduce((s, t) => s + t[0] + t[1], 0);
const options = (s, seat = s.turn) => { const out = []; s.hands[seat].forEach((t, i) => { if (!s.line.length) { out.push({ tile: i, end: 1 }); return; } if (t.includes(s.ends[0])) out.push({ tile: i, end: 0 }); if (t.includes(s.ends[1]) && (s.ends[0] !== s.ends[1] || !t.includes(s.ends[0]))) out.push({ tile: i, end: 1 }); }); return out; };
function step(s, a) {
    const seat = s.turn; s.drawn = 0;
    if (a.draw) { s.hands[seat].push(s.stock.pop()); s.drawn = 1; s.passes = 0; return; }
    if (a.pass) { s.passes++; s.lacks[seat] = [...new Set([...s.lacks[seat], ...s.ends])]; } else {
        const [t] = s.hands[seat].splice(a.tile, 1); s.passes = 0;
        if (!s.line.length) { s.line.push({ t, flip: false }); s.ends = [t[0], t[1]]; s.start = 0; }
        else if (a.end) { const flip = t[0] !== s.ends[1]; s.line.push({ t, flip }); s.ends[1] = flip ? t[0] : t[1]; } else { const flip = t[1] !== s.ends[0]; s.line.unshift({ t, flip }); s.ends[0] = flip ? t[1] : t[0]; s.start++; }
        if (!s.hands[seat].length) { s.over = seat; return; }
    }
    s.turn = (seat + 1) % s.players;
    if (s.passes >= s.players) { const p = s.hands.map(pips), low = Math.min(...p); s.over = p.filter(v => v === low).length > 1 ? -1 : p.indexOf(low); }
}
const forced = s => options(s).length ? null : s.stock.length && s.draws ? { draw: true } : { pass: true };
export default {
    id: 'dominoes', title: 'Dominoes', group: 'Family', seats: s => s?.players ?? 2,
    description: 'Match the ends of the line and empty your hand first. Sets up to double twelve.',
    settings: [
        { key: 'players', label: 'Players', type: 'number', domainMin: 2, domainMax: 4, default: 2 }, { key: 'pips', label: 'Highest number', type: 'number', domainMin: 4, domainMax: 12, default: 6 },
        { key: 'hand', label: 'Tiles in hand', type: 'number', domainMin: 3, domainMax: 15, default: 7 }, { key: 'draws', label: 'Draw when unable to play', type: 'toggle', default: true },
        { key: 'target', label: 'Play to [points], 0 for one round', type: 'number', domainMin: 0, domainMax: 500, default: 50 },
    ],
    validate(s) { if (s.players * s.hand > (s.pips + 1) * (s.pips + 2) / 2) throw new Error('There are not enough tiles in this set for those hands.'); },
    create(s, seed) { const st = { players: s.players, pips: s.pips, size: s.hand, draws: s.draws, target: s.target, score: Array(s.players).fill(0), round: 0, seed, turn: 0, winner: null }; this.deal(st); return st; },
    deal(s) {
        const all = shuffle(deck(s.pips), makeRng(s.seed + s.round * 7919)); s.hands = Array.from({ length: s.players }, () => all.splice(0, s.size)); s.stock = all; s.line = []; s.ends = [null, null]; s.start = 0; s.passes = 0; s.over = null; s.drawn = 0; s.lacks = s.hands.map(() => []); s.last = null;
        // The highest double starts, otherwise the heaviest tile.
        let top = -1; s.hands.forEach((h, i) => h.forEach(t => { const v = (t[0] === t[1] ? 100 : 0) + t[0] + t[1]; if (v > top) { top = v; s.turn = i; } })); s.message = `Player ${s.turn + 1} starts.`;
    },
    legal: s => s.winner !== null ? [] : s.over !== null ? [{ next: true }] : forced(s) ? [forced(s)] : options(s),
    automatic: s => s.over !== null ? { next: true } : forced(s),
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false; if (s.over !== null) { if (!a.next) return false; s.round++; this.deal(s); return true; }
        const f = forced(s); if (f ? !(f.draw ? a.draw : a.pass) : !options(s).some(o => o.tile === a.tile && o.end === a.end)) return false;
        const act = f ?? { tile: a.tile, end: a.end }; s.last = { seat, ...act }; step(s, act);
        if (s.over === null) { s.message = act.draw ? `Player ${seat + 1} draws a tile.` : act.pass ? `Player ${seat + 1} passes.` : `Player ${s.turn + 1} to move.`; return true; }
        if (s.over < 0) s.message = 'Blocked with equal hands, nobody scores.'; else { const own = pips(s.hands[s.over]), gain = s.hands.reduce((v, h, i) => v + (i === s.over ? 0 : pips(h)), 0) - own; s.score[s.over] += gain; s.message = `Player ${s.over + 1} wins the round and scores ${gain}.`; s.turn = s.over; }
        if (s.over >= 0 && s.score[s.over] >= Math.max(1, s.target)) { s.winner = s.over; s.message = `Player ${s.over + 1} wins${s.target ? ` with ${s.score[s.over]} points` : ''}.`; } else if (!s.target && s.over < 0) { s.winner = -1; s.message = 'Blocked with equal hands. Draw.'; } return true;
    },
    view_for: (s, seat) => ({ ...s, hands: s.hands.map((h, i) => i === seat ? h : h.map(() => null)), stock: s.stock.map(() => null), seed: 0 }),
    scores: s => s.score,
    think(s, { level, seat, random }) {
        const list = options(s, seat); if (list.length === 1) return list[0]; const known = new Set([...s.hands[seat], ...s.line.map(l => l.t)].map(t => t.join())), hidden = deck(s.pips).filter(t => !known.has(t.join()));
        const sample = rnd => {
            let best = null, miss = Infinity; for (let k = 0; k < 6 && miss; k++) { const pool = shuffle(hidden, rnd), hands = s.hands.map((h, i) => i === seat ? h.slice() : pool.splice(0, h.length)); const bad = hands.reduce((v, h, i) => v + (i === seat ? 0 : h.filter(t => t.some(x => s.lacks[i].includes(x))).length), 0); if (bad < miss) { miss = bad; best = { hands, stock: pool }; } }
            return { ...s, ...best, line: [1], ends: s.ends.slice(), lacks: s.lacks.map(l => l.slice()), score: undefined, ...(s.line.length ? {} : { line: [] }) };
        };
        const rollout = (w, rnd) => { let k = 0; while (w.over === null && k++ < 200) { const f = forced(w); if (f) { step(w, f); continue; } const o = options(w); let top = null, v = -1; for (const m of o) { const t = w.hands[w.turn][m.tile], x = t[0] + t[1] + (t[0] === t[1] ? 4 : 0) + rnd() * 6; if (x > v) { v = x; top = m; } } step(w, top); } const p = w.hands.map(pips), sum = p.reduce((a, b) => a + b, 0); return w.over === seat ? 12 + sum - p[seat] : w.over < 0 || w.over === null ? 0 : -(12 + p[seat]); };
        return pickBySkill(monteCarlo(list, { sample, apply: step, rollout, random, time: thinkTime(level, 700) }), level, 5, random);
    },
};
