/** Blackjack against the dealer. Basic strategy is available as advice. */
import { deck, rankOf, shuffled } from '../core/cards.js';

const worth = c => rankOf(c) === 12 ? 11 : Math.min(10, rankOf(c) + 2);
export function total(cards) { let v = cards.reduce((a, c) => a + worth(c), 0), aces = cards.filter(c => rankOf(c) === 12).length; while (v > 21 && aces) { v -= 10; aces--; } return { v, soft: aces > 0 }; }
const natural = h => h.cards.length === 2 && !h.split && total(h.cards).v === 21;
const next = s => { if (!s.shoe.length) { s.shoe = shuffled(deck(s.decks), s.seed + ++s.shoes * 101); } return s.shoe.pop(); };
/** Textbook decision for the hand against the dealer's open card. */
export function advise(s) {
    const h = s.hands[s.at], { v, soft } = total(h.cards), d = worth(s.dealer[0]), two = h.cards.length === 2, dbl = two && s.chips >= h.bet;
    if (two && worth(h.cards[0]) === worth(h.cards[1]) && s.chips >= h.bet && s.hands.length < 4) { const p = worth(h.cards[0]); if (p === 11 || p === 8 || (p === 9 && ![7, 10, 11].includes(d)) || (p === 7 && d <= 7) || (p === 6 && d <= 6) || ((p === 2 || p === 3) && d <= 7) || (p === 4 && (d === 5 || d === 6))) return 'split'; }
    if (soft) { if (dbl && ((v === 18 && d >= 3 && d <= 6) || (v === 17 && d >= 3 && d <= 6) || ((v === 15 || v === 16) && d >= 4 && d <= 6) || ((v === 13 || v === 14) && (d === 5 || d === 6)))) return 'double'; return v >= 19 || (v === 18 && d <= 8) ? 'stand' : 'hit'; }
    if (dbl && ((v === 11 && d < 11) || (v === 10 && d < 10) || (v === 9 && d >= 3 && d <= 6))) return 'double'; return v >= 17 || (v >= 13 && d <= 6) || (v === 12 && d >= 4 && d <= 6) ? 'stand' : 'hit';
}
export default {
    id: 'blackjack', title: 'Blackjack', group: 'Cards', seats: () => 1, computer: false, lan: false, hotseat: false, table: 'cards',
    description: 'Beat the dealer to twenty-one. Split, double and ask for textbook advice.',
    settings: [{ key: 'decks', label: 'Decks in the shoe', type: 'number', domainMin: 1, domainMax: 8, default: 6 }, { key: 'soft', label: 'Dealer draws on soft 17', type: 'toggle', default: false }, { key: 'chips', label: 'Starting chips', type: 'number', domainMin: 10, domainMax: 100000, default: 500 }, { key: 'goal', label: 'Chips to win the game', type: 'number', domainMin: 20, domainMax: 1000000, default: 1500 }],
    validate(s) { if (s.goal <= s.chips) throw new Error('The goal must be higher than the starting chips.'); },
    create: (s, seed) => ({ decks: s.decks, soft: s.soft, goal: s.goal, seed, shoes: 0, shoe: shuffled(deck(s.decks), seed), chips: s.chips, bet: Math.max(1, Math.round(s.chips / 20)), phase: 'bet', hands: [], dealer: [], at: 0, hole: true, turn: 0, winner: null, result: null, message: 'Place your bet.' }),
    legal: s => s.winner !== null ? [] : s.phase === 'bet' ? [{ deal: Math.min(s.bet, s.chips) }] : s.phase === 'play' ? [{ hit: true }, { stand: true }] : [],
    forced: s => s.phase === 'dealer' ? { action: { dealer: true }, wait: 0.65 } : null,
    advise,
    apply(s, a) {
        if (s.winner !== null) return false; const h = s.hands[s.at], on = () => { while (s.at < s.hands.length && (s.hands[s.at].done || total(s.hands[s.at].cards).v >= 21)) s.at++; if (s.at >= s.hands.length) { s.phase = 'dealer'; s.message = 'The dealer plays.'; } };
        if (a.deal !== undefined) {
            const bet = Math.round(Number(a.deal)); if (s.phase !== 'bet' || !(bet >= 1 && bet <= s.chips)) return false; if (s.shoe.length < s.decks * 13) s.shoe = shuffled(deck(s.decks), s.seed + ++s.shoes * 101);
            s.bet = bet; s.chips -= bet; s.hands = [{ cards: [next(s)], bet }]; s.dealer = [next(s)]; s.hands[0].cards.push(next(s)); s.dealer.push(next(s)); s.at = 0; s.hole = true; s.phase = 'play'; s.result = null; s.message = 'Your move.'; if (natural(s.hands[0]) || total(s.dealer).v === 21) { s.phase = 'dealer'; } return true;
        }
        if (s.phase === 'play') {
            if (a.hit) h.cards.push(next(s)); else if (a.stand) h.done = true; else if (a.double) { if (h.cards.length !== 2 || s.chips < h.bet) return false; s.chips -= h.bet; h.bet *= 2; h.cards.push(next(s)); h.done = true; }
            else if (a.split) { if (h.cards.length !== 2 || worth(h.cards[0]) !== worth(h.cards[1]) || s.chips < h.bet || s.hands.length > 3) return false; s.chips -= h.bet; const c = h.cards.pop(), ace = rankOf(c) === 12; h.split = true; h.cards.push(next(s)); s.hands.splice(s.at + 1, 0, { cards: [c, next(s)], bet: h.bet, split: true, done: ace }); if (ace) h.done = true; } else return false; on(); return true;
        }
        if (!a.dealer || s.phase !== 'dealer') return false;
        if (s.hole) { s.hole = false; if (s.hands.every(x => total(x.cards).v > 21 || natural(x))) return this.settle(s); return true; }
        const d = total(s.dealer); if (d.v < 17 || (d.v === 17 && d.soft && s.soft)) { s.dealer.push(next(s)); return true; } return this.settle(s);
    },
    settle(s) {
        const d = total(s.dealer).v, bj = s.dealer.length === 2 && d === 21; let gain = 0; s.result = s.hands.map(h => { const v = total(h.cards).v, n = natural(h); let pay = 0, text = 'lost'; if (v > 21) text = 'bust'; else if (n && !bj) { pay = h.bet * 2.5; text = 'blackjack'; } else if (bj && !n) text = 'lost'; else if (d > 21 || v > d) { pay = h.bet * 2; text = 'won'; } else if (v === d) { pay = h.bet; text = 'push'; } s.chips += Math.floor(pay); gain += Math.floor(pay) - h.bet; return text; });
        s.phase = 'bet'; s.message = `${gain > 0 ? `You win ${gain}` : gain < 0 ? `You lose ${-gain}` : 'Your bet comes back'}. Dealer ${bj ? 'has blackjack' : d > 21 ? 'is bust' : `has ${d}`}.`; if (s.chips < 1) { s.winner = -1; s.message = 'Your chips are gone.'; } else if (s.chips >= s.goal) { s.winner = 0; s.message = `You leave the table with ${s.chips} chips.`; } return true;
    },
    scores: s => [s.chips], think: s => s.phase === 'bet' ? { deal: Math.min(s.bet, s.chips) } : { [advise(s)]: true },
};
