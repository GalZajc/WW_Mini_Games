import { trickGame } from './tricks.js';
import { suitOf } from '../core/cards.js';

export default trickGame({
    id: 'whist', title: 'Whist', kind: 'whist', description: 'Two pairs, thirteen tricks and a turned-up trump suit. Everything above six counts.', seats: () => 4,
    settings: [{ key: 'target', label: 'Play to [points]', type: 'number', domainMin: 1, domainMax: 50, default: 7 }],
    setup(s, all) { s.hands = [0, 1, 2, 3].map(() => all.splice(0, 13)); s.teams = true; const dealer = (s.round + 3) % 4; s.shown = s.hands[dealer].at(-1); s.trump = suitOf(s.shown); s.turn = (dealer + 1) % 4; s.message = `Trumps are ${['spades', 'hearts', 'diamonds', 'clubs'][s.trump]}. Player ${s.turn + 1} leads.`; },
    finish(s) { const a = s.won[0] + s.won[2], w = a > 6 ? 0 : 1, n = (w ? 13 - a : a) - 6; s.score[w] += n; s.score[w + 2] += n; s.message = `Players ${w + 1} and ${w + 3} score ${n}.`; if (s.score[w] >= s.target) { s.winner = w; s.partner = w + 2; s.message = `Players ${w + 1} and ${w + 3} win ${s.score[w]} : ${s.score[1 - w]}.`; } },
});
