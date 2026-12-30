/**
 * "K in a line" engine: works for any set of winning lines (2D or 3D boards,
 * free placement or gravity). Line counts and the attraction of every cell are
 * updated incrementally; forced wins and blocks are followed without spending
 * search depth, which finds long winning attacks.
 */
import { pickBySkill, slipChance, thinkTime } from './search.js';

/** All straight lines of length k on a columns x rows x layers grid; index = (z * rows + y) * columns + x. */
export function gridLines(columns, rows, layers, k) {
    const out = [];
    for (let dz = 0; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!(dz > 0 || dy > 0 || (dy === 0 && dx > 0))) continue; // one of each opposite pair
        for (let z = 0; z < layers; z++) for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
            const ex = x + dx * (k - 1), ey = y + dy * (k - 1), ez = z + dz * (k - 1);
            if (ex < 0 || ex >= columns || ey < 0 || ey >= rows || ez >= layers) continue;
            out.push(Array.from({ length: k }, (_, i) => ((z + dz * i) * rows + y + dy * i) * columns + x + dx * i));
        }
    }
    return out;
}
const lineCache = new Map();
export function cachedLines(c, r, l, k) { const key = `${c},${r},${l},${k}`; if (!lineCache.has(key)) { if (lineCache.size > 6) lineCache.clear(); lineCache.set(key, gridLines(c, r, l, k)); } return lineCache.get(key); }

/** Cells of a completed line of player p (1 or 2), or null. */
export function findLine(board, lines, p) { for (const l of lines) { let ok = true; for (const c of l) if (board[c] !== p) { ok = false; break; } if (ok) return l; } return null; }

const TIMEOUT = Symbol('timeout');

export class LineEngine {
    /** options.playable(engine) lists the cells that may be used now; without it every empty cell is free. */
    constructor(size, lines, k, board, { playable = null } = {}) {
        this.size = size; this.k = k; this.lines = lines; this.playable = playable;
        this.b = new Uint8Array(size); this.count = [new Uint8Array(lines.length), new Uint8Array(lines.length)];
        this.through = Array.from({ length: size }, () => []); lines.forEach((l, i) => l.forEach(c => this.through[c].push(i)));
        this.gain = Array.from({ length: k + 1 }, (_, m) => m >= k - 1 ? 1e6 : 4 * 9 ** Math.max(0, 4 - (k - 1 - m)));
        this.worth = Array.from({ length: k + 1 }, (_, m) => m === 0 ? 0 : 2 * 6.5 ** Math.max(0, 4 - (k - m)));
        this.heat = [new Float64Array(size), new Float64Array(size)]; this.score = [0, 0];
        this.central = Float64Array.from({ length: size }, (_, i) => this.through[i].length * 0.05);
        lines.forEach(l => { for (const c of l) { this.heat[0][c] += this.gain[0]; this.heat[1][c] += this.gain[0]; } });
        this.stones = 0; this.hash = 0; this.hash2 = 0;
        this.z = Array.from({ length: size * 2 }, (_, i) => [Math.imul(i + 1, 0x9E3779B1) ^ Math.imul(i + 77, 0x85EBCA6B) >>> 7, Math.imul(i + 5, 0xC2B2AE35) ^ Math.imul(i + 3, 0x27D4EB2F) >>> 9]);
        board.forEach((v, i) => { if (v) this.put(i, v - 1); });
    }

    _line(i, p, delta) {
        const own = this.count[p], other = this.count[1 - p], l = this.lines[i], m = own[i], o = other[i];
        // own attraction applies only to lines without foreign stones, and vice versa
        const before = o ? 0 : this.gain[m], after = o ? 0 : this.gain[m + delta];
        const foe0 = m ? 0 : this.gain[o], foe1 = m + delta ? 0 : this.gain[o];
        if (before !== after) for (const c of l) this.heat[p][c] += after - before;
        if (foe0 !== foe1) for (const c of l) this.heat[1 - p][c] += foe1 - foe0;
        this.score[p] += (o ? 0 : this.worth[m + delta]) - (o ? 0 : this.worth[m]);
        this.score[1 - p] += (m + delta ? 0 : this.worth[o]) - (m ? 0 : this.worth[o]);
        own[i] = m + delta;
    }
    put(c, p) { this.b[c] = p + 1; this.stones++; for (const i of this.through[c]) this._line(i, p, 1); this.hash ^= this.z[c * 2 + p][0]; this.hash2 ^= this.z[c * 2 + p][1]; }
    take(c, p) { this.b[c] = 0; this.stones--; for (const i of this.through[c]) this._line(i, p, -1); this.hash ^= this.z[c * 2 + p][0]; this.hash2 ^= this.z[c * 2 + p][1]; }

