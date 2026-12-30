import * as THREE from 'three';
import { TableView } from '../core/view.js';
import { squareBoard } from '../core/grid.js';
import { ALPHABET, LETTERS, boardBonus, judge } from '../rules/words.js';
import * as kit from '../core/kit.js';

const BONUS = { TW: ['p0', '3×', 'WORD'], DW: ['p5', '2×', 'WORD'], TL: ['p1', '3×', 'LETTER'], DL: ['p3', '2×', 'LETTER'] };
export default class WordsView extends TableView {
    put = []; order = null; held = null; swapping = null;
    build(s) {
        const n = this.n = s.n; this.grid = squareBoard(this, n, n, { pattern: 'plain', role: 'light', pitch: 1.08, extra: 2.2, holes: (c, r) => Boolean(boardBonus(n, r, c)), margin: { top: 0.06, bottom: 0.11 } }); this.stage.rig.box.d += 3.4; this.stage.rig.target.z = 1.1; this.stage.fit(); const sets = {};
        for (let i = 0; i < n * n; i++) { const b = boardBonus(n, Math.floor(i / n), i % n); if (b) { (sets[b] ||= []).push({ ...this.grid.cell(i), w: 1, d: 1 }); const p = this.grid.cell(i), mid = i === (n * n - 1) / 2; for (const [t, size, z] of mid ? [['★', 0.55, 0]] : [[BONUS[b][1], 0.3, -0.12], [BONUS[b][2], 0.125, 0.22]]) { const l = this.label(t, { size, color: '#f7ead0', weight: 700 }); l.position.set(p.x, 0.006, p.z + z); this.add(l); } } } for (const [b, list] of Object.entries(sets)) this.add(kit.tiles(list, this.mat(BONUS[b][0]), { scale: n })); this.addCells(Array.from({ length: n * n }, (_, i) => i).filter(i => boardBonus(n, Math.floor(i / n), i % n)).map(i => ({ id: i, ...this.grid.cell(i) })));
        const w = s.size * 1.12 + 0.8; this.rz = n / 2 + 1.95; const rack = this.add(kit.solid(kit.boxUV(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.65, 0], [0.65, 0], [0.65, 0.2], [0.42, 0.24], [-0.42, 0.62], [-0.65, 0.56]].map(p => new THREE.Vector2(...p))), { depth: w, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }).translate(0, 0, -w / 2).rotateY(-Math.PI / 2), { scale: 7 }), this.mat('frame'))); rack.position.set(0, kit.FLOOR, this.rz); this.addCells([{ id: 'rack', x: 0, z: this.rz, y: 0.05, w, d: 1.4 }]);
        const bag = this.add(kit.turned('bag', [[0, 0], [0.75, 0], [0.95, 0.25, 1], [0.9, 0.7, 1], [0.45, 1.05, 1], [0.3, 1.15], [0.55, 1.45, 1], [0.5, 1.48], [0.2, 1.2], [0, 1.2]], this.mat('leather'), 28)); bag.position.set(n / 2 + 1.75, kit.FLOOR, n / 2 - 0.6);
    }
    get who() { return this.session?.mode === 'hotseat' ? this.state.turn : this.seat; }
    make(type) {
        const g = new THREE.Group(), [l, blank] = type.split('|'); g.add(kit.box(0.92, 0.2, 0.92, this.mat(this.theme.id === 'palazzo' ? 'ivory' : 'pieceA'), { radius: 0.06, segments: 3, scale: 5, seed: l.charCodeAt(0) })); if (l === '#') return g; const dark = this.theme.id === 'orbital' ? '#eaffff' : '#2b170c';
        if (l !== '?') { const a = this.label(l, { size: 0.5, color: blank ? '#a5341f' : dark, weight: 700 }); a.position.set(-0.05, 0.104, -0.02); g.add(a); } if (!blank && l !== '?') { const b = this.label(String(LETTERS[l][1]), { size: 0.17, color: dark, weight: 700 }); b.position.set(0.31, 0.104, 0.3); g.add(b); } return g;
    }
    rackPose(k, m) { return { x: (k - (m - 1) / 2) * 1.06, z: this.rz - 0.02, y: kit.FLOOR + 0.62, rx: 0.42 }; }
    layout(s) {
        const out = []; s.board.forEach((t, i) => { if (t) out.push({ key: `b${i}`, type: `${t.l}|${t.blank ? 1 : ''}`, ...this.grid.cell(i), y: 0.1 }); }); const rack = s.racks[this.who], m = rack.length; if (!this.order || this.order.length !== m) this.order = rack.map((_, i) => i);
        this.order.forEach((slot, k) => { const p = this.put.find(t => t.slot === slot); if (p) out.push({ key: `r${slot}`, type: `${p.l}|${p.blank ? 1 : ''}`, ...this.grid.cell(p.cell), y: 0.14, pick: `p${slot}` }); else { const q = this.rackPose(k, m), up = this.held === slot || this.swapping?.has(slot); out.push({ key: `r${slot}`, type: `${rack[slot] ?? '#'}|`, ...q, ...(up && { y: q.y + 0.3, z: q.z - 0.18 }), pick: `r${slot}` }); } }); if (this.drag?.moved) { const o = out.find(q => q.key === `r${this.drag.slot}`); if (o) Object.assign(o, { x: this.drag.x, z: this.drag.z, y: 0.75, rx: 0 }); }
        s.racks.forEach((r, i) => { if (i === this.who) return; const k = s.racks.map((_, j) => j).filter(j => j !== this.who).indexOf(i); r.forEach((_, j) => out.push({ key: `o${i}:${j}`, type: '#|', x: -this.n / 2 - 1.9, z: -this.n / 2 + 0.6 + k * (this.n / 3) + j * 0.5, y: kit.FLOOR + 0.1, s: 0.5 })); }); return out;
    }
    transform(before, object, from, pose) { before.removeFromParent(); if (this._quick) { this._pose(object, pose); return Promise.resolve(); } return this._travel(object, from, pose, {}); }
    show(s, a, animate) { this.put = []; this.order = null; this.held = null; this.swapping = null; this.preview = null; return super.show(s, a, animate); }
    refused(s) { this.hud.set({ message: s.note || 'This is not possible.' }); }
    async drop(slot, cell) {
        const s = this.state, l = s.racks[this.who][slot]; if (s.board[cell] || this.put.some(t => t.cell === cell && t.slot !== slot)) { this.relayout(); return; } this.put = this.put.filter(t => t.slot !== slot); if (l === '?') { this.relayout(); const v = await this.hud.choose('The blank stands for', ALPHABET.map(x => ({ value: x, label: x }))); if (!v) return; this.put.push({ slot, cell, l: v, blank: true }); } else this.put.push({ slot, cell, l, blank: false }); this.held = null; this.audio.playWood?.(0.3); this.check(); this.relayout();
    }
    tiles() { return this.put.map(({ cell, l, blank }) => ({ cell, l, blank })); }
    check() { if (!this.put.length) { this.preview = null; this.hud.set({ message: this.state.message }); return; } try { const j = judge(this.state, this.tiles()); this.preview = j; this.hud.set({ message: j.error || `${j.words.join(', ')} for ${j.score} points` }); } catch { this.preview = null; } }
    down(e) { if (!this.interactive) return; const hit = this.stage.pick(e), id = hit?.pick; if (typeof id === 'string' && /^[rp]\d+$/.test(id)) { const slot = Number(id.slice(1)); if (this.swapping) { this.swapping.has(slot) ? this.swapping.delete(slot) : this.swapping.add(slot); this.relayout(); return; } this.drag = { slot, x: 0, z: 0, sx: e.clientX, sy: e.clientY, moved: false, board: id[0] === 'p' }; return; } if (typeof id === 'number' && this.held !== null) this.drop(this.held, id); }
    hover(e) { const d = this.drag; if (!d) { super.hover(e); return; } if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return; d.moved = true; const p = this.stage.ground(e, 0.6); if (p) { d.x = p.x; d.z = p.z; this.relayout(0.001); } }
    up(e) {
        const d = this.drag; if (!d) return; this.drag = null; if (!d.moved) { if (d.board) { this.put = this.put.filter(t => t.slot !== d.slot); this.check(); } else this.held = this.held === d.slot ? null : d.slot; this.relayout(); return; } const p = this.stage.ground(e, 0.1), n = this.n, c = Math.round(p.x + (n - 1) / 2), r = Math.round(p.z + (n - 1) / 2); if (c >= 0 && r >= 0 && c < n && r < n) { this.drop(d.slot, r * n + c); return; }
        this.put = this.put.filter(t => t.slot !== d.slot); const m = this.order.length, k = Math.max(0, Math.min(m - 1, Math.round(p.x / 1.06 + (m - 1) / 2))); this.order = this.order.filter(x => x !== d.slot); this.order.splice(k, 0, d.slot); this.check(); this.relayout();
    }
    hovered() { this.refresh(); }
    canClick(id) { return typeof id === 'string' ? /^[rp]\d+$/.test(id) : this.held !== null && Number.isInteger(id) && !this.state.board[id]; }
    moveMarks() { return this.interactive && typeof this._hover === 'number' && this.canClick(this._hover) ? [{ ...this.grid.cell(this._hover), y: 0.01, kind: 'hover', shape: 'square', r: 0.46 }] : []; }
    marks(s) { return (s.last || []).map(i => ({ ...this.grid.cell(i), y: 0.21, kind: 'last', shape: 'square', r: 0.42 })); }
    texts(s) { return [{ text: s.bag.length, x: this.n / 2 + 1.75, z: this.n / 2 + 0.75, y: kit.FLOOR + 0.02, size: 0.36 }]; }
    buttons(s) {
        if (!this.interactive || s.winner !== null) return []; if (this.swapping) return [{ label: `Exchange ${this.swapping.size} tiles`, key: 'Enter', primary: true, disabled: !this.swapping.size, run: () => this.play({ swap: [...this.swapping].map(i => s.racks[this.who][i]) }) }, { label: 'Cancel', key: 'Backspace', run: () => { this.swapping = null; this.relayout(); } }];
        return this.put.length ? [{ label: this.preview?.score ? `Play for ${this.preview.score}` : 'Play', key: 'Enter', primary: true, run: () => this.play({ tiles: this.tiles() }) }, { label: 'Take back', key: 'Backspace', run: () => { this.put = []; this.check(); this.relayout(); } }] : [{ label: 'Shuffle', key: 's', run: () => { this.order.sort(() => Math.random() - 0.5); this.relayout(0.25); } }, { label: 'Exchange', key: 'x', disabled: !s.bag.length, run: () => { this.swapping = new Set(); this.held = null; this.relayout(); } }, { label: 'Pass', key: 'p', run: () => this.play({ pass: true }) }];
    }
}
