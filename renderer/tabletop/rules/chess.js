/**
 * Chess and Chess960. The engine uses a 0x88 board with make/unmake, a hash
 * table, null-move pruning, killers, history ordering and quiescence search.
 */
import { makeRng } from '../core/rng.js';
import { pickSloppy, slipChance, thinkTime } from '../core/search.js';

export const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const VALUE = [0, 100, 325, 335, 500, 975, 0];
const PST = {
    [P]: [0,0,0,0,0,0,0,0,50,50,50,50,50,50,50,50,10,10,20,30,30,20,10,10,5,5,10,25,25,10,5,5,0,0,0,20,20,0,0,0,5,-5,-10,0,0,-10,-5,5,5,10,10,-20,-20,10,10,5,0,0,0,0,0,0,0,0],
    [N]: [-50,-40,-30,-30,-30,-30,-40,-50,-40,-20,0,0,0,0,-20,-40,-30,0,10,15,15,10,0,-30,-30,5,15,20,20,15,5,-30,-30,0,15,20,20,15,0,-30,-30,5,10,15,15,10,5,-30,-40,-20,0,5,5,0,-20,-40,-50,-40,-30,-30,-30,-30,-40,-50],
    [B]: [-20,-10,-10,-10,-10,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,10,10,5,0,-10,-10,5,5,10,10,5,5,-10,-10,0,10,10,10,10,0,-10,-10,10,10,10,10,10,10,-10,-10,5,0,0,0,0,5,-10,-20,-10,-10,-10,-10,-10,-10,-20],
    [R]: [0,0,0,0,0,0,0,0,5,10,10,10,10,10,10,5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,-5,0,0,0,0,0,0,-5,0,0,0,5,5,0,0,0],
    [Q]: [-20,-10,-10,-5,-5,-10,-10,-20,-10,0,0,0,0,0,0,-10,-10,0,5,5,5,5,0,-10,-5,0,5,5,5,5,0,-5,0,0,5,5,5,5,0,-5,-10,5,5,5,5,5,0,-10,-10,0,5,0,0,0,0,-10,-20,-10,-10,-5,-5,-10,-10,-20],
    [K]: [-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-30,-40,-40,-50,-50,-40,-40,-30,-20,-30,-30,-40,-40,-30,-30,-20,-10,-20,-20,-20,-20,-20,-20,-10,20,20,0,0,0,0,20,20,20,30,10,0,0,10,30,20],
};
const KING_END = [-50,-40,-30,-20,-20,-30,-40,-50,-30,-20,-10,0,0,-10,-20,-30,-30,-10,20,30,30,20,-10,-30,-30,-10,30,40,40,30,-10,-30,-30,-10,30,40,40,30,-10,-30,-30,-10,20,30,30,20,-10,-30,-30,-30,0,0,0,0,-30,-30,-50,-30,-30,-30,-30,-30,-30,-50];
const PASSED = [0, 120, 80, 50, 30, 15, 10, 0];
const KNIGHT = [-33, -31, -18, -14, 14, 18, 31, 33], DIAG = [-17, -15, 15, 17], ORTH = [-16, -1, 1, 16], ALL = [...DIAG, ...ORTH];
const PHASE = [0, 0, 1, 1, 2, 4, 0];

const Z = (() => {
    const r = makeRng(0xC4E55), word = () => (r() * 0x100000000) | 0;
    return { lo: Int32Array.from({ length: 13 * 128 }, word), hi: Int32Array.from({ length: 13 * 128 }, word), turnLo: word(), turnHi: word(), epLo: Int32Array.from({ length: 128 }, word), castleLo: Int32Array.from({ length: 128 * 4 }, word) };
})();

const to88 = s => (s >> 3) * 16 + (s & 7), to64 = s => (s >> 4) * 8 + (s & 7);

/** Move encoding: from | to << 7 | promotion << 14 | flag << 17. */
const F_EP = 1, F_DOUBLE = 2, F_OO = 3, F_OOO = 4;
const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mPromo = m => (m >> 14) & 7, mFlag = m => (m >> 17) & 7;

