/** Picture memory: find pairs (or larger groups). */
import { makeRng, shuffle } from '../core/rng.js';
import { MEMORY_CATALOG, MEMORY_CATEGORIES } from '../../games/classic-memory/catalog.js';

const items = category => category === 'cards' ? Array.from({ length: 52 }, (_, i) => `card-${i}`) : MEMORY_CATALOG.filter(i => category === 'mixed' || i.category === category).map(i => i.id);
const key = s => (s.moves * 2654435761) >>> 0;
export default {
    id: 'memory', title: 'Memory', group: 'Family', seats: s => s?.players ?? 2,
    description: 'Turn two cards and remember where the pictures lie. Alone or with company.',
    settings: [
        { key: 'players', label: 'Players', type: 'number', domainMin: 1, domainMax: 4, default: 2 }, { key: 'pairs', label: 'Different pictures', type: 'number', domainMin: 2, domainMax: 60, default: 10 }, { key: 'group', label: 'Equal cards to find', type: 'number', domainMin: 2, domainMax: 4, default: 2 },
        { key: 'category', label: 'Pictures', type: 'select', options: [...MEMORY_CATEGORIES, { value: 'cards', label: 'Playing cards' }], default: 'mixed' }, { key: 'scatter', label: 'Largest rotation [°]', type: 'number', domainMin: 0, domainMax: 45, default: 9 }, { key: 'delay', label: 'Show a wrong pair for [s]', type: 'number', real: true, domainMin: 0.2, domainMax: 10, default: 0.9 },
    ],
    validate(s) { const n = items(s.category).length; if (s.pairs > n) throw new Error(`This category has only ${n} pictures.`); },
    create(s, seed) { const rnd = makeRng(seed), chosen = shuffle(items(s.category), rnd).slice(0, s.pairs), cards = shuffle(chosen.flatMap(id => Array(s.group).fill(id)), rnd); return { players: s.players, group: s.group, delay: s.delay, scatter: s.scatter, seed, cards, owner: Array(cards.length).fill(-1), open: [], seen: Array(cards.length).fill(-1), order: [], score: Array(s.players).fill(0), moves: 0, turn: 0, winner: null, message: `Find ${s.pairs} groups of equal pictures.` }; },
    legal: s => s.winner !== null || s.open.length === s.group || s.bad ? [] : s.owner.flatMap((o, to) => o < 0 && !s.open.includes(to) ? [{ to }] : []),
    /** A wrong group is shown for a moment and then turned back by itself. */
    forced: s => s.bad ? { action: { close: true }, wait: s.delay } : null,
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false;
        if (a.close) { if (!s.bad) return false; s.open = []; s.bad = false; s.turn = (seat + 1) % s.players; s.message = s.players > 1 ? `Player ${s.turn + 1} turns a card.` : `${s.moves} attempts.`; return true; }
        if (s.bad || s.owner[a.to] !== -1 || s.open.includes(a.to)) return false; s.open.push(a.to); s.seen[a.to] = s.moves; const same = s.open.every(i => s.cards[i] === s.cards[s.open[0]]);
        if (!same) { s.bad = true; s.moves++; s.message = 'Not the same.'; return true; } if (s.open.length < s.group) { s.message = 'Turn another card.'; return true; }
        for (const i of s.open) s.owner[i] = seat; s.score[seat]++; s.moves++; s.open = []; s.message = s.players > 1 ? `Player ${seat + 1} found a group and continues.` : 'Found!';
        if (s.owner.every(o => o >= 0)) { const top = Math.max(...s.score), w = s.score.flatMap((v, i) => v === top ? [i] : []); s.winner = w.length > 1 ? -1 : w[0]; s.message = s.players === 1 ? `Finished in ${s.moves} attempts.` : w.length > 1 ? 'Draw.' : `Player ${w[0] + 1} wins with ${top}.`; } return true;
    },
    /** Players know only cards that have been turned at least once. */
    view_for: s => ({ ...s, seed: 0, cards: s.cards.map((c, i) => s.seen[i] >= 0 || s.owner[i] >= 0 ? c : null) }),
    scores: s => s.score,
    think(s, { level, random }) {
        // Lower levels forget cards, the longer ago the likelier.
        const recall = i => { const age = s.moves - s.seen[i], p = level >= 10 ? 1 : 0.3 + 0.07 * level - age * 0.012 * (10 - level); const h = Math.sin((i + 1) * 91.7 + key(s) % 997) * 1e4; return s.seen[i] >= 0 && (h - Math.floor(h)) < p; };
        const hidden = s.owner.flatMap((o, i) => o < 0 && !s.open.includes(i) ? [i] : []), known = new Map(); for (const i of hidden) if (recall(i)) known.set(s.cards[i], [...(known.get(s.cards[i]) || []), i]);
        const pick = list => ({ to: list[Math.floor(random() * list.length)] }), fresh = hidden.filter(i => ![...known.values()].flat().includes(i));
        if (s.open.length) { const want = known.get(s.cards[s.open[0]]); if (want?.length) return pick(want); const left = hidden.length + s.open.length, old = [...known.values()].flat(); if (level >= 8 && s.group === 2 && old.length && ((left / 2 + known.size) % 2)) return pick(old); return pick(fresh.length ? fresh : hidden); }
        for (const list of known.values()) if (list.length >= s.group) return pick(list); return pick(fresh.length ? fresh : hidden);
    },
};
