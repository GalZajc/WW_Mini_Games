import { PolyView } from '../core/polyview.js';
import { SHAPES, central, playable } from '../rules/callisto.js';
import * as kit from '../core/kit.js';

export default class CallistoView extends PolyView {
    build(s) { this.board(s, (r, c) => !playable(s, r, c)); const mid = []; for (let r = 0; r < s.n; r++) for (let c = 0; c < s.n; c++) if (playable(s, r, c) && central(s, r, c)) { const p = this.at(r, c); mid.push(kit.dot(p.x, p.z, 0.13)); } if (mid.length) this.add(kit.flat(mid, this.mat('accent'))); }
    shape(t) { return SHAPES[t]; }
    get pillar() { const s = this.state; return this.interactive && s.stock[s.turn] > 0 && (s.phase === 'pillars' || this.wantPillar); }
    show(...a) { this.wantPillar = false; return super.show(...a); }
    layout(s) { const out = super.layout(s), me = this.session?.mode === 'hotseat' ? s.turn : this.seat; s.pillars.forEach((p, k) => out.push({ key: `p${p.seat}:${s.pillars.slice(0, k).filter(q => q.seat === p.seat).length}`, type: `pillar::::${p.seat}`, ...this.at(Math.floor(p.i / s.n), p.i % s.n) })); s.stock.forEach((n, seat) => { for (let i = 0; i < n; i++) out.push({ key: `p${seat}:${2 - i}`, type: `pillar::::${seat}`, x: (seat === me ? 1 : -1) * (s.n / 2 + 1.3 + i * 0.95), z: s.n / 2 + 0.1 - (seat === me ? 0 : (seat % 4) * 0.95), y: kit.FLOOR, s: 0.85, pick: seat === me ? 'pillar' : undefined }); }); return out; }
    canClick(id) { if (this.pillar && typeof id === 'number') return this.options().some(m => m.pillar === id); return super.canClick(id); }
    click(id) { if (id === 'pillar') { this.cur = null; this.wantPillar = !this.wantPillar; this.relayout(); return; } if (this.pillar && typeof id === 'number') { if (this.canClick(id)) this.play({ pillar: id }); return; } if (this.state.phase === 'tiles') { this.wantPillar = false; super.click(id); } }
    marks(s) { if (!this.pillar || typeof this._hover !== 'number') return []; const p = this.at(Math.floor(this._hover / s.n), this._hover % s.n); return [{ ...p, kind: this.canClick(this._hover) ? 'select' : 'bad', shape: 'square', r: 0.46 }]; }
}