export class Engine {
    constructor(state) {
        this.b = new Int8Array(128);
        state.board.forEach((p, i) => { this.b[to88(i)] = p; });
        this.side = state.turn === 0 ? 1 : -1;
        this.rooks = state.castling.map(s => s < 0 ? -1 : to88(s)); // [white O-O, white O-O-O, black O-O, black O-O-O]
        this.ep = state.ep < 0 ? -1 : to88(state.ep);
        this.king = { 1: -1, '-1': -1 };
        this.stack = [];
        this.lo = 0; this.hi = 0;
        for (let s = 0; s < 128; s++) if (!(s & 0x88) && this.b[s]) { if (Math.abs(this.b[s]) === K) this.king[Math.sign(this.b[s])] = s; this._hash(this.b[s], s); }
        if (this.side < 0) { this.lo ^= Z.turnLo; this.hi ^= Z.turnHi; }
        this.rooks.forEach((r, i) => { if (r >= 0) this.lo ^= Z.castleLo[i * 128 + r]; });
        if (this.ep >= 0) this.lo ^= Z.epLo[this.ep];
        this.seen = new Map(Object.entries(state.seen || {}));
    }

    _hash(p, s) { this.lo ^= Z.lo[(p + 6) * 128 + s]; this.hi ^= Z.hi[(p + 6) * 128 + s]; }
    _put(s, p) { const o = this.b[s]; if (o) this._hash(o, s); if (p) this._hash(p, s); this.b[s] = p; }

    attacked(s, by) {
        const b = this.b;
        for (const d of by > 0 ? [15, 17] : [-15, -17]) { const t = s + d; if (!(t & 0x88) && b[t] === P * by) return true; }
        for (const d of KNIGHT) { const t = s + d; if (!(t & 0x88) && b[t] === N * by) return true; }
        for (const d of ALL) { const t = s + d; if (!(t & 0x88) && b[t] === K * by) return true; }
        for (const d of DIAG) for (let t = s + d; !(t & 0x88); t += d) { const p = b[t]; if (p) { if (p === B * by || p === Q * by) return true; break; } }
        for (const d of ORTH) for (let t = s + d; !(t & 0x88); t += d) { const p = b[t]; if (p) { if (p === R * by || p === Q * by) return true; break; } }
        return false;
    }
    inCheck(side = this.side) { return this.attacked(this.king[side], -side); }

    /** Pseudo-legal moves; king safety is checked after make(). */
    generate(capturesOnly = false) {
        const out = [], { b, side } = this;
        const pawn = (f, t, flag = 0) => { if ((t >> 4) === (side > 0 ? 0 : 7)) for (const q of capturesOnly ? [Q] : [Q, N, R, B]) out.push(f | t << 7 | q << 14); else out.push(f | t << 7 | flag << 17); };
        for (let s = 0; s < 128; s++) {
            if (s & 0x88) { s += 7; continue; }
            const p = b[s] * side; if (p <= 0) continue;
            if (p === P) {
                const f = -16 * side, one = s + f;
                if (!b[one]) {
                    if (!capturesOnly || (one >> 4) === (side > 0 ? 0 : 7)) pawn(s, one);
                    if (!capturesOnly && (s >> 4) === (side > 0 ? 6 : 1) && !b[one + f]) out.push(s | (one + f) << 7 | F_DOUBLE << 17);
                }
                for (const d of [f - 1, f + 1]) { const t = s + d; if (t & 0x88) continue; if (b[t] * side < 0) pawn(s, t); else if (t === this.ep && !b[t]) out.push(s | t << 7 | F_EP << 17); }
            } else if (p === N || p === K) {
                for (const d of p === N ? KNIGHT : ALL) { const t = s + d; if (!(t & 0x88) && (capturesOnly ? b[t] * side < 0 : b[t] * side <= 0)) out.push(s | t << 7); }
                if (p === K && !capturesOnly) this._castles(s, out);
            } else {
                for (const d of p === B ? DIAG : p === R ? ORTH : ALL) for (let t = s + d; !(t & 0x88); t += d) { const q = b[t] * side; if (q > 0) break; if (q < 0 || !capturesOnly) out.push(s | t << 7); if (q < 0) break; }
            }
        }
        return out;
    }

    _castles(king, out) {
        const home = this.side > 0 ? 112 : 0, base = this.side > 0 ? 0 : 2;
        for (let i = 0; i < 2; i++) {
            const rook = this.rooks[base + i]; if (rook < 0 || this.attacked(king, -this.side)) continue;
            const kTo = home + (i ? 2 : 6), rTo = home + (i ? 3 : 5);
            let ok = true;
            for (let s = Math.min(king, kTo, rook, rTo); s <= Math.max(king, kTo, rook, rTo); s++) {
                const inKing = s >= Math.min(king, kTo) && s <= Math.max(king, kTo), inRook = s >= Math.min(rook, rTo) && s <= Math.max(rook, rTo);
                if ((inKing || inRook) && s !== king && s !== rook && this.b[s]) ok = false;
                if (inKing && s !== king && this.attackedWithout(s, king)) ok = false;
            }
            if (ok) out.push(king | rook << 7 | (i ? F_OOO : F_OO) << 17);
        }
    }
    attackedWithout(s, empty) { const k = this.b[empty]; this.b[empty] = 0; const r = this.attacked(s, -this.side); this.b[empty] = k; return r; }

