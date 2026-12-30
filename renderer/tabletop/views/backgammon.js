import { TableView } from '../core/view.js';
import { DiceSet } from '../core/dice.js';
import * as kit from '../core/kit.js';

const BAR = 0.62, W = 12 + BAR * 2 + 0.4, D = 10.6;
export default class BackgammonView extends TableView {
    duo = true;
    build() {
        this.stage.setup({ w: W + 4, d: D + 1.5, h: 0.5, pitch: 1.0 }); const half = (W - BAR * 2) / 2; for (const s of [-1, 1]) { const m = this.add(kit.box(half, 0.14, D, this.mat('goban'), { radius: 0.01, scale: 9, seed: 2 + s })); m.position.set(s * (half / 2 + BAR), -0.07, 0); }
        const bar = this.add(kit.box(BAR * 2, 0.36, D, this.mat('frame'), { radius: 0.05, scale: 9, grain: 'z' })); bar.position.y = -0.08; this.add(kit.frame(W + 0.03, D + 0.03, this.mat('frame'), { width: 0.62, lip: 0.2 })); for (const z of [-2.4, 2.4]) { const h = this.add(kit.box(0.26, 0.05, 0.9, this.mat('accent'), { radius: 0.02 })); h.position.set(0, 0.11, z); }
        const tri = [[], []], edge = []; for (let i = 0; i < 24; i++) { const x = this.px(i), z = i < 12 ? 1 : -1, a = D / 2 - 0.05, b = D / 2 - 4.35; tri[i % 2].push(kit.poly(z > 0 ? [[x - 0.47, a], [x + 0.47, a], [x, b]] : [[x + 0.47, -a], [x - 0.47, -a], [x, -b]], 0.004)); edge.push(kit.strip([x - 0.47, z * a], [x, z * b], 0.024, 0.006), kit.strip([x + 0.47, z * a], [x, z * b], 0.024, 0.006)); edge.push(kit.dot(x, z * (b - 0.12), 0.05, 0.006)); } this.add(kit.flat(tri[0], this.mat('dark')), kit.flat(tri[1], this.mat('p0')), kit.flat(edge, this.mat('accent')));
        for (const z of [-1, 1]) { const t = this.add(kit.box(1.5, 0.2, 4.2, this.mat('plinth'), { radius: 0.05, grain: 'z' })); t.position.set(W / 2 + 1.55, kit.FLOOR + 0.1, z * 2.6); const f = this.add(kit.box(1.24, 0.04, 3.94, this.mat('felt'), { radius: 0.01 })); f.position.set(W / 2 + 1.55, kit.FLOOR + 0.2, z * 2.6); }
        this.addCells([...Array.from({ length: 24 }, (_, i) => ({ id: i, x: this.px(i), z: (i < 12 ? 1 : -1) * D * 0.27, w: 1, d: D * 0.46 })), { id: 'off0', x: W / 2 + 1.55, z: 2.6, w: 1.5, d: 4.2 }, { id: 'off1', x: W / 2 + 1.55, z: -2.6, w: 1.5, d: 4.2 }]);
        const place = seat => [{ x: 3.1, z: 0 }, { x: 4.2, z: 0.1 }].map(p => ({ x: p.x * (seat ? -1 : 1), z: p.z })); this.diceAt = place; this.dice = new DiceSet(this, { count: 2, size: 0.58, places: place(0), from: { x: 9, z: 4 } }); this.faceSeat(); if (this.flip < 0) this.root.rotation.y = Math.PI;
    }
    px(i) { const c = i < 12 ? 11 - i : i - 12; return c - 5.5 + (c > 5 ? 1 : -1) * (BAR + 0.1); }
    spotOf(i, k) { const level = Math.floor(k / 5), n = k % 5; return { x: this.px(i), z: (i < 12 ? 1 : -1) * (D / 2 - 0.55 - n * 0.87 - level * 0.12), y: level * 0.175 }; }
    make(t) { return kit.turned('bg', [[0, 0], [0.4, 0], [0.435, 0.035], [0.435, 0.13], [0.4, 0.165], [0.33, 0.165], [0.31, 0.13], [0.2, 0.13], [0.18, 0.16, 1], [0, 0.165, 1]], this.mat(t ? 'pieceB' : 'pieceA')); }
    layout(s) {
        const out = []; s.pts.forEach((v, i) => { for (let k = 0; k < Math.abs(v); k++) out.push({ type: v > 0 ? 0 : 1, ...this.spotOf(i, k), pick: i }); }); s.bar.forEach((n, seat) => { for (let k = 0; k < n; k++) out.push({ type: seat, x: 0, z: (seat ? 1 : -1) * (0.55 + (k % 4) * 0.9), y: 0.1 + Math.floor(k / 4) * 0.17, pick: `bar${seat}` }); }); s.off.forEach((n, seat) => { for (let k = 0; k < n; k++) out.push({ type: seat, x: W / 2 + 1.55 + (k % 3 - 1) * 0.05, z: (seat ? -1 : 1) * (2.6 + (Math.floor(k / 5) - 1) * 1.25), y: kit.FLOOR + 0.22 + (k % 5) * 0.17, pick: `off${seat}` }); }); return out;
    }
    legal() { const t = this.state.turn, real = p => p === 24 ? `bar${t}` : p < 0 ? `off${t}` : t ? 23 - p : p; return super.legal().filter(m => !m.roll).map(m => ({ from: real(m.from), to: real(m.to), a: m, capture: m.to >= 0 && this.state.pts[real(m.to)] * (t ? -1 : 1) === -1 ? 1 : undefined })); }
    place(id) { if (typeof id === 'number') { const n = Math.abs(this.state.pts[id]), p = this.spotOf(id, this.selected === id ? Math.max(0, n - 1) : n); return { x: p.x, z: p.z, y: p.y + (this.selected === id ? 0.17 : 0.01), r: 0.47 }; } if (id?.startsWith('bar')) return { x: 0, z: id === 'bar1' ? 0.55 : -0.55, y: 0.28, r: 0.47 }; return { x: W / 2 + 1.55, z: id === 'off1' ? -2.6 : 2.6, y: kit.FLOOR + 0.24, r: 0.6 }; }
    choose(list) { this.play(list[0].a); }
    get canRoll() { return this.interactive && this.state.winner === null && !this.state.dice; }
    async show(s, action, animate = true) { if (animate && action?.roll) { this.hud?.buttons([]); const seat = this.state?.turn ?? 0; this.dice.places = this.diceAt(seat); await this.dice.roll(s.rolled); } else if (!s.rolled) this.dice.hide(); return super.show(s, action, animate); }
    refresh() { super.refresh(); const s = this.state; if (s?.rolled && this.dice) { const left = s.dice ? s.dice.slice() : s.rolled.slice(); this.dice.dice.forEach((d, i) => { const same = s.rolled[0] === s.rolled[1], used = s.dice && (same ? left.length <= (i ? 2 : 0) + (i ? 0 : 0) : !left.includes(s.rolled[i])); d.scale.setScalar(used ? 0.72 : 1); }); } }
    canClick(id) { return id === 'dice' ? this.canRoll : super.canClick(id); }
    click(id) { if (id === 'dice') { if (this.canRoll) this.play({ roll: true }); return; } super.click(id); }
    marks(s) { return s.last && s.last.to >= 0 ? [{ ...this.spotOf(s.last.seat ? 23 - s.last.to : s.last.to, Math.abs(s.pts[s.last.seat ? 23 - s.last.to : s.last.to]) - 1), kind: 'last', r: 0.24 }].map(m => ({ ...m, y: m.y + 0.17 })) : []; }
    buttons() { return this.canRoll ? [{ label: 'Roll', key: ' ', primary: true, run: () => this.play({ roll: true }) }] : []; }
}
