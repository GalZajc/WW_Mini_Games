/** Code breaking with coloured pegs. Both sides race to crack their own secret. */
import { draw } from '../core/rng.js';
import { slipChance } from '../core/search.js';

const N = 12;
/** [right place, right colour elsewhere] */
export function judge(code, guess) { let black = 0; const a = Array(N).fill(0), b = Array(N).fill(0); for (let i = 0; i < code.length; i++) if (code[i] === guess[i]) black++; else { a[code[i]]++; b[guess[i]]++; } let white = 0; for (let c = 0; c < N; c++) white += Math.min(a[c], b[c]); return [black, white]; }
const make = (rnd, s) => { if (s.repeat) return Array.from({ length: s.pegs }, () => Math.floor(rnd() * s.colors)); const pool = Array.from({ length: s.colors }, (_, i) => i), out = []; while (out.length < s.pegs) out.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]); return out; };
/** Codes consistent with all answers: complete list when small, a random sample otherwise. */
function consistent(s, rows, random, limit) {
    const total = s.colors ** s.pegs, fits = g => rows.every(r => { const [b, w] = judge(g, r.guess); return b === r.answer[0] && w === r.answer[1]; }), out = [];
    if (total <= 60000) { for (let i = 0; i < total; i++) { let v = i; const g = Array(s.pegs); for (let k = 0; k < s.pegs; k++) { g[k] = v % s.colors; v = Math.floor(v / s.colors); } if (!s.repeat && new Set(g).size < s.pegs) continue; if (fits(g)) out.push(g); } return out; }
    // Local search towards codes that explain every answer.
    const end = performance.now() + 900, seen = new Set(), cost = g => rows.reduce((v, r) => { const [b, w] = judge(g, r.guess); return v + 2 * Math.abs(b - r.answer[0]) + Math.abs(b + w - r.answer[0] - r.answer[1]); }, 0);
    while (performance.now() < end && out.length < limit) { let g = make(random, s), c = cost(g); for (let t = 0; t < 400 && c; t++) { const h = g.slice(), i = Math.floor(random() * s.pegs); if (random() < 0.5) { const j = Math.floor(random() * s.pegs); [h[i], h[j]] = [h[j], h[i]]; } else { const v = Math.floor(random() * s.colors); if (!s.repeat && h.includes(v)) h[h.indexOf(v)] = h[i]; h[i] = v; } const d = cost(h); if (d <= c || random() < Math.exp((c - d) / 0.35)) { g = h; c = d; } } if (!c && !seen.has(g.join())) { seen.add(g.join()); out.push(g); } }
    return out;
}
export default {
    id: 'codebreaker', title: 'Code Breaker', group: 'Family', seats: s => s?.players ?? 2, hotseat: true,
    description: 'Deduce the hidden row of colours from black and white pins, alone or in a race.',
    settings: [
        { key: 'players', label: 'Players (1 or 2)', type: 'number', domainMin: 1, domainMax: 2, default: 2 }, { key: 'pegs', label: 'Pegs in the code', type: 'number', domainMin: 3, domainMax: 8, default: 4 },
        { key: 'colors', label: 'Colours', type: 'number', domainMin: 3, domainMax: N, default: 6 }, { key: 'guesses', label: 'Guesses', type: 'number', domainMin: 4, domainMax: 20, default: 10 }, { key: 'repeat', label: 'Colours may repeat', type: 'toggle', default: true },
    ],
    validate(s) { if (!s.repeat && s.colors < s.pegs) throw new Error('Without repeats there must be at least as many colours as pegs.'); },
    create(s, seed) { const st = { ...s, rng: seed, rows: Array.from({ length: s.players }, () => []), solved: Array(s.players).fill(0), turn: 0, winner: null, message: 'Place a row of colours.' }; st.codes = Array.from({ length: s.players }, () => make(() => draw(st), st)); return st; },
    legal: s => s.winner !== null ? [] : [{ guess: Array.from({ length: s.pegs }, (_, i) => s.repeat ? 0 : i) }],
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn || !Array.isArray(a.guess) || a.guess.length !== s.pegs || a.guess.some(c => !Number.isInteger(c) || c < 0 || c >= s.colors)) return false;
        const answer = judge(s.codes[seat], a.guess); s.rows[seat].push({ guess: a.guess, answer }); if (answer[0] === s.pegs) s.solved[seat] = s.rows[seat].length;
        s.turn = (seat + 1) % s.players; s.message = s.players > 1 ? `Player ${s.turn + 1} guesses.` : `${answer[0]} exact, ${answer[1]} misplaced.`;
        if (s.turn === 0) { // everybody has had the same number of guesses
            const done = s.solved.flatMap((v, i) => v ? [i] : []);
            if (done.length) { s.winner = done.length > 1 ? -1 : done[0]; s.message = s.players === 1 ? `Solved in ${s.solved[0]} guesses.` : done.length > 1 ? 'Both codes are cracked. Draw.' : `Player ${done[0] + 1} cracks the code first.`; } else if (s.rows[0].length >= s.guesses) { s.winner = -1; s.message = 'Out of guesses.'; }
        }
        return true;
    },
    view_for: (s, seat) => ({ ...s, rng: 0, codes: s.codes.map(() => null), seat }),
    scores: s => s.rows.map(r => r.length),
    think(s, { level, seat, random }) {
        const rows = s.rows[seat]; if (!rows.length) return { guess: s.repeat && s.pegs === 4 ? [0, 0, 1, 1] : s.repeat ? Array.from({ length: s.pegs }, (_, i) => Math.floor(i / 2) % s.colors) : Array.from({ length: s.pegs }, (_, i) => i) };
        const used = rows.filter(() => random() >= slipChance(level) * 0.6), list = consistent(s, used, random, 400); if (!list.length) return { guess: make(random, s) }; if (list.length < 3) return { guess: list[0] };
        // Choose the guess that splits the remaining codes into the most even groups.
        const some = [...list].sort(() => random() - 0.5), test = some.slice(0, 500); let best = null, low = Infinity; for (const g of some.slice(0, level > 5 ? 160 : 12)) { const groups = new Map(); for (const c of test) { const k = judge(c, g).join(); groups.set(k, (groups.get(k) || 0) + 1); } let v = 0; for (const n of groups.values()) v += n * n; if (v < low) { low = v; best = g; } } return { guess: best };
    },
};
