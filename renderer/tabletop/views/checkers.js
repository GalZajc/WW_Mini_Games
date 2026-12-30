import * as THREE from 'three';
import { TableView } from '../core/view.js';
import { squareBoard } from '../core/grid.js';
import * as kit from '../core/kit.js';

const MAN = [[0, 0], [0.36, 0], [0.39, 0.03], [0.39, 0.13], [0.365, 0.16], [0.31, 0.16], [0.295, 0.135], [0.255, 0.135], [0.24, 0.16], [0.17, 0.16], [0.155, 0.14], [0, 0.14]];
export function draughtsman(view, role, king) {
    const g = new THREE.Group(), m = view.mat(role); g.add(kit.turned('draught', MAN, m));
    if (king) {
        const top = kit.turned('draught', MAN, m); top.position.y = 0.16; g.add(top);
        const crown = kit.solid(kit.once('crown', () => { const s = new THREE.Shape([[-0.17, -0.1], [0.17, -0.1], [0.2, 0.12], [0.09, 0.02], [0, 0.17], [-0.09, 0.02], [-0.2, 0.12]].map(p => new THREE.Vector2(...p))); const e = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }); return e.rotateX(-Math.PI / 2); }), view.mat('accent')); crown.position.y = 0.302; crown.scale.setScalar(0.85); g.add(crown);
    }
    return g;
}
export default class CheckersView extends TableView {
    duo = true;
    build(s) { this.n = s.size ?? Math.round(Math.sqrt(s.board.length)); this.grid = squareBoard(this, this.n, this.n, { extra: 0.75 }); this.faceSeat(); }
    place(i) { return this.grid.cell(i); }
    make(t) { return draughtsman(this, t > 0 ? 'pieceA' : 'pieceB', Math.abs(t) > 1); }
    layout(s) {
        const out = [], n = this.n, lost = [0, 0], start = this.settings.rows ? Math.floor(n * this.settings.rows / 2) : 0; s.board.forEach((p, i) => { if (p) { out.push({ type: p, ...this.place(i), pick: i }); lost[p > 0 ? 0 : 1]--; } });
        for (const k of [0, 1]) for (let i = 0; i < start + lost[k]; i++) out.push({ type: k ? -1 : 1, x: n / 2 + 1.2, z: (k ? -1 : 1) * (n / 2 - 0.3 - Math.floor(i / 6) * 0.85) * -1, y: kit.FLOOR + (i % 6) * 0.165, s: 0.95 }); return out;
    }
    leave(object) { object.removeFromParent(); return Promise.resolve(); }
    marks(s) { return s.last ? [s.last.from, s.last.to].filter(i => i !== undefined).map(i => ({ ...this.place(i), kind: 'last', shape: 'square', r: 0.455 })) : []; }
}
