/** Trick-taking games with one engine: Briškula, Hearts and Spades-like bidding-free Whist. */
import { deck, dealHidden, rankOf, shuffled, suitOf } from '../core/cards.js';
import { monteCarlo, pickBySkill, thinkTime } from '../core/search.js';

const legalCards = (s, seat = s.turn) => {
    const h = s.hands[seat]; if (!s.follow || !s.trick.length) { if (s.kind === 'hearts' && !s.trick.length) { if (s.first) return h.filter(c => c === s.opener); if (!s.broken) { const x = h.filter(c => suitOf(c) !== 1); if (x.length) return x; } } return h; }
    const lead = suitOf(s.trick[0].c), same = h.filter(c => suitOf(c) === lead); if (same.length) return same; if (s.kind === 'hearts' && s.first) { const calm = h.filter(c => suitOf(c) !== 1 && c !== 10); if (calm.length) return calm; } return h;
};
const beats = (s, a, b) => suitOf(a) === suitOf(b) ? s.power[rankOf(a)] > s.power[rankOf(b)] : suitOf(a) === s.trump;
const winnerOf = s => s.trick.reduce((w, t) => beats(s, t.c, w.c) ? t : w).seat;
const value = (s, c) => s.points ? s.points[rankOf(c)] : s.kind === 'hearts' ? (suitOf(c) === 1 ? 1 : c === 10 ? 13 : 0) : 0;
function play(s, c) {
    const seat = s.turn, h = s.hands[seat]; h.splice(h.indexOf(c), 1); if (s.trick.length && suitOf(c) !== suitOf(s.trick[0].c)) s.voids[seat][suitOf(s.trick[0].c)] = s.follow; s.trick.push({ seat, c }); if (suitOf(c) === 1) s.broken = true; s.seen.push(c);
    if (s.trick.length < s.players) { s.turn = (seat + 1) % s.players; return false; } s.taker = winnerOf(s); return true;
}
function collect(s) { const w = s.taker, got = s.trick.reduce((v, t) => v + value(s, t.c), 0) + (s.kind === 'whist' ? 1 : 0); s.won[w] += got; s.tricks[w]++; s.first = false; s.trick = []; s.taker = null; s.turn = w; if (s.stock.length || s.open !== null) for (let k = 0; k < s.players; k++) { const i = (w + k) % s.players; if (s.stock.length) s.hands[i].push(s.stock.pop()); else if (s.open !== null) { s.hands[i].push(s.open); s.open = null; } } if (s.hands.every(h => !h.length)) s.done = true; }
const side = (s, i) => s.teams ? i % 2 : i;
/** Reasonable quick play for simulations. */
function quick(s, rnd) {
    const list = legalCards(s); if (list.length === 1) return list[0]; let best = list[0], top = -Infinity;
    for (const c of list) {
        let v = rnd() * 1.5; const p = s.power[rankOf(c)], worth = value(s, c);
        if (s.kind === 'hearts') { if (!s.trick.length) v -= p * 0.6 + (c === 10 ? 8 : 0); else { const w = s.trick.reduce((a, t) => beats(s, t.c, a.c) ? t : a), over = beats(s, c, w.c), pot = s.trick.reduce((a, t) => a + value(s, t.c), 0); if (suitOf(c) !== suitOf(s.trick[0].c)) v += worth * 2 + p * 0.5; else if (over) v -= s.trick.length === 3 && !pot && !worth ? 4 - p * 0.5 : pot * 1.5 + worth * 1.5 + 3; else v += p * 0.5 + worth; } }
        else { const trump = suitOf(c) === s.trump ? 3 : 0; if (!s.trick.length) v -= worth * 0.9 + trump + (s.kind === 'whist' ? -p * 0.35 : 0); else { const w = s.trick.reduce((a, t) => beats(s, t.c, a.c) ? t : a), mate = s.teams && w.seat % 2 === s.turn % 2, over = beats(s, c, w.c), pot = s.trick.reduce((a, t) => a + value(s, t.c), 0) + (s.kind === 'whist' ? 3 : 0); if (over && !mate) v += pot + worth - trump * 1.2 - p * 0.08; else v += mate ? worth * 0.9 - trump : -worth * 1.1 - trump - p * 0.1; } }
        if (v > top) { top = v; best = c; }
    }
    return best;
}
const reward = (s, seat) => { if (s.kind === 'hearts') { const moon = s.won.findIndex(v => v === 26); if (moon >= 0) return moon === seat ? 26 : -26; return s.won.reduce((a, b) => a + b, 0) / s.players - s.won[seat]; } const me = side(s, seat); let own = 0, foe = 0; const by = {}; s.won.forEach((v, i) => { by[side(s, i)] = (by[side(s, i)] || 0) + v; }); own = by[me]; foe = Math.max(...Object.entries(by).filter(([k]) => Number(k) !== me).map(([, v]) => v)); return own - foe + (own > foe ? 12 : -12) * (s.kind === 'briskula' ? 1 : 0.2); };

