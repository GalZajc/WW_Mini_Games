/**
 * Search algorithms shared by every computer opponent.
 *
 * The idea is the same everywhere: one strong player per game, and a skill
 * setting (1-10) that makes this player slip now and then. At level 10 it
 * never slips and uses the whole time budget.
 */

/** Tunable constants of the skill model. */
export const SKILL = Object.freeze({
    slip: [0, 0.88, 0.76, 0.64, 0.52, 0.41, 0.31, 0.22, 0.14, 0.07, 0],
    timeFloor: 0.2,
});

const clampLevel = level => Math.max(1, Math.min(10, Math.round(Number(level) || 1)));
export const slipChance = level => SKILL.slip[clampLevel(level)];
export const thinkTime = (level, full) => full * (SKILL.timeFloor + (1 - SKILL.timeFloor) * clampLevel(level) / 10);
const now = () => performance.now();

/** Softmax choice among scored options; `spread` is the score gap that is easily overlooked. */
export function pickSloppy(scored, spread, random) {
    const best = Math.max(...scored.map(item => item.value));
    const weights = scored.map(item => Math.exp(Math.max(-60, (item.value - best) / Math.max(1e-9, spread))));
    let roll = random() * weights.reduce((sum, w) => sum + w, 0);
    for (let i = 0; i < scored.length; i++) { roll -= weights[i]; if (roll <= 0) return scored[i].move; }
    return scored[scored.length - 1].move;
}

/** Best of a scored list, or an occasional slip at lower levels. */
export function pickBySkill(scored, level, spread, random) {
    if (!scored.length) return null;
    if (random() < slipChance(level)) return pickSloppy(scored, spread * (11 - clampLevel(level)) / 4, random);
    let best = scored[0];
    for (const item of scored) if (item.value > best.value) best = item;
    return best.move;
}

const TIMEOUT = Symbol('timeout');
const WIN = 1e6;
export const WIN_VALUE = WIN;

/**
 * Iterative-deepening alpha-beta with a transposition table for two players.
 * game: { moves(s), play(s, m) -> new state, value(s) -> score for s.turn,
 *         key(s), noisy?(s) -> tactical moves searched past the horizon }
 * A state is final when s.winner !== null (seat index, or -1 for a draw).
 * Turns need not alternate (multi-jumps, extra sowings, forced passes).
 */
export function alphaBeta(game, root, { time = 800, maxDepth = 60, order = true, moves: rootMoves } = {}) {
    const deadline = now() + time;
    const table = new Map();
    const history = new Map();
    let nodes = 0;

    const finalValue = (s, ply) => s.winner === -1 ? 0 : (s.winner === s.turn ? WIN - ply : ply - WIN);

    const quiet = (s, alpha, beta, ply, budget) => {
        if ((++nodes & 127) === 0 && now() > deadline) throw TIMEOUT;
        if (s.winner !== null) return finalValue(s, ply);
        const stand = game.value(s);
        if (!game.noisy || budget <= 0) return stand;
        if (stand >= beta) return stand;
        if (stand > alpha) alpha = stand;
        let best = stand;
        for (const m of game.noisy(s)) {
            const child = game.play(s, m);
            const v = child.turn === s.turn ? quiet(child, alpha, beta, ply + 1, budget - 1) : -quiet(child, -beta, -alpha, ply + 1, budget - 1);
            if (v > best) best = v;
            if (v > alpha) alpha = v;
            if (alpha >= beta) break;
        }
        return best;
    };

    const visit = (s, depth, alpha, beta, ply) => {
        if ((++nodes & 127) === 0 && now() > deadline) throw TIMEOUT;
        if (s.winner !== null) return finalValue(s, ply);
        if (depth <= 0) return quiet(s, alpha, beta, ply, 8);
        const key = game.key ? game.key(s) : null;
        const hit = key !== null ? table.get(key) : undefined;
        if (hit && hit.depth >= depth) {
            if (hit.flag === 0) return hit.value;
            if (hit.flag === 1 && hit.value >= beta) return hit.value;
            if (hit.flag === 2 && hit.value <= alpha) return hit.value;
        }
        let list = game.moves(s);
        if (!list.length) return game.emptyLoses ? ply - WIN : game.value(s);
        if (order && list.length > 1) list = sortMoves(s, list, hit?.move);
        const from = alpha;
        let best = -Infinity, bestMove = list[0];
        for (const m of list) {
            const child = game.play(s, m);
            const v = child.turn === s.turn ? visit(child, depth - 1, alpha, beta, ply + 1) : -visit(child, depth - 1, -beta, -alpha, ply + 1);
            if (v > best) { best = v; bestMove = m; }
            if (v > alpha) alpha = v;
            if (alpha >= beta) {
                const id = moveId(m);
                history.set(id, (history.get(id) || 0) + depth * depth);
                break;
            }
        }
        if (key !== null) {
            if (table.size > 400000) table.clear();
            table.set(key, { depth, value: best, flag: best >= beta ? 1 : (best <= from ? 2 : 0), move: moveId(bestMove) });
        }
        return best;
    };

    const moveId = game.id || (m => typeof m === 'number' ? m : JSON.stringify(m));
    const sortMoves = (s, list, first) => {
        const tagged = list.map(m => {
            const id = moveId(m);
            return [id === first ? Infinity : (game.hint ? game.hint(s, m) : 0) * 1000 + (history.get(id) || 0), m];
        });
        tagged.sort((a, b) => b[0] - a[0]);
        return tagged.map(item => item[1]);
    };

    let list = rootMoves || game.moves(root);
    if (!list.length) return { move: null, value: 0, depth: 0, scored: [] };
    let result = { move: list[0], value: 0, depth: 0 };
    if (list.length === 1) return result;
    list = sortMoves(root, list);
    for (let depth = 1; depth <= maxDepth; depth++) {
        try {
            let alpha = -Infinity, best = null;
            for (const m of list) {
                const child = game.play(root, m);
                const v = child.turn === root.turn ? visit(child, depth - 1, alpha, Infinity, 1) : -visit(child, depth - 1, -Infinity, -alpha, 1);
                if (!best || v > best.value) best = { move: m, value: v };
                if (v > alpha) alpha = v;
            }
            result = { ...best, depth };
            list = [best.move, ...list.filter(m => m !== best.move)];
            if (Math.abs(best.value) > WIN - 1000) break;
        } catch (error) {
            if (error !== TIMEOUT) throw error;
            break;
        }
    }
    result.nodes = nodes;
    return result;
}

