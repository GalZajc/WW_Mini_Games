import * as THREE from 'three';
import { TableView } from '../core/view.js';
import * as kit from '../core/kit.js';

const BASE = [[0, 0], [0.35, 0], [0.365, 0.03], [0.365, 0.075], [0.34, 0.1], [0.345, 0.13, 1], [0.3, 0.175, 1], [0.24, 0.2]];
const COLLAR = y => [[0.12, y], [0.205, y + 0.02], [0.215, y + 0.045], [0.2, y + 0.07], [0.135, y + 0.09]];
const PROFILE = {
    1: [...BASE, [0.17, 0.27, 1], [0.115, 0.42, 1], ...COLLAR(0.5), [0.12, 0.61], [0.185, 0.67, 1], [0.205, 0.76, 1], [0.17, 0.87, 1], [0.08, 0.945, 1], [0, 0.96, 1]],
    3: [...BASE, [0.17, 0.3, 1], [0.115, 0.55, 1], [0.105, 0.68], ...COLLAR(0.7), [0.125, 0.82], [0.18, 0.9, 1], [0.195, 1.0, 1], [0.14, 1.14, 1], [0.05, 1.23], [0.075, 1.27, 1], [0.05, 1.32, 1], [0, 1.335, 1]],
    4: [...BASE, [0.215, 0.27, 1], [0.175, 0.5, 1], [0.175, 0.66], [0.225, 0.7], [0.24, 0.73], [0.24, 0.9], [0.17, 0.9], [0.17, 0.82], [0, 0.82]],
    5: [...BASE, [0.19, 0.32, 1], [0.12, 0.66, 1], [0.11, 0.86], ...COLLAR(0.88), [0.12, 1.0], [0.15, 1.1, 1], [0.225, 1.25], [0.225, 1.28], [0.16, 1.27], [0.13, 1.31, 1], [0.06, 1.36], [0.075, 1.41, 1], [0.045, 1.46, 1], [0, 1.47, 1]],
    6: [...BASE, [0.2, 0.32, 1], [0.13, 0.7, 1], [0.12, 0.92], ...COLLAR(0.94), [0.13, 1.06], [0.155, 1.15, 1], [0.225, 1.33], [0.21, 1.37], [0.1, 1.42, 1], [0.045, 1.45], [0, 1.45]],
};

/** Horse's head carved from three smooth lofts (neck, head, mane) and two ears. */
function knightGeometry() {
    const neck = kit.loft([[0, 0.16, 0, 0.255, 0.215], [-0.01, 0.26, 0.05, 0.225, 0.17], [-0.05, 0.42, 0.12, 0.185, 0.13], [-0.075, 0.6, -0.02, 0.175, 0.112], [-0.055, 0.78, -0.3, 0.16, 0.1], [0.0, 0.93, -0.75, 0.125, 0.088], [0.06, 1.0, -1.2, 0.07, 0.06]]);
    const head = kit.loft([[-0.05, 1.01, -2.0, 0.055, 0.045], [0.0, 0.965, -2.15, 0.118, 0.088], [0.065, 0.9, -2.2, 0.142, 0.104], [0.15, 0.82, -2.2, 0.112, 0.082], [0.225, 0.745, -2.15, 0.088, 0.064], [0.285, 0.685, -2.1, 0.086, 0.066], [0.325, 0.645, -2.1, 0.07, 0.054], [0.342, 0.628, -2.1, 0.03, 0.024]]);
    const mane = kit.loft([[0.07, 1.09, -1.5, 0.02, 0.012], [0.0, 1.075, -1.0, 0.05, 0.03], [-0.1, 0.98, -0.55, 0.062, 0.036], [-0.18, 0.82, -0.2, 0.062, 0.038], [-0.215, 0.62, 0.05, 0.058, 0.038], [-0.2, 0.44, 0.15, 0.05, 0.034], [-0.185, 0.3, 0.1, 0.03, 0.02]]);
    const ears = [-1, 1].map(s => { const g = new THREE.ConeGeometry(0.036, 0.15, 12); g.scale(1, 1, 0.7); g.rotateX(s * 0.2); g.rotateZ(0.12); g.translate(0.005, 1.11, s * 0.052); return g; });
    return kit.grainUV(kit.mergeGeometries([neck, head, mane, ...ears].map(g => { g.deleteAttribute('uv'); return g; })), 5);
}

export default class ChessView extends TableView {
    duo = true;

