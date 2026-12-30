import * as THREE from 'three';
import { TableView } from '../core/view.js';
import { squareBoard } from '../core/grid.js';
import * as kit from '../core/kit.js';

export default class ReversiView extends TableView {
    duo = 'black';
    build(s) {
        this.n = Math.round(Math.sqrt(s.board.length)); this.grid = squareBoard(this, this.n, this.n, { pattern: 'plain', role: 'felt' }); const e = this.n / 2, lines = [];
        for (let i = 1; i < this.n; i++) lines.push(kit.strip([-e, i - e], [e, i - e], 0.022), kit.strip([i - e, -e], [i - e, e], 0.022)); if (this.n > 5) for (const a of [-1, 1]) for (const b of [-1, 1]) lines.push(kit.dot(a * (e - 2), b * (e - 2), 0.075, 0.004)); this.add(kit.flat(lines, this.mat('lineLight')));
    }
    place(i) { return this.grid.cell(i); }
    make() { // dark half above, light half below
        const g = new THREE.Group(), half = [[0, 0], [0.4, 0], [0.4, 0.04], [0.37, 0.068], [0, 0.074]], a = kit.turned('reversi', half, this.mat('stoneA')), b = kit.turned('reversi', half, this.mat('stoneB')); b.rotation.x = Math.PI; g.add(a, b); return g;
    }
    layout(s) { const last = s.last === null || s.last === undefined ? null : this.place(s.last.to ?? s.last), out = []; s.board.forEach((v, i) => { if (!v) return; const p = this.place(i), d = last ? Math.hypot(p.x - last.x, p.z - last.z) : 0; out.push({ key: i, type: 'disc', ...p, y: 0.08, rx: v === 2 ? Math.PI : 0, delay: 0.12 + d * 0.07, lift: 0.7, time: 0.42 }); }); return out; }
    marks(s) { const out = []; if (s.last !== null && s.last !== undefined) out.push({ ...this.place(s.last.to ?? s.last), y: 0.155, kind: 'last', r: 0.16 }); if (this.interactive) for (const m of this.legal()) out.push({ ...this.place(m.to), kind: 'last', r: 0.13 }); return out; }
}
