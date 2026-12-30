// Every tabletop game: legal self-play by its own computer player, no information leaks into crashes, chess move counts.
//   node --test tests/tabletop-rules.test.mjs        (GAMES=chess,go limits the list)
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import test from 'node:test';
import { makeRng } from '../renderer/tabletop/core/rng.js';
import { Engine } from '../renderer/tabletop/rules/chess.js';

const folder = new URL('../renderer/tabletop/rules/', import.meta.url), wanted = process.env.GAMES?.split(',');
const BUDGET = 5000; // ms of play per game
for (const id of readdirSync(folder).map(f => f.replace('.js', '')).filter(id => !wanted || wanted.includes(id))) {
    const { default: r } = await import(new URL(`${id}.js`, folder)); if (!r?.create) continue;
    test(`${id}: the computer only makes legal moves`, async () => {
        const settings = Object.fromEntries((r.settings || []).map(x => [x.key, x.default])); r.validate?.(settings); await r.prepare?.();
        const state = r.create(settings, 4711, { humans: [], level: 3 }), random = makeRng(99), end = performance.now() + BUDGET; let moves = 0;
        while (state.winner === null && performance.now() < end && moves < 4000) {
            const forced = r.forced?.(state); if (forced) { assert.ok(r.apply(state, forced.action, state.turn), 'the automatic step was refused'); continue; }
            if (r.tick) { for (const { seat, action } of r.tick(state, 0.25, { level: 5 })) assert.ok(r.apply(state, action, seat) || action.grab, 'the host step was refused'); moves++; continue; }
            const seat = state.turn, seen = structuredClone(state), action = r.automatic?.(state) ?? await r.think(structuredClone(r.view_for ? r.view_for(seen, seat) : seen), { level: 2, seat, settings, random });
            assert.ok(r.apply(state, structuredClone(action), seat), `illegal ${JSON.stringify(action)} after ${moves} moves`); JSON.stringify(state); moves++;
        }
        assert.ok(moves > 0);
    });
}

function fen(text) {
    const code = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 }, [rows, turn, rights, ep] = text.split(' '), board = [], castling = [-1, -1, -1, -1];
    for (const ch of rows.replaceAll('/', '')) if (/\d/.test(ch)) for (let i = 0; i < +ch; i++) board.push(0); else board.push(code[ch.toLowerCase()] * (ch === ch.toLowerCase() ? -1 : 1));
    for (const ch of rights) { if (ch === '-') continue; const white = ch === ch.toUpperCase(), row = white ? 56 : 0, king = board.indexOf(white ? 6 : -6, row), l = ch.toLowerCase(), file = l === 'k' ? 7 : l === 'q' ? 0 : l.charCodeAt(0) - 97; castling[(white ? 0 : 2) + (row + file > king ? 0 : 1)] = row + file; }
    return { board, turn: turn === 'w' ? 0 : 1, castling, ep: ep === '-' ? -1 : (8 - ep[1]) * 8 + ep.charCodeAt(0) - 97, seen: {} };
}
if (!wanted || wanted.includes('chess')) test('chess: move counts match the published values, castling and Chess960 included', () => {
    for (const [position, counts] of [['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', [20, 400, 8902]], ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -', [48, 2039, 97862]], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', [14, 191, 2812, 43238]], ['bqnb1rkr/pp3ppp/3ppn2/2p5/5P2/P2P4/NPP1P1PP/BQ1BNRKR w HFhf -', [21, 528, 12189]]]) { const e = new Engine(fen(position)); counts.forEach((n, i) => assert.equal(e.perft(i + 1), n, position)); }
});
