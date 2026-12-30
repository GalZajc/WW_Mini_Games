import { TableView } from '../core/view.js';
import { BOARDS } from '../rules/morris.js';
import * as kit from '../core/kit.js';

export default class MorrisView extends TableView {
    duo = true;
    build(s) {
        const B = this.B = BOARDS[s.men], R = Math.max(...B.points.map(p => p[0])), k = this.k = 1.15, w = R * 2 * k + 1.5; this.R = R; this.stage.setup({ w: w + 3.6, d: w + 1.3, h: 0.5, pitch: 0.92 });
        const plate = kit.box(w, 0.2, w, this.mat('light'), { radius: 0.01, scale: 9 }); plate.position.y = -0.1; this.add(plate, kit.frame(w + 0.06, w + 0.06, this.mat('frame'), { width: 0.6 }));
        const at = i => [B.points[i][0] * k, B.points[i][1] * k]; this.add(kit.flat(B.links.map(([a, b]) => kit.strip(at(a), at(b), 0.075)), this.mat('line'))); this.add(kit.flat(B.points.map((_, i) => kit.dot(...at(i), 0.17, 0.004)), this.mat('line')), kit.flat(B.points.map((_, i) => kit.dot(...at(i), 0.085, 0.006)), this.mat('accent')));
        this.addCells(B.points.map((_, i) => ({ id: i, x: at(i)[0], z: at(i)[1], w: 1.05, d: 1.05 }))); this.faceSeat();
    }
    place(i) { return { x: this.B.points[i][0] * this.k, z: this.B.points[i][1] * this.k, r: 0.46 }; }
    make(t) { return kit.turned('morris', [[0, 0], [0.37, 0], [0.4, 0.035], [0.4, 0.12], [0.36, 0.175, 1], [0.27, 0.2, 1], [0.22, 0.17], [0, 0.155]], this.mat(t === 1 ? 'pieceA' : 'pieceB')); }
    layout(s) { const out = [], x = this.R * this.k + 2.05; s.board.forEach((v, i) => { if (v) out.push({ type: v, ...this.place(i), pick: i }); }); for (const k of [0, 1]) for (let i = 0; i < s.hand[k]; i++) out.push({ type: k + 1, x: (k ? 1 : -1) * x * -1, z: (k ? -1 : 1) * (this.R * this.k - Math.floor(i / 4) * 0.92), y: kit.FLOOR + (i % 4) * 0.2 }); return out; }
    marks(s) { if (s.remove && this.interactive) return this.legal().map(m => ({ ...this.place(m.to), kind: 'capture' })); return s.last ? [s.last.from, s.last.to].filter(i => i !== undefined).map(i => ({ ...this.place(i), kind: 'last' })) : []; }
}
