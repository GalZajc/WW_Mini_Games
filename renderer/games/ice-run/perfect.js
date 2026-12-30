/**
 * Ice Run: the perfect run. The fastest steering for a track is found with differential dynamic programming
 * (Jacobson & Mayne, with a bounded control as in Tassa et al. 2014) on exactly the equations that move the player.
 *
 * The distance s is the independent variable, one step per metre, x = (phi, w, v, u). It minimises
 *   sum of (m / v) ds + penalty for leaving the ice + a tiny price for jerky steering,
 * so the first term is the time. Backward pass: with the second-order model of the cost-to-go V it finds for every metre
 * the change of steering k and the feedback K; forward pass: the new run with line search. Repeated until nothing improves.
 */
import { ICE, motion } from './physics.js';

const STEP = ICE.ds, NX = 4, EDGE = 0.06, WALL = 60, SMOOTH = 2e-5;
const o = new Float64Array(6), k1 = new Float64Array(5), k2 = new Float64Array(5), k3 = new Float64Array(5), k4 = new Float64Array(5);
const rate = (T, s, a, b, c, d, wish, k) => { motion(T, s, a, b, c, d, wish, o); const q = 1 / o[4]; k[0] = o[0] * q; k[1] = o[1] * q; k[2] = o[2] * q; k[3] = o[3] * q; k[4] = q; };
/** One metre with Runge-Kutta; y[4] is the time it takes. */
function advance(T, s, x, wish, y) {
    const h = STEP, a = x[0], b = x[1], c = x[2], d = x[3]; rate(T, s, a, b, c, d, wish, k1); rate(T, s + h / 2, a + k1[0] * h / 2, b + k1[1] * h / 2, c + k1[2] * h / 2, d + k1[3] * h / 2, wish, k2); rate(T, s + h / 2, a + k2[0] * h / 2, b + k2[1] * h / 2, c + k2[2] * h / 2, d + k2[3] * h / 2, wish, k3); rate(T, s + h, a + k3[0] * h, b + k3[1] * h, c + k3[2] * h, d + k3[3] * h, wish, k4);
    for (let i = 0; i < 4; i++) y[i] = x[i] + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]); y[4] = h / 6 * (k1[4] + 2 * k2[4] + 2 * k3[4] + k4[4]); y[2] = Math.max(1, y[2]); return y;
}
const edge = (T, i, phi) => { const over = Math.abs(phi) - ((phi > 0 ? T.lipRight[i] : T.lipLeft[i]) - EDGE); return over > 0 ? over : 0; };

/** Runs the steering from a plan (with feedback around the old run); returns the run with its cost. */
function forward(T, plan, old, alpha) {
    const n = T.length, X = new Float64Array((n + 1) * NX), U = new Float64Array(n), x = [0, 0, Number(T.settings.startSpeed), 0], y = new Float64Array(5); let time = 0, cost = 0; X.set(x, 0);
    for (let i = 0; i < n; i++) {
        let u; if (old) { u = old.U[i] + alpha * plan.k[i]; for (let j = 0; j < NX; j++) u += plan.K[i * NX + j] * (x[j] - old.X[i * NX + j]); } else u = plan(T, i, x); u = U[i] = Math.max(-1, Math.min(1, u));
        advance(T, i, x, u, y); for (let j = 0; j < NX; j++) x[j] = y[j]; if (!Number.isFinite(x[0]) || Math.abs(x[0]) > 3) return null; const over = edge(T, i + 1, x[0]); time += y[4]; cost += y[4] + WALL * over * over + SMOOTH * u * u; X.set(x, (i + 1) * NX);
    }
    return { X, U, time, cost };
}