export function trickGame({ id, title, description, kind, seats, settings, setup, finish, names }) {
    return {
        id, title, description, group: 'Cards', view: 'tricks', table: 'cards', seats, hotseat: false, settings, names,
        create(s, seed) { const st = { kind, seed, round: 0, players: seats(s), target: s.target ?? 0, score: Array(seats(s)).fill(0), winner: null, turn: 0, opts: s }; this.deal(st); return st; },
        deal(s) { Object.assign(s, { trick: [], taker: null, won: Array(s.players).fill(0), tricks: Array(s.players).fill(0), seen: [], voids: Array.from({ length: s.players }, () => [false, false, false, false]), first: false, broken: false, done: false, open: null, stock: [], trump: -1, follow: true, teams: false, points: null, power: Array.from({ length: 13 }, (_, i) => i), passing: null, last: null }); setup(s, shuffled(s.pack = deck(1, c => kind !== 'briskula' || ![6, 7, 8].includes(rankOf(c))), s.seed + s.round * 6151)); delete s.pack; },
        legal: s => s.winner !== null || s.done || s.taker !== null ? [] : s.passing ? [{ pass: s.hands[s.turn].slice(0, 3) }] : legalCards(s).map(c => ({ c })),
        forced: s => s.winner !== null ? null : s.taker !== null ? { action: { collect: true }, wait: 0.95 } : s.done ? { action: { next: true }, wait: 3 } : null,
        apply(s, a, seat) {
            if (s.winner !== null || seat !== s.turn) return false;
            if (s.done) { if (!a.next) return false; s.round++; this.deal(s); return true; }
            if (s.taker !== null) { if (!a.collect) return false; const w = s.taker; collect(s); s.last = { taker: w }; if (s.done) finish(s); else s.message = `Player ${w + 1} takes the trick and leads.`; return true; }
            if (s.passing) { if (!Array.isArray(a.pass) || new Set(a.pass).size !== 3 || a.pass.some(c => !s.hands[seat].includes(c))) return false; s.passing.cards[seat] = a.pass; s.turn = (seat + 1) % 4; if (s.passing.cards.every(Boolean)) { s.passing.cards.forEach((cards, i) => { const to = (i + s.passing.by) % 4; s.hands[i] = s.hands[i].filter(c => !cards.includes(c)); s.hands[to].push(...cards); }); s.passed = s.passing.cards; s.passing = null; s.turn = s.hands.findIndex(h => h.includes(s.opener)); s.message = `Player ${s.turn + 1} leads the two of clubs.`; } return true; }
            if (!legalCards(s).includes(a.c)) return false; const full = play(s, a.c); s.last = { seat, c: a.c }; s.message = full ? `Player ${s.taker + 1} takes the trick.` : `Player ${s.turn + 1} to play.`; if (full) s.turn = s.taker; return true;
        },
        view_for: (s, seat) => ({ ...s, seed: 0, stock: s.stock.map(() => null), hands: s.hands.map((h, i) => i === seat ? h : h.map(() => null)), passing: s.passing && { ...s.passing, cards: s.passing.cards.map((c, i) => i === seat ? c : c ? [null, null, null] : c) } }),
        scores: s => s.kind === 'briskula' && !s.target ? s.won.map((_, i) => s.won.reduce((v, w, j) => v + (side(s, i) === side(s, j) ? w : 0), 0)) : s.kind === 'briskula' ? s.score : s.score.map((v, i) => v + (s.done ? 0 : s.won[i])),
        think(s, { level, seat, random }) {
            const hand = s.hands[seat];
            if (s.passing) { const danger = c => { const st = suitOf(c), n = hand.filter(x => suitOf(x) === st).length; return (c === 10 ? 30 : c === 11 || c === 12 ? 22 - n : 0) + (st === 1 ? rankOf(c) * 1.2 : rankOf(c) * 0.7) + (n <= 3 && st !== 0 ? 5 - n : 0) + random() * (10 - level) * 1.2; }; return { pass: [...hand].sort((a, b) => danger(b) - danger(a)).slice(0, 3) }; }
            const list = legalCards(s).map(c => ({ c })); if (list.length === 1) return list[0]; const known = new Set([...hand, ...s.seen, ...(s.open !== null ? [s.open] : [])]), pool = deck(1, c => (s.kind !== 'briskula' || ![6, 7, 8].includes(rankOf(c))) && !known.has(c)).filter(c => !(s.removed || []).includes(c)), sizes = s.hands.map((h, i) => i === seat ? 0 : h.length);
            const sample = rnd => { const { hands, rest } = dealHidden(pool, sizes, (i, c) => !s.voids[i][suitOf(c)], rnd); hands[seat] = hand.slice(); return { ...s, hands, stock: rest, trick: s.trick.slice(), won: s.won.slice(), tricks: s.tricks.slice(), seen: [], voids: s.voids.map(v => v.slice()), score: null }; };
            const go = (w, c) => { if (play(w, c)) collect(w); };
            return pickBySkill(monteCarlo(list, { sample, apply: (w, m) => go(w, m.c), rollout: (w, rnd) => { let k = 0; while (!w.done && k++ < 60) go(w, quick(w, rnd)); return reward(w, seat); }, random, time: thinkTime(level, 850) }), level, s.kind === 'hearts' ? 2.5 : 5, random);
        },
    };
}
export { legalCards };
export default trickGame({
    id: 'briskula', title: 'Briškula', kind: 'briskula', description: 'The Mediterranean classic with forty cards and one trump suit. Two, three or four players.', seats: s => s?.players ?? 2,
    settings: [{ key: 'players', label: 'Players (4 play in pairs)', type: 'number', domainMin: 2, domainMax: 4, default: 2 }, { key: 'hand', label: 'Cards in hand', type: 'number', domainMin: 3, domainMax: 5, default: 3 }, { key: 'target', label: 'Won games for the match', type: 'number', domainMin: 1, domainMax: 10, default: 1 }],
    setup(s, all) { // ace 11, three 10, king 4, queen 3, jack 2
        s.points = [0, 10, 0, 0, 0, 0, 0, 0, 0, 2, 3, 4, 11]; s.power = [0, 11, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]; s.follow = false; s.teams = s.players === 4; s.removed = []; if (s.players === 3) { const i = all.findIndex(c => rankOf(c) === 0); s.removed = all.splice(i, 1); } s.hands = Array.from({ length: s.players }, () => all.splice(0, s.opts.hand)); s.open = all.splice(0, 1)[0]; s.trump = suitOf(s.open); s.stock = all; s.turn = s.round % s.players; s.message = `Player ${s.turn + 1} leads.`;
    },
    finish(s) { const by = {}; s.won.forEach((v, i) => { by[side(s, i)] = (by[side(s, i)] || 0) + v; }); const top = Math.max(...Object.values(by)), w = Object.keys(by).filter(k => by[k] === top).map(Number); if (w.length > 1) { s.message = `Equal at ${top} points, the game is replayed.`; return; } s.won.forEach((_, i) => { if (side(s, i) === w[0]) s.score[i]++; }); const who = s.teams ? `Players ${w[0] + 1} and ${w[0] + 3}` : `Player ${w[0] + 1}`, many = s.teams; s.message = `${who} ${many ? 'win' : 'wins'} with ${top} points.`; if (s.score[w[0]] >= s.target) { s.winner = w[0]; s.partner = s.teams ? w[0] + 2 : null; } },
});
