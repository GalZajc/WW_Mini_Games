/** Totem Rush: turn cards one after another and grab the totem when your card matches another one. */
import { draw, makeRng, shuffle } from '../core/rng.js';

const NAMES = ['Red', 'Blue', 'Gold', 'Green', 'Violet', 'Orange'];
const top = (s, i) => s.face[i].at(-1) ?? null;
/** Reaction of a computer player in seconds, and how often it is fooled by a similar symbol. */
const reaction = (s, level) => { const mean = 1.75 - level * 0.125, u = Math.sqrt(-2 * Math.log(1 - draw(s))) * Math.cos(6.283 * draw(s)); return mean * Math.exp(u * 0.2); };
const fooled = level => [0, 0.09, 0.07, 0.055, 0.04, 0.03, 0.02, 0.013, 0.008, 0.004, 0][level];
function check(s, level) {
    const pairs = new Set(); s.duel = null; if (s.race) { s.clock = 0; s.bots = {}; for (const i of s.computer) if (s.face[i].length) s.bots[i] = reaction(s, level); return; }
    for (let i = 0; i < s.players; i++) for (let j = i + 1; j < s.players; j++) { const a = top(s, i), b = top(s, j); if (a && b && !a.kind && !b.kind && (s.byColor ? a.c === b.c : a.s === b.s)) { pairs.add(i); pairs.add(j); } }
    s.clock = 0; s.bots = {};
    if (pairs.size) { s.duel = [...pairs]; for (const i of s.computer) if (pairs.has(i)) s.bots[i] = reaction(s, level); }
    else { const near = (i, j) => { const a = top(s, i), b = top(s, j); return a && b && !a.kind && !b.kind && i !== j && a.s !== b.s && Math.floor(a.s / 4) === Math.floor(b.s / 4); }; for (const i of s.computer) if (s.face.some((_, j) => near(i, j)) && draw(s) < fooled(level)) s.bots[i] = reaction(s, level) * 0.8; }
}
function finish(s) { for (let i = 0; i < s.players; i++) if (!s.pile[i].length && !s.face[i].length) { s.winner = i; s.message = `${NAMES[i]} is out of cards and wins.`; return; } if (s.pile.every(p => !p.length)) for (let i = 0; i < s.players; i++) { s.pile[i] = s.face[i].reverse(); s.face[i] = []; } }
const take = (s, seat, cards) => { s.pile[seat] = [...shuffle(cards, () => draw(s)), ...s.pile[seat]]; };
function turnCard(s, seat) { if (!s.pile[seat].length) return; const c = s.pile[seat].pop(); s.face[seat].push(c); s.flips++; if (c.kind === 'color') s.byColor = true; if (c.kind === 'race') s.race = true; if (c.kind === 'all') s.storm = true; }