    make(m) {
        const from = mFrom(m), to = mTo(m), flag = mFlag(m), side = this.side, piece = this.b[from];
        const u = { m, captured: 0, at: to, rooks: this.rooks.slice(), ep: this.ep, lo: this.lo, hi: this.hi, king: this.king[side], rook: 0 };
        if (this.ep >= 0) this.lo ^= Z.epLo[this.ep];
        this.ep = -1;
        if (flag === F_OO || flag === F_OOO) {
            const home = side > 0 ? 112 : 0, rook = this.b[to], kTo = home + (flag === F_OO ? 6 : 2), rTo = home + (flag === F_OO ? 5 : 3);
            this._put(from, 0); this._put(to, 0); this._put(kTo, piece); this._put(rTo, rook); this.king[side] = kTo; u.kTo = kTo; u.rTo = rTo; u.rook = rook;
        } else {
            if (flag === F_EP) u.at = to + 16 * side;
            u.captured = this.b[u.at];
            if (u.captured) this._put(u.at, 0);
            this._put(from, 0); this._put(to, mPromo(m) ? mPromo(m) * side : piece);
            if (Math.abs(piece) === K) this.king[side] = to;
            if (flag === F_DOUBLE) { this.ep = (from + to) >> 1; this.lo ^= Z.epLo[this.ep]; }
        }
        const drop = i => { if (this.rooks[i] >= 0) { this.lo ^= Z.castleLo[i * 128 + this.rooks[i]]; this.rooks[i] = -1; } };
        const own = side > 0 ? 0 : 2;
        if (Math.abs(piece) === K) { drop(own); drop(own + 1); }
        for (let i = 0; i < 4; i++) if (this.rooks[i] >= 0 && (this.rooks[i] === from || this.rooks[i] === to)) drop(i);
        this.side = -side; this.lo ^= Z.turnLo; this.hi ^= Z.turnHi;
        this.stack.push(u);
        return !this.attacked(this.king[side], -side);
    }

    unmake() {
        const u = this.stack.pop(), m = u.m, from = mFrom(m), to = mTo(m), side = this.side = -this.side, b = this.b;
        if (u.rook) { b[u.kTo] = 0; b[u.rTo] = 0; b[from] = K * side; b[to] = u.rook; }
        else { const p = b[to]; b[to] = 0; b[from] = mPromo(m) ? P * side : p; if (u.captured) b[u.at] = u.captured; }
        this.king[side] = u.king; this.rooks = u.rooks; this.ep = u.ep; this.lo = u.lo; this.hi = u.hi;
    }

    passMove() { this.stack.push({ pass: true, ep: this.ep, lo: this.lo, hi: this.hi }); if (this.ep >= 0) this.lo ^= Z.epLo[this.ep]; this.ep = -1; this.side = -this.side; this.lo ^= Z.turnLo; this.hi ^= Z.turnHi; }
    unpass() { const u = this.stack.pop(); this.side = -this.side; this.ep = u.ep; this.lo = u.lo; this.hi = u.hi; }

    legal() { return this.generate().filter(m => { const ok = this.make(m); this.unmake(); return ok; }); }
    perft(d) { if (!d) return 1; let n = 0; for (const m of this.generate()) { if (this.make(m)) n += this.perft(d - 1); this.unmake(); } return n; }