    build(state) {
        const flip = this.flip = this.seat === 1 ? -1 : 1;
        this.stage.setup({ w: 9.7, d: 9.7, h: 1, pitch: 0.74, margin: { top: 0.09, bottom: 0.05 } });
        const light = [], dark = [];
        for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) ((r + c) % 2 ? dark : light).push({ x: c - 3.5, z: r - 3.5, w: 1, d: 1 });
        this.add(kit.tiles(light, this.mat('light')), kit.tiles(dark, this.mat('dark'), { alternate: true }));
        this.add(kit.flat([[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]].map(([a, b, c, d]) => kit.strip([a * 4.03, b * 4.03], [c * 4.03, d * 4.03], 0.05)), this.mat('accent')));
        this.add(kit.box(8.4, 0.12, 8.4, this.mat('plinth'), { radius: 0 })).position.y = -0.066;
        this.add(kit.frame(8.14, 8.14, this.mat('frame'), { width: 0.72 }));
        const color = this.theme.inkLight;
        for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
            const file = this.label('abcdefgh'[i], { size: 0.24, color }), rank = this.label(String(8 - i), { size: 0.24, color });
            file.position.set(i - 3.5, 0.192, s * 4.5); rank.position.set(s * 4.5, 0.192, i - 3.5);
            if (flip < 0) { file.rotation.y = Math.PI; rank.rotation.y = Math.PI; }
            this.add(file, rank);
        }
        this.addCells(Array.from({ length: 64 }, (_, i) => ({ id: i, ...this.at(i) })));
        if (flip < 0) this.root.rotation.y = Math.PI;
    }

    at(i) { return { x: (i & 7) - 3.5, z: (i >> 3) - 3.5 }; }
    place(i) { return this.at(i); }

    layout(state) {
        const out = [];
        state.board.forEach((p, i) => { if (p) out.push({ type: p, ...this.at(i), ry: (p > 0 ? 0 : Math.PI) + (Math.abs(p) === 2 ? ((i & 7) < 4 ? -0.75 : 0.75) * (p > 0 ? 1 : -1) : 0), pick: i, lift: Math.abs(p) === 2 ? 1 : undefined }); });
        // Captured men stand beside the board, sorted by value.
        state.taken.forEach((list, seat) => [...list].sort((a, b) => b - a).forEach((t, i) => out.push({ type: seat ? t : -t, x: 5.35 + (i % 2) * 0.55, z: (seat ? -1 : 1) * (3.7 - (i >> 1) * 0.55), y: -0.62, s: 0.62, ry: 0 })));
        return out;
    }

    make(type) {
        const t = Math.abs(type), material = this.mat(type > 0 ? 'pieceA' : 'pieceB'), g = new THREE.Group();
        if (t === 2) {
            g.add(kit.turned('chess-knight-base', [...BASE, [0.25, 0.215], [0, 0.22]], material), kit.solid(kit.once('chess-knight', knightGeometry), material));
            const eye = kit.solid(kit.once('chess-eye', () => new THREE.SphereGeometry(0.022, 10, 8)), this.mat(type > 0 ? 'pieceB' : 'accent'));
            for (const s of [-1, 1]) { const e = eye.clone(); e.position.set(0.105, 0.925, s * 0.092); g.add(e); }
            g.children[1].rotation.y = 0; g.rotation.order = 'YXZ';
            const inner = new THREE.Group(); inner.add(...g.children); inner.rotation.y = Math.PI / 2; const outer = new THREE.Group(); outer.add(inner); return outer;
        }
        g.add(kit.turned(`chess-${t}`, PROFILE[t], material, 48));
        if (t === 4) for (let i = 0; i < 6; i++) { const m = kit.box(0.09, 0.09, 0.08, material, { radius: 0.012 }), a = i * Math.PI / 3; m.position.set(Math.cos(a) * 0.202, 0.94, Math.sin(a) * 0.202); m.rotation.y = -a; g.add(m); }
        if (t === 5) for (let i = 0; i < 9; i++) { const m = kit.ball(0.034, material, 12), a = i * 2 * Math.PI / 9; m.position.set(Math.cos(a) * 0.2, 1.3, Math.sin(a) * 0.2); g.add(m); }
        if (t === 6) { const v = kit.box(0.055, 0.2, 0.05, material, { radius: 0.01 }), h = kit.box(0.15, 0.055, 0.05, material, { radius: 0.01 }); v.position.y = 1.54; h.position.y = 1.56; g.add(v, h); }
        const collar = kit.solid(kit.once('chess-ring', () => new THREE.TorusGeometry(0.352, 0.012, 8, 48).rotateX(Math.PI / 2)), this.mat('accent')); collar.position.y = 0.09; g.add(collar);
        return g;
    }

    marks(state) {
        const out = [];
        if (state.last) for (const i of [state.last.from, state.last.to]) out.push({ ...this.at(i), kind: 'last', shape: 'square', r: 0.455 });
        if (state.check) out.push({ ...this.at(state.board.indexOf(state.turn ? -6 : 6)), kind: 'bad', r: 0.46 });
        return out;
    }

    async choose(options) {
        if (options.length === 1) { this.play(options[0]); return; }
        const g = this.state.turn ? '♛♜♝♞' : '♕♖♗♘';
        const pick = await this.hud.choose('Promote the pawn to', [5, 4, 3, 2].map((p, i) => ({ value: p, label: g[i] })));
        const move = options.find(o => o.promotion === pick); if (move) this.play(move); else this.refresh();
    }
}
