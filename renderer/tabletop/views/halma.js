import { TableView } from '../core/view.js';
import { starBoard } from '../rules/halma.js';
import * as kit from '../core/kit.js';

export default class HalmaView extends TableView {
    build(s) {
        const B = this.B = starBoard(s.size), R = this.R = Math.max(...B.cells.map(c => Math.hypot(c.x, c.z))) + 0.85, disc = (r, n = 96) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 2 * Math.PI) * r, Math.sin(i / n * 2 * Math.PI) * r]);
        this.stage.setup({ w: R * 2 + 1, d: R * 2 + 1, h: 0.4, pitch: 0.98 }); const base = this.add(kit.slab(disc(R + 0.45), 0.62, this.mat('frame'), { bevel: 0.12, scale: R * 1.4 })); base.position.y = kit.FLOOR; const top = this.add(kit.slab(disc(R), 0.05, this.mat('light'), { bevel: 0.015, scale: R * 1.4 })); top.position.y = -0.035;
        const n = s.size, p = a => { const i = B.arm[a].reduce((b, j) => Math.hypot(B.cells[j].x, B.cells[j].z) > Math.hypot(B.cells[b].x, B.cells[b].z) ? j : b, B.arm[a][0]); return [B.cells[i].x, B.cells[i].z]; }, k = 1 + 0.75 / (n * Math.sqrt(3)), tips = [0, 1, 2, 3, 4, 5].map(a => p(a).map(v => v * k)), inner = tips.map((t, i) => { const u = tips[(i + 1) % 6]; return [(t[0] + u[0]) / 3, (t[1] + u[1]) / 3]; });
        for (let a = 0; a < 6; a++) { const seat = s.arms.indexOf(a), shape = [tips[a], inner[a], inner[(a + 5) % 6]]; this.add(kit.flat([kit.poly(shape, 0.018)], this.mat(seat >= 0 ? `p${seat}` : 'goban'))); } this.add(kit.flat([kit.poly(inner, 0.018)], this.mat('field')));
        const edge = []; for (let a = 0; a < 6; a++) edge.push(kit.strip(tips[a], inner[a], 0.05, 0.022), kit.strip(inner[a], tips[(a + 1) % 6], 0.05, 0.022), kit.strip(inner[a], inner[(a + 1) % 6], 0.03, 0.022)); this.add(kit.flat(edge, this.mat('accent')));
        const net = []; B.cells.forEach((c, i) => B.near[i].slice(0, 3).forEach(j => { if (j >= 0) net.push(kit.strip([c.x, c.z], [B.cells[j].x, B.cells[j].z], 0.014, 0.021)); })); this.add(kit.flat(net, this.mat('line'))); this.add(kit.flat(B.cells.map(c => kit.dot(c.x, c.z, 0.26, 0.024)), this.mat('hole')), kit.flat(B.cells.map(c => kit.ring(c.x, c.z, 0.25, 0.285, 0.026, 28)), this.mat('accent')));
        this.addCells(B.cells.map((c, i) => ({ id: i, x: c.x, z: c.z, y: 0.05, w: 0.92, d: 0.86 }))); const arm = s.arms[this.seat] ?? 0; this.root.rotation.y = -arm * Math.PI / 3;
    }
    place(i) { const c = this.B.cells[i]; return { x: c.x, z: c.z, y: 0.03, r: 0.4 }; }
    make(t) { return kit.ball(0.36, this.mat(`p${t - 1}`), 36); }
    layout(s) { const out = []; s.board.forEach((v, i) => { if (v) { const { x, z } = this.place(i); out.push({ type: v, x, z, y: 0.27, pick: i }); } }); return out; }
    /** Show every hop of a chain of jumps. */
    async show(state, action, animate = true) {
        const path = state.last?.path; if (animate && this.state && action && path?.length > 2) { const item = this.items.find(i => i.pick === path[0]); if (item) { this.state = { ...this.state, last: null }; this.selected = null; this.refresh(); for (const i of path.slice(1, -1)) { const p = this.place(i), to = { ...item, x: p.x, z: p.z, pick: i }; await this._travel(item.object, item, { ...to, rx: 0, ry: 0, rz: 0, s: 1 }, { lift: 0.75, time: 0.26 }); this.audio.playWood?.(0.3); Object.assign(item, to); } } } return super.show(state, action, animate);
    }
    marks(s) { return s.last ? [s.last.from, s.last.to].map(i => ({ ...this.place(i), kind: 'last', r: 0.4 })) : []; }
}