    evaluate() {
        const { b } = this; let mid = 0, end = 0, phase = 0; const bishops = [0, 0], files = [new Uint8Array(10), new Uint8Array(10)], front = [new Int8Array(10).fill(9), new Int8Array(10).fill(-1)];
        for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } if (b[s] === P) { files[0][(s & 7) + 1]++; front[0][(s & 7) + 1] = Math.min(front[0][(s & 7) + 1], s >> 4); } else if (b[s] === -P) { files[1][(s & 7) + 1]++; front[1][(s & 7) + 1] = Math.max(front[1][(s & 7) + 1], s >> 4); } }
        for (let s = 0; s < 128; s++) {
            if (s & 0x88) { s += 7; continue; }
            const p = b[s]; if (!p) continue;
            const t = Math.abs(p), c = p > 0 ? 1 : -1, i = c > 0 ? to64(s) : to64(s) ^ 56, f = (s & 7) + 1, own = c > 0 ? 0 : 1;
            let v = VALUE[t], bonus = 0; phase += PHASE[t];
            if (t === K) { mid += c * PST[K][i]; end += c * KING_END[i]; if (!files[own][f]) mid -= c * 18; continue; }
            v += PST[t][i];
            if (t === P) {
                if (files[own][f] > 1) bonus -= 10;
                if (!files[own][f - 1] && !files[own][f + 1]) bonus -= 12;
                const r = s >> 4, blocked = c > 0 ? [f - 1, f, f + 1].some(k => files[1][k] && this._pawnAhead(k, r, -P, -16)) : [f - 1, f, f + 1].some(k => files[0][k] && this._pawnAhead(k, r, P, 16));
                if (!blocked) { const rank = c > 0 ? r : 7 - r; mid += c * PASSED[rank] * 0.5; end += c * PASSED[rank] * 1.3; }
            } else if (t === B) { bishops[own]++; bonus += this._mobility(s, DIAG) * 4 - 16; }
            else if (t === R) { if (!files[own][f]) bonus += files[1 - own][f] ? 12 : 22; bonus += this._mobility(s, ORTH) * 2 - 10; }
            else if (t === N) { let n = 0; for (const d of KNIGHT) { const q = s + d; if (!(q & 0x88) && b[q] * c <= 0) n++; } bonus += n * 3 - 10; }
            mid += c * (v + bonus); end += c * (v + bonus);
        }
        if (bishops[0] > 1) { mid += 28; end += 45; } if (bishops[1] > 1) { mid -= 28; end -= 45; }
        const k = Math.min(24, phase) / 24;
        return Math.round((mid * k + end * (1 - k)) * this.side) + 8;
    }
    _pawnAhead(file, rank, piece, step) { for (let s = rank * 16 + file - 1 + step; !(s & 0x88) && s >= 0; s += step) if (this.b[s] === piece) return true; return false; }
    _mobility(s, dirs) { let n = 0; for (const d of dirs) for (let t = s + d; !(t & 0x88); t += d) { n++; if (this.b[t]) break; } return n; }

    /** Iterative deepening. Returns { move, value, depth, nodes }. */
    search(time, maxDepth = 40) {
        const deadline = performance.now() + time, SIZE = 1 << 20, MASK = SIZE - 1;
        Engine.table ||= { hi: new Int32Array(SIZE), move: new Int32Array(SIZE), value: new Int16Array(SIZE), info: new Uint8Array(SIZE) };
        const T = Engine.table; T.info.fill(0);
        const killers = [], history = new Int32Array(128 * 128), path = [];
        const MATE = 30000; let nodes = 0; const STOP = {};
        const score = (m, first, ply) => {
            if (m === first) return 1e9;
            const victim = Math.abs(this.b[mTo(m)]);
            if ((victim && mFlag(m) < F_OO) || mPromo(m)) return 1e6 + VALUE[victim] * 10 + VALUE[mPromo(m)] * 8 - Math.abs(this.b[mFrom(m)]);
            if (killers[ply]?.[0] === m) return 9e5; if (killers[ply]?.[1] === m) return 8e5;
            return history[mFrom(m) * 128 + mTo(m)];
        };
        const sorted = (list, first, ply) => { const s = list.map(m => [score(m, first, ply), m]); s.sort((a, b) => b[0] - a[0]); return s; };
        const quiet = (alpha, beta, ply) => {
            if ((++nodes & 1023) === 0 && performance.now() > deadline) throw STOP;
            const check = ply < 40 && this.inCheck();
            let best = -MATE + ply;
            if (!check) { best = this.evaluate(); if (best >= beta) return best; if (best > alpha) alpha = best; }
            for (const [, m] of sorted(this.generate(!check), 0, 63)) {
                if (!check && best + VALUE[Math.abs(this.b[mTo(m)])] + 200 < alpha && !mPromo(m) && mFlag(m) !== F_EP) continue;
                if (!this.make(m)) { this.unmake(); continue; }
                const v = -quiet(-beta, -alpha, ply + 1); this.unmake();
                if (v > best) best = v; if (v > alpha) alpha = v; if (alpha >= beta) break;
            }
            return best;
        };
        const visit = (depth, alpha, beta, ply, canNull) => {
            if ((++nodes & 1023) === 0 && performance.now() > deadline) throw STOP;
            const id = `${this.lo}:${this.hi}`;
            if (ply && (path.includes(id) || (this.seen.get(id) || 0) >= 1)) return 0;
            const check = this.inCheck(); if (check) depth++;
            if (depth <= 0) return quiet(alpha, beta, ply);
            const slot = this.lo & MASK, known = T.info[slot] && T.hi[slot] === this.hi; let first = known ? T.move[slot] : 0;
            if (known && (T.info[slot] >> 2) >= depth && ply) { const v = T.value[slot], f = T.info[slot] & 3; if (f === 1 || (f === 2 && v >= beta) || (f === 3 && v <= alpha)) return v; }
            const pv = beta - alpha > 1;
            if (canNull && !check && !pv && depth >= 3 && this._hasPieces() && this.evaluate() >= beta) { this.passMove(); const v = -visit(depth - 3 - (depth > 6), -beta, -beta + 1, ply + 1, false); this.unpass(); if (v >= beta) return v >= MATE - 200 ? beta : v; }
            path.push(id);
            let best = -Infinity, bestMove = 0, count = 0; const start = alpha;
            for (const [, m] of sorted(this.generate(), first, ply)) {
                const tactical = this.b[mTo(m)] || mPromo(m);
                if (!this.make(m)) { this.unmake(); continue; }
                count++; let v;
                if (count === 1) v = -visit(depth - 1, -beta, -alpha, ply + 1, true);
                else {
                    const cut = depth >= 3 && count > 4 && !tactical && !check ? (count > 12 ? 2 : 1) : 0;
                    v = -visit(depth - 1 - cut, -alpha - 1, -alpha, ply + 1, true);
                    if (v > alpha && (cut || v < beta)) v = -visit(depth - 1, -beta, -alpha, ply + 1, true);
                }
                this.unmake();
                if (v > best) { best = v; bestMove = m; }
                if (v > alpha) alpha = v;
                if (alpha >= beta) { if (!tactical) { const k = killers[ply] ||= [0, 0]; if (k[0] !== m) { k[1] = k[0]; k[0] = m; } history[mFrom(m) * 128 + mTo(m)] += depth * depth; } break; }
            }
            path.pop();
            if (!count) return check ? ply - MATE : 0;
            T.hi[slot] = this.hi; T.move[slot] = bestMove; T.value[slot] = best; T.info[slot] = Math.min(63, depth) << 2 | (best >= beta ? 2 : best <= start ? 3 : 1);
            return best;
        };
        let list = this.legal(), result = { move: list[0] ?? 0, value: 0, depth: 0 };
        if (list.length < 2) return result;
        list = sorted(list, 0, 0).map(x => x[1]);
        const depthMark = this.stack.length;
        for (let depth = 1; depth <= maxDepth; depth++) {
            try {
                let alpha = -Infinity, best = 0;
                list.forEach((m, i) => {
                    this.make(m); let v;
                    if (!i) v = -visit(depth - 1, -MATE, MATE, 1, true);
                    else { v = -visit(depth - 1, -alpha - 1, -alpha, 1, true); if (v > alpha) v = -visit(depth - 1, -MATE, -alpha, 1, true); }
                    this.unmake(); if (v > alpha) { alpha = v; best = m; }
                });
                result = { move: best, value: alpha, depth };
                list = [best, ...list.filter(m => m !== best)];
                if (Math.abs(alpha) > MATE - 200) break;
            } catch (e) { if (e !== STOP) throw e; while (this.stack.length > depthMark) this.stack.at(-1).pass ? this.unpass() : this.unmake(); break; }
        }
        result.nodes = nodes; return result;
    }
    _hasPieces() { for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const p = this.b[s] * this.side; if (p > P && p < K) return true; } return false; }

    /** One-move-deep scores for the distracted player. */
    glance() { return this.legal().map(m => { this.make(m); let v = Infinity; for (const [, r] of this.generate(true).map(x => [0, x])) { if (this.make(r)) v = Math.min(v, this.evaluate()); this.unmake(); } v = Math.min(v, -this.evaluate()); const end = !this.legal().length; if (end) v = this.inCheck() ? 1e5 : 0; this.unmake(); return { move: m, value: v }; }); }
}

