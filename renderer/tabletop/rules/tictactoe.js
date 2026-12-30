/** Tic-tac-toe on any grid, also with several layers in 3D; Gomoku is the same game on a big board. */
import { LineEngine, cachedLines, findLine } from '../core/lines.js';

export function lineGame({ id, title, description, names, defaults, view = 'tictactoe', look }) {
    const D = defaults;
    return {
        id, title, view, look, group: 'Board', seats: () => 2, sides: true, names, description,
        settings: [
            { key: 'columns', label: 'Columns', type: 'number', domainMin: 2, domainMax: 30, default: D[0] },
            { key: 'rows', label: 'Rows', type: 'number', domainMin: 2, domainMax: 30, default: D[1] },
            { key: 'layers', label: 'Layers (3D)', type: 'number', domainMin: 1, domainMax: 8, default: D[2] },
            { key: 'length', label: 'In a line to win', type: 'number', domainMin: 2, domainMax: 30, default: D[3] },
        ],
        validate(s) {
            if (s.length > Math.max(s.columns, s.rows, s.layers)) throw new Error('The winning line does not fit on the board.');
            if (s.columns * s.rows * s.layers > 1200) throw new Error('Use at most 1200 cells in total.');
        },
        create: s => ({ columns: s.columns, rows: s.rows, layers: s.layers, k: s.length, board: Array(s.columns * s.rows * s.layers).fill(0), turn: 0, winner: null, line: null, last: null, message: `${names[0]} to move.` }),
        legal: s => s.winner !== null ? [] : s.board.flatMap((v, to) => v ? [] : [{ to }]),
        apply(s, a, seat) {
            if (s.winner !== null || seat !== s.turn || s.board[a.to] !== 0) return false;
            s.board[a.to] = seat + 1; s.last = a.to; s.line = findLine(s.board, cachedLines(s.columns, s.rows, s.layers, s.k), seat + 1);
            if (s.line) { s.winner = seat; s.message = `${names[seat]} wins.`; } else if (!s.board.includes(0)) { s.winner = -1; s.message = 'Draw.'; } else { s.turn = 1 - seat; s.message = `${names[s.turn]} to move.`; }
            return true;
        },
        think(s, { level, random }) {
            const lines = cachedLines(s.columns, s.rows, s.layers, s.k);
            if (s.board.every(v => !v)) { const c = Math.floor(s.columns / 2), r = Math.floor(s.rows / 2), l = Math.floor(s.layers / 2); return { to: (l * s.rows + r) * s.columns + c }; }
            return { to: new LineEngine(s.board.length, lines, s.k, s.board).choose(s.turn, level, random, 2200) };
        },
    };
}

export default lineGame({ id: 'tictactoe', title: 'Tic-Tac-Toe', names: ['Crosses', 'Rings'], defaults: [3, 3, 1, 3], look: 'marks', description: 'From the classic 3 × 3 to huge grids and three-dimensional towers.' });
