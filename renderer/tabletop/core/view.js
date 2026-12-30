/**
 * TableView: base class for the visible side of a tabletop game.
 *
 * A game describes where its pieces are for a given state (`layout`), how a
 * piece looks (`make`) and what can be clicked. The base class compares the new
 * layout with the previous one and animates moves, entries and captures.
 */
import * as THREE from 'three';
import * as kit from './kit.js';
import { EASE } from './stage.js';

const hidden = new THREE.MeshBasicMaterial({ visible: false });
const same = (a, b) => a === b || (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]));

export class TableView {
    /** @param ctx { stage, rules, settings, seat, flip, play, audio, hud, me } */
    constructor(ctx) {
        Object.assign(this, ctx);
        this.theme = this.stage.theme;
        this.root = new THREE.Group();
        this.pieces = new THREE.Group(); this.cellRoot = new THREE.Group(); this.markRoot = new THREE.Group();
        this.textRoot = new THREE.Group();
        this.root.add(this.pieces, this.cellRoot, this.markRoot, this.textRoot);
        this.stage.root.add(this.root);
        this.items = [];
        this.selected = null;
        this.state = null;
        this.interactive = false;
        this.stage.pickables.push(this.pieces, this.cellRoot);
        this.stage.handlers = {
            down: e => this.down(e), up: e => this.up(e), move: e => this.hover(e),
        };
    }

    /* ── Override in games ──────────────────────────────────── */
    build(_state) {}
    layout(_state) { return []; }
    make(_type) { return new THREE.Object3D(); }
    marks(_state) { return []; }
    /** Texts lying on the table: [{ text, x, z, y?, size?, color?, ry? }]. */
    texts(_state) { return []; }
    buttons(_state) { return []; }
    tick(_dt) {}
    /** Called after the animation of a new state has finished. */
    settled(_state, _action) {}
    sound(_action, _previous) { this.audio.playWood?.(0.35); }

    /** Colour of a seat in the player list. */
    /** Dark pieces belong to the first seat in games that Black starts. */
    seatColor(i) { return this.duo === 'black' ? this.theme.duo[1 - i] : this.duo ? this.theme.duo[i] : this.theme.playerColor(i); }

    /* ── Construction helpers ───────────────────────────────── */
    mat(role) { return this.theme.mat(role); }
    get ink() { return this.theme.ink; }
    label(text, options = {}) { return kit.label(text, { color: this.theme.ink, style: this.theme.id, ...options }); }
    add(...objects) { this.root.add(...objects); return objects[0]; }

