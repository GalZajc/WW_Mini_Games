/** Fast Go board on an arbitrary graph (rectangle or the surface of a cuboid) with a RAVE tree search. */
import { pickSloppy, slipChance, thinkTime } from './search.js';
import { makeRng } from './rng.js';

const graphs = new Map();
/** { points: [{x,y,z}], near, diag, stars } for { shape, nx, ny, nz }. */
export function goGraph({ shape, nx, ny, nz }) {
    const key = [shape, nx, ny, shape === 'cuboid' ? nz : 1].join();
    if (!graphs.has(key)) {
        const D = shape === 'cuboid' ? nz : 1, points = [], index = new Map();
        for (let z = 0; z < D; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
            if (D > 1 && x && y && z && x < nx - 1 && y < ny - 1 && z < D - 1) continue;
            index.set(`${x},${y},${z}`, points.length); points.push({ x, y, z });
        }
        const near = points.map(({ x, y, z }) => [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([a, b, c]) => index.get(`${x + a},${y + b},${z + c}`)).filter(i => i !== undefined));
        const diag = points.map((_, p) => { const seen = new Map(); for (const q of near[p]) for (const r of near[q]) if (r !== p && !near[p].includes(r)) seen.set(r, (seen.get(r) || 0) + 1); return [...seen].filter(([, n]) => n > 1).map(([r]) => r); });
        let stars = [];
        if (D === 1 && nx >= 7 && ny >= 7) { const pick = n => { const e = n < 13 ? 2 : 3; return [e, n - 1 - e, (n - 1) / 2]; }, [a, b, c] = pick(nx), [d, e, f] = pick(ny); stars = [[b, d], [a, e], [b, e], [a, d], [c, f], [a, f], [b, f], [c, d], [c, e]].filter(([x, y]) => Number.isInteger(x) && Number.isInteger(y)).map(([x, y]) => y * nx + x); }
        graphs.set(key, { points, near, diag, stars, n: points.length });
    }
    return graphs.get(key);
}

