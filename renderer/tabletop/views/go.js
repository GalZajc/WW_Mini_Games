import * as THREE from 'three';
import { TableView } from '../core/view.js';
import { goGraph } from '../core/go-engine.js';
import * as kit from '../core/kit.js';
import { goban } from './tictactoe.js';

export default class GoView extends TableView {
    duo = 'black';
    build(s) {
        const G = this.graph = goGraph(s); if (s.shape !== 'cuboid') { this.at = goban(this, s.nx, s.ny, G.stars.map(p => [p % s.nx, Math.floor(p / s.nx)])); return; }
        // The board wraps round a block of wood; drag with the right button to turn it.
        const size = [s.nx, s.nz, s.ny], half = [(s.nx - 1) / 2, (s.nz - 1) / 2, (s.ny - 1) / 2], big = Math.max(...size); this.stage.setup({ w: s.nx + big * 0.35, d: s.ny + big * 0.35, h: 1, target: [0, 0, 0], pitch: 0.62, yaw: 0.6, floor: -half[1] - 1.2, minPitch: -1.5, table: false, light: 'front' }); this.stage.scene.background = new THREE.Color(this.theme.background);
        const block = kit.box(s.nx - 0.35, s.nz - 0.35, s.ny - 0.35, this.mat('goban'), { radius: 0.12, segments: 4, scale: big }); this.add(block); this.half = half; const list = [], e = 0.33;
        const line = (a, b, n) => { const d = b.clone().sub(a), len = d.length() + 0.02, g = new THREE.PlaneGeometry(len, 0.026), x = d.normalize(), y = new THREE.Vector3().crossVectors(n, x); g.applyMatrix4(new THREE.Matrix4().makeBasis(x, y, n)); const c = a.clone().add(b).multiplyScalar(0.5).addScaledVector(n, 0.004); g.translate(c.x, c.y, c.z); list.push(g); };
        const axes = [0, 1, 2]; for (const k of axes) for (const sgn of [-1, 1]) { const n = new THREE.Vector3().setComponent(k, sgn), [u, v] = axes.filter(q => q !== k); for (const [p, q] of [[u, v], [v, u]]) for (let i = 0; i < size[p]; i++) { const a = new THREE.Vector3().setComponent(k, sgn * (half[k] + e)).setComponent(p, i - half[p]).setComponent(q, -half[q]), b = a.clone().setComponent(q, half[q]); line(a, b, n); } }
        this.add(kit.flat(list, this.mat('line')));
        this.at = i => { const p = G.points[i], v = new THREE.Vector3(p.x - half[0], half[1] - p.z, p.y - half[2]), n = new THREE.Vector3(); axes.forEach(k => { if (Math.abs(Math.abs(v.getComponent(k)) - half[k]) < 1e-6) n.setComponent(k, Math.sign(v.getComponent(k))); }); const edge = axes.filter(k => n.getComponent(k)).length; v.addScaledVector(n, edge > 1 ? 0.25 : e); n.normalize(); const r = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n)); return { x: v.x, y: v.y, z: v.z, rx: r.x, ry: r.y, rz: r.z, n }; };
        G.points.forEach((_, i) => { const p = this.at(i), m = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false })); m.position.set(p.x, p.y, p.z).addScaledVector(p.n, 0.02); m.rotation.set(p.rx, p.ry, p.rz); m.userData.pick = i; this.cellRoot.add(m); });
    }
    make(t) { if (t === 'area1' || t === 'area2') return kit.box(0.26, 0.05, 0.26, this.mat(t === 'area1' ? 'stoneA' : 'stoneB'), { radius: 0.015 }); if (t === 'ghost1' || t === 'ghost2') { const m = kit.lens(0.47, 0.24, this.mat(t === 'ghost1' ? 'stoneA' : 'stoneB')); m.scale.setScalar(0.6); const g = new THREE.Group(); g.add(m); return g; } return kit.lens(0.47, 0.24, this.mat(t === 1 ? 'stoneA' : 'stoneB')); }
    layout(s) { const out = []; s.board.forEach((v, i) => { if (v) out.push({ key: i, type: v, ...this.at(i), pick: undefined }); else if (s.territory?.[i]) out.push({ key: `t${i}`, type: `area${s.territory[i]}`, ...this.at(i) }); }); if (this.interactive && Number.isInteger(this._hover) && this._quick && this.rules.canPlay(s, this._hover)) out.push({ key: 'ghost', type: `ghost${s.turn + 1}`, ...this.at(this._hover) }); return out; }
    enter(object, pose, order) { if (this._quick || this.half) { this._pose(object, pose); return Promise.resolve(); } return super.enter(object, pose, order); }
    leave(object, from) { if (this._quick || this.half) { object.removeFromParent(); return Promise.resolve(); } return super.leave(object, from); }
    hovered() { this.relayout(0.001); }
    canClick(i) { return Number.isInteger(i) && this.rules.canPlay(this.state, i); }
    click(i) { if (this.canClick(i)) this.play({ to: i }); }
    moveMarks() { return []; }
    marks(s) { if (s.last === null || s.last === undefined) return []; const p = this.at(s.last); if (this.half) return [{ x: p.x, y: p.y, z: p.z, n: p.n, kind: 'last', r: 0.17 }]; return [{ ...p, y: 0.245, kind: 'last', r: 0.17 }]; }
    _mark(m) { const o = super._mark(m); if (m.n) { o.position.set(m.x, m.y, m.z).addScaledVector(m.n, 0.26); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), m.n); } return o; }
    buttons(s) { return this.interactive && s.winner === null ? [{ label: 'Pass', key: 'p', run: () => this.play({ pass: true }) }] : []; }
}
