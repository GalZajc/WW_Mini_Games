import { TableView } from '../core/view.js';
import { dotsTable } from '../rules/dots.js';
import * as kit from '../core/kit.js';

export default class DotsView extends TableView {
    build(s) {
        const { columns: C, rows: R } = s; this.T = dotsTable(C, R); this.C = C; this.R = R; const w = C + 0.9, d = R + 0.9; this.stage.setup({ w: w + 1.5, d: d + 1.4, h: 0.4, pitch: 0.95 });
        const plate = kit.box(w, 0.2, d, this.mat('field'), { radius: 0.01, scale: Math.max(7, C) }); plate.position.y = -0.1; this.add(plate, kit.frame(w + 0.04, d + 0.04, this.mat('frame'), { width: 0.6 }));
        for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) { const pin = kit.turned('pin', [[0, 0], [0.085, 0], [0.085, 0.07], [0.11, 0.1, 1], [0.1, 0.17, 1], [0.04, 0.215, 1], [0, 0.22]], this.mat('accent'), 24); pin.position.set(c - C / 2, 0, r - R / 2); this.add(pin); }
        this.add(kit.flat(this.T.ends.map(([a, b]) => kit.strip([a[0] - C / 2, a[1] - R / 2], [b[0] - C / 2, b[1] - R / 2], 0.016)), this.mat('line')));
        this.addCells(this.T.ends.map((_, i) => { const p = this.place(i); return { id: i, x: p.x, z: p.z, w: p.v ? 0.5 : 0.8, d: p.v ? 0.8 : 0.5 }; }));
    }
    place(i) { const [a, b] = this.T.ends[i]; return { x: (a[0] + b[0]) / 2 - this.C / 2, z: (a[1] + b[1]) / 2 - this.R / 2, v: a[0] === b[0], r: 0.26 }; }
    make(t) { const [kind, p] = t.split(':'); return kind === 'bar' ? kit.box(0.82, 0.13, 0.13, this.mat(`p${p}`), { radius: 0.05, segments: 4, scale: 4 }) : kit.box(0.76, 0.09, 0.76, this.mat(`p${p}`), { radius: 0.03, scale: 5 }); }
    layout(s) { const out = []; s.edges.forEach((v, i) => { if (v) { const p = this.place(i); out.push({ key: `e${i}`, type: `bar:${v - 1}`, x: p.x, z: p.z, y: 0.07, ry: p.v ? Math.PI / 2 : 0 }); } }); s.owner.forEach((v, i) => { if (v) out.push({ key: `b${i}`, type: `tile:${v - 1}`, x: i % this.C + 0.5 - this.C / 2, z: Math.floor(i / this.C) + 0.5 - this.R / 2, y: 0.046 }); }); return out; }
    marks(s) { return s.last === null ? [] : [{ ...this.place(s.last), y: 0.135, kind: 'last', r: 0.09 }]; }
}
