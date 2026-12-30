/** Crossword tile game with the Slovenian dictionary. The computer generates every legal move on the board. */
import { drawInt, makeRng, shuffle } from '../core/rng.js';
import { pickBySkill } from '../core/search.js';
import { LETTER_DATA, boardBonus } from '../../games/word-tiles/word-model.js';

export const LETTERS = LETTER_DATA, ALPHABET = Object.keys(LETTER_DATA).filter(l => l !== '?');
export { boardBonus };
/** Sorted list of all words, unpacked from data/words-sl.txt.gz (see tools/build-words.mjs). */
let list = null, loading = null;
async function read() {
    const url = new URL('../data/words-sl.txt.gz', import.meta.url); if (typeof window === 'undefined' && typeof importScripts === 'undefined' && !globalThis.WorkerGlobalScope) { const [fs, zlib] = await Promise.all([import('node:fs'), import('node:zlib')]); return zlib.gunzipSync(fs.readFileSync(url)).toString('utf8'); }
    return new Response((await fetch(url)).body.pipeThrough(new DecompressionStream('gzip'))).text();
}
function prepare() { return loading ||= read().then(text => { const out = []; let last = ''; for (let i = 0; i < text.length;) { const k = parseInt(text[i++], 16), from = i; for (let c; i < text.length && ((c = text.charCodeAt(i)) > 127 || c > 64 && c < 91);) i++; last = last.slice(0, k) + text.slice(from, i); out.push(last); } list = out; return list; }); }
const words = () => list;
const has = w => { let a = 0, b = list.length; while (a < b) { const m = (a + b) >> 1; if (list[m] < w) a = m + 1; else b = m; } return list[a] === w; };

