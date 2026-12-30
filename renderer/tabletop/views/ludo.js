import { TableView } from '../core/view.js';
import { DiceSet } from '../core/dice.js';
import { globalField } from '../rules/ludo.js';
import * as kit from '../core/kit.js';

export default class LudoView extends TableView {
    build(s) {
        const N = s.players, L = s.track / N / 2, d0 = N === 2 ? 0 : 1 / Math.tan(Math.PI / N), out = d0 + L - 1; Object.assign(this, { N, L, d0, out, home: s.home });
        const r = this.yard = N === 2 ? 2.7 : 2.55 / Math.sin(Math.PI / N) + (N === 4 ? 0.12 : 0), square = N === 4 || N === 2, ex = square ? out + 0.95 : Math.max(out + 1, r + 1.25), ez = N === 2 ? 4 : ex; this.ex = ex; this.ez = ez; this.stage.setup({ w: (N === 2 ? ez : ex) * 2 + 3.4, d: (N === 2 ? ex : ez) * 2 + 1.4, h: 0.6, pitch: 0.95 });
        const plate = square ? kit.box(ez * 2, 0.2, ex * 2, this.mat('light'), { radius: 0.02, scale: 10 }) : kit.slab(Array.from({ length: 96 }, (_, i) => [Math.cos(i / 48 * Math.PI) * ex, Math.sin(i / 48 * Math.PI) * ex]), 0.2, this.mat('light'), { bevel: 0.02, scale: 10 }); if (square) { plate.position.y = -0.1; this.add(kit.frame(ez * 2 + 0.04, ex * 2 + 0.04, this.mat('frame'), { width: 0.6 })); } else { plate.position.y = -0.2; const rim = kit.slab(Array.from({ length: 96 }, (_, i) => [Math.cos(i / 48 * Math.PI) * (ex + 0.5), Math.sin(i / 48 * Math.PI) * (ex + 0.5)]), 0.55, this.mat('frame'), { bevel: 0.1, scale: 10 }); rim.position.y = kit.FLOOR; this.add(rim); } this.add(plate);
        const F = 0.42, wells = [], rings = [], link = []; for (let f = 0; f < s.track; f++) { const p = this.field(f), q = this.field((f + 1) % s.track); wells.push(kit.dot(p.x, p.z, F, 0.004, 36)); rings.push(kit.ring(p.x, p.z, F, F + 0.035, 0.006, 40)); link.push(kit.strip([p.x, p.z], [q.x, q.z], 0.05, 0.002)); } this.add(kit.flat(link, this.mat('line')), kit.flat(wells, this.mat('ivory')), kit.flat(rings, this.mat('line')));
        for (let k = 0; k < N; k++) { const list = [], gold = [], start = this.field(globalField(s, k, 0)); list.push(kit.dot(start.x, start.z, F, 0.007, 36)); for (let i = 0; i < s.home; i++) { const p = this.spot(s, k, s.track + i); list.push(kit.dot(p.x, p.z, F * this.hs, 0.007, 36)); gold.push(kit.ring(p.x, p.z, F * this.hs, F * this.hs + 0.035, 0.008, 40)); } const y = this.yardAt(k); list.push(kit.ring(y.x, y.z, 0.98, 1.16, 0.004, 64)); gold.push(kit.ring(y.x, y.z, 1.16, 1.2, 0.006, 64)); for (let i = 0; i < s.home; i++) { const p = this.spot(s, k, -1, i); gold.push(kit.ring(p.x, p.z, 0.31, 0.345, 0.006, 36)); list.push(kit.dot(p.x, p.z, 0.31, 0.004, 36)); } this.add(kit.flat(list, this.mat(`p${k}`)), kit.flat(gold, this.mat('accent'))); }
        this.root.rotation.y = -(this.seat || 0) * 2 * Math.PI / N; const w = (N === 2 ? ez : ex) + 1.55; this.tray = new TrayDice(this, s.sides, w);
    }
    /** Arm k points towards the front for k = 0 and then goes clockwise. */
    polar(k, along, across) { const a = k * 2 * Math.PI / this.N, sx = -Math.sin(a), cz = Math.cos(a); return { x: sx * along - cz * across, z: cz * along - Math.sin(a) * across * 1 }; }
    field(f) { const { L, out, N } = this, k = Math.floor(f / (2 * L)), i = f - k * 2 * L; if (i < L) return this.polar(k, out - i, 1); if (i < 2 * L - 1) return this.polar((k + 1) % N, out - (2 * L - 2 - i), -1); return this.polar((k + 1) % N, out, 0); }
    yardAt(k) { const a = (k + 0.5) * 2 * Math.PI / this.N; return { x: -Math.sin(a) * this.yard, z: Math.cos(a) * this.yard }; }
    get hs() { return Math.min(1, (this.out - 0.4) / this.home); }
    spot(s, seat, p, i = 0) { if (p < 0) { const y = this.yardAt(seat), n = s.home, a = i / n * 2 * Math.PI + Math.PI / 4, r = n === 1 ? 0 : 0.56; return { x: y.x + Math.cos(a) * r, z: y.z + Math.sin(a) * r }; } if (p < s.track) return this.field(globalField(s, seat, p)); return this.polar(seat, this.out - (p - s.track + 1) * this.hs, 0); }
    make(t) { return kit.pawnFigure(this.mat(`p${t}`), 0.95); }
    layout(s) { return s.tokens.flatMap((list, seat) => list.map((p, i) => ({ key: `${seat}:${i}`, type: seat, ...this.spot(s, seat, p, i), pick: `${seat}:${i}` }))); }
    async show(s, action, animate = true) {
        if (animate && action?.roll) { this.hud?.buttons([]); await this.tray.roll(s.rolled, s.turn); }
        if (!animate && s.rolled) this.tray.set(s.rolled); const m = s.last;
        if (animate && m && action?.token !== undefined && m.from >= 0) { const item = this.items.find(i => i.key === `${m.seat}:${m.token}`); for (let p = m.from + 1; item && p < m.to; p++) { const q = { ...item, ...this.spot(s, m.seat, p) }; await this._travel(item.object, item, q, { time: 0.13, lift: 0.35 }); Object.assign(item, q); this.audio.playWood?.(0.18); } } return super.show(s, action, animate);
    }
    get canRoll() { return this.interactive && this.state.winner === null && this.state.die === null; }
    token(id) { if (typeof id !== 'string' || !id.includes(':')) return null; const [a, b] = id.split(':').map(Number); return a === this.state.turn && this.legal().some(m => m.token === b) ? b : null; }
    canClick(id) { return id === 'dice' ? this.canRoll : this.token(id) !== null; }
    click(id) { if (id === 'dice') { if (this.canRoll) this.play({ roll: true }); return; } const t = this.token(id); if (t !== null) this.play({ token: t }); }
    moveMarks() { if (!this.interactive || this.state.die === null) return []; const s = this.state, t = this.token(this._hover), out = this.legal().filter(m => m.token !== undefined).map(m => ({ ...this.spot(s, s.turn, s.tokens[s.turn][m.token], m.token), y: 0.01, kind: 'select', r: 0.4 })); if (t !== null) out.push({ ...this.spot(s, s.turn, this.legal().find(m => m.token === t).to), y: 0.01, kind: 'move', r: 0.7 }); return out; }
    marks() { return []; }
    buttons() { return this.canRoll ? [{ label: 'Roll', key: ' ', primary: true, run: () => this.play({ roll: true }) }] : []; }
}
/** The die lies on a leather pad beside the board, whichever way the board is turned. */
class TrayDice {
    constructor(view, sides, x) {
        const holder = view.root.clone(false); holder.rotation.set(0, 0, 0); view.stage.root.add(holder); this.holder = holder; const pad = kit.turned('dicepad', [[0, 0], [0.98, 0], [1.05, 0.04, 1], [1.05, 0.14, 1], [0.97, 0.16, 1], [0.92, 0.08], [0, 0.07]], view.mat('leather'), 64); pad.position.set(x, kit.FLOOR, 1.2); holder.add(pad); view.stage.pickables.push(holder); this.view = view;
        this.set1 = new DiceSet({ theme: view.theme, pieces: holder, stage: view.stage, audio: view.audio }, { sides, count: 1, size: 0.72, places: [{ x, z: 1.2 }], y: kit.FLOOR + 0.07, from: { x: x + 1.5, z: 5 } }); const dispose = view.dispose.bind(view); view.dispose = () => { holder.removeFromParent(); dispose(); }; this.set1.set(0, sides);
    }
    set(v) { this.set1.set(0, v); }
    roll(v) { return this.set1.roll([v]); }
}
