import * as THREE from 'three';
import { TableView } from '../core/view.js';
import * as kit from '../core/kit.js';

/** Bits of a piece: 1 dark, 2 square, 4 tall, 8 hollow, 16 brass band. */
export default class TraitsView extends TableView {
    seatColor(i) { return this.theme.playerColor(i); }
    build(s) {
        const n = this.n = s.n, size = n * 1.3 + 0.7; this.size = size; this.pool = 2 ** s.traits; this.per = Math.ceil(this.pool / 2 / (n + (n > 4 ? 1 : 0))); this.stage.setup({ w: size + 1.6 + this.per * 2.1, d: size + 3, target: [0, 0, 0.8], h: 1.1, pitch: 0.84 });
        const plate = kit.box(size, 0.2, size, this.mat('dark'), { radius: 0.01, scale: 9 }); plate.position.y = -0.1; this.add(plate, kit.frame(size + 0.04, size + 0.04, this.mat('frame'), { width: 0.62 })); const rings = [], wells = [];
        for (let i = 0; i < n * n; i++) { const p = this.place(i); rings.push(kit.ring(p.x, p.z, 0.555, 0.585, 0.004, 56)); wells.push(kit.dot(p.x, p.z, 0.555, 0.002, 56)); } this.add(kit.flat(wells, this.mat('light')), kit.flat(rings, this.mat('accent'))); this.addCells(Array.from({ length: n * n }, (_, i) => ({ id: i, ...this.place(i), w: 1.2, d: 1.2 })));
        const tray = kit.turned('tray', [[0, 0], [0.72, 0], [0.76, 0.05, 1], [0.74, 0.13, 1], [0.66, 0.13], [0.6, 0.07, 1], [0, 0.06]], this.mat('accent'), 56); tray.position.set(0, kit.FLOOR + 0.001, size / 2 + 1.35); tray.visible = true; this.add(tray); this.tray = { x: 0, z: size / 2 + 1.35 };
    }
    place(i) { const n = this.n; return { x: (i % n - (n - 1) / 2) * 1.3, z: (Math.floor(i / n) - (n - 1) / 2) * 1.3, r: 0.56 }; }
    make(t) {
        const m = this.mat(t & 1 ? 'pieceB' : 'pieceA'), h = t & 4 ? 1.12 : 0.62, r = 0.37, g = new THREE.Group(), square = t & 2, hollow = t & 8;
        if (square) { const shape = new THREE.Shape([[-r, -r], [r, -r], [r, r], [-r, r]].map(p => new THREE.Vector2(p[0] * 0.93, p[1] * 0.93))); if (hollow) shape.holes.push(new THREE.Path(new THREE.Path().absarc(0, 0, 0.21, 0, Math.PI * 2, true).getPoints(28))); const q = kit.slab(shape, h, m, { bevel: 0.035, scale: 4, seed: t + 1 }); g.add(q); }
        else g.add(kit.turned(`trait:${h}:${hollow ? 1 : 0}`, [[0, 0], [r - 0.03, 0], [r, 0.03], [r, h - 0.045], [r - 0.045, h], ...(hollow ? [[0.225, h], [0.21, h - 0.02], [0.21, 0.12], [0, 0.12]] : [[0, h]])], m));
        if (hollow) { const b = kit.solid(kit.once('trait-floor', () => new THREE.CircleGeometry(0.213, 28).rotateX(-Math.PI / 2)), this.mat('hole')); b.position.y = h - 0.3; g.add(b); }
        if (t & 16) { const band = square ? kit.box(r * 1.92, 0.07, r * 1.92, this.mat('accent'), { radius: 0.02 }) : kit.turned('trait-band', [[0.3, 0], [r + 0.022, 0], [r + 0.022, 0.07], [0.3, 0.07]], this.mat('accent')); band.position.y = h * 0.42 + (square ? 0.035 : 0); g.add(band); } return g;
    }
    layout(s) {
        const out = [], used = new Set([...s.board.filter(v => v >= 0), s.held]), side = this.pool / 2, rows = Math.ceil(side / this.per); s.board.forEach((v, i) => { if (v >= 0) out.push({ key: `p${v}`, type: v, ...this.place(i), r: undefined }); }); if (s.held >= 0) out.push({ key: `p${s.held}`, type: s.held, ...this.tray, y: kit.FLOOR + 0.07 });
        for (let v = 0; v < this.pool; v++) if (!used.has(v)) { const dark = v & 1, i = v >> 1, col = i % this.per, row = Math.floor(i / this.per); out.push({ key: `p${v}`, type: v, x: (dark ? 1 : -1) * (this.size / 2 + 1.2 + col * 0.98), z: (row - (rows - 1) / 2) * 1.05, y: kit.FLOOR, pick: `g${v}` }); } return out;
    }
    canClick(id) { const s = this.state; return s.winner === null && (typeof id === 'string' ? s.held < 0 : s.held >= 0 && s.board[id] === -1); }
    click(id) { if (id !== null && this.canClick(id)) this.play(typeof id === 'string' ? { give: Number(id.slice(1)) } : { to: id }); }
    moveMarks() { const id = this._hover; if (!this.interactive || id === null || id === undefined || !this.canClick(id)) return []; if (typeof id === 'number') return [{ ...this.place(id), kind: 'hover' }]; const p = this.items.find(i => i.pick === id); return p ? [{ x: p.x, z: p.z, y: kit.FLOOR + 0.01, kind: 'select', r: 0.52 }] : []; }
    marks(s) { return s.line ? s.line.map(i => ({ ...this.place(i), kind: 'win', r: 0.56 })) : s.last === null ? [] : [{ ...this.place(s.last), kind: 'last', r: 0.54 }]; }
}
