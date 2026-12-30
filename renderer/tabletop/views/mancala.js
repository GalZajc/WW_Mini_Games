import * as THREE from 'three';
import { TableView } from '../core/view.js';
import * as kit from '../core/kit.js';

const circle = (x, z, rx, rz, n = 40) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 2 * Math.PI) * rx, z + Math.sin(i / n * 2 * Math.PI) * rz]);
export default class MancalaView extends TableView {
    duo = true;
    build(s) {
        const n = this.n = s.n, W = (n + 2) * 1.42 + 0.9, D = 4.5; this.W = W; this.stage.setup({ w: W + 0.7, d: D + 1.6, h: 0.5, pitch: 0.98 }); const holes = [];
        for (let i = 0; i < 2 * n + 2; i++) { const p = this.pit(i); holes.push(circle(p.x, p.z, p.rx, p.rz)); }
        const outline = []; for (const [cx, cz, a] of [[W / 2 - 1.1, D / 2 - 1.1, 0], [-W / 2 + 1.1, D / 2 - 1.1, 1], [-W / 2 + 1.1, -D / 2 + 1.1, 2], [W / 2 - 1.1, -D / 2 + 1.1, 3]]) for (let i = 0; i <= 14; i++) { const t = (a + i / 14) * Math.PI / 2; outline.push([cx + Math.cos(t) * 1.1, cz + Math.sin(t) * 1.1]); }
        this.add(kit.slab(outline, 0.72, this.mat('frame'), { bevel: 0.1, holes, scale: 10 })).position.y = -0.62 + 0.02 - 0.1;
        const bowl = kit.once('bowl', () => { const pts = Array.from({ length: 15 }, (_, i) => { const a = i / 14 * Math.PI / 2; return new THREE.Vector2(Math.sin(a), -Math.cos(a)); }); const g = new THREE.LatheGeometry(pts, 44); return kit.grainUV(g, 3, 0.35); });
        const inner = this.mat('field').clone(); inner.side = THREE.DoubleSide; this.theme.materials.set('bowl', inner);
        for (let i = 0; i < 2 * n + 2; i++) { const p = this.pit(i), m = kit.solid(bowl, inner); m.castShadow = false; m.position.set(p.x, 0.0, p.z); m.scale.set(p.rx + 0.1, 0.56, p.rz + 0.1); this.add(m); const rim = kit.solid(new THREE.TorusGeometry(1, 0.03, 10, 56).rotateX(Math.PI / 2), this.mat('accent')); rim.scale.set(p.rx + 0.03, 0.8, p.rz + 0.03); rim.position.set(p.x, 0.02, p.z); this.add(rim); }
        this.addCells(Array.from({ length: 2 * n + 2 }, (_, i) => { const p = this.pit(i); return { id: i, x: p.x, z: p.z, y: 0.1, w: 1.4, d: i === n || i === 2 * n + 1 ? 3 : 1.6 }; })); this.faceSeat(); this.seeds = null;
    }
    pit(i) { const n = this.n; if (i === n || i === 2 * n + 1) return { x: (i === n ? 1 : -1) * ((n + 1) / 2 * 1.42 + 0.02), z: 0, rx: 0.56, rz: 1.35 }; const low = i < n, k = low ? i : 2 * n - i; return { x: (k - (n - 1) / 2) * 1.42, z: low ? 0.98 : -0.98, rx: 0.56, rz: 0.6 }; }
    place(i) { const p = this.pit(i); return { x: p.x, z: p.z, y: 0.05, r: 0.6 }; }
    make(t) { const m = this.theme.id === 'orbital' ? this.mat(`p${t % 6}`) : (() => { const k = `glass${t}`; if (!this.theme.materials.has(k)) this.theme.materials.set(k, new THREE.MeshPhysicalMaterial({ color: ['#1d6f8f', '#b7412f', '#d9a441', '#3f7d4e', '#e8e0cf', '#5b3a7a'][t], roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 })); return this.theme.materials.get(k); })(); const b = kit.ball(0.145, m, 24); b.scale.y = 0.82; const g = new THREE.Group(); g.add(b); return g; }
    /** Follow every single seed through the last move. */
    _move(s) {
        this.when = new Map(); const T = s.trace, count = this.seeds?.map(p => p.length); if (!this.seeds || !T || JSON.stringify(count) !== JSON.stringify(T.before)) { let id = 0; this.seeds = s.pits.map(k => Array.from({ length: k }, () => id++)); return; }
        const P = this.seeds, hand = P[T.from].splice(0), step = Math.min(0.2, 2.4 / Math.max(1, hand.length)); T.path.forEach((to, k) => { const id = hand.shift(); P[to].push(id); this.when.set(id, k * step); }); let late = T.path.length * step + 0.25;
        const seat = T.from > this.n ? 1 : 0, store = seat ? 2 * this.n + 1 : this.n; if (T.taken) { for (const at of T.taken) for (const id of P[at].splice(0)) { P[store].push(id); this.when.set(id, late); } late += 0.5; } if (T.swept) for (let i = 0; i < P.length; i++) if (i !== this.n && i !== 2 * this.n + 1) for (const id of P[i].splice(0)) { P[i < this.n ? this.n : 2 * this.n + 1].push(id); this.when.set(id, late); }
        if (P.some((p, i) => p.length !== s.pits[i])) { let id = 0; this.seeds = s.pits.map(k => Array.from({ length: k }, () => id++)); }
    }
    layout(s) {
        const T = JSON.stringify([s.pits, s.trace]); if (T !== this._seen) { this._seen = T; this._move(s); } const out = [];
        this.seeds.forEach((list, i) => { const p = this.pit(i), big = i === this.n || i === 2 * this.n + 1; list.forEach((id, k) => { const per = big ? 14 : 7, level = Math.floor(k / per), a = k * 2.4 + i, r = Math.sqrt((k % per + 0.35) / per) * (big ? 0.8 : 0.62), x = Math.cos(a) * r, z = Math.sin(a) * r; out.push({ key: id, type: id * 7 % 6, x: p.x + x * p.rx * 0.82, z: p.z + z * p.rz * (big ? 0.95 : 0.85), y: -0.56 * Math.sqrt(Math.max(0, 1 - (r * 0.92) ** 2)) + 0.15 + level * 0.2, ry: a, pick: i, delay: this.when.get(id) || 0, time: 0.32, lift: 0.8 }); }); }); return out;
    }
    texts(s) { const ry = this.textTurn, n = this.n; return s.pits.map((v, i) => { const p = this.pit(i), store = i === n || i === 2 * n + 1; return { text: v, x: store ? p.x : p.x, z: store ? (i === n ? 1 : -1) * 1.72 * 1 : p.z + (i < n ? 0.86 : -0.86), y: 0.125, size: 0.27, ry }; }); }
    marks(s) { return s.trace ? [{ ...this.place(s.trace.from), y: 0.06, kind: 'last', r: 0.62 }] : []; }
}