export class GoBoard {
    constructor(graph) { this.g = graph; const n = graph.n; this.c = new Int8Array(n); this.head = new Int16Array(n); this.next = new Int16Array(n); this.libs = new Int32Array(n); this.sum = new Int32Array(n); this.sq = new Float64Array(n); this.ko = -1; this.empty = new Int16Array(n); this.where = new Int16Array(n); this.free = n; for (let i = 0; i < n; i++) { this.empty[i] = i; this.where[i] = i; } }
    copy(o) { this.c.set(o.c); this.head.set(o.head); this.next.set(o.next); this.libs.set(o.libs); this.sum.set(o.sum); this.sq.set(o.sq); this.empty.set(o.empty); this.where.set(o.where); this.free = o.free; this.ko = o.ko; }
    load(cells, ko = -1) { for (let i = 0; i < cells.length; i++) if (cells[i]) this.place(i, cells[i]); this.ko = ko; return this; }
    _use(p) { const w = this.where[p], last = this.empty[--this.free]; this.empty[w] = last; this.where[last] = w; this.empty[this.free] = p; this.where[p] = this.free; }
    _free(p) { const w = this.where[p], first = this.empty[this.free]; this.empty[w] = first; this.where[first] = w; this.empty[this.free] = p; this.where[p] = this.free++; }
    atari(h) { return this.libs[h] * this.sq[h] === this.sum[h] * this.sum[h]; }
    legal(p, c) {
        if (this.c[p] || p === this.ko) return false;
        for (const q of this.g.near[p]) { const v = this.c[q]; if (!v) return true; const a = this.atari(this.head[q]); if (v === c ? !a : a) return true; }
        return false;
    }
    /** Returns the number of captured stones. */
    place(p, c) {
        const { c: b, head, next, libs, sum, sq } = this, near = this.g.near[p]; let taken = 0, last = -1;
        b[p] = c; head[p] = p; next[p] = p; libs[p] = sum[p] = sq[p] = 0; this.ko = -1; this._use(p);
        for (const q of near) { if (!b[q]) { libs[p]++; sum[p] += q + 1; sq[p] += (q + 1) * (q + 1); } else { const h = head[q]; libs[h]--; sum[h] -= p + 1; sq[h] -= (p + 1) * (p + 1); } }
        for (const q of near) if (b[q] === c && head[q] !== head[p]) {
            const h = head[p], k = head[q]; libs[h] += libs[k]; sum[h] += sum[k]; sq[h] += sq[k];
            let x = k; do { head[x] = h; x = next[x]; } while (x !== k); const t = next[h]; next[h] = next[k]; next[k] = t;
        }
        for (const q of near) if (b[q] && b[q] !== c && libs[head[q]] === 0) {
            const k = head[q], stones = []; let x = k; do { stones.push(x); x = next[x]; } while (x !== k);
            for (const s of stones) b[s] = 0;
            for (const s of stones) { this._free(s); for (const r of this.g.near[s]) if (b[r]) { const h = head[r]; libs[h]++; sum[h] += s + 1; sq[h] += (s + 1) * (s + 1); } }
            taken += stones.length; last = stones[0];
        }
        if (taken === 1 && next[p] === p && libs[p] === 1) this.ko = last;
        return taken;
    }
    eye(p, c) {
        for (const q of this.g.near[p]) if (this.c[q] !== c) return false;
        let foes = 0; const d = this.g.diag[p]; for (const q of d) if (this.c[q] === 3 - c) foes++;
        return foes < (d.length < 4 ? 1 : 2);
    }
    /** Single liberty of a group in atari. */
    liberty(h) { return this.sum[h] / this.libs[h] - 1; }
    size(h) { let n = 0, x = h; do { n++; x = this.next[x]; } while (x !== h); return n; }
    /** Move that keeps out of trouble: capture or escape next to the last move. */
    answer(last, c, random) {
        if (last < 0) return -1; const near = this.g.near[last], picks = [];
        if (this.c[last] && this.atari(this.head[last])) picks.push(this.liberty(this.head[last]));
        for (const q of near) if (this.c[q] === c && this.atari(this.head[q])) {
            const h = this.head[q]; let x = h; do { for (const r of this.g.near[x]) if (this.c[r] === 3 - c && this.atari(this.head[r])) picks.push(this.liberty(this.head[r])); x = this.next[x]; } while (x !== h);
            const l = this.liberty(h); let room = 0; for (const r of this.g.near[l]) if (!this.c[r]) room++; else if (this.c[r] === c && this.head[r] !== h && !this.atari(this.head[r])) room += 2; if (room > 1) picks.push(l);
        }
        const ok = picks.filter(p => this.legal(p, c)); return ok.length ? ok[Math.floor(random() * ok.length)] : -1;
    }
    /** Random game to the end; `played` marks who first used each point (for RAVE). */
    playout(c, last, random, played) {
        let passes = 0, limit = this.g.n * 3;
        while (passes < 2 && limit-- > 0) {
            let p = this.answer(last, c, random);
            if (p < 0) { const start = Math.floor(random() * this.free); for (let k = 0; k < this.free; k++) { const q = this.empty[(start + k) % this.free]; if (this.legal(q, c) && !this.eye(q, c)) { p = q; break; } } }
            if (p < 0) { passes++; last = -1; } else { passes = 0; this.place(p, c); if (played && !played[p]) played[p] = c; last = p; }
            c = 3 - c;
        }
    }
    /** Owner of a point after a playout. */
    owner(p) { if (this.c[p]) return this.c[p]; let v = 0; for (const q of this.g.near[p]) { if (!this.c[q]) return 0; if (v && this.c[q] !== v) return 0; v = this.c[q]; } return v; }
}

/** Probability (0..1) that black finally owns each point. */
export function ownership(graph, cells, turn, rounds, seed) {
    const base = new GoBoard(graph).load(cells), b = new GoBoard(graph), random = makeRng(seed), sum = new Float32Array(graph.n);
    for (let i = 0; i < rounds; i++) { b.copy(base); b.playout(i % 2 ? turn : 3 - turn, -1, random, null); for (let p = 0; p < graph.n; p++) { const o = b.owner(p); sum[p] += o === 1 ? 1 : o === 2 ? 0 : 0.5; } }
    return sum.map(v => v / rounds);
}

export function areaScore(graph, cells) {
    const out = [0, 0], seen = new Uint8Array(graph.n), territory = new Uint8Array(graph.n);
    for (let p = 0; p < graph.n; p++) {
        if (cells[p]) { out[cells[p] - 1]++; continue; } if (seen[p]) continue;
        const region = [p]; seen[p] = 1; let border = 0; for (let i = 0; i < region.length; i++) for (const q of graph.near[region[i]]) { if (cells[q]) border |= cells[q]; else if (!seen[q]) { seen[q] = 1; region.push(q); } }
        if (border === 1 || border === 2) { out[border - 1] += region.length; for (const q of region) territory[q] = border; }
    }
    return { area: out, territory };
}

