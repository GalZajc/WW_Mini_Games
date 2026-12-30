/** No-limit Texas Hold'em. The computer estimates its winning chance by simulation and plays pot odds with some bluffing. */
import { cardName, deck, rankOf, shuffled, suitOf } from '../core/cards.js';
import { slipChance, thinkTime } from '../core/search.js';

const HANDS = ['High card', 'A pair', 'Two pairs', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
/** Comparable value of the best five of up to seven cards. */
export function rate(cards) {
    const n = Array(13).fill(0), suits = [[], [], [], []]; for (const c of cards) { n[rankOf(c)]++; suits[suitOf(c)].push(rankOf(c)); }
    const run = has => { let k = 0; for (let r = 12; r >= -1; r--) { if (has(r < 0 ? 12 : r)) { if (++k === 5) return r + 4; } else k = 0; } return -1; }, pack = (kind, ...r) => { let v = kind; for (let i = 0; i < 5; i++) v = v * 13 + (r[i] ?? 0); return v; };
    const fl = suits.find(s => s.length > 4); if (fl) { const s = run(r => fl.includes(r)); if (s >= 0) return pack(8, s); }
    const of = [[], [], [], [], []]; for (let r = 12; r >= 0; r--) of[Math.min(4, n[r])].push(r); const high = (skip, k) => { const out = []; for (let r = 12; r >= 0 && out.length < k; r--) if (n[r] && !skip.includes(r)) out.push(r); return out; };
    if (of[4].length) return pack(7, of[4][0], ...high([of[4][0]], 1)); if (of[3].length && (of[3].length > 1 || of[2].length)) return pack(6, of[3][0], Math.max(of[3][1] ?? -1, of[2][0] ?? -1)); if (fl) return pack(5, ...fl.sort((a, b) => b - a).slice(0, 5));
    const st = run(r => n[r] > 0); if (st >= 0) return pack(4, st); if (of[3].length) return pack(3, of[3][0], ...high([of[3][0]], 2)); if (of[2].length > 1) return pack(2, of[2][0], of[2][1], ...high(of[2].slice(0, 2), 1)); if (of[2].length) return pack(1, of[2][0], ...high([of[2][0]], 3)); return pack(0, ...high([], 5));
}
export const handName = v => HANDS[Math.floor(v / 13 ** 5)];
const alive = s => s.in.flatMap((v, i) => v ? [i] : []), after = (s, i, ok) => { for (let k = 1; k <= s.players; k++) { const j = (i + k) % s.players; if (ok(j)) return j; } return -1; };
const pay = (s, i, n) => { const x = Math.min(n, s.chips[i]); s.chips[i] -= x; s.bets[i] += x; s.total[i] += x; return x; }, pot = s => s.total.reduce((a, b) => a + b, 0);
function street(s) { s.bets.fill(0); s.high = 0; s.raise = s.big; s.acted.fill(false); s.stage++; if (s.stage === 1) s.board.push(s.deck.pop(), s.deck.pop(), s.deck.pop()); else if (s.stage < 4) s.board.push(s.deck.pop()); s.turn = after(s, s.button, i => s.in[i] && s.chips[i] > 0); }
const label = (s, i) => `Player ${i + 1}`;
function showdown(s) {
    const live = alive(s), gains = Array(s.players).fill(0), show = live.length > 1; let text;
    if (!show) { gains[live[0]] = pot(s); text = `${label(s, live[0])} takes ${pot(s)}.`; } else {
        const v = live.map(i => rate([...s.hands[i], ...s.board])), value = Object.fromEntries(live.map((i, k) => [i, v[k]])), levels = [...new Set(s.total.filter(x => x))].sort((a, b) => a - b); let prev = 0;
        for (const l of levels) { const share = s.total.reduce((sum, t) => sum + Math.max(0, Math.min(t, l) - prev), 0), can = live.filter(i => s.total[i] >= l), top = Math.max(...can.map(i => value[i])), w = can.filter(i => value[i] === top); if (w.length) { w.forEach(i => { gains[i] += Math.floor(share / w.length); }); gains[w[0]] += share % w.length; } prev = l; }
        const best = live.reduce((a, b) => value[b] > value[a] ? b : a); s.names = Object.fromEntries(live.map(i => [i, handName(value[i])])); const winners = live.filter(i => value[i] === value[best]); text = winners.length > 1 ? `Split pot, ${handName(value[best]).toLowerCase()}.` : `${label(s, best)} wins ${gains[best]} with ${handName(value[best]).toLowerCase()}.`;
    }
    gains.forEach((g, i) => { s.chips[i] += g; }); s.gains = gains; s.show = show; s.phase = 'done'; s.message = text; const rich = s.chips.flatMap((c, i) => c > 0 ? [i] : []); s.out = s.chips.map(c => c <= 0); if (rich.length === 1) { s.winner = rich[0]; s.message = `${text} ${label(s, rich[0])} wins the table.`; }
}
/** Winning chance against `foes` random hands; `strength` narrows their hands to better ones. */
export function equity(hand, board, foes, random, time, strength = 0) {
    const known = new Set([...hand, ...board]), rest = deck(1, c => !known.has(c)), end = performance.now() + time; let win = 0, n = 0; const good = (a, b) => { const x = rankOf(a), y = rankOf(b); return (x === y ? 20 + x * 3 : x + y + (suitOf(a) === suitOf(b) ? 3 : 0) + (Math.abs(x - y) < 3 ? 2 : 0)) / 34; };
    while ((n & 31) || performance.now() < end) {
        n++; let left = rest.length; const take = () => { const i = Math.floor(random() * left--), c = rest[i]; rest[i] = rest[left]; rest[left] = c; return c; }, hands = [];
        for (let f = 0; f < foes; f++) { let a = take(), b = take(); for (let t = 0; t < 3 && good(a, b) < strength * random() * 1.3; t++) { left += 2; a = take(); b = take(); } hands.push([a, b]); }
        const all = board.slice(); while (all.length < 5) all.push(take()); const me = rate([...hand, ...all]); let best = true, ties = 1; for (const h of hands) { const v = rate([...h, ...all]); if (v > me) { best = false; break; } if (v === me) ties++; } if (best) win += 1 / ties;
        if (n > 60000) break;
    }
    return win / n;
}
export default {
    id: 'holdem', title: "Texas Hold'em", group: 'Cards', seats: s => s?.players ?? 4, hotseat: false, table: 'cards',
    description: 'No-limit poker with side pots. Computers count the odds and sometimes bluff.',
    settings: [{ key: 'players', label: 'Players', type: 'number', domainMin: 2, domainMax: 8, default: 4 }, { key: 'chips', label: 'Starting chips', type: 'number', domainMin: 20, domainMax: 1000000, default: 1000 }, { key: 'big', label: 'Big blind', type: 'number', domainMin: 2, domainMax: 10000, default: 20 }, { key: 'grow', label: 'Blinds double every [hands], 0 never', type: 'number', domainMin: 0, domainMax: 100, default: 12 }],
    validate(s) { if (s.big * 4 > s.chips) throw new Error('Start with at least four big blinds.'); },
    create(s, seed) { const st = { ...s, base: s.big, seed, round: 0, chips: Array(s.players).fill(s.chips), out: Array(s.players).fill(false), button: s.players - 1, winner: null, turn: 0 }; this.deal(st); return st; },
    deal(s) {
        const n = s.players, has = i => s.chips[i] > 0; s.big = s.base * (s.grow ? 2 ** Math.floor(s.round / s.grow) : 1); s.deck = shuffled(deck(), s.seed + s.round * 4481); s.button = after(s, s.button, has); s.in = s.chips.map(c => c > 0); s.hands = s.in.map(v => v ? [s.deck.pop(), s.deck.pop()] : []);
        Object.assign(s, { board: [], bets: Array(n).fill(0), total: Array(n).fill(0), acted: Array(n).fill(false), stage: 0, phase: 'play', show: false, gains: null, names: {}, last: null, raise: s.big }); const two = s.in.filter(Boolean).length === 2, sb = two ? s.button : after(s, s.button, has), bb = after(s, sb, has); pay(s, sb, Math.floor(s.big / 2)); pay(s, bb, s.big); s.high = s.big; s.turn = after(s, bb, i => s.in[i] && s.chips[i] > 0); s.message = `${label(s, s.turn)} to act.`;
    },
    limits: (s, i = s.turn) => { const call = Math.min(s.chips[i], s.high - s.bets[i]), max = s.bets[i] + s.chips[i], min = Math.min(max, s.high + s.raise); return { call, min, max, can: max > s.high }; },
    legal: s => s.winner !== null || s.phase !== 'play' ? [] : [{ fold: true }, { call: true }],
    forced: s => s.winner !== null ? null : s.phase === 'done' ? { action: { next: true }, wait: s.show ? 4 : 1.8 } : s.phase === 'run' ? { action: { run: true }, wait: 1.1 } : null,
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false; if (s.phase === 'done') { if (!a.next) return false; s.round++; this.deal(s); return true; }
        if (s.phase === 'run') { if (!a.run) return false; if (s.stage < 3) { street(s); s.phase = 'run'; s.turn = seat; } else showdown(s); return true; }
        const { call, min, max } = this.limits(s, seat); s.last = { seat }; let text;
        if (a.fold) { s.in[seat] = false; text = 'folds'; s.last.act = 'Fold'; } else if (a.call) { pay(s, seat, call); text = call ? `calls ${call}` : 'checks'; s.last.act = call ? `Call ${call}` : 'Check'; }
        else { const to = Math.round(Number(a.raise)); if (!(to > s.high && to <= max) || (to < min && to !== max)) return false; s.raise = Math.max(s.raise, to - s.high); pay(s, seat, to - s.bets[seat]); s.high = to; s.acted.fill(false); text = `raises to ${to}`; s.last.act = s.chips[seat] ? `Raise ${to}` : 'All in'; }
        s.acted[seat] = true; s.message = `${label(s, seat)} ${text}.`; const live = alive(s); if (live.length === 1) { showdown(s); return true; }
        const next = after(s, seat, i => s.in[i] && s.chips[i] > 0 && (!s.acted[i] || s.bets[i] < s.high)); if (next >= 0) { s.turn = next; return true; }
        const rich = live.filter(i => s.chips[i] > 0); if (s.stage === 3) showdown(s); else if (rich.length < 2) s.phase = 'run'; else street(s); return true;
    },
    view_for: (s, seat) => ({ ...s, seed: 0, deck: s.deck.map(() => null), hands: s.hands.map((h, i) => i === seat || s.show && s.in[i] ? h : h.map(() => null)) }),
    scores: s => s.chips, pot, cardName,
    think(s, { level, seat, random }) {
        const { call, min, max, can } = this.limits(s, seat), foes = alive(s).length - 1, p = pot(s), odds = call / (p + call), press = s.high > s.big ? Math.min(0.75, 0.3 + (s.high - s.bets[seat]) / (p + 1) * 0.4) : 0.15; let e = equity(s.hands[seat], s.board, foes, random, thinkTime(level, 350), press);
        e += (random() - 0.5) * 0.05 * (11 - level) * 0.6; const fair = 1 / (foes + 1), slip = random() < slipChance(level) * 0.5, bet = f => ({ raise: Math.max(min, Math.min(max, Math.round((s.high + (p + call) * f) / 5) * 5 || min)) }), late = after(s, seat, i => s.in[i] && !s.acted[i] && s.chips[i] > 0) < 0;
        if (slip) return e > odds * 0.7 || !call ? { call: true } : random() < 0.4 ? { call: true } : { fold: true };
        if (can && e > Math.max(0.55, fair * 1.55) && random() < 0.86) return e > 0.86 && random() < 0.3 ? { raise: max } : bet(0.45 + random() * 0.5 + (e > 0.75 ? 0.25 : 0)); if (can && !call && (e > fair * 1.25 ? random() < 0.45 : late && random() < 0.17 + level * 0.008)) return bet(0.4 + random() * 0.3); if (can && call && s.stage && random() < 0.035 && call < s.chips[seat] * 0.2) return bet(0.8);
        if (!call) return { call: true }; return e > odds + 0.03 + (call > s.chips[seat] * 0.5 ? 0.05 : 0) ? { call: true } : { fold: true };
    },
};
