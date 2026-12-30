import { lineGame } from './tictactoe.js';

export default lineGame({ id: 'gomoku', title: 'Gomoku', names: ['Black', 'White'], defaults: [15, 15, 1, 5], look: 'stones', description: 'Five stones in a row on a Go board. Any size, any length.' });
