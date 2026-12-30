/** Shedding games: Crazy Eights with a normal deck and Colour Clash with its own colourful deck. */
import { makeRng, shuffle, draw } from '../core/rng.js';
import { monteCarlo, pickBySkill, thinkTime } from '../core/search.js';
import { RANKS, SUITS } from '../core/cards.js';

/** Card: { s: suit or colour (-1 wild), v: number or action }. Actions: skip, turn, plus (draw n), wild, storm (wild + draw 4). */
const SUIT_NAMES = ['Spades', 'Hearts', 'Diamonds', 'Clubs'], COLOR_NAMES = ['Red', 'Blue', 'Gold', 'Green', 'Violet', 'Orange', 'Teal', 'Pink'];
const build = o => { const out = []; if (o.classic) { for (let d = 0; d < o.decks; d++) for (let s = 0; s < 4; s++) for (let r = 0; r < 13; r++) out.push({ s, v: RANKS[r], c: s * 13 + r, id: out.length }); return out; } for (let s = 0; s < o.colors; s++) { for (let n = 0; n <= o.high; n++) for (let k = 0; k < (n ? 2 : 1); k++) out.push({ s, v: n }); for (const v of ['skip', 'turn', 'plus']) for (let k = 0; k < o.actions; k++) out.push({ s, v }); } for (let k = 0; k < o.wilds; k++) out.push({ s: -1, v: 'wild' }, { s: -1, v: 'storm' }); out.forEach((c, i) => { c.id = i; }); return out; };
const wild = (s, c) => s.classic ? c.v === '8' : c.s < 0;
export const fits = (s, c) => { const t = s.pile.at(-1); if (s.debt) return s.stack && (c.v === 'storm' || (c.v === 'plus' && t.v === 'plus')) && (t.v !== 'storm' || c.v === 'storm'); return wild(s, c) || c.s === s.suit || (c.v === t.v && !wild(s, t)); };
const moves = (s, seat = s.turn) => { const out = []; if (s.drew !== null && !s.debt) { const c = s.hands[seat][s.drew]; if (c && fits(s, c)) wild(s, c) ? s.suits.forEach(x => out.push({ card: s.drew, suit: x })) : out.push({ card: s.drew }); out.push({ pass: true }); return out; }
    const seen = new Set(); s.hands[seat].forEach((c, card) => { const k = `${c.s}${c.v}`; if (seen.has(k) || !fits(s, c)) return; seen.add(k); if (wild(s, c)) { const own = new Set(s.hands[seat].filter(x => x.s >= 0 && x !== c).map(x => x.s)); (own.size ? [...own] : [s.suits[0]]).forEach(suit => out.push({ card, suit })); } else out.push({ card }); }); out.push({ draw: true }); return out; };
const step = (s, k = 1) => { s.turn = ((s.turn + s.dir * k) % s.players + s.players) % s.players; };
function pull(s, seat, n, rnd) { for (let i = 0; i < n; i++) { if (!s.stock.length) { if (s.pile.length < 2) return i; const t = s.pile.pop(); s.stock = shuffle(s.pile.map(c => c ?? null), rnd); s.pile = [t]; } s.hands[seat].push(s.stock.pop()); } return n; }
function act(s, a, rnd) {
    const seat = s.turn; s.last = { seat };
    if (a.pass) { s.drew = null; step(s); return; }
    if (a.draw) { const n = s.debt || 1; s.last.n = pull(s, seat, n, rnd); if (s.debt) { s.debt = 0; step(s); return; } if (!s.last.n) { s.stuck++; step(s); return; } s.stuck = 0; const c = s.hands[seat].at(-1); if (c && fits(s, c)) s.drew = s.hands[seat].length - 1; else if (s.until) return; else step(s); return; }
    const [c] = s.hands[seat].splice(a.card, 1); s.pile.push(c); s.suit = wild(s, c) ? a.suit ?? 0 : c.s; s.drew = null; s.stuck = 0; s.last.card = c; if (!s.hands[seat].length) { s.over = seat; return; }
    const v = s.classic ? (s.powers ? { 2: 'plus', J: 'turn', A: 'skip' }[c.v] : null) : c.v;
    if (v === 'plus' || v === 'storm') { s.debt += v === 'plus' ? 2 : 4; step(s); } else if (v === 'skip') step(s, 2); else if (v === 'turn') { s.dir = -s.dir; step(s, s.players === 2 ? 2 : 1); } else step(s);
}
const cost = (s, h) => h.reduce((v, c) => v + (!c ? 6 : wild(s, c) ? 50 : typeof c.v === 'number' ? c.v : s.classic ? Math.min(10, RANKS.indexOf(c.v) + 2) : 20), 0);

