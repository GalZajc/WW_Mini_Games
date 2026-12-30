import { TableView } from '../core/view.js';
import { cardObject, cardTable, paper, playingCard, printed } from '../core/cardkit.js';
import { MEMORY_CATALOG } from '../../games/classic-memory/catalog.js';

const BY_ID = new Map(MEMORY_CATALOG.map(i => [i.id, i])), ROOT = new URL('../../games/classic-memory/', import.meta.url);
export default class MemoryView extends TableView {
    build(s) {
        const n = s.cards.length; this.ratio = this.settings.category === 'cards' ? 1.42 : 1; const a = this.pw = 1.16, b = this.ph = this.ratio + 0.16; let best = null; for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), w = c * a + 3.4, d = r * b + 0.9, waste = Math.max(w / 1.75, d) * (c * r === n ? 1 : 1.03); if (!best || waste < best.waste) best = { c, r, waste, w, d }; } this.C = best.c; this.Rw = best.r; this.space = cardTable(this, { w: Math.max(best.w, best.d * 1.25), d: best.d, pitch: 1.12, corner: 0.9 });
    }
    place(i) { const n = this.state?.cards.length ?? 0, row = Math.floor(i / this.C), last = n % this.C && row === this.Rw - 1 ? n % this.C : this.C; return { x: (i % this.C - (last - 1) / 2) * this.pw, z: (row - (this.Rw - 1) / 2) * this.ph }; }
    make(id) {
        if (id.startsWith('card-')) return playingCard(this.theme, Number(id.slice(5))); const key = `memory:${id}`, fresh = !this.theme.paper?.has(key), P = paper(this.theme), card = cardObject(this.theme, key, (c, w, h) => { c.fillStyle = P.bg; c.fillRect(0, 0, w, h); }, { w: 1, h: 1 });
        if (fresh) { const image = new Image(); image.onload = () => { const m = printed(this.theme, key), canvas = m.map.image, c = canvas.getContext('2d'), w = canvas.width, h = canvas.height, k = w * 0.055; c.fillStyle = P.bg; c.fillRect(0, 0, w, h); c.save(); c.beginPath(); c.roundRect(k, k, w - 2 * k, h - 2 * k, w * 0.05); c.clip(); const q = Math.max((w - 2 * k) / image.width, (h - 2 * k) / image.height); c.drawImage(image, (w - image.width * q) / 2, (h - image.height * q) / 2, image.width * q, image.height * q); c.restore(); c.strokeStyle = P.gold; c.lineWidth = 2.5; c.beginPath(); c.roundRect(k, k, w - 2 * k, h - 2 * k, w * 0.05); c.stroke(); m.map.needsUpdate = true; this.stage.dirty = true; }; image.src = new URL(BY_ID.get(id)?.image ?? '', ROOT).href; } return card;
    }
    layout(s) {
        this.state ||= s; const count = Array(s.players).fill(0), { w, d } = this.space; return s.cards.map((id, i) => { const turn = Math.sin(i * 78.233 + s.seed % 1000) * s.scatter * Math.PI / 180, o = s.owner[i]; if (o >= 0) { const k = count[o]++, side = o % 2 ? 1 : -1; return { key: i, type: id, x: side * (w / 2 - 1.05), z: (o === this.seat || o < 1 || o === 1 ? 1 : -1) * (o > 1 ? -1 : 1) * (d / 2 - 1.5) * (this.seat === o || s.players === 1 ? 1 : o === 1 ? 1 : 1) + 0, y: 0.02 + k * 0.016, ry: Math.sin(k * 3.7) * 0.12, s: 0.85, delay: 0.55 }; } const up = s.open.includes(i); return { key: i, type: id, ...this.place(i), y: 0.02, ry: turn, rz: up ? 0 : Math.PI, pick: i, lift: up ? 0.75 : 0.5 }; });
    }
    async show(s, action, animate = true) { if (animate && action?.to !== undefined && s.owner[action.to] >= 0 && this.state) { const half = { ...s, owner: this.state.owner, open: [...this.state.open, action.to], winner: null }; await super.show(half, action, true); await this.stage.tween(0.35, () => {}); return super.show(s, null, true); } return super.show(s, action, animate); }
    enter(object, pose, order) { return super.enter(object, pose, order * 0.4); }
    sound() { this.audio.playCard?.(0.4); }
    canClick(i) { return this.legal().some(m => m.to === i); }
    click(i) { if (this.canClick(i)) this.play({ to: i }); }
    moveMarks() { const i = this._hover; return this.interactive && Number.isInteger(i) && this.canClick(i) ? [{ ...this.place(i), y: 0.03, kind: 'hover', shape: 'square', r: 0.52 }] : []; }
    texts(s) { return s.players > 1 ? s.score.map((v, o) => ({ text: v, x: (o % 2 ? 1 : -1) * (this.space.w / 2 - 1.05), z: (o > 1 ? -1 : 1) * (this.space.d / 2 - 1.5) - 0.85, size: 0.36, color: this.theme.playerColor(o) })) : []; }
}