/** Full-window shallow scores of every root move, used when the player is distracted. */
export function shallowScores(game, root, depth = 1) {
    const look = (s, d, alpha, beta) => {
        if (s.winner !== null) return s.winner === -1 ? 0 : (s.winner === s.turn ? WIN : -WIN);
        if (d <= 0) return game.value(s);
        let best = -Infinity;
        for (const m of game.moves(s)) {
            const child = game.play(s, m);
            const v = child.turn === s.turn ? look(child, d - 1, alpha, beta) : -look(child, d - 1, -beta, -alpha);
            if (v > best) best = v;
            if (v > alpha) alpha = v;
            if (alpha >= beta) break;
        }
        return best === -Infinity ? (game.emptyLoses ? -WIN : game.value(s)) : best;
    };
    return game.moves(root).map(move => {
        const child = game.play(root, move);
        return { move, value: child.turn === root.turn ? look(child, depth - 1, -Infinity, Infinity) : -look(child, depth - 1, -Infinity, Infinity) };
    });
}

/** Alpha-beta player with the common skill model. `spread` is a typical positional difference. */
export function playAlphaBeta(game, state, level, random, { time = 1500, spread = 1, maxDepth = 60 } = {}) {
    const moves = game.moves(state);
    if (moves.length <= 1) return moves[0] ?? null;
    if (random() < slipChance(level)) {
        return pickSloppy(shallowScores(game, state, level >= 4 ? 2 : 1), spread * (11 - clampLevel(level)) / 5, random);
    }
    return alphaBeta(game, state, { time: thinkTime(level, time), maxDepth }).move;
}

/**
 * Determinised Monte Carlo for games with hidden cards or dice.
 * sample(random) returns a full random world consistent with what the seat
 * knows; rollout(world, random) plays it out and returns the seat's result.
 */
export function monteCarlo(actions, { sample, apply, rollout, random, time = 700, minimum = 24 }) {
    if (actions.length <= 1) return actions.map(move => ({ move, value: 0, visits: 0 }));
    const stats = actions.map(move => ({ move, sum: 0, visits: 0 }));
    const deadline = now() + time;
    let round = 0;
    while (round < minimum || now() < deadline) {
        const base = sample(random);
        for (const item of stats) {
            const world = structuredClone(base);
            apply(world, item.move);
            item.sum += rollout(world, random);
            item.visits++;
        }
        round++;
        if (round >= minimum && now() > deadline) break;
        // Successive elimination keeps the time for the moves that still matter.
        if (round % 40 === 0 && stats.length > 2) {
            stats.sort((a, b) => b.sum / b.visits - a.sum / a.visits);
        }
        if (round > 200000) break;
    }
    return stats.map(item => ({ move: item.move, value: item.sum / item.visits, visits: item.visits }));
}
