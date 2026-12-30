import * as THREE from 'three';
import { TableView } from '../core/view.js';
import { squareBoard } from '../core/grid.js';
import * as kit from '../core/kit.js';

/** Thick wooden block with engraved lines; stones lie on the intersections. */
export function goban(view, C, R, stars = []) {
    const x = (C - 1) / 2, z = (R - 1) / 2, lines = []; view.stage.setup({ w: C + 1.4, d: R + 1.2, h: 0.35, pitch: 1.02 }); const block = kit.box(C + 0.55, 0.62, R + 0.55, view.mat('goban'), { radius: 0.05, scale: Math.max(6, C * 0.8) }); block.position.y = -0.31; view.add(block);
    for (let i = 0; i < C; i++) lines.push(kit.strip([i - x, -z], [i - x, z], i && i < C - 1 ? 0.022 : 0.045)); for (let i = 0; i < R; i++) lines.push(kit.strip([-x, i - z], [x, i - z], i && i < R - 1 ? 0.022 : 0.045)); for (const [c, r] of stars) lines.push(kit.dot(c - x, r - z, 0.085, 0.004)); view.add(kit.flat(lines, view.mat('line')));
    const cell = i => ({ x: i % C - x, z: Math.floor(i / C) - z }); view.addCells(Array.from({ length: C * R }, (_, i) => ({ id: i, ...cell(i) }))); return cell;
}
export default class LineView extends TableView {
    get duo() { return 'black'; }
    build(s) {
        this.stones = this.rules.look === 'stones'; const { columns: C, rows: R, layers: L } = s, area = C * R; this.area = area; this.r = 0.46;
        if (L === 1 && this.stones) { const star = n => n < 13 ? [3, n - 4] : [3, n - 4], pts = C > 8 && R > 8 ? star(C).flatMap(a => star(R).map(b => [a, b])).concat(C % 2 && R % 2 ? [[(C - 1) / 2, (R - 1) / 2]] : []) : []; this.at = goban(this, C, R, pts); return; }
        if (L === 1) { const g = squareBoard(this, C, R, { pattern: 'plain', role: 'field' }); this.at = i => g.cell(i); return; }
        // Glass storeys on brass posts.
        const gap = R * 0.56 + 0.35, H = (L - 1) * gap; this.stage.setup({ w: Math.max(C, R) * 1.3 + 0.8, d: Math.max(R, 2) + 0.9, h: H + 0.6, pitch: 0.5, light: 'front', floor: -0.62, margin: { top: 0.08, bottom: 0.05 } });
        const glass = this.theme.id === 'orbital' ? this.mat('light') : new THREE.MeshPhysicalMaterial({ color: '#dcebe6', transparent: true, opacity: 0.2, roughness: 0.06, metalness: 0, depthWrite: false, side: THREE.DoubleSide }); if (!this.theme.materials.has('glass')) this.theme.materials.set('glass', glass);
        const base = kit.box(C + 1, 0.3, R + 1, this.mat('frame'), { radius: 0.07 }); base.position.y = -0.47; this.add(base);
        for (let l = 0; l < L; l++) { const plate = kit.box(C + 0.24, 0.05, R + 0.24, this.theme.materials.get('glass'), { radius: 0.02 }); plate.position.y = l * gap - 0.026; plate.castShadow = false; this.add(plate); const lines = []; for (let i = 0; i <= C; i++) lines.push(kit.strip([i - C / 2, -R / 2], [i - C / 2, R / 2], 0.028, l * gap + 0.003)); for (let i = 0; i <= R; i++) lines.push(kit.strip([-C / 2, i - R / 2], [C / 2, i - R / 2], 0.028, l * gap + 0.003)); this.add(kit.flat(lines, this.mat('lineLight'))); }
        for (const a of [-1, 1]) for (const b of [-1, 1]) { const post = kit.turned(`post:${H.toFixed(2)}`, [[0, 0], [0.05, 0], [0.05, H + 0.5], [0.085, H + 0.55, 1], [0.05, H + 0.66, 1], [0, H + 0.68]], this.mat('accent'), 20); post.position.set(a * (C / 2 + 0.06), -0.4, b * (R / 2 + 0.06)); this.add(post); }
        this.at = i => ({ x: i % C - (C - 1) / 2, z: Math.floor(i % area / C) - (R - 1) / 2, y: Math.floor(i / area) * gap }); this.addCells(s.board.map((_, i) => { const p = this.at(i); return { id: i, ...p, y: p.y + 0.01 }; }));
    }
    place(i) { return { ...this.at(i), r: 0.4 }; }
    make(t) {
        if (this.stones) return kit.lens(0.47, 0.24, this.mat(t === 1 ? 'stoneA' : 'stoneB')); const g = new THREE.Group();
        if (t === 1) for (const a of [1, -1]) { const b = kit.box(0.86, 0.13, 0.17, this.mat('pieceB'), { radius: 0.05, segments: 4, scale: 3 }); b.position.y = a > 0 ? 0.066 : 0.074; b.rotation.y = a * Math.PI / 4; g.add(b); }
        else { const r = kit.solid(kit.once('ttt-ring', () => { const q = new THREE.TorusGeometry(0.27, 0.075, 20, 56).rotateX(Math.PI / 2); return kit.boxUV(q, { scale: 3 }); }), this.mat('pieceA')); r.position.y = 0.074; g.add(r); } return g;
    }
    layout(s) { const out = []; s.board.forEach((v, i) => { if (v) out.push({ key: i, type: v, ...this.at(i) }); }); return out; }
    marks(s) { const high = this.stones ? 0.245 : 0; if (s.line) return s.line.map(i => ({ ...this.at(i), y: (this.at(i).y || 0) + high, kind: 'win', r: this.stones ? 0.2 : 0.44 })); return s.last === null ? [] : [{ ...this.at(s.last), y: (this.at(s.last).y || 0) + high, kind: 'last', r: this.stones ? 0.16 : 0.44 }]; }
}
