import { CardView } from '../core/cardview.js';

export default class WarView extends CardView {
    tableSize() { return { w: 13, d: 8.6 }; }
    layout(s) { const out = []; for (const i of [0, 1]) { const m = i === this.seat ? 1 : -1; out.push(...this.pile(s.piles[i], -3.4 * m, 2.35 * m, { pick: i === this.seat ? 'deck' : undefined })); s.table[i].forEach((t, k) => out.push({ key: `c${t.c}`, type: t.c, x: -1.4 * m + k * 0.62 * m, z: 1.15 * m, y: 0.03 + k * 0.02, rz: t.up ? 0 : Math.PI, ry: Math.sin(t.c) * 0.05, delay: k * 0.06 })); } return out; }
    texts(s) { return [0, 1].map(i => ({ text: s.piles[i].length, x: (i === this.seat ? -1 : 1) * 4.55, z: (i === this.seat ? 1 : -1) * 2.35, size: 0.42 })); }
    canClick(id) { return id === 'deck'; }
    click(id) { if (id === 'deck' && this.interactive) this.play({ next: true }); }
    buttons() { return this.interactive ? [{ label: 'Turn a card', key: ' ', primary: true, run: () => this.play({ next: true }) }] : []; }
}