function backRank(seed) {
    const r = makeRng(seed), row = Array(8).fill(0), free = () => row.map((p, i) => p ? -1 : i).filter(i => i >= 0), pick = a => a[Math.floor(r() * a.length)];
    row[pick([1, 3, 5, 7])] = B; row[pick([0, 2, 4, 6])] = B; row[pick(free())] = Q; row[pick(free())] = N; row[pick(free())] = N;
    free().forEach((s, i) => { row[s] = [R, K, R][i]; });
    return row;
}

const NAMES = ['White', 'Black'];
const decode = (engine, m, standard) => {
    const flag = mFlag(m), castle = flag === F_OO || flag === F_OOO, from = to64(mFrom(m)), row = from & 56;
    const to = castle && standard ? row + (flag === F_OO ? 6 : 2) : to64(mTo(m));
    const captured = castle ? null : flag === F_EP ? to64(mTo(m) + 16 * engine.side) : engine.b[mTo(m)] ? to : null;
    return { from, to, code: m, promotion: mPromo(m) || undefined, castle: castle ? (flag === F_OO ? 'K' : 'Q') : undefined, capture: captured ?? undefined };
};

export default {
    id: 'chess', title: 'Chess', group: 'Board', seats: () => 2, sides: true, names: NAMES,
    description: 'The royal game with a real engine; optionally with Chess960 starting positions.',
    settings: [{ key: 'chess960', label: 'Random start (Chess960)', type: 'toggle', default: false }],
    create(settings, seed) {
        const row = settings.chess960 ? backRank(seed) : [R, N, B, Q, K, B, N, R], board = Array(64).fill(0);
        row.forEach((p, i) => { board[i] = -p; board[8 + i] = -P; board[48 + i] = P; board[56 + i] = p; });
        const rooks = row.map((p, i) => p === R ? i : -1).filter(i => i >= 0);
        const state = { board, turn: 0, winner: null, castling: [56 + rooks[1], 56 + rooks[0], rooks[1], rooks[0]], ep: -1, quiet: 0, seen: {}, standard: !settings.chess960, last: null, taken: [[], []], message: 'White to move.', check: false };
        const e = new Engine(state); state.seen[`${e.lo}:${e.hi}`] = 1;
        return state;
    },
    legal(state) { if (state.winner !== null) return []; const e = new Engine(state); return e.legal().map(m => decode(e, m, state.standard)); },
    apply(state, action, seat) {
        if (state.winner !== null || seat !== state.turn) return false;
        const e = new Engine(state), m = e.legal().find(x => x === action.code); if (m === undefined) return false;
        const info = decode(e, m, state.standard), moved = Math.abs(state.board[info.from]), taken = info.capture !== undefined ? Math.abs(state.board[info.capture]) : 0;
        e.make(m);
        for (let s = 0; s < 64; s++) state.board[s] = e.b[to88(s)];
        state.castling = e.rooks.map(r => r < 0 ? -1 : to64(r)); state.ep = e.ep < 0 ? -1 : to64(e.ep);
        state.quiet = taken || moved === P ? 0 : state.quiet + 1;
        if (taken) state.taken[seat].push(taken);
        const id = `${e.lo}:${e.hi}`; state.seen[id] = (state.seen[id] || 0) + 1;
        state.turn = 1 - seat; state.last = info; state.check = e.inCheck();
        const men = state.board.map(Math.abs).filter(p => p && p !== K);
        const end = (w, text) => { state.winner = w; state.message = text; };
        if (!e.legal().length) state.check ? end(seat, `Checkmate. ${NAMES[seat]} wins.`) : end(-1, 'Stalemate. Draw.');
        else if (!men.length || (men.length === 1 && (men[0] === N || men[0] === B))) end(-1, 'Draw: not enough material to win.');
        else if (state.seen[id] >= 3) end(-1, 'Draw by repetition.');
        else if (state.quiet >= 100) end(-1, 'Draw by the fifty-move rule.');
        else state.message = state.check ? `${NAMES[state.turn]} is in check.` : `${NAMES[state.turn]} to move.`;
        return true;
    },
    think(state, { level, random }) {
        const e = new Engine(state), pack = m => decode(e, m, state.standard);
        if (random() < slipChance(level)) { const s = e.glance(); if (s.length) return pack(pickSloppy(s, 6 + (10 - level) * 9, random)); }
        return pack(e.search(thinkTime(level, 2200)).move);
    },
};