const at = (s, put, r, c) => r < 0 || c < 0 || r >= s.n || c >= s.n ? null : put.get(r * s.n + c) || s.board[r * s.n + c];
function word(s, put, r, c, dr, dc) { while (at(s, put, r - dr, c - dc)) { r -= dr; c -= dc; } const out = []; while (at(s, put, r, c)) { out.push([r, c, at(s, put, r, c)]); r += dr; c += dc; } return out; }
const points = (s, put, cells) => { let sum = 0, times = 1; for (const [r, c, t] of cells) { let p = t.blank ? 0 : LETTERS[t.l][1]; if (put.has(r * s.n + c)) { const b = boardBonus(s.n, r, c); if (b === 'DL') p *= 2; if (b === 'TL') p *= 3; if (b === 'DW') times *= 2; if (b === 'TW') times *= 3; } sum += p; } return sum * times; };
/** tiles: [{ cell, l, blank }] → { score, words } or { error } */
export function judge(s, tiles, trusted = false) {
    if (!tiles.length) return { error: 'Place at least one tile.' }; const put = new Map(tiles.map(t => [t.cell, t])), rows = new Set(tiles.map(t => Math.floor(t.cell / s.n))), cols = new Set(tiles.map(t => t.cell % s.n));
    if (put.size < tiles.length || tiles.some(t => s.board[t.cell])) return { error: 'That square is taken.' }; if (rows.size > 1 && cols.size > 1) return { error: 'All tiles must lie in one line.' };
    const r = Math.floor(tiles[0].cell / s.n), c = tiles[0].cell % s.n, across = rows.size === 1 && (cols.size > 1 || word(s, put, r, c, 0, 1).length > 1), main = word(s, put, r, c, across ? 0 : 1, across ? 1 : 0);
    if (tiles.some(t => !main.some(m => m[0] * s.n + m[1] === t.cell))) return { error: 'There is a gap in the word.' }; const first = !s.board.some(Boolean), mid = (s.n * s.n - 1) / 2;
    if (first ? !put.has(mid) : main.length === tiles.length && tiles.every(t => word(s, put, Math.floor(t.cell / s.n), t.cell % s.n, across ? 1 : 0, across ? 0 : 1).length === 1)) return { error: first ? 'The first word must cover the centre.' : 'The word must touch the others.' };
    const all = [main, ...tiles.map(t => word(s, put, Math.floor(t.cell / s.n), t.cell % s.n, across ? 1 : 0, across ? 0 : 1))].filter(w => w.length > 1); if (!all.length) return { error: 'A word needs two letters.' };
    const text = all.map(w => w.map(x => x[2].l).join('')); if (!trusted) { const bad = text.filter(w => !has(w)); if (bad.length) return { error: `Not in the dictionary: ${bad.join(', ')}` }; }
    return { words: text, score: all.reduce((v, w) => v + points(s, put, w), 0) + (tiles.length === s.size ? s.bonus : 0) };
}
/** Every legal move: walks prefix ranges of the sorted word list from each possible start. */
function generate(s, rack) {
    const W = words(), n = s.n, out = [], first = !s.board.some(Boolean), mid = (n - 1) / 2, count = new Map(); for (const l of rack) count.set(l, (count.get(l) || 0) + 1);
    const bound = (lo, hi, d, code) => { while (lo < hi) { const m = (lo + hi) >> 1, w = W[m]; if (w.length <= d || w.charCodeAt(d) < code) lo = m + 1; else hi = m; } return lo; }, cross = new Map(), none = new Map();
    for (const across of [true, false]) for (let line = 0; line < n; line++) {
        const cell = k => across ? line * n + k : k * n + line, tile = k => k < 0 || k >= n ? null : s.board[cell(k)];
        const ok = Array.from({ length: n }, (_, k) => { if (tile(k)) return null; const r = Math.floor(cell(k) / n), c = cell(k) % n, dr = across ? 1 : 0, dc = across ? 0 : 1; let a = '', b = ''; for (let i = 1; at(s, none, r - dr * i, c - dc * i); i++) a = s.board[(r - dr * i) * n + c - dc * i].l + a; for (let i = 1; at(s, none, r + dr * i, c + dc * i); i++) b += s.board[(r + dr * i) * n + c + dc * i].l; if (!a && !b) return null; const id = `${a}_${b}`; if (!cross.has(id)) cross.set(id, new Set(ALPHABET.filter(l => has(a + l + b)))); return cross.get(id); });
        const anchor = Array.from({ length: n }, (_, k) => !tile(k) && (first ? cell(k) === mid * n + mid : ok[k] !== null || tile(k - 1) || tile(k + 1)));
        for (let start = 0; start < n; start++) {
            if (tile(start - 1)) continue; let reach = -1; for (let k = start, used = 0; k < n; k++) { if (!tile(k)) { used++; if (used > rack.length) break; if (anchor[k]) { reach = k; break; } } } if (reach < 0) continue;
            const walk = (k, lo, hi, d, placed, touched) => {
                if (lo >= hi) return; const t = tile(k); if (d > 1 && !t && placed.length && touched && W[lo].length === d) { const m = placed.map(p => ({ ...p })), j = judge(s, m, true); if (!j.error) out.push({ tiles: m, score: j.score, words: j.words }); } if (k >= n) return;
                if (t) { const code = t.l.charCodeAt(0), a = bound(lo, hi, d, code); walk(k + 1, a, bound(a, hi, d, code + 1), d + 1, placed, true); return; }
                if (!touched && k > reach) return; const step = (l, blank) => { if (ok[k] && !ok[k].has(l)) return; const code = l.charCodeAt(0), a = bound(lo, hi, d, code), b = bound(a, hi, d, code + 1); if (a >= b) return; const key = blank ? '?' : l; count.set(key, count.get(key) - 1); placed.push({ cell: cell(k), l, blank }); walk(k + 1, a, b, d + 1, placed, touched || anchor[k]); placed.pop(); count.set(key, count.get(key) + 1); };
                for (const [l, c] of [...count]) if (c > 0) { if (l === '?') for (const x of ALPHABET) step(x, true); else step(l, false); }
            };
            walk(start, 0, W.length, 0, [], false);
        }
    }
    return out;
}
const VOWELS = new Set('AEIOU'), keep = rack => { let v = 0, vowels = 0; const seen = new Set(); for (const l of rack) { if (l === '?') { v += 22; continue; } if (VOWELS.has(l)) vowels++; if (seen.has(l)) v -= 2.5; seen.add(l); v -= LETTERS[l][1] > 4 ? 2.5 : 0; if ('EAINRSTLO'.includes(l)) v += 0.8; } const k = rack.filter(l => l !== '?').length; return v - Math.abs(vowels - k * 0.45) * 1.6; };
const refill = (s, seat) => { while (s.racks[seat].length < s.size && s.bag.length) s.racks[seat].push(s.bag.pop()); };
export default {
    id: 'words', title: 'Word Tiles', group: 'Family', seats: s => s?.players ?? 2, hotseat: false,
    description: 'Crossing words on premium squares, checked with the Slovenian dictionary of a million forms.',
    prepare, judge,
    settings: [
        { key: 'players', label: 'Players', type: 'number', domainMin: 1, domainMax: 4, default: 2 }, { key: 'board', label: 'Board size (odd)', type: 'number', domainMin: 9, domainMax: 21, domainStep: 2, default: 15 }, { key: 'rack', label: 'Tiles on a rack', type: 'number', domainMin: 5, domainMax: 10, default: 7 }, { key: 'bonus', label: 'Bonus for a whole rack', type: 'number', domainMin: 0, domainMax: 200, default: 50 },
    ],
    validate(s) { if (s.board % 2 === 0) throw new Error('The board size must be odd.'); },
    create(s, seed) { const bag = shuffle(Object.entries(LETTERS).flatMap(([l, [n]]) => Array(n * (s.board > 17 ? 2 : 1)).fill(l)), makeRng(seed)); const st = { n: s.board, size: s.rack, bonus: s.bonus, players: s.players, rng: seed, board: Array(s.board ** 2).fill(null), bag, racks: Array.from({ length: s.players }, () => []), score: Array(s.players).fill(0), turn: 0, passes: 0, winner: null, last: null, message: 'Player 1 begins in the centre.' }; for (let i = 0; i < s.players; i++) refill(st, i); return st; },
    legal: s => s.winner !== null ? [] : [{ pass: true }],
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false; const rack = s.racks[seat]; let text;
        if (a.pass) { s.passes++; text = `Player ${seat + 1} passes.`; s.last = null; }
        else if (a.swap) { if (!a.swap.length || a.swap.length > s.bag.length) return false; const r = rack.slice(); for (const l of a.swap) { const i = r.indexOf(l); if (i < 0) return false; r.splice(i, 1); } for (const l of a.swap) s.bag.splice(drawInt(s, s.bag.length + 1), 0, l); s.racks[seat] = r; refill(s, seat); s.passes++; s.last = null; text = `Player ${seat + 1} exchanges ${a.swap.length} tiles.`; }
        else { if (!Array.isArray(a.tiles)) return false; const r = rack.slice(); for (const t of a.tiles) { const i = r.indexOf(t.blank ? '?' : t.l); if (i < 0 || !ALPHABET.includes(t.l)) return false; r.splice(i, 1); } const j = judge(s, a.tiles); if (j.error) { s.note = j.error; return false; } for (const t of a.tiles) s.board[t.cell] = { l: t.l, blank: Boolean(t.blank) }; s.racks[seat] = r; s.score[seat] += j.score; refill(s, seat); s.passes = 0; s.last = a.tiles.map(t => t.cell); text = `Player ${seat + 1}: ${j.words.join(', ')} for ${j.score}.`; }
        if (!s.racks[seat].length || s.passes >= s.players * 2) { const left = s.racks.map(r => r.reduce((v, l) => v + LETTERS[l][1], 0)); s.score = s.score.map((v, i) => v - left[i]); if (!s.racks[seat].length) s.score[seat] += left.reduce((x, y) => x + y, 0); const top = Math.max(...s.score), w = s.score.flatMap((v, i) => v === top ? [i] : []); s.winner = w.length > 1 ? -1 : w[0]; s.message = s.players === 1 ? `Finished with ${top} points.` : w.length > 1 ? 'Draw.' : `Player ${w[0] + 1} wins with ${top} points.`; }
        else { s.turn = (seat + 1) % s.players; s.message = text; } return true;
    },
    view_for: (s, seat) => ({ ...s, rng: 0, bag: s.bag.map(() => null), racks: s.racks.map((r, i) => i === seat ? r : r.map(() => null)) }),
    scores: s => s.score,
    think(s, { level, seat, random }) {
        const rack = s.racks[seat], list = generate(s, rack).map(m => { const left = rack.slice(); for (const t of m.tiles) left.splice(left.indexOf(t.blank ? '?' : t.l), 1); return { move: { tiles: m.tiles }, value: m.score + (s.bag.length ? keep(left) : left.length ? -left.length : 15) }; });
        if (!list.length) return s.bag.length >= rack.length ? { swap: rack } : { pass: true };
        // Weaker players know fewer long words and overlook good squares.
        const usable = level >= 8 ? list : list.filter(m => m.move.tiles.length <= 2 + Math.ceil(level / 2)), best = pickBySkill(usable.length ? usable : list, level, 5, random); return best;
    },
};
