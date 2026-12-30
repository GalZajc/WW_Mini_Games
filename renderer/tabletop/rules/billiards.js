/** Billiards: eight-ball, nine-ball, straight pool and snooker. The computer plans real shots and simulates them. */
import { BALL, makeTable, simulate } from '../core/pool-physics.js';
import { draw } from '../core/rng.js';
import { gaussian } from '../core/rng.js';

const SIZES = { small: [1.98, 0.99], normal: [2.54, 1.27], large: [3.1, 1.55] };
export const tableOf = s => makeTable({ w: s.w, h: s.h, pocket: s.pocket });
/** Snooker ball ids: reds 1..n, colours n + (2..7). */
const isRedBall = (s, id) => id > 0 && id <= s.reds, colorValue = (s, id) => isRedBall(s, id) ? 1 : id - s.reds;
export const half = id => id === 8 ? 2 : id < 8 ? 0 : 1; // eight-ball groups: solids, stripes, black
function spots(s) { const { w, h } = s; return { 2: [-w * 0.292, h * 0.164], 3: [-w * 0.292, -h * 0.164], 4: [-w * 0.292, 0], 5: [0, 0], 6: [w * 0.25, 0], 7: [w * 0.409, 0] }; }
function rack(s) {
    const R = BALL * 1.004, foot = s.w * 0.25, balls = [{ id: 0, x: -s.w * 0.25, y: 0, in: false }], put = (id, x, y) => balls.push({ id, x: x + (draw(s) - 0.5) * 0.0004, y: y + (draw(s) - 0.5) * 0.0004, in: false }), mix = list => { const l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(draw(s) * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; };
    if (s.game === 'nine') { const rows = [1, 2, 3, 2, 1], mid = mix([2, 3, 4, 5, 6, 7, 8]), ids = [1, mid[0], mid[1], mid[2], 9, mid[3], mid[4], mid[5], mid[6]]; let k = 0; rows.forEach((n, r) => { for (let i = 0; i < n; i++) put(ids[k++], foot + r * R * Math.sqrt(3), (i - (n - 1) / 2) * 2 * R); }); }
    else if (s.game === 'snooker') { let id = 1; for (let r = 0; id <= s.reds; r++) for (let i = 0; i <= r && id <= s.reds; i++) put(id++, s.w * 0.25 + 2.1 * R + r * R * Math.sqrt(3), (i - r / 2) * 2 * R); for (const [v, [x, y]] of Object.entries(spots(s))) balls.push({ id: s.reds + Number(v), x, y, in: false }); balls[0].x = -s.w * 0.35; balls[0].y = s.h * 0.08; }
    else { const solids = mix([1, 2, 3, 4, 5, 6, 7]), stripes = mix([9, 10, 11, 12, 13, 14, 15]), ids = s.game === 'eight' ? (() => { const out = Array(15); out[4] = 8; out[10] = solids.pop(); out[14] = stripes.pop(); const rest = mix([...solids, ...stripes]); for (let i = 0; i < 15; i++) if (out[i] === undefined) out[i] = rest.pop(); return out; })() : mix([...solids, 8, ...stripes]); let k = 0; for (let r = 0; r < 5; r++) for (let i = 0; i <= r; i++) put(ids[k++], foot + r * R * Math.sqrt(3), (i - r / 2) * 2 * R); }
    return balls;
}
const ball = (s, id) => s.balls.find(b => b.id === id), clear = (s, x, y, skip = -1) => s.balls.every(b => b.in || b.id === skip || Math.hypot(b.x - x, b.y - y) > 2 * BALL + 0.0005);
const left = s => s.balls.filter(b => b.id && !b.in).map(b => b.id);
/** Balls that may be struck first. */
export function targets(s, seat = s.turn) {
    const on = left(s); if (s.game === 'nine') return on.length ? [Math.min(...on)] : []; if (s.game === 'straight') return on; if (s.game === 'snooker') { const reds = on.filter(i => isRedBall(s, i)); if (s.color) return on.filter(i => !isRedBall(s, i)); return reds.length ? reds : on.length ? [Math.min(...on)] : []; }
    const mine = s.group[seat]; if (mine === null) { const o = on.filter(i => i !== 8); return o.length ? o : on; } const own = on.filter(i => half(i) === mine); return own.length ? own : [8];
}
/** Applies the rules of the game to a finished shot. */
function referee(s, seat, sim, before) {
    const pots = sim.events.filter(e => e.kind === 'pocket').map(e => e.a), first = sim.events.find(e => e.kind === 'ball' && (e.a === 0 || e.b === 0)), hit = first ? (first.a || first.b) : 0, good = targets(s, seat), foe = (seat + 1) % s.players, cueIn = pots.includes(0), firstAt = sim.events.indexOf(first), rail = sim.events.some((e, i) => i > firstAt && (e.kind === 'rail' || e.kind === 'pocket'));
    s.balls = sim.balls; let foul = !hit ? 'No ball was hit' : !good.includes(hit) ? 'Wrong ball first' : cueIn ? 'The cue ball fell' : !rail && !pots.length && s.game !== 'snooker' ? 'No cushion after contact' : null; const object = pots.filter(p => p), again = () => { s.message = `Player ${seat + 1} continues.`; }, pass = why => { s.turn = foe; s.message = `${why ? `${why}. ` : ''}Player ${foe + 1} to play.`; }, win = (who, why) => { s.winner = who; s.message = `${why} Player ${who + 1} wins.`; };
    s.potted = object; s.shots++; s.first = false; const respot = (id, x, y) => { const b = ball(s, id); let px = x; for (let k = 0; k < 400 && !clear(s, px, y, id); k++) px += k % 2 ? 0.004 * k : -0.004 * k; b.in = false; b.x = Math.max(-s.w / 2 + BALL, Math.min(s.w / 2 - BALL, px)); b.y = y; };
    if (s.game === 'snooker') {
        const hadColor = s.color, wrong = object.filter(id => hadColor ? isRedBall(s, id) : !good.includes(id)); if (hadColor && object.filter(id => !isRedBall(s, id)).length > 1) wrong.push(...object); if (hadColor && object.length === 1 && object[0] !== hit) wrong.push(object[0]); if (wrong.length && !foul) foul = 'Wrong ball potted'; const reds = left(s).filter(i => isRedBall(s, i)).length, wasReds = before.filter(b => !b.in && isRedBall(s, b.id)).length;
        const gained = foul ? 0 : object.reduce((v, id) => v + colorValue(s, id), 0), penalty = foul ? Math.max(4, hit ? colorValue(s, hit) : 0, ...object.map(id => colorValue(s, id))) : 0;
        for (const id of object) if (!isRedBall(s, id) && (hadColor || wasReds > 0 || foul)) { const [x, y] = spots(s)[id - s.reds]; const other = [7, 6, 5, 4, 3, 2].map(v => spots(s)[v]).find(p => clear(s, p[0], p[1], id)); clear(s, x, y, id) ? respot(id, x, y) : other ? respot(id, other[0], other[1]) : respot(id, x, y); }
        if (foul) { s.score[foe] += penalty; s.color = false; pass(`${foul}, ${penalty} points away`); } else { s.score[seat] += gained; s.color = !hadColor && wasReds > 0 && object.length > 0; if (gained) again(); else pass(); s.message += s.color ? ' Any colour now.' : reds ? '' : ''; }
        if (!left(s).length) { const top = Math.max(...s.score), w = s.score.indexOf(top); if (s.score.filter(v => v === top).length > 1) { const [x, y] = spots(s)[7]; respot(s.reds + 7, x, y); s.message = 'Level scores: the black returns.'; } else win(w, `${s.score.join(' : ')}.`); }
    } else if (s.game === 'nine') { if (object.includes(9)) { if (foul) { respot(9, s.w * 0.25, 0); pass(foul); } else return win(seat, 'The nine is down.'); } else if (foul) pass(foul); else if (object.length) again(); else pass(); }
    else if (s.game === 'straight') { if (foul) { s.score[seat] -= 1; object.forEach(id => respot(id, s.w * 0.25, 0)); pass(foul); } else { s.score[seat] += object.length; object.length ? again() : pass(); } if (s.score[seat] >= s.goal) return win(seat, `${s.score[seat]} balls.`); if (left(s).length < 2) { const keep = left(s)[0], c = ball(s, 0), k = keep && { ...ball(s, keep) }; const fresh = rack(s); s.balls = fresh.map(b => b.id === 0 ? (c.in ? b : c) : k && b.id === keep ? { ...b, in: false } : b); if (!clear(s, ball(s, 0).x, ball(s, 0).y, 0)) { ball(s, 0).x = -s.w * 0.25; ball(s, 0).y = 0; } } }
    else {
        const mine = s.group[seat], done = mine !== null && !before.some(b => !b.in && half(b.id) === mine); if (object.includes(8)) { if (s.break) { respot(8, s.w * 0.25, 0); } else return done && !foul ? win(seat, 'The black is down.') : win(foe, foul ? `${foul} while potting the black.` : 'The black fell too early.'); }
        const real = object.filter(id => id !== 8); if (mine === null && !foul && !s.break && real.length && s.players === 2) { const g = half(real[0]); s.group[seat] = g; s.group[foe] = 1 - g; } const ok = real.length && (s.group[seat] === null || real.some(id => half(id) === s.group[seat])); if (foul) pass(foul); else if (ok) again(); else pass(); if (s.group[0] !== null && !foul) s.message += ` ${s.group[s.turn] ? 'Stripes' : 'Solids'}.`;
    }
    s.break = false; if (s.winner === null) { const c = ball(s, 0); if (foul && s.game !== 'snooker' || cueIn) { s.hand = true; if (c.in || !clear(s, c.x, c.y, 0)) { let x = -s.w * (s.game === 'snooker' ? 0.35 : 0.25), y = 0; for (let k = 0; k < 200 && !clear(s, x, y, 0); k++) { x = (draw(s) - 0.5) * s.w * 0.85; y = (draw(s) - 0.5) * s.h * 0.85; } c.x = x; c.y = y; } c.in = false; s.message += ' Ball in hand.'; } else s.hand = false; }
}
/** Candidate pots by ghost ball geometry, simple banks included. */
function candidates(s, T, cue, goals) {
    const out = [], R = BALL, on = s.balls.filter(b => !b.in && b.id), free = (x1, y1, x2, y2, skip) => { const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1e-9; for (const b of on) { if (skip.includes(b.id)) continue; const k = ((b.x - x1) * dx + (b.y - y1) * dy) / l; if (k < 0 || k > l + R) continue; if (Math.abs((b.x - x1) * dy - (b.y - y1) * dx) / l < 2 * R * 0.985) return false; } return true; };
    for (const id of goals) { const o = ball(s, id); for (const [k, p] of T.pockets.entries()) {
        const mx = p.x * 0.985, my = p.y * (k % 3 === 1 ? 0.99 : 0.975), dx = mx - o.x, dy = my - o.y, l = Math.hypot(dx, dy); if (k % 3 === 1 && Math.abs(dy) < l * 0.42) continue; const gx = o.x - dx / l * 2 * R, gy = o.y - dy / l * 2 * R, ax = gx - cue.x, ay = gy - cue.y, d = Math.hypot(ax, ay), cut = (ax * dx + ay * dy) / (d * l); if (cut < 0.17 || !free(o.x, o.y, mx, my, [id])) continue;
        if (free(cue.x, cue.y, gx, gy, [id])) out.push({ id, pocket: k, angle: Math.atan2(ay, ax), d, l, cut, ease: cut * cut / ((0.3 + d) * (0.25 + l)) });
    } } return out.sort((a, b) => b.ease - a.ease);
}
const speedFor = c => Math.min(5.5, Math.max(0.9, Math.sqrt(2 * 0.0145 * 9.81 * c.l) * 1.6 / Math.max(0.3, c.cut) + Math.sqrt(0.29 * c.d) * 0.75 + 0.35));
function rating(s, seat) { const T = tableOf(s), c = ball(s, 0), list = candidates(s, T, c, targets(s, seat)); return Math.min(1, (list[0]?.ease ?? 0) * 0.55) + Math.min(0.3, (list[1]?.ease ?? 0) * 0.15); }

export default {
    id: 'billiards', title: 'Billiards', group: 'Skill', seats: () => 2, 
    description: 'Eight-ball, nine-ball, straight pool and snooker with real spin and cushions.',
    settings: [
        { key: 'game', label: 'Game', type: 'select', options: [{ value: 'eight', label: 'Eight-ball' }, { value: 'nine', label: 'Nine-ball' }, { value: 'straight', label: 'Straight pool' }, { value: 'snooker', label: 'Snooker' }], default: 'eight' }, { key: 'size', label: 'Table', type: 'select', options: [{ value: 'small', label: 'Small' }, { value: 'normal', label: 'Normal' }, { value: 'large', label: 'Large' }], default: 'normal' },
        { key: 'pocket', label: 'Pocket width [%]', type: 'number', domainMin: 80, domainMax: 160, default: 110 }, { key: 'reds', label: 'Snooker: red balls', type: 'number', domainMin: 1, domainMax: 21, default: 6 }, { key: 'goal', label: 'Straight pool: play to', type: 'number', domainMin: 5, domainMax: 200, default: 25 }, { key: 'guide', label: 'Length of the aiming line [%]', type: 'number', domainMin: 0, domainMax: 100, default: 60 },
    ],
    create(s, seed) { const [w, h] = SIZES[s.size], st = { game: s.game, w, h, pocket: s.pocket / 100, reds: s.reds, goal: s.goal, rng: seed, players: 2, group: [null, null], score: [0, 0], color: false, break: true, hand: true, shots: 0, potted: [], turn: seed & 1, winner: null, shot: null }; st.balls = rack(st); st.message = `Player ${st.turn + 1} breaks.`; return st; },
    legal: s => s.winner !== null ? [] : [{ angle: 0, speed: 4, side: 0, top: 0 }], targets, clear, tableOf,
    apply(s, a, seat) {
        if (s.winner !== null || seat !== s.turn) return false; const c = ball(s, 0), n = v => Number.isFinite(Number(v)) ? Number(v) : 0;
        if (a.x !== undefined) { if (!s.hand) return false; const x = Math.max(-s.w / 2 + BALL, Math.min(s.break || s.game === 'snooker' ? -s.w * (s.game === 'snooker' ? 0.292 : 0.25) : s.w / 2 - BALL, n(a.x))), y = Math.max(-s.h / 2 + BALL, Math.min(s.h / 2 - BALL, n(a.y))); if (!clear(s, x, y, 0)) return false; c.x = x; c.y = y; }
        if (!(a.speed > 0)) { if (a.x === undefined) return false; s.shot = null; return true; } const before = s.balls.map(b => ({ ...b })), shot = { angle: n(a.angle), speed: Math.min(9, n(a.speed)), side: Math.max(-0.6, Math.min(0.6, n(a.side))), top: Math.max(-0.7, Math.min(0.7, n(a.top))) }, sim = simulate(tableOf(s), before, shot); s.shot = { ...shot, before }; referee(s, seat, sim, before); return true;
    },
    scores: s => s.game === 'snooker' || s.game === 'straight' ? s.score : s.group[0] === null || s.game === 'nine' ? [] : [0, 1].map(i => left(s).filter(b => half(b) === s.group[i]).length),
    think(s, { level, seat, random }) {
        const T = tableOf(s), end = performance.now() + 500 + level * 190, noise = 0.0005 + 0.0195 * ((10 - level) / 9) ** 1.7, skillSpin = level >= 4, base = structuredClone(s); let best = null; const shake = a => ({ ...a, angle: a.angle + gaussian(random) * noise, speed: a.speed * (1 + gaussian(random) * noise * 4) });
        if (s.break && s.game !== 'snooker') return shake({ x: -s.w * 0.25, y: (random() - 0.5) * s.h * 0.3, angle: 0, speed: 7.4, side: 0, top: 0.1, aim: true, ...(() => { const y = (random() - 0.5) * s.h * 0.3; return { y, angle: Math.atan2(-y, s.w * 0.5 - 2 * BALL) }; })() });
        const cues = [{ x: ball(s, 0).x, y: ball(s, 0).y }]; if (s.hand) for (let k = 0; k < 60; k++) { const x = (random() - 0.5) * (s.w - 4 * BALL), y = (random() - 0.5) * (s.h - 4 * BALL); if (clear(s, x, y, 0) && (s.game !== 'snooker' || x < -s.w * 0.292)) cues.push({ x, y }); }
        const goals = targets(s, seat); let list = []; for (const c of cues) { ball(base, 0).x = c.x; ball(base, 0).y = c.y; for (const k of candidates(base, T, c, goals)) list.push({ ...k, c }); } list.sort((a, b) => b.ease - a.ease); list = list.slice(0, level > 5 ? 9 : 4);
        const test = (shot, bonus = 0) => { // the mean of slightly disturbed repetitions prefers safe shots
            let sum = 0; const N = 3; for (let k = 0; k < N; k++) { const q = structuredClone(base), c = ball(q, 0); if (shot.x !== undefined) { c.x = shot.x; c.y = shot.y; } const e = k ? (k === 1 ? 1 : -1) * Math.max(0.0011, noise * 0.7) : 0, before = q.balls.map(b => ({ ...b })), sim = simulate(T, before, { ...shot, angle: shot.angle + e }, { limit: 14 }); const old = q.score[seat] - q.score[1 - seat]; referee(q, seat, sim, before); let v = q.winner === seat ? 6 : q.winner !== null ? -6 : q.turn === seat ? 1.5 + rating(q, seat) : -(rating(q, 1 - seat) + (q.hand ? 0.9 : 0)); if (s.game === 'snooker') v += (q.score[seat] - q.score[1 - seat] - old) * 0.12; sum += v; } const value = sum / N + bonus; if (!best || value > best.value) best = { shot, value };
        };
        for (const k of list) { const v0 = speedFor(k); for (const [f, top, side] of skillSpin ? [[1, 0, 0], [1.25, 0.4, 0], [1.15, -0.5, 0], [1.7, 0, 0], [1.5, 0.3, 0.35], [1.5, 0.3, -0.35], [1.8, -0.6, 0], [0.85, 0.1, 0]] : [[1.15, 0, 0], [1.6, 0, 0]]) { if (performance.now() > end) break; test({ angle: k.angle, speed: Math.min(7, v0 * f), top, side, ...(s.hand && { x: k.c.x, y: k.c.y }) }); } if (performance.now() > end) break; }
        const c = ball(s, 0); if (!best || best.value < 0.8) for (let k = 0; performance.now() < end + 350 && k < 240; k++) { const o = ball(s, goals[Math.floor(random() * goals.length)]), direct = Math.atan2(o.y - c.y, o.x - c.x), off = Math.asin(Math.min(1, 2 * BALL / Math.max(2 * BALL, Math.hypot(o.x - c.x, o.y - c.y)))); test({ angle: random() < 0.6 ? direct + (random() * 2 - 1) * off : random() * 2 * Math.PI, speed: 0.6 + random() * 3.5, top: (random() - 0.5) * 0.8, side: 0 }); }
        return shake(best?.shot ?? { angle: random() * 6.28, speed: 2, top: 0, side: 0 });
    },
};