/** Best move for `turn` (1 or 2), -1 means pass. `banned` are points forbidden by the repetition rule. */
export function chooseGo(graph, cells, ko, turn, komi, last, passed, banned, level, random) {
    const n = graph.n, base = new GoBoard(graph).load(cells, ko), own = ownership(graph, cells, turn, Math.max(60, Math.min(300, 40000 / n)), 1 + Math.floor(random() * 1e9));
    const clean = cells.map((v, p) => v === 1 && own[p] < 0.25 ? 0 : v === 2 && own[p] > 0.75 ? 0 : v), { area } = areaScore(graph, clean), lead = (area[0] - area[1] - komi) * (turn === 1 ? 1 : -1);
    const list = []; for (let p = 0; p < n; p++) if (base.legal(p, turn) && !base.eye(p, turn) && !banned.has(p)) list.push(p);
    const stones = cells.reduce((s, v) => s + (v ? 1 : 0), 0);
    const settled = stones > n * 0.35 && list.every(p => own[p] > 0.93 || own[p] < 0.07);
    if (!list.length || settled || (passed && lead > 0 && stones > n * 0.3)) return -1;
    const edge = graph.near.map(q => 4 - q.length), empty = stones < n * 0.12;
    const prior = (b, p, c, prev) => { // simple shape knowledge, as a win rate
        let v = 0.5, own1 = 0, foe = 0;
        for (const q of graph.near[p]) { if (b.c[q] === c) { own1++; if (b.atari(b.head[q])) v += 0.12; } else if (b.c[q]) { foe++; if (b.atari(b.head[q])) v += 0.22; } }
        for (const q of graph.diag[p]) { if (b.c[q] === 3 - c) v += 0.03; else if (b.c[q] === c) v += 0.02; }
        if (own1 === graph.near[p].length) v -= 0.25; if (foe && own1) v += 0.05;
        if (edge[p] > 0 && !own1 && !foe) v -= 0.13; else if (empty && !edge[p] && graph.near[p].some(q => edge[q] > 0)) v -= 0.05;
        if (prev >= 0 && (graph.near[prev].includes(p) || graph.diag[prev].includes(p))) v += 0.06;
        let room = 0; for (const q of graph.near[p]) if (!b.c[q]) room++; if (!room && !foe) v -= 0.05; if (room === 1 && !own1) v -= 0.18;
        return Math.max(0.05, Math.min(0.95, v));
    };
    if (random() < slipChance(level)) return pickSloppy(list.map(p => ({ move: p, value: prior(base, p, turn, last) + (Math.abs(own[p] - 0.5) < 0.35 ? 0.1 : -0.1) })), 0.03 * (11 - level), random);
    const node = () => ({ moves: null, n: 0 }), root = node(), b = new GoBoard(graph), played = new Uint8Array(n), end = performance.now() + thinkTime(level, 3200);
    const expand = (nd, c, prev, first) => { const m = first ? list : []; if (!first) for (let i = 0; i < b.free; i++) { const p = b.empty[i]; if (b.legal(p, c) && !b.eye(p, c)) m.push(p); } const k = m.length; nd.moves = Int16Array.from(m); nd.kids = Array(k); nd.v = new Float32Array(k); nd.w = new Float32Array(k); nd.rv = new Float32Array(k).fill(20); nd.rw = Float32Array.from(m, p => prior(b, p, c, prev) * 20); };
    let rounds = 0;
    while ((rounds++ & 15) || performance.now() < end) {
        b.copy(base); played.fill(0); let c = turn, nd = root, prev = last, passes = 0; const path = [];
        for (;;) {
            if (!nd.moves) { expand(nd, c, prev, nd === root); break; }
            if (!nd.moves.length) { if (++passes > 1) break; c = 3 - c; prev = -1; nd = nd.pass ||= node(); continue; }
            passes = 0; let best = 0, top = -1;
            for (let k = 0; k < nd.moves.length; k++) { const v = nd.v[k], r = nd.rv[k], beta = r / (r + v + r * v * 0.0012), q = v ? nd.w[k] / v : 0; const u = (1 - beta) * q + beta * nd.rw[k] / r; if (u > top && b.legal(nd.moves[k], c)) { top = u; best = k; } }
            if (top < 0) break;
            const p = nd.moves[best]; b.place(p, c); if (!played[p]) played[p] = c; path.push([nd, best, c]); prev = p; c = 3 - c; nd = nd.kids[best] ||= node(); if (nd.n++ < 2) break;
        }
        b.playout(c, prev, random, played);
        let score = -komi; for (let p = 0; p < n; p++) { const o = b.owner(p); score += o === 1 ? 1 : o === 2 ? -1 : 0; }
        const win = score > 0 ? 1 : 2;
        for (const [q, k, who] of path) { const r = who === win ? 1 : 0; q.v[k]++; q.w[k] += r; for (let m = 0; m < q.moves.length; m++) if (played[q.moves[m]] === who) { q.rv[m]++; q.rw[m] += r; } }
        if (rounds > 300000) break;
    }
    let best = 0; for (let k = 0; k < root.moves.length; k++) if (root.v[k] > root.v[best]) best = k;
    if (passed && root.w[best] / Math.max(1, root.v[best]) < 0.03) return -1;
    return root.moves[best];
}
