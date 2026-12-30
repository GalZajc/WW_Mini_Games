/** Base class for card games: seats around the table, fanned hands, piles and readable name plates. */
import { TableView } from './view.js';
import { cardTable, chips, playingCard, CW } from './cardkit.js';

export class CardView extends TableView {
    build(state) { this.space = cardTable(this, this.tableSize?.(state) ?? {}); }
    make(type) { if (String(type).startsWith('chips:')) return chips(this.theme, Number(type.slice(6))); return playingCard(this.theme, Number(type)); }
    sound() { this.audio.playCard?.(0.4); }
    enter(object, pose, order) { // cards are dealt from the edge of the table
        const from = { x: this.space.w * 0.32, y: 1.2, z: -this.space.d * 0.42 }; object.position.set(from.x, from.y, from.z); object.rotation.set(0, 0, Math.PI); object.visible = false;
        return this.stage.tween(0.34, t => { object.visible = true; const m = (a, b) => a + (b - a) * t; object.position.set(m(from.x, pose.x), m(from.y, pose.y) + Math.sin(Math.PI * t) * 0.5, m(from.z, pose.z)); object.rotation.set(pose.rx * t, pose.ry * t, m(Math.PI, pose.rz)); object.scale.setScalar(pose.s); if (t === 1) this._pose(object, pose); }, { delay: Math.min(1.4, order * 0.045) });
    }
    leave(object) { object.removeFromParent(); return Promise.resolve(); }

    get me() { return this.session?.mode === 'hotseat' ? this.state?.turn ?? 0 : this.seat; }
    /** Place of a seat on the table: me at the bottom, the others clockwise from the left. */
    spot(i, n, { rx = 0.4, rz = 0.36 } = {}) {
        const k = (i - this.me + n) % n, { w, d } = this.space; if (!k) return { x: 0, z: d * 0.36, ry: 0, k };
        const a = Math.PI * (1 - (k - 0.5) / (n - 1)), x = Math.cos(a) * w * rx, z = -Math.sin(a) * d * rz + (n > 4 ? 0.2 : 0); return { x, z, ry: Math.atan2(x, z * 1.4), k };
    }
    /** Where the name of a seat is written: between its cards and the middle of the table. */
    plate(at, by = 1.15) { const l = Math.hypot(at.x, at.z * 1.4) || 1; return { x: at.x - at.x / l * by * 1.25, z: at.z - at.z * 1.4 / l * by }; }
    /** Poses of a fan of n cards around (x, z). */
    fan(n, { x, z, ry = 0, width = 6, tilt = 0, scale = 1, curve = 0.035, y = 0.03, gap = 0.62 }) {
        const step = Math.min(gap * CW * scale, n > 1 ? width / (n - 1) : 0), c = Math.cos(ry), s = Math.sin(ry); // hand along the local x axis
        return Array.from({ length: n }, (_, i) => { const u = (i - (n - 1) / 2), a = u * step, bend = u * u * step * curve, turn = -u * Math.min(0.05, 0.5 / Math.max(1, n)); return { x: x + a * c + bend * s, z: z - a * s + bend * c, y: y + i * 0.012 + (tilt ? 0.4 : 0), rx: tilt, ry: ry + turn, rz: 0, s: scale }; });
    }
    /** My own hand, standing up towards the viewer; hovered and selected cards rise. */
    ownHand(cards, { pick, lifted = () => false, width, scale = 1.12, z, ...rest } = {}) {
        const poses = this.fan(cards.length, { x: 0, z: z ?? this.space.d * 0.375, tilt: 0.42, width: width ?? this.space.w * 0.56, scale, gap: 0.72, curve: 0.02, ...rest });
        return cards.map((c, i) => { const p = poses[i], up = (this._hover !== null && this._hover !== undefined && JSON.stringify(this._hover) === JSON.stringify(pick(c, i)) ? 0.16 : 0) + (lifted(c, i) ? 0.42 : 0); return { ...p, z: p.z - up, y: p.y + up * 0.55, pick: pick(c, i), i }; });
    }
    hovered() { if (this.interactive) this.relayout(0.1); }
    name(i) { const solo = this.session?.mode === 'solo', n = this.rules.seats(this.settings); if (this.session?.mode !== 'hotseat' && i === this.seat) return 'You'; if (solo) return n > 2 ? `Computer ${i > this.seat ? i : i + 1}` : 'Computer'; return `Player ${i + 1}`; }
    pile(cards, x, z, { up = false, pick, spread = 0, s = 1, key = c => `c${c}`, type = c => c % 52, y = 0.02 } = {}) { return cards.map((c, i) => ({ key: key(c), type: type(c), x: x + spread * i, z, y: y + i * 0.011, rz: up ? 0 : Math.PI, ry: Math.sin(i * 12.9 + x) * 0.012, s, pick, lift: 0.5 })); }
}