export default {
    id: 'totem', title: 'Totem Rush', group: 'Family', seats: s => s?.players ?? 4, names: NAMES, anytime: true, hotseat: false,
    description: 'Spot equal symbols among dozens of look-alikes and grab the totem first. You choose how many symbols and colours.',
    settings: [
        { key: 'players', label: 'Players', type: 'number', domainMin: 2, domainMax: 6, default: 4 }, { key: 'symbols', label: 'Different symbols', type: 'number', domainMin: 4, domainMax: 96, default: 32 }, { key: 'colors', label: 'Different colours', type: 'number', domainMin: 2, domainMax: 10, default: 6 }, { key: 'copies', label: 'Cards per symbol', type: 'number', domainMin: 2, domainMax: 10, default: 4 },
        { key: 'pace', label: 'Time between cards [s]', type: 'number', real: true, domainMin: 0.4, domainMax: 10, default: 1.7 }, { key: 'special', label: 'Special cards of each kind', type: 'number', domainMin: 0, domainMax: 8, default: 2 }, { key: 'spin', label: 'Symbols lie at any angle', type: 'toggle', default: true },
    ],
    validate(s) { if (s.symbols * s.copies < s.players * 4) throw new Error('There are too few cards for that many players.'); },
    create(s, seed, { humans = [0] } = {}) {
        const rnd = makeRng(seed), cards = []; for (let k = 0; k < s.symbols; k++) for (let c = 0; c < s.copies; c++) cards.push({ s: k, c: (k * 7 + c) % s.colors, a: s.spin ? Math.floor(rnd() * 8) : 0 }); for (const kind of ['color', 'all', 'race']) for (let i = 0; i < s.special; i++) cards.push({ kind, a: 0 });
        const deck = shuffle(cards, rnd), pile = Array.from({ length: s.players }, () => []); deck.forEach((c, i) => { c.id = i; if (i < Math.floor(deck.length / s.players) * s.players) pile[i % s.players].push(c); });
        return { players: s.players, pace: s.pace, rng: seed ^ 0x5bd1e995, pile, face: pile.map(() => []), pot: [], computer: Array.from({ length: s.players }, (_, i) => i).filter(i => !humans.includes(i)), turn: 0, wait: 2.2, clock: 0, bots: {}, duel: null, race: false, byColor: false, storm: false, flips: 0, grabbed: 0, last: null, winner: null, message: 'Get ready…' };
    },
    legal: () => [],
    /** Runs on the host: turns cards and lets the computers react. */
    tick(s, dt, { level }) {
        const out = []; s.clock += dt; for (const [i, t] of Object.entries(s.bots)) if (s.clock >= t) { out.push({ seat: Number(i), action: { grab: true } }); s.bots = {}; return out; }
        if (s.duel || s.race) return out; s.wait -= dt; if (s.wait <= 0) { s.wait = s.pace; out.push({ seat: s.turn, action: { flip: true, level } }); } return out;
    },
    apply(s, a, seat) {
        if (s.winner !== null || seat === undefined || seat < 0) return false;
        if (a.flip) {
            if (seat !== s.turn || s.duel || s.race) return false; const level = a.level ?? s.level ?? 6; s.level = level; s.storm = false; for (let k = 0; k < s.players && !s.pile[s.turn].length; k++) s.turn = (s.turn + 1) % s.players; const who = s.turn;
            turnCard(s, who); s.last = { flip: [who] }; if (s.storm) { s.storm = false; const all = []; for (let k = 1; k <= s.players; k++) { const i = (who + k) % s.players; if (s.pile[i].length) { turnCard(s, i); all.push(i); } } s.last = { flip: [who, ...all] }; }
            s.turn = (who + 1) % s.players; for (let k = 0; k < s.players && !s.pile[s.turn].length; k++) s.turn = (s.turn + 1) % s.players; check(s, level); if (s.pile.every(p => !p.length) && !s.duel && !s.race) finish(s); s.message = s.race ? 'Everybody grabs!' : s.byColor ? 'Now equal colours count.' : 'Equal symbols count.'; return true;
        }
        if (!a.grab) return false; s.grabbed++; const level = s.level ?? 6;
        if (s.race) { s.pot.push(...s.face[seat]); s.face[seat] = []; s.race = false; s.last = { grab: seat, good: true }; s.message = `${NAMES[seat]} was fastest and drops the open cards into the pot.`; s.turn = seat; }
        else if (s.duel?.includes(seat)) {
            const foes = s.duel.filter(i => i !== seat && (s.byColor ? top(s, i).c === top(s, seat).c : top(s, i).s === top(s, seat).s)), loot = [...s.face[seat], ...s.pot]; s.face[seat] = []; s.pot = []; const each = foes.map(() => []); loot.forEach((c, i) => each[i % foes.length].push(c)); foes.forEach((f, k) => { take(s, f, [...each[k], ...s.face[f]]); s.face[f] = []; });
            s.byColor = false; s.turn = foes[0]; s.last = { grab: seat, good: true, foes }; s.message = `${NAMES[seat]} beats ${foes.map(f => NAMES[f]).join(' and ')}.`;
        } else { const loot = [...s.pot, ...s.face.flat()]; s.pot = []; s.face = s.face.map(() => []); take(s, seat, loot); s.byColor = false; s.turn = seat; s.last = { grab: seat, good: false }; s.message = `${NAMES[seat]} grabbed in error and takes all open cards.`; }
        s.wait = Math.max(1.4, s.pace); finish(s); if (s.winner === null) check(s, level); return true;
    },
    scores: s => s.pile.map((p, i) => p.length + s.face[i].length),
    think: () => null,
};