    cells() { if (this.playable) return this.playable(this); const out = []; for (let i = 0; i < this.size; i++) if (!this.b[i]) out.push(i); return out; }

    /** Sorted useful moves; `forced` when there is a win or a necessary block. */
    options(p, width) {
        const all = this.cells(), own = this.heat[p], foe = this.heat[1 - p];
        for (const c of all) if (own[c] >= 1e6) return { list: [c], win: true };
        const block = all.filter(c => foe[c] >= 1e6); if (block.length) return { list: block, forced: true };
        const scored = all.map(c => [own[c] * 1.25 + foe[c] + this.central[c], c]).sort((a, b) => b[0] - a[0]);
        return { list: scored.slice(0, width).map(x => x[1]) };
    }

    search(p, time, { width = 14, maxDepth = 40 } = {}) {
        const deadline = performance.now() + time, table = new Map(); let nodes = 0;
        const visit = (me, depth, alpha, beta, ply, chain) => {
            if ((++nodes & 63) === 0 && performance.now() > deadline) throw TIMEOUT;
            const o = this.options(me, width);
            if (o.win) return 1e6 - ply; if (!o.list.length) return 0;
            if (o.forced && o.list.length > 1 && !this.playable) return ply + 2 - 1e6;
            if (depth <= 0 && (!o.forced || chain > 16)) return (this.score[me] * 1.35 - this.score[1 - me]);
            const key = (this.hash >>> 0) * 2097152 + (this.hash2 >>> 11 & 2097151) + me * 0.5, hit = table.get(key);
            if (hit && hit.d >= depth) { if (hit.f === 0 || (hit.f === 1 && hit.v >= beta) || (hit.f === 2 && hit.v <= alpha)) return hit.v; }
            let list = o.list; if (hit && list.length > 1) list = [hit.m, ...list.filter(c => c !== hit.m)];
            const start = alpha; let best = -Infinity, move = list[0];
            for (const c of list) {
                this.put(c, me);
                let v; try { v = -visit(1 - me, o.forced ? depth : depth - 1, -beta, -alpha, ply + 1, o.forced ? chain + 1 : chain); } finally { this.take(c, me); }
                if (v > best) { best = v; move = c; } if (v > alpha) alpha = v; if (alpha >= beta) break;
            }
            if (table.size > 500000) table.clear();
            table.set(key, { d: depth, v: best, f: best >= beta ? 1 : best <= start ? 2 : 0, m: move });
            return best;
        };
        const root = this.options(p, width + 8); let result = { move: root.list[0], value: 0, depth: 0 };
        if (root.list.length < 2 || root.win) return result;
        let list = root.list;
        for (let depth = 1; depth <= maxDepth; depth++) {
            try {
                let best = null, alpha = -Infinity;
                for (const c of list) { this.put(c, p); let v; try { v = -visit(1 - p, depth - 1, -Infinity, -alpha, 1, 0); } finally { this.take(c, p); } if (!best || v > best.value) best = { move: c, value: v }; alpha = Math.max(alpha, v); }
                result = { ...best, depth }; list = [best.move, ...list.filter(c => c !== best.move)];
                if (Math.abs(best.value) > 9e5) break;
            } catch (e) { if (e !== TIMEOUT) throw e; break; }
        }
        result.nodes = nodes; return result;
    }

    choose(p, level, random, time) {
        const all = this.cells(); if (!all.length) return null;
        if (random() < slipChance(level)) { // a distracted player judges cells by eye and may overlook threats
            return pickBySkill(all.map(c => ({ move: c, value: Math.log(1 + this.heat[p][c] * 1.2 + this.heat[1 - p][c] + this.central[c]) })), Math.min(level, 9), 0.35, random);
        }
        return this.search(p, thinkTime(level, time)).move;
    }
}
