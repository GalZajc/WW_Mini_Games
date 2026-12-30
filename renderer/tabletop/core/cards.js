/** Playing cards as integers: suit * 13 + rank (rank 0 = two ... 12 = ace). Suits: spades, hearts, diamonds, clubs. */
import { makeRng, shuffle } from './rng.js';

export const SUITS = ['♠', '♥', '♦', '♣'], RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
export const rankOf = c => c % 13, suitOf = c => Math.floor(c / 13) % 4, isRed = c => suitOf(c) === 1 || suitOf(c) === 2;
export const cardName = c => RANKS[rankOf(c)] + SUITS[suitOf(c)];
export const deck = (copies = 1, keep = () => true) => Array.from({ length: copies * 52 }, (_, i) => i).filter(keep);
export const shuffled = (cards, seed) => shuffle(cards, makeRng(seed));
export const sorted = cards => [...cards].sort((a, b) => [1, 0, 2, 3].indexOf(suitOf(a)) - [1, 0, 2, 3].indexOf(suitOf(b)) || rankOf(a) - rankOf(b)); // red and black alternate
/** Random hands for the hidden players that respect known void suits. sizes[i] = number of cards for seat i. */
export function dealHidden(pool, sizes, allowed, random) {
    for (let attempt = 0; attempt < 30; attempt++) {
        const cards = shuffle(pool, random), hands = sizes.map(() => []); let ok = true;
        cards.sort((a, b) => sizes.reduce((n, s, i) => n + (s && allowed(i, a) ? 1 : 0), 0) - sizes.reduce((n, s, i) => n + (s && allowed(i, b) ? 1 : 0), 0)); // hardest cards first
        const rest = [];
        for (const c of cards) { const who = sizes.map((s, i) => i).filter(i => hands[i].length < sizes[i] && (attempt > 24 || allowed(i, c))); const need = sizes.reduce((n, s, i) => n + s - hands[i].length, 0); if (!need) { rest.push(c); continue; } if (!who.length) { rest.push(c); continue; } let total = who.reduce((n, i) => n + sizes[i] - hands[i].length, 0), roll = random() * total, pick = who[0]; for (const i of who) { roll -= sizes[i] - hands[i].length; if (roll <= 0) { pick = i; break; } } hands[pick].push(c); }
        ok = hands.every((h, i) => h.length === sizes[i]); if (ok) return { hands, rest };
    }
    const cards = shuffle(pool, random); return { hands: sizes.map(n => cards.splice(0, n)), rest: cards };
}
