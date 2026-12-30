import * as THREE from 'three';
import { TableView } from '../core/view.js';
import { cardObject, cardTable, paper } from '../core/cardkit.js';
import { INK, drawSymbol } from '../core/symbols.js';
import * as kit from '../core/kit.js';

const CARD = 1.7;
export default class TotemView extends TableView {
    build(s) {
        this.space = cardTable(this, { w: s.players > 4 ? 15 : 13.4, d: s.players > 4 ? 10.6 : 9.8, h: 1.2, pitch: 1.02, corner: 4.4 }); const g = this.totem = new THREE.Group(); g.userData.pick = 'totem';
        g.add(kit.turned('totem', [[0, 0], [0.42, 0], [0.45, 0.05], [0.42, 0.16, 1], [0.27, 0.3, 1], [0.22, 0.42], [0.3, 0.5, 1], [0.34, 0.68, 1], [0.3, 0.86, 1], [0.2, 0.95], [0.29, 1.02, 1], [0.37, 1.24, 1], [0.32, 1.46, 1], [0.21, 1.56], [0.27, 1.62, 1], [0.31, 1.78, 1], [0.24, 1.97, 1], [0, 2.06, 1]], this.mat('pieceA'), 56)); for (const [y, r] of [[0.41, 0.225], [0.94, 0.21], [1.55, 0.22]]) { const t = kit.solid(kit.once(`totem-ring${r}`, () => new THREE.TorusGeometry(r, 0.035, 10, 44).rotateX(Math.PI / 2)), this.mat('accent')); t.position.y = y; g.add(t); } this.pieces.add(g); this.add(kit.flat([kit.ring(0, 0, 0.72, 0.8, 0.008, 60), kit.ring(0, 0, 0.6, 0.62, 0.008, 60)], this.mat('lineLight')));
    }
    spot(i, n) { const k = (i - (this.seat || 0) + n) % n, a = Math.PI / 2 + k * 2 * Math.PI / n, { w, d } = this.space, q = n > 4 ? 0.86 : 1; return { x: Math.cos(a) * w * 0.3 * q * (n > 4 ? 1.12 : 1), z: Math.sin(a) * d * 0.295, k }; }
    make(type) {
        if (type.startsWith('stack')) { const g = new THREE.Group(), h = Number(type.slice(6)); if (h) { const m = kit.box(CARD * 0.985, h, CARD * 0.985, this.mat('ivory'), { radius: 0.02 }); m.position.y = h / 2; g.add(m); } return g; } const c = JSON.parse(type), P = paper(this.theme), holo = this.theme.id === 'orbital';
        return cardObject(this.theme, `totem:${type}`, (x, w, h) => {
            x.fillStyle = P.bg; x.fillRect(0, 0, w, h); const m = w * 0.045; x.strokeStyle = P.gold; x.lineWidth = w * 0.008; x.beginPath(); x.roundRect(m, m, w - 2 * m, h - 2 * m, w * 0.05); x.stroke(); x.translate(w / 2, h / 2);
            if (!c.kind) { x.rotate((c.a || 0) * Math.PI / 4); drawSymbol(x, c.s, 0, 0, w * 0.335, holo ? this.theme.playerColor(c.c) : INK[c.c % INK.length]); return; }
            const cols = holo ? [0, 1, 2, 3, 4, 5].map(i => this.theme.playerColor(i)) : INK, arrow = (a, r0, r1, col) => { x.save(); x.rotate(a); x.fillStyle = col; x.beginPath(); x.moveTo(r0, -w * 0.035); x.lineTo(r1 - w * 0.1, -w * 0.035); x.lineTo(r1 - w * 0.1, -w * 0.085); x.lineTo(r1, 0); x.lineTo(r1 - w * 0.1, w * 0.085); x.lineTo(r1 - w * 0.1, w * 0.035); x.lineTo(r0, w * 0.035); x.fill(); x.restore(); };
            if (c.kind === 'color') { for (let i = 0; i < 6; i++) { x.fillStyle = cols[i]; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, w * 0.33, i * Math.PI / 3, (i + 1) * Math.PI / 3); x.fill(); } x.fillStyle = P.bg; x.beginPath(); x.arc(0, 0, w * 0.13, 0, 7); x.fill(); } else for (let i = 0; i < 6; i++) { if (c.kind === 'all') arrow(i * Math.PI / 3, w * 0.12, w * 0.37, cols[i]); else { x.save(); x.rotate(i * Math.PI / 3); x.translate(w * 0.25, 0); x.rotate(Math.PI); x.translate(-w * 0.25, 0); arrow(0, w * 0.13, w * 0.37, cols[i]); x.restore(); } }
        }, { w: CARD, h: CARD });
    }
    layout(s) {
        const out = [], n = s.players, card = (c, p) => out.push({ key: `c${c.id}`, type: JSON.stringify(c.kind ? { kind: c.kind } : { s: c.s, c: c.c, a: c.a }), ...p }), stack = (key, len, p) => { const h = Math.round(Math.max(0, len - 2) / 4) * 0.05; out.push({ key, type: `stack:${h}`, ...p, y: 0.005 }); return h; };
        for (let i = 0; i < n; i++) { const p = this.spot(i, n), l = Math.hypot(p.x, p.z), ux = -p.z / l, uz = p.x / l, gap = CARD * 0.56, face = { x: p.x + ux * gap, z: p.z + uz * gap }, pile = { x: p.x - ux * gap, z: p.z - uz * gap }; if (s.pile[i].length) { const h = stack(`pile${i}`, s.pile[i].length, pile); s.pile[i].slice(-2).forEach((c, k) => card(c, { ...pile, y: 0.02 + h + k * 0.015, rz: Math.PI })); } if (s.face[i].length) { const h = stack(`face${i}`, s.face[i].length, face); s.face[i].slice(-2).forEach((c, k) => card(c, { ...face, y: 0.02 + h + k * 0.015, ry: Math.sin(c.id) * 0.05, lift: 1.1, time: 0.26 })); } } s.pot.slice(-3).forEach((c, i) => card(c, { x: 1.35, z: 0, y: 0.02 + i * 0.015, ry: i * 0.3, s: 0.6 })); return out;
    }
    enter(object, pose) { this._pose(object, pose); return Promise.resolve(); }
    leave(object) { object.removeFromParent(); return Promise.resolve(); }
    transform(before, object, from, pose) { before.removeFromParent(); this._pose(object, pose); return Promise.resolve(); }
    sound(a) { a?.grab ? this.audio.playWood?.(0.9, 0.7) : this.audio.playCard?.(0.45); }
    show(s, a, animate) {
        const done = super.show(s, a, animate); if (animate && s.last?.grab !== undefined && a?.grab) { const p = this.spot(s.last.grab, s.players), t0 = this.totem; this.stage.tween(0.75, t => { const e = Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * (t < 0.62 ? 1 : 1 - (t - 0.62) / 0.38); t0.position.set(p.x * 0.55 * e, e * 1.0, p.z * 0.55 * e); t0.rotation.z = -e * 0.35 * Math.sign(p.x || 1); }); } return done;
    }
    canClick(id) { return id === 'totem'; }
    click(id) { if (id === 'totem') this.play({ grab: true }); }
    moveMarks() { return []; }
    marks(s) { return s.last?.grab !== undefined ? [{ ...this.spot(s.last.grab, s.players), kind: s.last.good ? 'win' : 'bad', r: 1.9 }] : []; }
    texts(s) { const n = s.players; return s.pile.map((p, i) => { const q = this.spot(i, n), me = i === this.seat; return { text: `${me ? 'You' : this.rules.names[i]} · ${p.length + s.face[i].length}`, x: q.x, z: q.z + (Math.abs(q.z) < 1 ? 2.05 : 1.2), size: 0.27, color: this.theme.id === 'orbital' ? this.theme.playerColor(i) : this.theme.inkLight }; }).concat(s.byColor ? [{ text: 'Colours count', x: 0, z: 1.15, size: 0.3, color: this.theme.good }] : s.race ? [{ text: 'Grab!', x: 0, z: 1.15, size: 0.42, color: this.theme.bad }] : []); }
    buttons(s) { return s.winner === null ? [{ label: 'Grab the totem', key: ' ', primary: true, run: () => this.play({ grab: true }) }] : []; }
}
