/** War: pure chance, turned round by round. */
import { deck, rankOf, shuffled } from '../core/cards.js';
import { draw } from '../core/rng.js';
import { shuffle } from '../core/rng.js';

export default {
    id: 'war', title: 'War', group: 'Cards', seats: () => 2, computer: true, sides: false, table: 'cards',
    description: 'The higher card takes the trick, equal cards mean war. No decisions, just suspense.',
    settings: [{ key: 'hidden', label: 'Face-down cards in a war', type: 'number', domainMin: 0, domainMax: 5, default: 3 }, { key: 'rounds', label: 'Round limit, 0 for none', type: 'number', domainMin: 0, domainMax: 5000, default: 150 }],
    create: (s, seed) => { const d = shuffled(deck(), seed); return { hidden: s.hidden, limit: s.rounds, rng: seed, piles: [d.slice(0, 26), d.slice(26)], table: [[], []], round: 0, taker: null, turn: 0, winner: null, message: 'Turn the next cards.' }; },
    legal: s => s.winner === null ? [{ next: true }] : [],
    forced: s => s.taker !== null ? { action: { collect: true }, wait: 0.75 } : s.war ? { action: { next: true }, wait: 0.7 } : null,
    apply(s, a) {
        if (s.winner !== null) return false; const stop = text => { const [x, y] = s.piles.map(p => p.length); s.winner = x === y ? -1 : x > y ? 0 : 1; s.message = `${text} ${x} : ${y}.`; };
        if (a.collect) { if (s.taker === null) return false; s.piles[s.taker].unshift(...shuffle(s.table.flat().map(c => c.c), () => draw(s))); s.table = [[], []]; s.taker = null; s.round++; const out = s.piles.findIndex(p => !p.length); if (out >= 0) stop(`Player ${out + 1} has no cards left.`); else if (s.limit && s.round >= s.limit) stop(`${s.limit} rounds are over.`); else s.message = 'Turn the next cards.'; return true; }
        if (!a.next || s.taker !== null) return false;
        for (const i of [0, 1]) { if (s.war) for (let k = 0; k < s.hidden && s.piles[i].length > 1; k++) s.table[i].push({ c: s.piles[i].pop(), up: false }); if (s.piles[i].length) s.table[i].push({ c: s.piles[i].pop(), up: true }); }
        const [x, y] = s.table.map(t => rankOf(t.at(-1).c)); s.war = x === y && s.piles.every(p => p.length); if (s.war) s.message = 'War!'; else { s.taker = x === y ? (s.piles[0].length > s.piles[1].length ? 0 : 1) : x > y ? 0 : 1; s.message = `Player ${s.taker + 1} takes ${s.table.flat().length} cards.`; } return true;
    },
    scores: s => s.piles.map(p => p.length), think: () => ({ next: true }),
};