const EPS = [1e-4, 1e-3, 1e-3, 1e-4, 1e-4], F = new Float64Array(25), Qx = new Float64Array(5), Q = new Float64Array(25), z = new Float64Array(5), base = new Float64Array(5), UP = EPS.map(() => new Float64Array(5)), DN = EPS.map(() => new Float64Array(5)), BOTH = new Float64Array(5);
/** Second order in everything, also in the motion: the price of steering is hidden in how it slows the sled down. */
function backward(T, run, reg) {
    const n = T.length, k = new Float64Array(n), K = new Float64Array(n * NX), { X, U } = run, V = new Float64Array(NX), W = new Float64Array(NX * NX); let gain = 0;
    const value = y => y[4] + V[0] * y[0] + V[1] * y[1] + V[2] * y[2] + V[3] * y[3];
    for (let i = n - 1; i >= 0; i--) {
        // The penalty at the end of this metre belongs to the state there.
        const phi = X[(i + 1) * NX], over = edge(T, i + 1, phi); if (over) { V[0] += 2 * WALL * over * Math.sign(phi); W[0] += 2 * WALL; }
        for (let j = 0; j < NX; j++) z[j] = X[i * NX + j]; const u = z[4] = U[i]; advance(T, i, z, u, base); const q0 = value(base);
        for (let j = 0; j < 5; j++) { const e = EPS[j], keep = z[j]; z[j] = keep + e; advance(T, i, z, z[4], UP[j]); z[j] = keep - e; advance(T, i, z, z[4], DN[j]); z[j] = keep; for (let r = 0; r < 5; r++) F[r * 5 + j] = (UP[j][r] - DN[j][r]) / (2 * e); }
        for (let a = 0; a < 5; a++) {
            let q = F[20 + a]; for (let r = 0; r < NX; r++) q += F[r * 5 + a] * V[r]; Qx[a] = q; const up = value(UP[a]); Q[a * 6] = (up - 2 * q0 + value(DN[a])) / EPS[a] ** 2;
            for (let b = 0; b < a; b++) { const ka = z[a], kb = z[b]; z[a] += EPS[a]; z[b] += EPS[b]; advance(T, i, z, z[4], BOTH); let q = value(BOTH); z[a] = ka - EPS[a]; z[b] = kb - EPS[b]; advance(T, i, z, z[4], BOTH); q += value(BOTH); z[a] = ka; z[b] = kb; Q[a * 5 + b] = Q[b * 5 + a] = (q - up - value(UP[b]) - value(DN[a]) - value(DN[b]) + 2 * q0) / (2 * EPS[a] * EPS[b]); }
        }
        for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { let q = 0; for (let r = 0; r < NX; r++) { let t = 0; for (let c = 0; c < NX; c++) t += W[r * NX + c] * F[c * 5 + b]; q += F[r * 5 + a] * t; } Q[a * 5 + b] += q; }
        Qx[4] += 2 * SMOOTH * u; const Qr = Q[24] + 2 * SMOOTH, Quu = Qr + reg; if (!(Quu > 1e-9)) return null;
        let step = -Qx[4] / Quu, free = true; if (u + step > 1) { step = 1 - u; free = false; } else if (u + step < -1) { step = -1 - u; free = false; } k[i] = step; for (let j = 0; j < NX; j++) K[i * NX + j] = free ? -Q[20 + j] / Quu : 0; gain -= Qx[4] * step + 0.5 * Qr * step * step;
        for (let a = 0; a < NX; a++) { V[a] = Qx[a] + Q[20 + a] * step + K[i * NX + a] * (Qx[4] + Qr * step); for (let b = 0; b < NX; b++) W[a * NX + b] = Q[a * 5 + b] + Q[20 + a] * K[i * NX + b] + K[i * NX + a] * Q[20 + b] + K[i * NX + a] * Qr * K[i * NX + b]; }
        for (let a = 0; a < NX; a++) for (let b = 0; b < a; b++) W[a * NX + b] = W[b * NX + a] = 0.5 * (W[a * NX + b] + W[b * NX + a]);
    }
    return { k, K, gain };
}

/** A careful driver: damps the swinging around the angle at which the sled would stay by itself. The first guess and a rival. */
export const driver = ({ hold = 1, damp = 0.35, bias = 1, ahead = 0.25 } = {}) => (T, i, [phi, w, v]) => { const kh = T.at('kh', i + v * ahead), rest = -Math.atan(v * v * kh / ICE.g) * bias; return (hold * (rest - phi) * 3 - w * damp * 3) * 0.7; };

/** Generator: yields after every iteration, so a game can spread the work over frames. Returns { time, X, U, clock }. */
export function* solve(T, { iterations = 250, tolerance = 2e-6, all = false } = {}) {
    // Every first guess has always led to the same run, so the others are only for a track on which one fails.
    let best = null; const found = [], starts = [driver(), driver({ damp: 0.6, bias: 0.8 }), driver({ hold: 0.4, damp: 0.8, bias: 0.6 }), driver({ hold: 0.6, damp: 1.2, bias: 0.9 })];
    for (const start of starts) {
        if (best && !all) break;
        let run = forward(T, start), reg = 1e-3; if (!run) continue; let calm = 0;
        for (let i = 0; i < iterations && calm < 4; i++) {
            const plan = backward(T, run, reg); yield { time: run.time, iteration: i }; if (!plan) { reg = Math.max(1e-6, reg * 8); continue; } let next = null;
            for (let alpha = 1; alpha > 0.004; alpha *= 0.5) { const t = forward(T, plan, run, alpha); if (t && t.cost < run.cost - 1e-9) { next = t; break; } }
            if (!next) { reg *= 10; if (reg > 1e5) break; continue; } calm = run.cost - next.cost < tolerance ? calm + 1 : 0; run = next; reg = Math.max(1e-8, reg / 4);
        }
        found.push(run.time); if (!best || run.cost < best.cost) best = run;
    }
    if (!best) throw new Error('No way down this track was found.'); const n = T.length, clock = new Float64Array(n + 1), y = new Float64Array(5); for (let i = 0; i < n; i++) { advance(T, i, best.X.subarray(i * NX, i * NX + NX), best.U[i], y); clock[i + 1] = clock[i] + y[4]; }
    return { ...best, clock, found };
}
export function perfect(track, options) { const g = solve(track, options); let r = g.next(), count = 0; while (!r.done) { count++; r = g.next(); } return { ...r.value, count }; }
