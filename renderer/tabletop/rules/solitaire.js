/** Patience: Klondike, FreeCell and Spider with unlimited undo and hints. Columns hold { c, up }. */
import { deck, isRed, rankOf, shuffled, suitOf } from '../core/cards.js';

const step = c => (rankOf(c) + 1) % 13; // ace 0 ... king 12
const VARIANTS = [{ value: 'klondike', label: 'Klondike' }, { value: 'freecell', label: 'FreeCell' }, { value: 'spider', label: 'Spider' }];
const onTop = (s, under, card) => step(under) === step(card) + 1 && (s.variant === 'spider' || isRed(under) !== isRed(card));
const joined = (s, a, b) => step(a) === step(b) + 1 && (s.variant === 'spider' ? suitOf(a) === suitOf(b) : isRed(a) !== isRed(b));
/** Whether the cards from index i to the end of a column move together. */
export function run(s, col, i) { const k = s.columns[col]; if (!k[i]?.up) return false; for (let j = i; j + 1 < k.length; j++) if (!joined(s, k[j].c, k[j + 1].c)) return false; return true; }
const room = (s, toEmpty) => s.variant !== 'freecell' ? 99 : (s.cells.filter(c => c === null).length + 1) * 2 ** Math.max(0, s.columns.filter(k => !k.length).length - (toEmpty ? 1 : 0));
const cardsAt = (s, from) => from.waste ? s.waste.length ? [s.waste.at(-1)] : [] : from.cell !== undefined ? s.cells[from.cell] === null ? [] : [s.cells[from.cell]] : from.found !== undefined ? s.found[from.found] ? [s.piles[from.found].at(-1)] : [] : run(s, from.col, from.i) ? s.columns[from.col].slice(from.i).map(x => x.c) : [];
export function allowed(s, from, to) {
    const cards = cardsAt(s, from); if (!cards.length) return false;
    if (to.found !== undefined) return s.variant !== 'spider' && cards.length === 1 && from.found === undefined && suitOf(cards[0]) === to.found && step(cards[0]) === s.found[to.found];
    if (to.cell !== undefined) return s.variant === 'freecell' && cards.length === 1 && s.cells[to.cell] === null; if (to.col === undefined || to.col === from.col) return false;
    const k = s.columns[to.col]; if (cards.length > room(s, !k.length)) return false; return k.length ? k.at(-1).up && onTop(s, k.at(-1).c, cards[0]) : s.variant !== 'klondike' || step(cards[0]) === 12;
}
function move(s, from, to) {
    const cards = cardsAt(s, from); if (from.waste) s.waste.pop(); else if (from.cell !== undefined) s.cells[from.cell] = null; else if (from.found !== undefined) { s.found[from.found]--; s.piles[from.found].pop(); } else { const k = s.columns[from.col]; k.length = from.i; if (k.length) k.at(-1).up = true; }
    if (to.found !== undefined) { s.found[to.found]++; s.piles[to.found].push(cards[0]); } else if (to.cell !== undefined) s.cells[to.cell] = cards[0]; else s.columns[to.col].push(...cards.map(c => ({ c, up: true }))); if (to.col !== undefined) complete(s, to.col);
}
/** Spider: a finished suit from king to ace leaves the table. */
function complete(s, col) { if (s.variant !== 'spider') return; const k = s.columns[col], i = k.length - 13; if (i < 0 || step(k[i].c) !== 12 || !run(s, col, i)) return; const cards = k.splice(i).map(x => x.c); s.piles.push(cards.reverse()); s.done++; if (k.length) k.at(-1).up = true; }
/** The stock may be used; the spider only deals onto full columns. */
const dealable = s => (s.stock.length > 0 || s.waste.length > 0) && !(s.variant === 'spider' && s.columns.some(k => !k.length));
const core = s => ({ stock: s.stock, waste: s.waste, columns: s.columns, cells: s.cells, found: s.found, piles: s.piles, done: s.done, passes: s.passes });
export function hints(s) {
    const out = [], froms = []; if (s.waste.length) froms.push({ waste: true }); s.cells.forEach((c, cell) => { if (c !== null) froms.push({ cell }); }); s.columns.forEach((k, col) => k.forEach((x, i) => { if (run(s, col, i)) froms.push({ col, i }); })); let empty = false;
    for (const from of froms) { const cards = cardsAt(s, from), k = from.col !== undefined ? s.columns[from.col] : null; for (let f = 0; f < 4; f++) if (allowed(s, from, { found: f })) out.push({ from, to: { found: f }, value: 60 - step(cards[0]) }); empty = false;
        s.columns.forEach((t, col) => { if (!allowed(s, from, { col })) return; if (!t.length) { if (empty || from.i === 0) return; empty = true; } const opens = k && from.i > 0 && !k[from.i - 1].up, breaks = k && from.i > 0 && k[from.i - 1].up && joined(s, k[from.i - 1].c, cards[0]), fine = t.length && joined(s, t.at(-1).c, cards[0]); if (breaks && !fine) return; if (k && from.i > 0 && k[from.i - 1].up && t.length && s.variant !== 'freecell' && s.variant !== 'spider') return; out.push({ from, to: { col }, value: (opens ? 45 : 0) + (k && from.i === 0 && t.length ? 30 : 0) + (from.waste ? 20 : 0) + (from.cell !== undefined ? 25 : 0) + (fine && s.variant === 'spider' ? 15 : 0) + (t.length ? 5 : -6) + cards.length }); });
        if (s.variant === 'freecell' && from.col !== undefined && cards.length === 1) { const cell = s.cells.indexOf(null); if (cell >= 0) out.push({ from, to: { cell }, value: -10 - (k.length > 4 ? 5 : 0) }); } }
    return out.sort((a, b) => b.value - a.value);
}
const safe = s => { if (s.variant === 'spider') return null; const min = red => Math.min(...[0, 1, 2, 3].filter(f => (f === 1 || f === 2) === red).map(f => s.found[f])); for (const h of hints(s)) if (h.to.found !== undefined) { const c = cardsAt(s, h.from)[0]; if (step(c) < 2 || step(c) <= min(!isRed(c))) return h; } return null; };
export default {
    id: 'solitaire', title: 'Patience', group: 'Cards', seats: () => 1, computer: false, lan: false, hotseat: false, table: 'cards', view: 'solitaire',
    description: 'Klondike, FreeCell and Spider with free undo and hints.',
    settings: [{ key: 'variant', label: 'Game', type: 'select', options: VARIANTS, default: 'klondike' }, { key: 'draw', label: 'Klondike: cards per draw', type: 'number', domainMin: 1, domainMax: 3, default: 1 }, { key: 'suits', label: 'Spider: suits (1, 2 or 4)', type: 'number', domainMin: 1, domainMax: 4, default: 1 }, { key: 'cells', label: 'FreeCell: free cells', type: 'number', domainMin: 1, domainMax: 8, default: 4 }, { key: 'auto', label: 'Move safe cards up by itself', type: 'toggle', default: true }],
    validate(s) { if (s.suits === 3) throw new Error('Spider uses one, two or four suits.'); },
    create(s, seed) {
        const v = s.variant, all = shuffled(v === 'spider' ? Array.from({ length: 104 }, (_, i) => i % 13 + 13 * (Math.floor(i / 13) % s.suits) + 52 * Math.floor(i / 13)) : deck(), seed), columns = [];
        if (v === 'klondike') for (let k = 0; k < 7; k++) columns.push(all.splice(0, k + 1).map((c, i) => ({ c, up: i === k }))); else if (v === 'freecell') { for (let k = 0; k < 8; k++) columns.push([]); all.splice(0).forEach((c, i) => columns[i % 8].push({ c, up: true })); } else for (let k = 0; k < 10; k++) { const n = k < 4 ? 6 : 5; columns.push(all.splice(0, n).map((c, i) => ({ c, up: i === n - 1 }))); }
        return { variant: v, draw: s.draw, auto: s.auto, stock: all, waste: [], columns, cells: v === 'freecell' ? Array(s.cells).fill(null) : [], found: [0, 0, 0, 0], piles: v === 'spider' ? [] : [[], [], [], []], done: 0, passes: 0, history: [], moves: 0, turn: 0, winner: null, message: 'Good luck.' };
    },
    legal: s => s.winner !== null ? [] : [...hints(s), ...(dealable(s) ? [{ stock: true }] : [])], allowed, run, hints,
    forced: s => { if (s.winner !== null || !s.auto || s.frozen) return null; const h = safe(s); return h ? { action: { from: h.from, to: h.to, auto: true }, wait: 0.08 } : null; },
    apply(s, a) {
        if (a.undo) { const old = s.history.pop(); if (!old) return false; Object.assign(s, JSON.parse(old)); s.moves++; s.winner = null; s.frozen = true; s.message = 'Taken back.'; return true; } if (s.winner !== null) return false; const save = JSON.stringify(core(s));
        if (a.stock) { if (s.variant === 'spider') { if (!s.stock.length) return false; if (s.columns.some(k => !k.length)) { s.message = 'Fill the empty columns before dealing.'; return false; } s.columns.forEach((k, i) => { k.push({ c: s.stock.pop(), up: true }); complete(s, i); }); } else if (s.stock.length) for (let i = 0; i < s.draw && s.stock.length; i++) s.waste.push(s.stock.pop()); else if (s.waste.length) { s.stock = s.waste.reverse(); s.waste = []; s.passes++; } else return false; }
        else { if (!allowed(s, a.from, a.to)) return false; move(s, a.from, a.to); }
        s.frozen = false; if (!a.auto) s.moves++; s.history.push(save); if (s.history.length > 300) s.history.shift(); const up = s.variant === 'spider' ? s.done * 13 : s.found.reduce((x, y) => x + y, 0), all = s.variant === 'spider' ? 104 : 52; s.message = `${up} of ${all} cards are home.`; if (up === all) { s.winner = 0; s.history = []; s.message = `Solved in ${s.moves} moves.`; } return true;
    },
    result: s => ({ moves: s.moves, solved: s.winner === 0 }), scores: s => [s.moves],
    think: (s, { random }) => { const h = hints(s).filter(x => x.value > 0); if (h.length && random() < 0.9) return { from: h[0].from, to: h[0].to }; if (dealable(s)) return { stock: true }; const all = hints(s); return all.length ? { from: all[0].from, to: all[0].to } : { undo: true }; },
};