export function shedding({ id, title, description, classic, extra }) {
    return {
        id, title, description, group: 'Cards', view: 'shedding', table: 'cards', classic, seats: s => s?.players ?? 3, hotseat: false,
        settings: [{ key: 'players', label: 'Players', type: 'number', domainMin: 2, domainMax: 8, default: 3 }, { key: 'hand', label: 'Cards in hand', type: 'number', domainMin: 3, domainMax: 12, default: 7 }, ...extra, { key: 'until', label: 'Draw until a card fits', type: 'toggle', default: false }, { key: 'target', label: 'Play to [points], 0 for one round', type: 'number', domainMin: 0, domainMax: 1000, default: 0 }],
        validate(s) { if (build({ ...s, classic }).length < s.players * s.hand + 8) throw new Error('There are not enough cards for these hands.'); },
        suitName: (s, i) => (classic ? SUIT_NAMES : COLOR_NAMES)[i], suitMark: i => SUITS[i],
        create(s, seed) { const st = { ...s, classic, seed, round: 0, score: Array(s.players).fill(0), suits: Array.from({ length: classic ? 4 : s.colors }, (_, i) => i), winner: null, turn: 0, rng: seed }; this.deal(st); return st; },
        deal(s) { const all = shuffle(build(s), makeRng(s.seed + s.round * 7717)); s.hands = Array.from({ length: s.players }, () => all.splice(0, s.hand)); let k = all.findIndex(c => !wild(s, c) && (classic || typeof c.v === 'number')); s.pile = all.splice(k, 1); s.stock = all; s.suit = s.pile[0].s; s.dir = 1; s.debt = 0; s.drew = null; s.stuck = 0; s.over = null; s.last = null; s.turn = s.round % s.players; s.message = `Player ${s.turn + 1} begins.`; },
        legal: s => s.winner !== null || s.over !== null ? [] : moves(s),
        forced: s => s.over !== null && s.winner === null ? { action: { next: true }, wait: 2.6 } : null,
        apply(s, a, seat) {
            if (s.winner !== null || seat !== s.turn) return false; if (s.over !== null) { if (!a.next) return false; s.round++; this.deal(s); return true; }
            if (a.card !== undefined) { const c = s.hands[seat][a.card]; if (!c || !fits(s, c) || (s.drew !== null && a.card !== s.drew)) return false; if (wild(s, c) && !s.suits.includes(a.suit)) return false; } else if (a.pass ? s.drew === null : !(a.draw && s.drew === null)) return false;
            act(s, a, () => draw(s)); const who = `Player ${seat + 1}`;
            if (s.stuck > s.players) s.over = s.hands.map(h => cost(s, h)).reduce((b, v, i, l) => v < l[b] ? i : b, 0);
            if (s.over !== null) { const gain = s.hands.reduce((v, h) => v + cost(s, h), 0); s.score[s.over] += gain; s.turn = s.over; s.message = `Player ${s.over + 1} is out and scores ${gain}.`; if (s.score[s.over] >= Math.max(1, s.target)) { s.winner = s.over; s.message = `Player ${s.over + 1} wins${s.target ? ` with ${s.score[s.over]} points` : ''}.`; } return true; }
            s.message = a.draw ? `${who} draws ${s.last.n > 1 ? `${s.last.n} cards` : 'a card'}.` : s.debt ? `Player ${s.turn + 1} must draw ${s.debt}${s.stack ? ' or add to it' : ''}.` : wild(s, s.pile.at(-1)) && a.card !== undefined ? `${who} asks for ${this.suitName(s, s.suit).toLowerCase()}.` : `Player ${s.turn + 1} to move.`; return true;
        },
        view_for: (s, seat) => ({ ...s, seed: 0, rng: 0, stock: s.stock.map(() => null), hands: s.hands.map((h, i) => i === seat ? h : h.map(() => null)) }),
        scores: s => s.target ? s.score : s.hands.map(h => h.length),
        think(s, { level, seat, random }) {
            const list = moves(s); if (list.length === 1) return list[0]; const pool = build(s); for (const c of [...s.hands[seat], ...s.pile]) { const i = pool.findIndex(x => x.s === c.s && x.v === c.v); if (i >= 0) pool.splice(i, 1); }
            const sample = rnd => { const p = shuffle(pool, rnd); return { ...s, hands: s.hands.map((h, i) => i === seat ? h.slice() : p.splice(0, h.length)), stock: p, pile: s.pile.slice(-1), suits: s.suits, score: 0 }; };
            const rollout = (w, rnd) => { let k = 0; while (w.over === null && k++ < 160) { const o = moves(w); let best = null, top = -Infinity; const h = w.hands[w.turn]; for (const m of o) { let v = rnd() * 2; if (m.card !== undefined) { const c = h[m.card]; v += 6 + (wild(w, c) ? h.length > 3 ? -4 : 3 : typeof c.v === 'number' ? c.v * 0.1 : 2.5) + h.filter(x => x && x.s === (m.suit ?? c.s)).length * 0.6; } if (v > top) { top = v; best = m; } } act(w, best, rnd); } const own = cost(w, w.hands[seat]); return w.over === seat ? 60 + w.hands.reduce((v, h) => v + cost(w, h), 0) * 0.3 : -own * 0.5 - 20 - w.hands[seat].length * 3; };
            return pickBySkill(monteCarlo(list, { sample, apply: (w, m) => act(w, m, random), rollout, random, time: thinkTime(level, 650) }), level, 9, random);
        },
    };
}
export default shedding({ id: 'eights', title: 'Crazy Eights', classic: true, description: 'Match suit or rank; an eight fits always and names the suit.', extra: [{ key: 'decks', label: 'Decks', type: 'number', domainMin: 1, domainMax: 3, default: 1 }, { key: 'powers', label: 'Twos, jacks and aces act', type: 'toggle', default: true }, { key: 'stack', label: 'Drawing cards can be stacked', type: 'toggle', default: true }] });
