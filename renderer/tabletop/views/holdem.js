import { CardView } from '../core/cardview.js';

export default class HoldemView extends CardView {
    tableSize() { return { w: 14.6, d: 9 }; }
    layout(s) {
        const out = [], n = s.players; s.deck.forEach((c, i) => out.push({ key: `c${c}`, type: c, x: -4.3, z: 2.2, y: 0.02 + i * 0.009, ry: 0.35, rz: Math.PI }));
        for (let i = 0; i < n; i++) { const p = this.spot(i, n, { rx: 0.39, rz: 0.35 }), me = i === this.me, c = Math.cos(p.ry), q = Math.sin(p.ry); s.hands[i].forEach((card, k) => { const u = (k - 0.5) * (me ? 1.02 : 0.62); if (me) out.push({ key: `c${card}`, type: card, x: u, z: p.z + 0.15, y: 0.32, rx: 0.42, ry: -u * 0.1, s: 1.12, rz: 0 }); else { const open = s.show && s.in[i], z = p.z + (open ? 0.1 : 0); out.push({ key: `c${card}`, type: card, x: p.x + u * c, z: z - u * q, y: s.in[i] ? 0.02 + k * 0.012 : -0.3, ry: open ? 0 : p.ry, rz: open ? 0 : Math.PI, s: s.in[i] ? 0.8 : 0.001 }); } });
            if (s.bets[i]) out.push({ key: `bet${i}`, type: `chips:${s.bets[i]}`, x: me ? 1.7 : p.x * 0.66, z: me ? 1.75 : p.z * 0.6 - 0.1, y: 0.01 }); if (s.chips[i]) out.push({ key: `bank${i}`, type: `chips:${s.chips[i]}`, x: me ? 2.9 : p.x + 1.05 * c * (p.x > 0.5 ? -1 : 1), z: me ? p.z - 0.05 : p.z - 1.05 * q * (p.x > 0.5 ? -1 : 1), y: 0.01, s: 0.8 }); }
        s.board.forEach((c, k) => out.push({ key: `c${c}`, type: c, x: (k - 2) * 1.16, z: -0.5, y: 0.02, delay: k > 2 ? 0 : k * 0.08 })); const pot = s.total.reduce((a, b) => a + b, 0) - s.bets.reduce((a, b) => a + b, 0); if (pot > 0 && s.phase !== 'done') out.push({ key: 'pot', type: `chips:${pot}`, x: 4, z: -0.5, y: 0.01 }); return out;
    }
    transform(before, object, from, pose) { before.removeFromParent(); this._pose(object, pose); return Promise.resolve(); }
    texts(s) {
        const n = s.players, out = [{ text: `Pot ${s.total.reduce((a, b) => a + b, 0)}`, x: 0, z: 0.72, size: 0.3 }];
        for (let i = 0; i < n; i++) { const p = this.spot(i, n, { rx: 0.39, rz: 0.35 }), me = i === this.me, act = s.last?.seat === i ? ` · ${s.last.act}` : '', name = `${i === s.button ? '◉ ' : ''}${me ? s.chips[i] : `${this.name(i)}  ${s.chips[i]}`}${act}`; out.push({ text: s.show && s.names?.[i] ? s.names[i] : name, x: me ? 2.9 : p.x, z: me ? p.z + 0.55 : p.z + 0.9, size: 0.24, color: s.turn === i && s.phase === 'play' ? this.theme.glow : this.theme.inkLight }); } return out;
    }
    canClick() { return false; } click() {}
    buttons(s) {
        if (!this.interactive || s.phase !== 'play') return []; const L = this.rules.limits(s, this.me), pot = s.total.reduce((a, b) => a + b, 0); if (this._for !== `${s.round}:${s.stage}:${s.high}`) { this._for = `${s.round}:${s.stage}:${s.high}`; this.amount = L.min; } this.amount = Math.max(L.min, Math.min(L.max, this.amount)); const set = v => { this.amount = Math.max(L.min, Math.min(L.max, Math.round(v))); this.refresh(); };
        return [{ label: 'Fold', key: 'f', run: () => this.play({ fold: true }), disabled: !L.call }, { label: L.call ? `Call ${L.call}` : 'Check', key: 'c', primary: true, run: () => this.play({ call: true }) }, ...(L.can ? [{ label: 'Less', key: '-', run: () => set(this.amount - s.big) }, { label: 'More', key: '+', run: () => set(this.amount + s.big) }, { label: 'Pot', key: 'p', run: () => set(s.high + pot + L.call) }, { label: 'All in', key: 'a', run: () => set(L.max) }, { label: `Raise to ${this.amount}`, key: 'r', run: () => this.play({ raise: this.amount }) }] : [])];
    }
}
