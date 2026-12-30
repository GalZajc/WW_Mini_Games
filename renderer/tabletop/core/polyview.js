/** Shared view of the tile laying games: trays with the remaining tiles, a ghost that snaps to legal places. */
import * as THREE from 'three';
import { TableView } from './view.js';
import { transform } from './polyomino.js';
import * as kit from './kit.js';

/** Outline of a polyomino as one inset loop of [x, z] points; cell centres lie on integers. */
function outline(cells, inset = 0.035) {
    const has = new Set(cells.map(([r, c]) => `${r},${c}`)), next = new Map(), add = (a, b) => { const k = a.join(); if (!next.has(k)) next.set(k, []); next.get(k).push(b); };
    for (const [r, c] of cells) { if (!has.has(`${r - 1},${c}`)) add([c, r], [c + 1, r]); if (!has.has(`${r},${c + 1}`)) add([c + 1, r], [c + 1, r + 1]); if (!has.has(`${r + 1},${c}`)) add([c + 1, r + 1], [c, r + 1]); if (!has.has(`${r},${c - 1}`)) add([c, r + 1], [c, r]); }
    const start = [...next.keys()][0].split(',').map(Number), loop = [start]; let at = start, dir = null; for (;;) { const list = next.get(at.join()); let k = 0; if (list.length > 1 && dir) k = Math.max(0, list.findIndex(b => dir[0] * (b[1] - at[1]) - dir[1] * (b[0] - at[0]) > 0)); const b = list.splice(k, 1)[0]; dir = [b[0] - at[0], b[1] - at[1]]; at = b; if (at.join() === start.join()) break; loop.push(at); }
    const m = loop.length, out = []; for (let i = 0; i < m; i++) { const p = loop[(i + m - 1) % m], q = loop[i], n = loop[(i + 1) % m], a = [Math.sign(q[0] - p[0]), Math.sign(q[1] - p[1])], b = [Math.sign(n[0] - q[0]), Math.sign(n[1] - q[1])]; if (a.join() === b.join()) continue; out.push([q[0] - 0.5 + (-a[1] - b[1]) * inset, q[1] - 0.5 + (a[0] + b[0]) * inset]); } return out;
}
export class PolyView extends TableView {
    cur = null;
    /** Games provide shape(tile) and boardCell(r, c). */
    board(s, holes = null) {
        const n = this.n = s.n, side = this.side = n * 0.66; this.scale = 0.5; this.stage.setup({ w: n + 1.6 + side * 2, d: n + 1.5, h: 0.4, pitch: 1.05 }); const at = (r, c) => ({ x: c - (n - 1) / 2, z: r - (n - 1) / 2 }); this.at = at; const list = []; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!holes?.(r, c)) list.push({ ...at(r, c), w: 1, d: 1 });
        this.add(kit.tiles(list, this.mat('light'), { scale: n, gap: 0.03, bevel: 0.03 })); const under = this.add(kit.box(n + 0.1, 0.1, n + 0.1, this.mat(holes ? 'dark' : 'hole'), { radius: 0, scale: n })); under.position.y = -0.068; this.add(kit.frame(n + 0.1, n + 0.1, this.mat('frame'), { width: 0.6 })); this.addCells(Array.from({ length: n * n }, (_, i) => ({ id: i, ...at(Math.floor(i / n), i % n) })));
    }
    cells(m) { return transform(this.shape(m.tile), m.turns, m.flip); }
    make(type) {
        const [kind, tile, turns, flip, seat] = type.split(':'); if (kind === 'pillar') return kit.turned('pillar', [[0, 0], [0.42, 0], [0.44, 0.04], [0.42, 0.12, 1], [0.33, 0.2, 1], [0.3, 0.55, 1], [0.36, 0.72, 1], [0.4, 0.78], [0.38, 0.84, 1], [0, 0.88, 1]], this.mat(`p${seat}`));
        const cells = this.cells({ tile: +tile, turns: +turns, flip: flip === '1' }), geometry = kit.once(`poly:${cells.join(';')}`, () => kit.slab(outline(cells), 0.2, this.mat('light'), { bevel: 0.04, scale: 6, seed: cells.length * 2.3 + cells[0][1] }).geometry), g = new THREE.Group(), ghost = kind !== 'tile';
        const m = ghost ? this._ghost(kind === 'good', seat) : this.mat(`p${seat}`); g.add(kit.solid(geometry, m)); if (!ghost) { const inlay = cells.map(([r, c]) => kit.ring(c, r, 0.2, 0.235, 0.202, 28)); g.add(kit.flat(inlay, this.mat('accent'))); } return g;
    }
    _ghost(good, seat) { const k = `ghost${good}${seat}`; if (!this.theme.materials.has(k)) this.theme.materials.set(k, new THREE.MeshStandardMaterial({ color: good ? this.theme.playerColor(+seat) : '#8a2f22', transparent: true, opacity: good ? 0.78 : 0.4, roughness: 0.5, emissive: good ? this.theme.good : '#000000', emissiveIntensity: 0.22 })); return this.theme.materials.get(k); }
    type(kind, m, seat) { return `${kind}:${m.tile}:${m.turns || 0}:${m.flip ? 1 : 0}:${seat}`; }
    /** Shelf packing of the unused tiles next to the board. */
    tray(s, seat, x0, z0, width, depth, pick) {
        const out = [], list = s.left[seat].map(tile => { const cells = this.cells({ tile, turns: 0 }), h = Math.max(...cells.map(c => c[0])) + 1, w = Math.max(...cells.map(c => c[1])) + 1; return h > w ? { tile, turns: 1, w: h, h: w } : { tile, turns: 0, w, h }; }).sort((a, b) => b.h - a.h || b.w - a.w);
        for (let k = pick ? 0.92 : this.scale; k > 0.12; k *= 0.93) { let x = 0, z = 0, row = 0; out.length = 0; for (const t of list) { if (x + t.w * k > width && x) { x = 0; z += row + 0.28 * k; row = 0; } out.push({ key: `t${seat}:${t.tile}`, type: this.type('tile', t, seat), x: x0 + x + 0.5 * k, z: z0 + z + 0.5 * k, y: kit.FLOOR, s: k, pick: pick ? `t${t.tile}` : undefined, tile: t.tile }); x += (t.w + 0.35) * k; row = Math.max(row, t.h * k); } if (z + row <= depth) break; } return out;
    }
    layout(s) {
        const n = this.n, out = s.tiles.map(t => ({ key: `t${t.seat}:${t.tile}`, type: this.type('tile', t, t.seat), ...this.at(t.r, t.c), y: 0 })), me = this.session?.mode === 'hotseat' ? s.turn : this.seat, others = s.left.map((_, i) => i).filter(i => i !== me), z0 = -n / 2;
        out.push(...this.tray(s, me, n / 2 + 1.05, z0, this.side - 0.3, n, true).map(t => this.cur?.tile === t.tile ? { ...t, y: t.y + 0.3 } : t)); others.forEach((o, i) => out.push(...this.tray(s, o, -n / 2 - 0.95 - this.side + 0.2, z0 + i * n / others.length, this.side - 0.3, n / others.length - 0.4, false)));
        if (this.cur && this.interactive && this._spot) out.push({ key: 'ghost', type: this.type(this._spot.ok ? 'good' : 'bad', this.cur, me), ...this.at(this._spot.r, this._spot.c), y: this._spot.ok ? 0.03 : 0.12 }); return out;
    }
    enter(object, pose, order) { if (this._quick) { this._pose(object, pose); return Promise.resolve(); } return super.enter(object, pose, order); }
    leave(object, from) { if (this._quick || from.key === 'ghost') { object.removeFromParent(); return Promise.resolve(); } return super.leave(object, from); }
    transform(before, object, from, pose) { before.removeFromParent(); if (this._quick) { this._pose(object, pose); return Promise.resolve(); } return this._travel(object, from, pose, { lift: 0.9 }); }
    show(state, action, animate) { this.cur = null; this._spot = null; this._moves = null; return super.show(state, action, animate); }
    options() { return this._moves ||= this.legal(); }
    _find(id) {
        if (!this.cur || typeof id !== 'number') return null; const n = this.n, cells = this.cells(this.cur), key = cells.join(';'), shape = JSON.stringify(this.shape(this.cur.tile)), h = Math.max(...cells.map(c => c[0])), w = Math.max(...cells.map(c => c[1])), r = Math.floor(id / n) - Math.round(h / 2), c = id % n - Math.round(w / 2); let best = null, bd = 2.3;
        for (const m of this.options()) if (m.tile !== undefined && (m.tile === this.cur.tile || JSON.stringify(this.shape(m.tile)) === shape) && this.cells(m).join(';') === key) { const d = Math.hypot(m.r - r, m.c - c); if (d < bd) { bd = d; best = m; } } return best ? { r: best.r, c: best.c, ok: true } : { r: Math.max(0, Math.min(n - 1 - h, r)), c: Math.max(0, Math.min(n - 1 - w, c)), ok: false };
    }
    hovered(id) { const spot = this._find(id); this._spot = spot; this.relayout(0.05); }
    turn(kind) { if (!this.cur) return; if (kind === 'flip') this.cur = { ...this.cur, flip: !this.cur.flip, turns: (4 - this.cur.turns) % 4 }; else this.cur = { ...this.cur, turns: (this.cur.turns + 1) % 4 }; this.hovered(this._hover); }
    canClick(id) { return typeof id === 'string' || Boolean(this._spot?.ok); }
    click(id) { if (typeof id === 'string' && id[0] === 't') { const tile = Number(id.slice(1)); this.cur = this.cur?.tile === tile ? null : { tile, turns: 0, flip: false }; this._spot = null; this.relayout(0.15); return; } if (typeof id === 'number' && this.cur) { this._spot = this._find(id); if (this._spot.ok) { const { tile, turns, flip } = this.cur; this.play({ tile, turns, flip, r: this._spot.r, c: this._spot.c }); } } }
    moveMarks() { return []; }
    buttons() { return this.interactive && this.cur ? [{ label: 'Rotate', key: 'r', run: () => this.turn('turn') }, { label: 'Flip', key: 'f', run: () => this.turn('flip') }] : []; }
}