    /** Clickable board places: [{ id, x, z, y?, w?, d? }]. */
    addCells(cells, size = 1) {
        for (const c of cells) {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(c.w ?? size, c.d ?? size).rotateX(-Math.PI / 2), hidden);
            m.position.set(c.x, c.y ?? 0.01, c.z); m.userData.pick = c.id; this.cellRoot.add(m);
        }
    }

    /** Turn the board round so that the second seat sits at the front. */
    faceSeat() { this.flip = this.seat === 1 ? -1 : 1; if (this.flip < 0) this.root.rotation.y = Math.PI; }
    get textTurn() { return this.flip < 0 ? Math.PI : 0; }

    /* ── State changes ──────────────────────────────────────── */

    async show(state, action = null, animate = true) {
        const previous = this.state;
        this.state = state; this.selected = null;
        if (animate && previous) this.sound(action, previous);
        const jobs = this._reconcile(this.layout(state, action), animate, action);
        this.refresh();
        await Promise.all(jobs);
        this.settled(state, action);
        this.refresh();
    }

    _reconcile(wanted, animate, action) {
        const old = this.items, next = [], jobs = [], used = new Set(), pairs = new Map();
        const claim = (w, item) => { pairs.set(w, item); used.add(item); };
        for (const w of wanted) if (w.key !== undefined) { const f = old.find(o => !used.has(o) && o.key === w.key); if (f) claim(w, f); }
        for (const w of wanted) if (!pairs.has(w) && w.key === undefined) { const f = old.find(o => !used.has(o) && o.key === undefined && o.type === w.type && Math.hypot(o.x - w.x, o.z - w.z, (o.y || 0) - (w.y || 0)) < 0.01); if (f) claim(w, f); }
        for (const w of wanted) if (!pairs.has(w) && w.key === undefined) {
            let best = null, bd = Infinity;
            for (const o of old) if (!used.has(o) && o.key === undefined && o.type === w.type) { const d = Math.hypot(o.x - w.x, o.z - w.z); if (d < bd) { bd = d; best = o; } }
            if (best) claim(w, best);
        }
        let order = 0;
        for (const w of wanted) {
            const pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, ...w };
            let item = pairs.get(w);
            if (item && item.type !== w.type) {
                const before = item; item = null;
                const object = this._create(w);
                this._pose(object, animate ? before : pose);
                if (animate && this.transform) jobs.push(this.transform(before.object, object, before, pose, action));
                else { before.object.removeFromParent(); if (animate) jobs.push(this._travel(object, before, pose, w)); }
                next.push({ ...pose, object });
                continue;
            }
            if (!item) {
                const object = this._create(w);
                if (animate) jobs.push(this.enter(object, pose, order++, action)); else this._pose(object, pose);
                next.push({ ...pose, object });
                continue;
            }
            item.object.userData.pick = w.pick;
            const moved = ['x', 'y', 'z', 'rx', 'ry', 'rz', 's'].some(k => Math.abs((item[k] ?? 0) - pose[k]) > 1e-4);
            if (moved) { if (animate) jobs.push(this._travel(item.object, item, pose, w)); else this._pose(item.object, pose); }
            next.push({ ...pose, object: item.object });
        }
        for (const o of old) if (!used.has(o)) { if (animate) jobs.push(this.leave(o.object, o, action)); else o.object.removeFromParent(); }
        this.items = next;
        this.stage.touch();
        return jobs;
    }

    _create(w) {
        const object = this.make(w.type, w);
        object.userData.pick = w.pick;
        this.pieces.add(object);
        return object;
    }

    _pose(o, p) { o.position.set(p.x, p.y || 0, p.z); o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); o.scale.setScalar(p.s ?? 1); }

    /** Move with an arc; `lift` and `time` may be given in the layout entry. */
    _travel(object, _from, to, { lift, time, delay = 0 } = {}) {
        // Start from where the object really is: a new move may interrupt an older one.
        const p = object.position, q = object.rotation, a = { x: p.x, y: p.y, z: p.z, rx: q.x, ry: q.y, rz: q.z, s: object.scale.x }; object.userData.travel = (object.userData.travel || 0) + 1; const ticket = object.userData.travel;
        const dist = Math.hypot(to.x - a.x, to.z - a.z), up = this._quick ? 0 : lift ?? Math.min(1.1, 0.25 + dist * 0.12);
        let turn = to.ry - a.ry; if (Math.abs(turn) > Math.PI) turn -= Math.sign(turn) * 2 * Math.PI;
        return this.stage.tween((this._quick || time) ?? Math.min(0.62, 0.24 + dist * 0.045), t => {
            if (object.userData.travel !== ticket) return;
            const k = t, mix = n => a[n] + (to[n] - a[n]) * k;
            object.position.set(mix('x'), mix('y') + Math.sin(Math.PI * k) * up, mix('z'));
            object.rotation.set(mix('rx'), a.ry + turn * k, mix('rz')); object.scale.setScalar(mix('s'));
            if (k === 1) this._pose(object, to);
        }, { delay });
    }

    enter(object, pose, order) {
        this._pose(object, { ...pose, y: pose.y + 3 }); object.visible = false;
        return this.stage.tween(0.42, t => { object.visible = true; object.position.y = pose.y + 2.2 * (1 - t); if (t === 1) this._pose(object, pose); }, { ease: EASE.drop, delay: order * 0.03 });
    }

    leave(object, from) {
        const y = from.y || 0, s = from.s ?? 1;
        return this.stage.tween(0.3, t => { object.position.y = y + t * 0.9; object.scale.setScalar(Math.max(0.001, s * (1 - t))); if (t === 1) object.removeFromParent(); }, { ease: EASE.in, delay: 0.16 });
    }

    /* ── Highlights ─────────────────────────────────────────── */

    refresh() {
        this.markRoot.clear();
        if (this.state) for (const m of [...this.marks(this.state), ...this.moveMarks()]) this.markRoot.add(this._mark(m));
        if (this.state) this._texts(this.texts(this.state));
        this.stage.dirty = true;
        this.hud?.buttons(this.state ? this.buttons(this.state) : []);
    }

    _texts(list) {
        const signature = JSON.stringify(list); if (signature === this._textKey) return; this._textKey = signature;
        this.textRoot.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); this.textRoot.clear();
        for (const { text, x, z, y = 0.02, size = 0.3, color = this.theme.inkLight, ry = 0, rx = 0, weight } of list) { const l = this.label(String(text), { size, color, weight }); l.position.set(x, y, z); l.rotation.set(rx, ry, 0); l.raycast = () => {}; this.textRoot.add(l); }
    }

    /** Recompute the layout of the current state, e.g. after hovering or selecting. */
    relayout(time = 0.14) { if (!this.state) return; this._quick = time; this._reconcile(this.layout(this.state, null), true, null); this._quick = 0; this.refresh(); }

    _mark({ x, z, y = 0, kind = 'move', r = 0.42, shape = 'ring' }) {
        const colors = { move: this.theme.glow, capture: this.theme.bad, select: this.theme.good, last: this.theme.glow, win: this.theme.good, bad: this.theme.bad, hover: this.theme.glow };
        const opacity = { move: 0.75, capture: 0.9, select: 0.95, last: 0.42, win: 0.95, bad: 0.8, hover: 0.5 }[kind] ?? 0.8;
        const key = `${kind}`;
        this._markMaterials ||= new Map();
        if (!this._markMaterials.has(key)) this._markMaterials.set(key, new THREE.MeshBasicMaterial({ color: colors[kind], transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
        const geometry = kit.once(`mark:${shape}:${kind === 'move'}`, () => {
            if (shape === 'square') { const s = new THREE.Shape(), a = 1.06, b = 0.93; s.moveTo(-a, -a); s.lineTo(a, -a); s.lineTo(a, a); s.lineTo(-a, a); const h = new THREE.Path(); h.moveTo(-b, -b); h.lineTo(-b, b); h.lineTo(b, b); h.lineTo(b, -b); s.holes.push(h); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); }
            if (kind === 'move') return new THREE.CircleGeometry(0.36, 28).rotateX(-Math.PI / 2);
            return new THREE.RingGeometry(0.9, 1.06, 44).rotateX(-Math.PI / 2);
        });
        const mesh = new THREE.Mesh(geometry, this._markMaterials.get(key));
        mesh.position.set(x, y + 0.012, z); mesh.scale.setScalar(r); mesh.renderOrder = 3; mesh.raycast = () => {};
        return mesh;
    }

    /** Legal moves of the shape { from?, to } for click-to-move games. */
    legal() { return this.interactive && this.state?.winner === null ? (this.rules.legal?.(this.state) ?? []) : []; }
    place(_id) { return null; }

    moveMarks() {
        if (!this.interactive) return [];
        if (this.selected === null) { const at = this._hover !== null && this._hover !== undefined && this.canClick(this._hover) ? this.place(this._hover, this.state) : null; return at ? [{ ...at, kind: 'hover' }] : []; }
        const out = [], at = this.place(this.selected, this.state);
        if (at) out.push({ ...at, kind: 'select' });
        for (const m of this.legal()) if (same(m.from, this.selected)) {
            const p = this.place(m.to, this.state); if (p) out.push({ ...p, kind: m.capture !== undefined && m.capture !== null ? 'capture' : 'move' });
        }
        return out;
    }

    /* ── Pointer ────────────────────────────────────────────── */

    down(e) {
        if (!this.interactive) return;
        const hit = this.stage.pick(e); this._down = hit ? hit.pick : null;
        this.click(hit ? hit.pick : null, hit, e);
    }

    up(e) {
        if (!this.interactive || this.selected === null || this._down === null) return;
        const hit = this.stage.pick(e);
        if (hit && !same(hit.pick, this._down) && this.legal().some(m => same(m.from, this.selected) && same(m.to, hit.pick))) this.click(hit.pick, hit, e);
    }

    hover(e) {
        const hit = this.interactive ? this.stage.pick(e) : null, id = hit ? hit.pick : null;
        if (same(id, this._hover)) return;
        this._hover = id;
        this.stage.canvas.style.cursor = id !== null && this.canClick(id) ? 'pointer' : 'default';
        this.hovered(id);
    }

    /** Called when the pointer reaches another place. */
    hovered() { this.refresh(); }

    canClick(id) { return this.legal().some(m => same(m.from, id) || (same(m.to, id) && (m.from === undefined || same(m.from, this.selected)))); }

    click(id) {
        const moves = this.legal();
        if (id !== null && this.selected !== null) {
            const options = moves.filter(m => same(m.from, this.selected) && same(m.to, id));
            if (options.length) { this.selected = null; this.choose(options); return; }
        }
        const direct = id === null ? [] : moves.filter(m => m.from === undefined && same(m.to, id));
        if (direct.length) { this.choose(direct); return; }
        this.selected = id !== null && !same(this.selected, id) && moves.some(m => same(m.from, id)) ? id : null;
        this.refresh();
    }

    /** Several moves can share the same squares (promotion); games may ask. */
    choose(options) { this.play(options[0]); }

    dispose() { this._markMaterials?.forEach(m => m.dispose()); this.root.removeFromParent(); this.stage.canvas.style.cursor = ''; }
}
