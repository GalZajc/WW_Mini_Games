import { CardView } from '../core/cardview.js';
import { CH, CW } from '../core/cardkit.js';
import * as kit from '../core/kit.js';

export default class SolitaireView extends CardView {
    tableSize(s) { this.gap = s.variant === 'spider' ? 1.16 : 1.24; return { w: s.columns.length * this.gap + 1.2, d: 10.4, pitch: 1.2, corner: 0.9 }; }
    build(s) {
        super.build(s); const slot = (x, z) => kit.flat([[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].map(([a, b, c, d]) => kit.strip([x + a * CW / 2, z + b * CH / 2], [x + c * CW / 2, z + d * CH / 2], 0.02, 0.007)), this.mat('lineLight')); for (const p of [...this.places(s)]) { this.add(slot(p.x, p.z)); if (p.suit !== undefined) { const l = this.label('♠♥♦♣'[p.suit], { size: 0.62, color: this.theme.inkLight }); l.position.set(p.x, 0.008, p.z); l.material.opacity = 0.35; this.add(l); } }
        this.addCells(this.places(s).map(p => ({ id: p.id, x: p.x, z: p.z, w: CW, d: CH })));
    }
    colX(s, i) { return (i - (s.columns.length - 1) / 2) * this.gap; }
    get top() { return -4.05; }
    places(s) { const out = s.columns.map((_, i) => ({ id: `col${i}`, x: this.colX(s, i), z: this.top + 1.75 })), n = s.columns.length; if (s.variant === 'klondike') { out.push({ id: 'stock', x: this.colX(s, 0), z: this.top }); for (let i = 0; i < 4; i++) out.push({ id: `found${i}`, suit: i, x: this.colX(s, 3 + i), z: this.top }); } else if (s.variant === 'freecell') { s.cells.forEach((_, i) => out.push({ id: `cell${i}`, x: this.colX(s, 0) + i * Math.min(this.gap, this.gap * 3.6 / Math.max(3, s.cells.length - 1)), z: this.top })); for (let i = 0; i < 4; i++) out.push({ id: `found${i}`, suit: i, x: this.colX(s, 4 + i), z: this.top }); } else out.push({ id: 'stock', x: this.colX(s, n - 1), z: this.top }); return out; }
    layout(s) {
        const out = [], put = (c, p) => out.push({ key: `c${c}`, type: c, time: 0.24, ...p }), at = Object.fromEntries(this.places(s).map(p => [p.id, p])), held = this.drag, heldAt = c => held?.cards.includes(c) ? { x: held.x, z: held.z + held.cards.indexOf(c) * 0.34, y: 0.7 + held.cards.indexOf(c) * 0.02, time: 0.001, lift: 0 } : null;
        s.stock.forEach((c, i) => { const g = s.variant === 'spider' ? Math.floor(i / 10) : 0; put(c, { x: at.stock.x - g * 0.22, z: at.stock.z, y: 0.02 + (i - g * 10 * (s.variant === 'spider' ? 1 : 0)) * 0.008 + g * 0.09, rz: Math.PI, pick: 'stock' }); });
        s.waste.forEach((c, i) => { const k = Math.max(0, i - Math.max(0, s.waste.length - s.draw)); put(c, { x: at.stock.x + this.gap + k * 0.33, z: at.stock.z, y: 0.02 + i * 0.008 + k * 0.012, pick: 'waste', ...heldAt(c) }); });
        s.cells.forEach((c, i) => { if (c !== null) put(c, { x: at[`cell${i}`].x, z: this.top, y: 0.03, pick: `cell${i}`, ...heldAt(c) }); }); s.piles.forEach((p, i) => p.forEach((c, k) => put(c, { x: s.variant === 'spider' ? this.colX(s, 0) + i * 0.7 : at[`found${i}`].x, z: this.top, y: 0.02 + k * 0.009, pick: s.variant === 'spider' ? undefined : `found${i}`, ...heldAt(c) })));
        s.columns.forEach((k, i) => { const down = k.filter(x => !x.up).length, up = k.length - down, step = Math.min(0.36, (6.35 - down * 0.13) / Math.max(1, up)); let z = this.top + 1.75; k.forEach((x, j) => { put(x.c, { x: this.colX(s, i), z, y: 0.02 + j * 0.011, rx: 0.008, rz: x.up ? 0 : Math.PI, pick: `card${i}.${j}`, ...heldAt(x.c) }); z += x.up ? step : 0.13; }); }); return out;
    }
    texts(s) { return s.variant === 'klondike' && s.stock.length ? [{ text: s.stock.length, x: this.colX(s, 0), z: this.top - 0.95, size: 0.22 }] : []; }
    source(id) { if (id === 'waste') return { waste: true }; let m = /^cell(\d)/.exec(id); if (m) return { cell: +m[1] }; m = /^found(\d)/.exec(id); if (m) return { found: +m[1] }; m = /^card(\d+)\.(\d+)/.exec(id); return m ? { col: +m[1], i: +m[2] } : null; }
    target(id) { let m = /^cell(\d)/.exec(id); if (m) return { cell: +m[1] }; m = /^found(\d)/.exec(id); if (m) return { found: +m[1] }; m = /^(?:col|card)(\d+)/.exec(id); return m ? { col: +m[1] } : null; }
    cardsOf(from) { const s = this.state; if (from.waste) return s.waste.slice(-1); if (from.cell !== undefined) return s.cells[from.cell] === null ? [] : [s.cells[from.cell]]; if (from.found !== undefined) return s.piles[from.found].slice(-1); return this.rules.run(s, from.col, from.i) ? s.columns[from.col].slice(from.i).map(x => x.c) : []; }
    canClick(id) { return id === 'stock' || Boolean(id && this.source(id) && this.cardsOf(this.source(id)).length); }
    hovered() {}
    down(e) { if (!this.interactive) return; const hit = this.stage.pick(e); if (!hit) return; if (hit.pick === 'stock') { this.play({ stock: true }).then?.(ok => { if (ok === false) this.hud.set({ message: this.state.message }); }); return; } const from = this.source(hit.pick); if (!from) return; const cards = this.cardsOf(from); if (cards.length) this.drag = { from, cards, sx: e.clientX, sy: e.clientY, moved: false }; }
    hover(e) { if (!this.drag) { super.hover(e); return; } if (!this.drag.moved && Math.hypot(e.clientX - this.drag.sx, e.clientY - this.drag.sy) < 5) return; this.drag.moved = true; const p = this.stage.ground(e, 0.7); if (p) { this.drag.x = p.x; this.drag.z = p.z; this.relayout(0.001); } }
    up(e) {
        const d = this.drag; if (!d) return; this.drag = null; const s = this.state, moves = []; if (d.moved) { const p = this.stage.ground(e, 0.1), near = this.places(s).map(q => ({ q, d: Math.abs(q.x - p.x) + (q.id.startsWith('col') ? p.z > this.top + 0.95 ? 0 : 9 : Math.abs(q.z - p.z)) })).sort((a, b) => a.d - b.d); for (const { q, d: far } of near.slice(0, 2)) if (far < 1.5) moves.push(this.target(q.id)); } else moves.push(...[0, 1, 2, 3].map(found => ({ found })), ...this.rules.hints(s).filter(h => JSON.stringify(h.from) === JSON.stringify(d.from)).map(h => h.to), ...s.columns.map((_, col) => ({ col })), ...s.cells.map((_, cell) => ({ cell })));
        const to = moves.find(m => m && this.rules.allowed(s, d.from, m)); if (to) this.play({ from: d.from, to }); else this.relayout(0.2);
    }
    marks(s) { if (!this.tipped) return []; const h = this.tipped, out = []; const cards = this.cardsOf(h.from), a = this.items.find(i => i.key === `c${cards[0]}`), t = h.to.col !== undefined ? (s.columns[h.to.col].length ? this.items.find(i => i.key === `c${s.columns[h.to.col].at(-1).c}`) : this.places(s).find(p => p.id === `col${h.to.col}`)) : this.places(s).find(p => p.id === (h.to.found !== undefined ? `found${h.to.found}` : `cell${h.to.cell}`)); for (const [p, kind] of [[a, 'select'], [t, 'capture']]) if (p) out.push({ x: p.x, z: p.z, y: (p.y || 0) + 0.25, kind, shape: 'square', r: 0.5 }); return out; }
    settled() { this.tipped = null; }
    buttons(s) { return [{ label: 'Undo', key: 'u', disabled: !s.history.length, run: () => this.play({ undo: true }) }, ...(s.winner === null ? [{ label: 'Hint', key: 'h', run: () => { this.tipped = this.rules.hints(s)[0] ?? null; if (!this.tipped) this.hud.set({ message: s.stock.length || s.waste.length ? 'Turn the stock.' : 'No move is left.' }); this.refresh(); } }] : [])]; }
}
