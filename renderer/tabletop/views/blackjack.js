import { CardView } from '../core/cardview.js';
import { total } from '../rules/blackjack.js';

export default class BlackjackView extends CardView {
    tableSize() { return { w: 13.5, d: 8.8 }; }
    layout(s) {
        const out = [], n = s.hands.length; s.dealer.forEach((c, i) => out.push({ key: `c${c}`, type: c, x: (i - (s.dealer.length - 1) / 2) * 0.86, z: -2.5, y: 0.02 + i * 0.012, rz: i === 1 && s.hole ? Math.PI : 0, delay: s.phase === 'play' && i < 2 ? 0.12 + i * 0.2 : 0 }));
        s.hands.forEach((h, k) => { const x0 = (k - (n - 1) / 2) * 3; h.cards.forEach((c, i) => out.push({ key: `c${c}`, type: c, x: x0 + (i - (h.cards.length - 1) / 2) * 0.55, z: 1.55 - i * 0.1, y: 0.02 + i * 0.013 })); out.push({ key: `bet${k}`, type: `chips:${h.bet}`, x: x0 - 1.35 + (n > 1 ? 0.1 : 0), z: 2.6, y: 0.01 }); });
        out.push({ key: 'bank', type: `chips:${s.chips}`, x: 4.6, z: 2.5, y: 0.01 }); s.shoe.slice(-26).forEach((c, i) => out.push({ key: `c${c}`, type: c, x: 5, z: -2.6, y: 0.02 + i * 0.012, rz: Math.PI, ry: 0.3 })); return out;
    }
    transform(before, object, from, pose) { before.removeFromParent(); this._pose(object, pose); return Promise.resolve(); }
    texts(s) {
        const n = s.hands.length, out = [{ text: 'Dealer', x: -4.6, z: -2.5, size: 0.3 }, { text: s.chips, x: 4.6, z: 3.15, size: 0.3 }]; if (s.dealer.length) out.push({ text: s.hole ? '?' : total(s.dealer).v, x: -4.6, z: -1.95, size: 0.42 });
        s.hands.forEach((h, k) => { const x = (k - (n - 1) / 2) * 3; out.push({ text: `${total(h.cards).v}${s.result ? ` · ${s.result[k]}` : ''}`, x, z: 2.72, size: 0.34, color: s.phase === 'play' && k === s.at ? this.theme.glow : this.theme.inkLight }); }); return out;
    }
    marks(s) { if (s.phase !== 'play') return []; const n = s.hands.length; return [{ x: (s.at - (n - 1) / 2) * 3, z: 1.45, kind: 'select', r: 1.12 }]; }
    canClick() { return false; } click() {}
    buttons(s) {
        if (!this.interactive) return []; if (s.phase === 'bet') { const list = [[-1, 'Less', '-'], [1, 'More', '+']].map(([d, label, key]) => ({ label, key, run: () => { const step = Math.max(1, 10 ** Math.floor(Math.log10(Math.max(1, s.bet)) - 0.01)) * (s.bet >= 50 ? 1 : 1); s.bet = Math.max(1, Math.min(s.chips, Math.round(s.bet + d * step))); this.refresh(); } })); return [...list, { label: `Deal for ${Math.min(s.bet, s.chips)}`, key: ' ', primary: true, run: () => this.play({ deal: Math.min(s.bet, s.chips) }) }]; }
        if (s.phase !== 'play') return []; const h = s.hands[s.at], two = h.cards.length === 2, can = s.chips >= h.bet, v = c => Math.min(10, c % 13 + 2) + (c % 13 === 12 ? 1 : 0), tip = this.tip ? this.rules.advise(s) : null, b = (label, key, a, disabled) => ({ label: tip === Object.keys(a)[0] ? `▸ ${label}` : label, key, disabled, primary: a.hit, run: () => { this.tip = false; this.play(a); } });
        return [b('Hit', 'h', { hit: true }), b('Stand', 's', { stand: true }), b('Double', 'd', { double: true }, !two || !can), b('Split', 'p', { split: true }, !two || !can || v(h.cards[0]) !== v(h.cards[1])), { label: 'Advice', key: 'a', run: () => { this.tip = true; this.refresh(); } }];
    }
}
