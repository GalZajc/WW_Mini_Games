import { TableView } from '../core/view.js';
import * as kit from '../core/kit.js';

const W = 1, H = Math.sqrt(3) / 2, S = 1 / Math.sqrt(3);
const hexagon = (r, a = Math.PI / 6) => Array.from({ length: 6 }, (_, i) => [Math.cos(a + i * Math.PI / 3) * r, Math.sin(a + i * Math.PI / 3) * r]);
export default class HexView extends TableView {
    seatColor(i) { return this.theme.playerColor(i); }
    build(s) {
        const n = this.n = s.n; this.stage.setup({ w: n * 1.5 * W + 1.9, d: n * H + 2.6, h: 0.4, pitch: 0.95 });
        const tile = kit.slab(hexagon(S * 0.965), 0.16, this.mat('light'), { bevel: 0.022 }).geometry, group = (cells, role, y = -0.16) => this.add(kit.solid(kit.mergeGeometries(cells.map(([r, c], i) => { const g = tile.clone(), p = this.pos(r, c); kit.boxUV(g, { scale: 9, seed: i * 1.7 + r }); return g.translate(p.x, y, p.z); })), this.mat(role)));
        const cells = []; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) cells.push([r, c]); group(cells.filter(([r, c]) => (r + c * 2) % 3), 'light'); group(cells.filter(([r, c]) => !((r + c * 2) % 3)), 'goban');
        const red = [], blue = []; for (let i = 0; i < n; i++) { red.push([-1, i + (i === n - 1 ? 0 : 0)], [n, i]); blue.push([i, -1], [i, n]); } red.push([-1, n]); blue.push([n, -1]); group(red, 'p0', -0.1); group(blue, 'p1', -0.1);
        const a = this.pos(-1, -1), b = this.pos(-1, n), c = this.pos(n, n), d = this.pos(n, -1), m = 0.95; this.add(kit.slab([[a.x - m * 0.4, a.z - m], [b.x + m * 1.5, b.z - m], [c.x + m * 0.4, c.z + m], [d.x - m * 1.5, d.z + m]], 0.46, this.mat('frame'), { bevel: 0.08 })).position.y = kit.FLOOR;
        this.addCells(cells.map(([r, q]) => ({ id: r * n + q, ...this.pos(r, q), w: 0.9, d: 0.86 })));
    }
    pos(r, c) { const n = this.n; return { x: (c + r / 2 - (n - 1) * 0.75) * W, z: (r - (n - 1) / 2) * H }; }
    place(i) { return { ...this.pos(Math.floor(i / this.n), i % this.n), r: 0.38 }; }
    make(t) { return kit.turned('hexstone', [[0, 0], [0.33, 0], [0.38, 0.05, 1], [0.37, 0.12, 1], [0.27, 0.19, 1], [0, 0.215, 1]], this.mat(t === 1 ? 'p0' : 'p1')); }
    layout(s) { const out = []; s.board.forEach((v, i) => { if (v) out.push({ key: i, type: v, ...this.place(i) }); }); return out.map(({ r, ...o }) => o); }
    marks(s) { if (s.path) return s.path.map(i => ({ ...this.place(i), y: 0.215, kind: 'win', r: 0.17 })); return s.last === null ? [] : [{ ...this.place(s.last), y: 0.215, kind: 'last', r: 0.13 }]; }
    buttons(s) { return this.interactive && this.legal().some(m => m.swap) ? [{ label: 'Swap sides', key: 's', run: () => this.play({ swap: true }) }] : []; }
}
