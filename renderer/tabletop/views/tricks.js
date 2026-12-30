import { CardView } from '../core/cardview.js';
import { sorted, SUITS } from '../core/cards.js';
import { legalCards } from '../rules/tricks.js';

export default class TricksView extends CardView {
    chosen = [];
    tableSize() { return { w: 13.4, d: 8.4 }; }
    layout(s) {
        const out = [], n = s.players, card = (c, p, extra) => out.push({ key: `c${c}`, type: c, ...p, ...extra });
        for (let i = 0; i < n; i++) {
            const at = this.spot(i, n);
            if (i === this.me) { const hand = sorted(s.hands[i]); this.ownHand(hand, { pick: c => `h${c}`, lifted: c => this.chosen.includes(c) }).forEach((p, k) => card(hand[k], p)); }
            else this.fan(s.hands[i].length, { x: at.x, z: at.z, ry: at.ry, width: n > 2 ? 2.3 : 5, scale: 0.78, gap: 0.5 }).forEach((p, k) => card(s.hands[i][k], { ...p, rz: Math.PI }));
        }
        s.trick.forEach((t, k) => { const at = this.spot(t.seat, n), m = t.seat === this.me ? 0.2 : 0.3; card(t.c, { x: at.x * (n > 2 ? 0.26 : 0.1) + (n === 2 ? (t.seat === this.me ? 0.35 : -0.35) : 0), z: at.z * m - 0.2, y: 0.03 + k * 0.03, ry: at.ry * 0.12 + (k - 1) * 0.07 }, { lift: 0.7 }); });
        const x = this.space.w * 0.33, z = n > 2 ? 2.55 : 0; if (s.open !== null) card(s.open, { x: x - 0.45, z, y: 0.02, ry: Math.PI / 2 }); s.stock.forEach((c, i) => card(c, { x: x + 0.25, z, y: 0.035 + i * 0.011, rz: Math.PI })); return out;
    }
    texts(s) {
        const n = s.players, out = []; for (let i = 0; i < n; i++) { if (i === this.me) continue; const at = this.spot(i, n); out.push({ text: `${this.name(i)}${s.kind === 'whist' ? ` · ${s.tricks[i]}` : ''}`, ...this.plate(at), size: 0.25 }); }
        if (s.trump >= 0) out.push({ text: SUITS[s.trump], x: -this.space.w * 0.36, z: n > 2 ? 1.5 : 0, size: 1.05, color: s.trump === 1 || s.trump === 2 ? '#e8705c' : this.theme.inkLight }, { text: 'Trumps', x: -this.space.w * 0.36, z: (n > 2 ? 1.5 : 0) + 0.85, size: 0.22 }); return out;
    }
    click(id) {
        if (typeof id !== 'string' || id[0] !== 'h') return; const c = Number(id.slice(1)), s = this.state;
        if (s.passing) { this.chosen = this.chosen.includes(c) ? this.chosen.filter(x => x !== c) : [...this.chosen, c].slice(-3); this.relayout(); return; } if (legalCards(s, this.me).includes(c)) this.play({ c });
    }
    canClick(id) { return typeof id === 'string' && id[0] === 'h' && (this.state.passing || legalCards(this.state, this.me).includes(Number(id.slice(1)))); }
    buttons(s) { return this.interactive && s.passing ? [{ label: 'Pass these cards', key: 'Enter', primary: true, disabled: this.chosen.length !== 3, run: () => { const pass = this.chosen; this.chosen = []; this.play({ pass }); } }] : []; }
}
