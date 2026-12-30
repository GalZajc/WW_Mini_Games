import * as THREE from 'three';
import { TableView } from '../core/view.js';
import { DiceSet } from '../core/dice.js';
import { CATEGORIES, sumOf } from '../rules/fivedice.js';
import * as kit from '../core/kit.js';

const SW = 5.6, SH = 8.4, ROWS = 16;
export default class FiveDiceView extends TableView {
    keep = [false, false, false, false, false];
    build(s) {
        this.stage.setup({ w: 15.4, d: 9.8, h: 0.5, pitch: 1.05 }); const cx = -3.2, sheetX = this.sx = 4.35; const rim = kit.turned('dicebowl', [[0, 0.0], [3.55, 0], [3.7, 0.12, 1], [3.68, 0.52, 1], [3.5, 0.62, 1], [3.3, 0.5, 1], [3.24, 0.12], [0, 0.1]], this.mat('frame'), 96); rim.position.set(cx, kit.FLOOR, -0.55); this.add(rim); const cloth = this.add(kit.flat([kit.dot(0, 0, 3.25, 0, 72)], this.mat('felt'))); cloth.position.set(cx, kit.FLOOR + 0.125, -0.55); this.cx = cx;
        const hold = this.add(kit.box(5.4, 0.22, 1.15, this.mat('plinth'), { radius: 0.06 })); hold.position.set(cx, kit.FLOOR + 0.11, 4.15); const lay = this.add(kit.box(5.14, 0.03, 0.9, this.mat('leather'), { radius: 0.01 })); lay.position.set(cx, kit.FLOOR + 0.225, 4.15); this.free = [[-1.5, -1.6], [0.9, -1.75], [-0.2, -0.3], [-1.75, 0.75], [1.45, 0.65]].map(([x, z]) => ({ x: cx + x, z })); this.held = Array.from({ length: 5 }, (_, i) => ({ x: cx - 2 + i, z: 4.15 }));
        const board = this.add(kit.box(SW + 0.55, 0.2, SH + 0.55, this.mat('frame'), { radius: 0.06 })); board.position.set(sheetX, kit.FLOOR + 0.1, 0); this.canvas = document.createElement('canvas'); this.canvas.width = 900; this.canvas.height = Math.round(900 * SH / SW); this.map = new THREE.CanvasTexture(this.canvas); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8; const page = this.add(new THREE.Mesh(new THREE.PlaneGeometry(SW, SH).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: this.map, roughness: 0.9, envMapIntensity: 0.3, ...(this.theme.id === 'orbital' && { emissive: '#ffffff', emissiveMap: this.map, emissiveIntensity: 0.6 }) }))); page.position.set(sheetX, kit.FLOOR + 0.206, 0); page.receiveShadow = true;
        this.addCells(CATEGORIES.map((_, i) => ({ id: `r${i}`, x: sheetX, z: this.rowZ(i), y: kit.FLOOR + 0.22, w: SW, d: SH / (ROWS + 0.4) }))); this.dice = new DiceSet(this, { count: 5, size: 0.86, places: this.free.slice(), y: kit.FLOOR + 0.13, from: { x: cx + 4, z: 5 }, pick: i => `d${i}` }); void s;
    }
    rowOf(i) { return 1 + i + (i > 5 ? 1 : 0); }
    rowZ(i) { return -SH / 2 + (this.rowOf(i) + 0.7) * SH / (ROWS + 0.4); }
    paint(s) {
        const c = this.canvas.getContext('2d'), w = this.canvas.width, h = this.canvas.height, rh = h / (ROWS + 0.4), holo = this.theme.id === 'orbital', bg = holo ? '#06131f' : '#e6d8b6', ink = holo ? '#a9efff' : '#3a2415', faint = holo ? '#1c5872' : '#cbb084', gold = holo ? '#ffd27a' : '#7a4a0c', n = s.players, x0 = w * (n > 3 ? 0.4 : 0.5), cw = (w - x0 - 14) / n, font = kit.FONT[this.theme.id]; c.fillStyle = bg; c.fillRect(0, 0, w, h); c.textBaseline = 'middle'; c.strokeStyle = faint; c.lineWidth = 2;
        const line = (r, name, values, bold, hint) => { const y = (r + 0.2) * rh; if (hint) { c.fillStyle = holo ? '#123a52' : '#d9bf82'; c.fillRect(6, y, w - 12, rh); } c.beginPath(); c.moveTo(14, y + rh); c.lineTo(w - 14, y + rh); c.stroke(); c.fillStyle = bold ? gold : ink; c.textAlign = 'left'; c.font = `${bold ? 700 : 600} ${rh * 0.44}px ${font}`; c.fillText(name, 26, y + rh / 2 + 2); c.textAlign = 'center'; values.forEach((v, i) => { if (v === null || v === undefined) return; const g = typeof v === 'object'; c.fillStyle = g ? (holo ? '#4a93ad' : '#8d6a35') : bold ? gold : ink; c.font = `${bold ? 700 : g ? 400 : 600} ${rh * 0.5}px ${font}`; c.fillText(g ? v.v : v, x0 + cw * (i + 0.5), y + rh / 2 + 2); }); };
        const names = Array.from({ length: n }, (_, i) => n === 1 ? '' : this.session?.mode !== 'hotseat' && i === this.seat ? 'You' : this.session?.mode === 'solo' ? (n > 2 ? `C${i > this.seat ? i : i + 1}` : 'Computer') : `P${i + 1}`); line(0, 'Score sheet', names, true);
        const show = s.winner === null && s.rolled && this.interactive; CATEGORIES.forEach((cat, i) => { const id = `r${i}`; line(this.rowOf(i), cat.label, s.rows.map((row, k) => row[i] ?? (show && k === s.turn ? { v: cat.score(s.dice) } : null)), false, (show && this._hover === id && s.rows[s.turn][i] === null) || (s.last && s.last.fill === i && !s.rolled)); }); const up = row => row.slice(0, 6).reduce((a, b) => a + (b ?? 0), 0); line(7, 'Bonus 35 from 63', s.rows.map(r => up(r) >= 63 ? 35 : `${up(r)}/63`), true); line(15, 'Total', s.rows.map(sumOf), true); c.strokeStyle = faint; for (let i = 0; i < n; i++) { c.beginPath(); c.moveTo(x0 + cw * i, 14); c.lineTo(x0 + cw * i, h - 14); c.stroke(); } this.map.needsUpdate = true;
    }
    async show(s, action, animate = true) {
        if (animate && action?.keep) { const rolling = s.kept.map(k => !k); this.hud?.buttons([]); this.keep = s.kept.slice(); s.kept.forEach((k, i) => { this.dice.places[i] = k ? this.held[i] : this.free[i]; if (k) this.dice.move(i, this.held[i]); }); this.dice.from = { x: this.cx + 4, z: 5 }; await this.dice.roll(s.dice, rolling); } else if (!animate || action?.fill !== undefined) { this.keep = [false, false, false, false, false]; if (!s.rolled) this.dice.places = this.free.slice(); s.dice.forEach((v, i) => this.dice.set(i, v, true)); } return super.show(s, action, animate);
    }
    layout() { return []; }
    refresh() { super.refresh(); if (this.state && this.canvas) { this.paint(this.state); this.stage.dirty = true; } }
    canClick(id) { const s = this.state; if (typeof id !== 'string') return false; return id[0] === 'd' ? s.rolled > 0 && s.rolled < 3 : s.rolled > 0 && s.rows[s.turn][Number(id.slice(1))] === null; }
    click(id) { if (!id || !this.canClick(id)) return; const i = Number(id.slice(1)); if (id[0] === 'r') { this.play({ fill: i }); return; } this.keep[i] = !this.keep[i]; this.dice.move(i, this.keep[i] ? this.held[i] : this.free[i]); this.audio.playWood?.(0.25); this.refresh(); }
    moveMarks() { return []; }
    buttons(s) { if (!this.interactive || s.winner !== null) return []; return s.rolled < 3 ? [{ label: s.rolled ? `Roll again (${3 - s.rolled} left)` : 'Roll', key: ' ', primary: true, disabled: this.keep.every(Boolean), run: () => this.play({ keep: s.rolled ? this.keep.slice() : [false, false, false, false, false] }) }] : []; }
}
