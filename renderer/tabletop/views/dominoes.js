import * as THREE from 'three';
import { TableView } from '../core/view.js';
import { cardTable } from '../core/cardkit.js';
import * as kit from '../core/kit.js';

const PIPS = { 0: [], 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]], 7: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0], [0, 0]], 8: [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]], 9: [-1, 0, 1].flatMap(a => [-1, 0, 1].map(b => [a, b])) };
for (const n of [10, 11, 12]) PIPS[n] = [-1, 0, 1].flatMap(a => [-1.05, -0.35, 0.35, 1.05].map(b => [b, a])).filter((p, i) => n === 12 || !(n === 11 ? [5] : [5, 6]).includes(i));
const PIPC = ['#2a1a12', '#2a5fa8', '#2e7d46', '#a9382b', '#6b3f92', '#c1741c', '#27211d', '#1f8a8a', '#96305f', '#58702a', '#8a5a2b', '#3c4a96', '#7a2020'];
export default class DominoesView extends TableView {
    build(s) { this.space = cardTable(this, { w: 13, d: 8.6, pitch: 1.0 }); void s; }
    get me() { return this.session?.mode === 'hotseat' ? this.state?.turn ?? 0 : this.seat; }
    /** Tile of size 2 x 1 lying along x; the smaller number is at -x. */
    make(type) {
        const [a, b] = type.split('-').map(Number), g = new THREE.Group(), body = kit.box(1.96, 0.3, 0.96, this.mat('ivory'), { radius: 0.09, segments: 4 }); body.position.y = 0.02; g.add(body); const base = kit.box(1.97, 0.13, 0.97, this.mat('pieceB'), { radius: 0.06, segments: 3 }); base.position.y = -0.1; g.add(base);
        const slot = kit.flat([kit.strip([0, -0.36], [0, 0.36], 0.03, 0.172)], this.mat('hole')); g.add(slot); const pin = kit.solid(kit.once('dom-pin', () => new THREE.SphereGeometry(0.075, 18, 10).scale(1, 0.55, 1)), this.mat('accent')); pin.position.y = 0.165; g.add(pin);
        [[a, -0.5], [b, 0.5]].forEach(([n, x]) => { if (!n) return; const k = `pip${n}`; if (!this.theme.materials.has(k)) this.theme.materials.set(k, new THREE.MeshStandardMaterial({ color: this.theme.id === 'orbital' ? ['#04222e', '#0a4d8a', '#066b52', '#a3123f', '#5325a8', '#a8500a', '#12323e'][n % 7] : PIPC[n], roughness: 0.5 })); const step = n > 9 ? 0.25 : 0.27, r = n > 9 ? 0.07 : n > 6 ? 0.082 : 0.1; g.add(kit.flat(PIPS[n].map(([p, q]) => kit.dot(x + p * step, q * 0.26, r, 0.172, 18)), this.theme.materials.get(k))); }); return g;
    }
    /** Snake the line through the table: [{ x, z, ry }] in units of half a tile. */
    chain(s) {
        const limit = 11.5, out = [], start = s.start; const put = (i, near, x, z, ux, uz) => { const t = s.line[i].t, sgn = near === Math.min(...t) ? 1 : -1; out[i] = { x, z, ry: Math.atan2(-uz * sgn, ux * sgn) }; };
        const show = i => { const { t, flip } = s.line[i]; return flip ? [t[1], t[0]] : t; }, first = show(start), dbl = first[0] === first[1], ends = []; if (dbl) put(start, first[0], 0, 0, 0, 1); else put(start, first[0], 0, 0, 1, 0);
        for (const side of [1, -1]) { let x = side * (dbl ? 0.5 : 1), z = 0, dir = side, mode = 0; for (let i = start + side; i >= 0 && i < s.line.length; i += side) { const [l, r] = show(i), near = side > 0 ? l : r, d = l === r; if (mode === 0) { const len = d ? 1 : 2; if (Math.abs(x + dir * len) > limit && Math.sign(x) === dir) { put(i, near, x + dir * 0.5, z + side * 0.5, 0, side); mode = 1; continue; } if (d) put(i, near, x + dir * 0.5, z, 0, side); else put(i, near, x + dir, z, dir, 0); x += dir * len; } else { put(i, near, x + dir * 0.5, z + side * 2.5, 0, side); z += side * 3; dir = -dir; mode = 0; } }
            ends.push(mode ? { x: x + dir * 0.5, z: z + side * 1.5 } : { x: x + dir * 0.6, z }); }
        return { tiles: out, ends: { 1: ends[0], 0: ends[1] } };
    }
    layout(s) {
        const out = [], n = s.players, { w, d } = this.space, key = t => `${Math.min(...t)}-${Math.max(...t)}`; if (s.line.length) { const c = this.chain(s), xs = c.tiles.map(p => p.x), zs = c.tiles.map(p => p.z), mx = (Math.min(...xs) + Math.max(...xs)) / 2, mz = (Math.min(...zs) + Math.max(...zs)) / 2, k = Math.min(0.62, (w - 4.4) / (Math.max(...xs) - Math.min(...xs) + 3), 4.3 / (Math.max(...zs) - Math.min(...zs) + 2)); this.fit = { k, mx, mz }; c.tiles.forEach((p, i) => out.push({ key: key(s.line[i].t), type: key(s.line[i].t), x: (p.x - mx) * k, z: (p.z - mz) * k - 0.55, y: 0.17 * k, ry: p.ry, s: k })); this.ends = Object.fromEntries(Object.entries(c.ends).map(([e, p]) => [e, { x: (p.x - mx) * k, z: (p.z - mz) * k - 0.55 }])); } else this.ends = null;
        for (let i = 0; i < n; i++) { const k = (i - this.me + n) % n, h = s.hands[i], open = s.over !== null; h.forEach((t, j) => { const u = j - (h.length - 1) / 2; if (!k) { const gap = Math.min(0.86, (w * 0.62) / h.length), up = this._hover === `h${j}` ? 0.18 : 0, usable = this.interactive && this.rules.legal(s).some(m => m.tile === j); out.push({ key: key(t), type: key(t), x: u * gap, z: d * 0.375 - up - (usable ? 0.12 : 0), y: 0.42 + up * 0.5, rx: 0.55, ry: 0, rz: 0, s: 0.72, stand: true, pick: `h${j}` }); return; } const side = n === 2 ? 0 : [null, 1, 0, 3][n === 3 && k === 2 ? 3 : k], a = side === 0 ? 0 : side === 1 ? Math.PI / 2 : -Math.PI / 2, x = side === 0 ? u * 0.5 : side === 1 ? -w * 0.44 : w * 0.44, z = side === 0 ? -d * 0.41 : u * 0.42 - 0.5; out.push({ key: key(t), type: key(t), x, z, y: open ? 0.1 : 0.42, rx: open ? 0 : 0, ry: a, rz: 0, s: 0.42, stand: true, back: !open }); }); }
        s.stock.forEach((t, i) => out.push({ key: key(t), type: key(t), x: -w * 0.335 + (i % 3) * 0.95, z: d * 0.3 + Math.floor(i / 3 % 3) * 0.48 - 0.35, y: 0.07 + Math.floor(i / 9) * 0.14, rz: Math.PI, s: 0.42 })); return out.map(({ stand, back, ...p }) => stand ? this._stand(p, back) : p);
    }
    /** Tiles in a hand stand on their short side, the picture towards their owner. */
    _stand(p, back) { const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(p.rx - 0, p.ry, 0, 'YXZ')); if (back) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))); q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2)); const e = new THREE.Euler().setFromQuaternion(q); return { ...p, rx: e.x, ry: e.y, rz: e.z }; }
    enter(object, pose) { this._pose(object, pose); return Promise.resolve(); }
    leave(object) { object.removeFromParent(); return Promise.resolve(); }
    hovered() { this.relayout(0.1); }
    options(id) { return typeof id === 'string' && id[0] === 'h' ? this.legal().filter(m => m.tile === Number(id.slice(1))) : []; }
    canClick(id) { return this.options(id).length > 0; }
    async click(id) { const list = this.options(id); if (!list.length) return; if (list.length === 1) { this.play(list[0]); return; } const s = this.state, end = await this.hud.choose('Which end?', [{ value: 0, label: `Left (${s.ends[0]})` }, { value: 1, label: `Right (${s.ends[1]})` }]); if (end !== null && end !== undefined) this.play({ tile: list[0].tile, end }); }
    moveMarks() { const l = this.interactive && this.ends ? this.options(this._hover) : []; return l.map(m => ({ ...this.ends[m.end], y: 0.02, kind: 'select', r: 0.26 })); }
    texts(s) { const n = s.players, { w, d } = this.space, out = [{ text: s.stock.length, x: -w * 0.335 + 0.95, z: d * 0.3 + 1.0, size: 0.25 }]; if (n > 1) for (let i = 0; i < n; i++) if (i !== this.me) { const k = (i - this.me + n) % n, side = n === 2 ? 0 : [null, 1, 0, 3][n === 3 && k === 2 ? 3 : k]; out.push({ text: `${this.session?.mode === 'solo' ? (n > 2 ? `Computer ${i > this.seat ? i : i + 1}` : 'Computer') : `Player ${i + 1}`} · ${s.hands[i].length}`, x: side === 0 ? 0 : side === 1 ? -w * 0.385 : w * 0.385, z: side === 0 ? -d * 0.335 : -0.5, ry: side === 0 ? 0 : side === 1 ? Math.PI / 2 : -Math.PI / 2, size: 0.22 }); } return out; }
    buttons(s) { if (!this.interactive || s.winner !== null) return []; const f = this.rules.legal(s)[0]; return s.over !== null ? [{ label: 'Next round', key: ' ', primary: true, run: () => this.play({ next: true }) }] : f?.draw ? [{ label: 'Draw a tile', key: ' ', primary: true, run: () => this.play({ draw: true }) }] : f?.pass ? [{ label: 'Pass', key: ' ', primary: true, run: () => this.play({ pass: true }) }] : []; }
}
