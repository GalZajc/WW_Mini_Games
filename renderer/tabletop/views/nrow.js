import * as THREE from 'three';
import { TableView } from '../core/view.js';
import { EASE } from '../core/stage.js';
import * as kit from '../core/kit.js';

const T = 0.36;
export default class RackView extends TableView {
    seatColor(i) { return this.theme.playerColor(i ? 2 : 0); }
    build(s) {
        this.rack = new THREE.Group(); this.add(this.rack); this.rack.add(this.pieces, this.cellRoot, this.markRoot); this.free = s.variant === 'shoot' || s.variant === 'push'; this.turning = s.variant === 'rotate' || s.variant === 'random'; const big = Math.max(s.columns, s.rows); this.H = big; this.stage.setup({ w: big + 3.4, d: 3, h: big + 1.7, pitch: 0.2, target: [0, 0, 0], floor: -0.62, light: 'front', margin: { top: 0.07, bottom: 0.03 } });
        const foot = kit.box(big + 1.8, 0.3, 2.3, this.mat('frame'), { radius: 0.09, segments: 4 }); foot.position.y = -0.47; this.add(foot); for (const x of [-1, 1]) { const post = kit.box(0.34, 0.6, 1.1, this.mat('frame'), { radius: 0.08 }); post.position.set(x * (big / 2 + 0.55), -0.1, 0); if (!this.free && !this.turning) this.add(post); } if (this.turning || this.free) { const y = this.turning ? big / 2 + 0.12 : s.rows / 2 + 0.72, mast = kit.box(0.5, y + 0.6, 0.34, this.mat('frame'), { radius: 0.08, grain: 'z' }); mast.position.set(0, y / 2 - 0.3, -0.52); const hub = kit.disc(0.34, 0.2, this.mat('accent')); hub.rotation.x = Math.PI / 2; hub.position.set(0, y, -0.4); this.add(mast, hub); } this._rack(s.columns, s.rows);
    }
    get centre() { return (this.turning ? this.H : this.state?.rows ?? this.R) / 2 + (this.free ? 0.72 : 0.12); }
    _rack(C, R) {
        this.shell?.removeFromParent(); this.C = C; this.R = R; this.H = Math.max(C, R); const w = C / 2 + 0.26, h = R / 2 + 0.26, shell = this.shell = new THREE.Group(); this.rack.position.y = this.centre; this.rack.rotation.z = 0;
        const shape = new THREE.Shape([[-w, -h], [w, -h], [w, h], [-w, h]].map(p => new THREE.Vector2(...p))); for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) shape.holes.push(new THREE.Path(new THREE.Path().absarc(c - (C - 1) / 2, r - (R - 1) / 2, 0.41, 0, Math.PI * 2, true).getPoints(30)));
        for (const z of [-1, 1]) { const plate = kit.slab(shape.clone(), 0.1, this.mat('field'), { bevel: 0.022, scale: 9, curve: 30, seed: 3 }); plate.rotation.x = Math.PI / 2; plate.position.z = z * T / 2 - (z > 0 ? 0 : 0.1); shell.add(plate); }
        const rims = []; for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const g = new THREE.TorusGeometry(0.415, 0.014, 8, 36); g.translate(c - (C - 1) / 2, r - (R - 1) / 2, T / 2 + 0.1); rims.push(g); } const brass = new THREE.Mesh(kit.mergeGeometries(rims), this.mat('accent')); shell.add(brass);
        const rail = (x, y, a, b) => { const m = kit.box(a, b, T + 0.3, this.mat('frame'), { radius: 0.05 }); m.position.set(x, y, 0.0); shell.add(m); }; const o = this.free ? 0.12 : 0.2; if (!this.free) { rail(-w - 0.06, 0, o, h * 2 + 0.12); rail(w + 0.06, 0, o, h * 2 + 0.12); rail(0, -h - 0.04, w * 2 + 0.3, o); } this.rack.add(shell);
        this.cellRoot.clear(); const hidden = new THREE.MeshBasicMaterial({ visible: false }), pad = (id, x, y, a, b, z = 0.4) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(a, b), hidden); m.position.set(x, y, z); m.userData.pick = id; this.cellRoot.add(m); };
        if (!this.free) for (let c = 0; c < C; c++) pad(`0:${c}`, c - (C - 1) / 2, 0.5, 1, R + 1.6); else { this.arrows = []; for (let side = 0; side < 4; side++) for (let i = 0; i < (side % 2 ? R : C); i++) { const p = this._edge(side, i); pad(`${side}:${i}`, p.x, p.y, 0.95, 0.95); const a = kit.solid(kit.once('arrow', () => { const s = new THREE.Shape([[0, -0.2], [0.24, 0.14], [0, 0.05], [-0.24, 0.14]].map(q => new THREE.Vector2(...q))); return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }); }), this._arrow()); a.position.set(p.x, p.y, 0.05); a.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][side]; shell.add(a); } }
        this.dim = `${C},${R}`;
    }
    _arrow() { const M = this.theme.materials; if (!M.has('arrow')) M.set('arrow', new THREE.MeshBasicMaterial({ color: this.theme.glow, transparent: true, opacity: 0.75 })); return M.get('arrow'); }
    _edge(side, i) { const { C, R } = this, a = i - (C - 1) / 2, b = (R - 1) / 2 - i, o = 0.72; return [{ x: a, y: R / 2 + o }, { x: C / 2 + o, y: b }, { x: a, y: -R / 2 - o }, { x: -C / 2 - o, y: b }][side]; }
    cell(i, C = this.C, R = this.R) { return { x: i % C - (C - 1) / 2, y: (R - 1) / 2 - Math.floor(i / C), z: 0 }; }
    make(t) { const g = new THREE.Group(), d = kit.turned('nrow', [[0, 0], [0.42, 0], [0.445, 0.03], [0.445, 0.21], [0.42, 0.24], [0.33, 0.24], [0.31, 0.2], [0.17, 0.2], [0.15, 0.23, 1], [0, 0.24, 1]], this.mat(t === 1 ? 'p0' : 'p2')); d.rotation.x = Math.PI / 2; d.position.z = -0.12; g.add(d); return g; }
    layout(s) { const out = []; s.board.forEach((v, i) => { if (v) out.push({ key: (v - 1) >> 1, type: (v - 1) % 2 + 1, ...this.cell(i, s.columns, s.rows) }); }); const ghost = this._ghost; if (ghost && this.interactive && this._quick) { const [a, i] = ghost.split(':').map(Number); out.push({ key: 'ghost', type: s.turn + 1, ...this._edge(a, i), z: 0, ...(this.free ? { z: 0.35, s: 0.62 } : {}) }); } return out.map(o => ({ ...o, key: o.key === 'ghost' ? 'ghost' : `v${o.key}` })); }
    async show(state, action, animate = true) {
        const before = this.state, t = state.trace; this._ghost = null; if (this.dim && (!animate || !before || !t || !action)) { if (`${state.columns},${state.rows}` !== this.dim) this._rack(state.columns, state.rows); return super.show(state, action, animate); }
        if (!t.dir) return super.show(state, action, animate);
        // First the piece falls, then the whole rack turns, then everything settles.
        const quiet = { ...state, board: t.placed, columns: t.columns, rows: t.rows, winner: null, lines: [] }; await super.show(quiet, action, true); await this.stage.tween(0.75, k => { this.rack.rotation.z = -t.dir * k * Math.PI / 2; });
        this._rack(state.columns, state.rows); this._reconcile(this.layout({ ...state, board: t.turned }), false, null); this.audio.playWood?.(0.5); return super.show(state, null, true);
    }
    enter(object, pose, order, action) { if (this._quick || !action || action.side === undefined) { this._pose(object, pose); return Promise.resolve(); } const from = this._edge(action.side, action.index); return this._drop(object, from, pose); }
    _drop(object, from, pose) { this._pose(object, { ...pose, x: from.x, y: from.y }); const d = Math.hypot(from.x - pose.x, from.y - pose.y); return this.stage.tween(0.16 + 0.11 * Math.sqrt(d) * 1.6, t => { object.position.x = from.x + (pose.x - from.x) * t; object.position.y = from.y + (pose.y - from.y) * t; if (t === 1) { this._pose(object, pose); this.audio.playWood?.(0.4); } }, { ease: this.free ? EASE.out ?? EASE.inOut : EASE.drop }); }
    _travel(object, from, to, o = {}) { return super._travel(object, from, to, { ...o, lift: 0, time: 0.3 }); }
    leave(object) { object.removeFromParent(); return Promise.resolve(); }
    sound() {}
    hovered(id) { this._ghost = id && this.canClick(id) ? id : null; this.relayout(0.001); }
    canClick(id) { if (typeof id !== 'string') return false; const [side, index] = id.split(':').map(Number); return this.legal().some(m => m.side === side && m.index === index); }
    click(id) { if (id && this.canClick(id)) { const [side, index] = id.split(':').map(Number); this._ghost = null; this.play({ side, index }); } }
    moveMarks() { return []; }
    marks(s) { return (s.lines || []).flat().map(i => ({ ...this.cell(i), kind: 'win' })); }
    _mark({ x, y }) { const m = super._mark({ x: 0, z: 0, kind: 'win', r: 0.3 }); m.rotation.x = Math.PI / 2; m.position.set(x, y, T / 2 + 0.12); return m; }
}
