import { CardView } from '../core/cardview.js';
import { base, cardObject, paper, playingCard } from '../core/cardkit.js';
import { fits } from '../rules/shedding.js';

const INKS = [['#c22b2b', '#7d1414'], ['#2363b0', '#123c73'], ['#e0a51f', '#a36f08'], ['#2e8a4c', '#17532b'], ['#7d3fa8', '#4b1f6b'], ['#df6a22', '#96400c'], ['#1f9a98', '#0d5c5b'], ['#d2568f', '#8c2c59']];
/** Own deck: a tilted lens with the value, painted action symbols. */
function paintClash(c, w, h, card, theme) {
    const holo = theme.id === 'orbital', P = paper(theme), wild = card.s < 0, [a, b] = wild ? ['#2b2724', '#0f0d0c'] : INKS[card.s]; base(c, w, h, P); const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, holo ? b : a); g.addColorStop(1, holo ? '#050d18' : b); c.fillStyle = g; c.beginPath(); c.roundRect(w * 0.05, w * 0.05, w * 0.9, h - w * 0.1, w * 0.05); c.fill(); c.strokeStyle = '#e8c987'; c.lineWidth = w * 0.006; c.beginPath(); c.roundRect(w * 0.075, w * 0.075, w * 0.85, h - w * 0.15, w * 0.04); c.stroke();
    c.save(); c.translate(w / 2, h / 2); c.rotate(-0.42); c.beginPath(); c.ellipse(0, 0, w * 0.32, h * 0.355, 0, 0, 7); c.fillStyle = holo ? '#06121f' : P.bg; c.fill(); c.strokeStyle = '#e8c987'; c.stroke(); if (wild) { c.clip(); for (let i = 0; i < 4; i++) { c.fillStyle = INKS[i][0]; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, h, i * Math.PI / 2, (i + 1) * Math.PI / 2); c.fill(); } } c.restore();
    const ink = wild ? '#fff7e6' : holo ? a : b, symbol = (x, y, r) => { c.save(); c.translate(x, y); c.fillStyle = c.strokeStyle = x === w / 2 ? ink : '#fff3d9'; c.lineWidth = r * 0.22; c.lineCap = 'round'; c.lineJoin = 'round'; if (typeof card.v === 'number') { c.font = `700 ${r * 2.1}px "Palatino Linotype", Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(card.v, 0, r * 0.12); if (card.v === 6 || card.v === 9) c.fillRect(-r * 0.42, r * 0.92, r * 0.84, r * 0.09); }
        else if (card.v === 'skip') { c.beginPath(); c.arc(0, 0, r * 0.75, 0, 7); c.moveTo(-r * 0.52, r * 0.52); c.lineTo(r * 0.52, -r * 0.52); c.stroke(); } else if (card.v === 'turn') for (const q of [0, Math.PI]) { c.save(); c.rotate(q); c.beginPath(); c.arc(0, 0, r * 0.68, -2.5, -0.35); c.stroke(); c.beginPath(); c.moveTo(r * 0.98, -r * 0.36); c.lineTo(r * 0.6, r * 0.12); c.lineTo(r * 0.3, -r * 0.42); c.closePath(); c.fill(); c.restore(); }
        else { const n = card.v === 'plus' ? '+2' : card.v === 'storm' ? '+4' : null; if (n) { c.font = `700 ${r * 1.45}px "Palatino Linotype", Georgia, serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; if (x === w / 2 && wild) { c.strokeStyle = '#1a1512'; c.lineWidth = r * 0.16; c.strokeText(n, 0, r * 0.08); } c.fillText(n, 0, r * 0.08); } else { c.beginPath(); for (let i = 0; i < 16; i++) { const q = i % 2 ? 0.42 : 0.95, t = i * Math.PI / 8; c[i ? 'lineTo' : 'moveTo'](Math.cos(t) * r * q, Math.sin(t) * r * q); } c.closePath(); c.fill(); } } c.restore(); };
    symbol(w / 2, h / 2, w * 0.24); for (const t of [0, 1]) { c.save(); if (t) { c.translate(w, h); c.rotate(Math.PI); } symbol(w * 0.17, h * 0.125, w * 0.075); c.restore(); }
}
export default class SheddingView extends CardView {
    tableSize(s) { return s.players > 5 ? { w: 15.4, d: 9 } : { w: 13.6, d: 8.6 }; }
    make(type) { if (type[0] === 'p') return playingCard(this.theme, Number(type.slice(1))); const card = JSON.parse(type); return cardObject(this.theme, `clash:${type}`, (c, w, h) => paintClash(c, w, h, card, this.theme)); }
    type(c) { return c.c !== undefined ? `p${c.c}` : JSON.stringify({ s: c.s, v: c.v }); }
    order(h) { return h.map((c, i) => ({ c, i })).sort((a, b) => a.c.s - b.c.s || (a.c.c ?? 0) - (b.c.c ?? 0) || String(a.c.v).localeCompare(String(b.c.v), undefined, { numeric: true })); }
    layout(s) {
        const out = [], n = s.players, put = (c, p) => out.push({ key: `k${c.id}`, type: this.type(c), ...p });
        for (let i = 0; i < n; i++) { const at = this.spot(i, n); if (i === this.me) { const h = this.order(s.hands[i]); this.ownHand(h, { pick: x => `h${x.i}`, width: this.space.w * 0.62 }).forEach((p, k) => put(h[k].c, p)); } else this.fan(s.hands[i].length, { x: at.x, z: at.z, ry: at.ry, width: n > 3 ? 2 : 3.6, scale: n > 5 ? 0.62 : 0.76, gap: 0.45 }).forEach((p, k) => put(s.hands[i][k], { ...p, rz: Math.PI })); }
        s.stock.forEach((c, i) => put(c, { x: -1.1, z: -0.35, y: 0.02 + i * 0.01, rz: Math.PI, pick: 'stock' })); s.pile.forEach((c, i) => put(c, { x: 1, z: -0.35, y: 0.02 + i * 0.01, ry: Math.sin(c.id * 5.3) * 0.16, lift: 0.7 })); return out;
    }
    texts(s) {
        const n = s.players, out = []; for (let i = 0; i < n; i++) if (i !== this.me) { const at = this.spot(i, n); out.push({ text: `${this.name(i)} · ${s.hands[i].length}`, ...this.plate(at, n > 5 ? 0.95 : 1.15), size: 0.24, color: s.turn === i ? this.theme.glow : this.theme.inkLight }); }
        out.push({ text: s.classic ? this.rules.suitMark(s.suit) : this.rules.suitName(s, s.suit), x: 2.5, z: -0.35, size: s.classic ? 0.9 : 0.34, color: s.classic ? (s.suit === 1 || s.suit === 2 ? '#ea7a64' : this.theme.inkLight) : INKS[s.suit][0] }, { text: s.dir > 0 ? '⟳' : '⟲', x: 0, z: 1.05, size: 0.5 }); return out;
    }
    canClick(id) { return id === 'stock' ? this.state.drew === null : typeof id === 'string' && id[0] === 'h' && this.legal().some(m => m.card === Number(id.slice(1))) || this._usable(id); }
    _usable(id) { const i = Number(String(id).slice(1)), s = this.state, c = s.hands[this.me][i]; return Boolean(c) && fits(s, c) && (s.drew === null || s.drew === i); }
    async click(id) {
        const s = this.state; if (id === 'stock') { if (s.drew === null) this.play({ draw: true }); return; } if (typeof id !== 'string' || id[0] !== 'h' || !this._usable(id)) return; const card = Number(id.slice(1)), c = s.hands[this.me][card];
        if (s.classic ? c.v === '8' : c.s < 0) { const suit = await this.hud.choose(s.classic ? 'Choose a suit' : 'Choose a colour', s.suits.map(i => ({ value: i, label: s.classic ? this.rules.suitMark(i) : this.rules.suitName(s, i), color: s.classic ? undefined : INKS[i][0] }))); if (suit === null || suit === undefined) return; this.play({ card, suit }); } else this.play({ card });
    }
    buttons(s) { if (!this.interactive) return []; return s.drew !== null ? [{ label: 'Keep the card', key: ' ', primary: true, run: () => this.play({ pass: true }) }] : [{ label: s.debt ? `Draw ${s.debt}` : 'Draw', key: ' ', run: () => this.play({ draw: true }) }]; }
}
