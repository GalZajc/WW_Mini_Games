import { trickGame } from './tricks.js';

export default trickGame({
    id: 'hearts', title: 'Hearts', kind: 'hearts', description: 'Avoid every heart and the queen of spades, or take them all.', seats: () => 4,
    settings: [{ key: 'target', label: 'The game ends at [points]', type: 'number', domainMin: 10, domainMax: 500, default: 50 }, { key: 'pass', label: 'Pass three cards', type: 'toggle', default: true }],
    setup(s, all) { s.hands = [0, 1, 2, 3].map(() => all.splice(0, 13)); s.opener = 39; s.first = true; const by = [1, 3, 2, 0][s.round % 4]; if (s.opts.pass && by) { s.passing = { by, cards: [null, null, null, null] }; s.turn = 0; s.message = `Pass three cards ${['', 'to the left', 'across', 'to the right'][by]}.`; } else { s.turn = s.hands.findIndex(h => h.includes(39)); s.message = `Player ${s.turn + 1} leads the two of clubs.`; } },
    finish(s) { const moon = s.won.indexOf(26); if (moon >= 0) s.score = s.score.map((v, i) => i === moon ? v : v + 26); else s.score = s.score.map((v, i) => v + s.won[i]); const m = Math.max(...s.score); s.message = moon >= 0 ? `Player ${moon + 1} shoots the moon!` : `This round: ${s.won.join(', ')}.`; if (m >= s.target) { const low = Math.min(...s.score), w = s.score.flatMap((v, i) => v === low ? [i] : []); if (w.length === 1) { s.winner = w[0]; s.message = `Player ${w[0] + 1} wins with ${low} points.`; } } },
});
