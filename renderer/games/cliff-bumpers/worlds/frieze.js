/** Pictures that are carved in the wall under the seats of the crater: eight panels side by side, with their own light and shade; drawn here. */
import { seeded, sheet } from './kit.js';

export const PANELS = 8;
/** A picture W x H; each panel is 1.2 times as wide as high. */
export function frieze(W, H) {
    const P = W / PANELS, u = H;                                                                       // every figure is drawn in units of the height, y down, 0 in the middle of its panel
    const flame = (q, x, y, h, lean = 0) => { q.beginPath(); q.moveTo(x - h * 0.24, y); q.quadraticCurveTo(x - h * 0.34, y - h * 0.4, x + lean * h, y - h); q.quadraticCurveTo(x + h * 0.36, y - h * 0.42, x + h * 0.24, y); q.closePath(); q.fill(); };
    const line = (q, points, wide) => { for (let i = 0; i < points.length - 1; i++) { const [a, b] = points[i], [c, d] = points[i + 1], n = 7; for (let k = 0; k <= n; k++) { const t = (i + k / n) / (points.length - 1); q.beginPath(); q.arc(a + (c - a) * k / n, b + (d - b) * k / n, wide(t), 0, 7); q.fill(); } } };
    const curve = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
    const dragon = q => {
        line(q, curve(26, t => [-0.52 + 0.92 * t, 0.2 + 0.13 * Math.sin(t * 7.4 + 0.6) - 0.3 * t * t]), t => 0.012 + 0.062 * Math.sin(Math.min(1, t * 1.25) * 2.4) ** 1.1);
        q.beginPath(); q.moveTo(0.3, -0.12); q.lineTo(0.52, -0.16); q.lineTo(0.55, -0.1); q.lineTo(0.43, -0.075); q.lineTo(0.53, -0.03); q.lineTo(0.4, 0.0); q.lineTo(0.3, 0.0); q.fill(); for (const k of [0, 1]) { q.beginPath(); q.moveTo(0.33 - k * 0.04, -0.11); q.quadraticCurveTo(0.27 - k * 0.05, -0.2, 0.18 - k * 0.05, -0.22); q.quadraticCurveTo(0.24 - k * 0.04, -0.14, 0.28 - k * 0.04, -0.07); q.fill(); }
        q.beginPath(); q.moveTo(0.06, 0.08); q.quadraticCurveTo(0.1, -0.24, -0.06, -0.4); q.quadraticCurveTo(-0.13, -0.24, -0.26, -0.33); q.quadraticCurveTo(-0.24, -0.16, -0.42, -0.17); q.quadraticCurveTo(-0.32, -0.04, -0.46, 0.04); q.quadraticCurveTo(-0.26, 0.04, -0.12, 0.16); q.fill();
        for (const x of [-0.08, 0.14]) line(q, [[x, 0.16], [x + 0.06, 0.28], [x + 0.02, 0.36], [x + 0.11, 0.37]], t => 0.032 - 0.016 * t);
    };
    const ribs = q => { q.lineWidth = 0.014; for (const [x, y] of [[-0.06, -0.4], [-0.26, -0.33], [-0.42, -0.17], [-0.46, 0.04]]) { q.beginPath(); q.moveTo(0.0, 0.1); q.quadraticCurveTo(x * 0.4 + 0.02, y * 0.7, x * 0.94, y * 0.94); q.stroke(); } };
    const figures = [
        dragon,
        q => { line(q, [[0, -0.2], [0, 0.0], [0, 0.18]], t => 0.05 + 0.035 * Math.sin(t * 3.1)); q.beginPath(); q.moveTo(-0.045, -0.21); q.lineTo(0.1, -0.25); q.lineTo(0.03, -0.16); q.fill(); for (const k of [-1, 1]) { for (let i = 0; i < 7; i++) { const a = -0.42 + i * 0.27, l = 0.5 - 0.034 * i; q.save(); q.translate(k * 0.04, -0.03); q.rotate(k * (Math.PI / 2 - 0.75 + a * 0.72)); q.beginPath(); q.ellipse(0, -l / 2, 0.036, l / 2, 0, 0, 7); q.fill(); q.restore(); } line(q, curve(9, t => [k * (0.03 + 0.2 * t + 0.06 * Math.sin(t * 5)), 0.16 + 0.24 * t]), t => 0.026 * (1 - 0.6 * t)); } line(q, [[0, 0.16], [0, 0.42]], t => 0.03 * (1 - 0.5 * t)); for (const x of [-0.05, 0, 0.05]) line(q, [[0, -0.24], [x, -0.33]], () => 0.012); },
        q => { for (const x of [-0.36, 0, 0.36]) { q.beginPath(); q.arc(x, -0.2, 0.062, 0, 7); q.fill(); q.beginPath(); q.moveTo(x - 0.07, -0.21); q.quadraticCurveTo(x, -0.42, x + 0.1, -0.2); q.lineTo(x + 0.04, -0.23); q.quadraticCurveTo(x, -0.31, x - 0.07, -0.21); q.fill(); q.beginPath(); q.moveTo(x - 0.1, -0.12); q.lineTo(x + 0.1, -0.12); q.lineTo(x + 0.13, 0.2); q.lineTo(x - 0.13, 0.2); q.fill(); for (const k of [-1, 1]) line(q, [[x + k * 0.05, 0.18], [x + k * 0.075, 0.39], [x + k * 0.075 + 0.05, 0.4]], () => 0.034); line(q, [[x + 0.17, 0.4], [x + 0.17, -0.36]], () => 0.011); q.beginPath(); q.moveTo(x + 0.135, -0.33); q.lineTo(x + 0.17, -0.45); q.lineTo(x + 0.205, -0.33); q.fill(); } },
        q => { q.beginPath(); q.moveTo(-0.56, 0.42); q.quadraticCurveTo(-0.2, 0.3, -0.1, -0.06); q.lineTo(0.1, -0.06); q.quadraticCurveTo(0.2, 0.3, 0.56, 0.42); q.fill(); for (const [a, h] of [[-1.05, 0.3], [-0.55, 0.36], [0, 0.4], [0.55, 0.36], [1.05, 0.3]]) line(q, curve(8, t => [Math.sin(a) * h * t * 1.05, -0.08 - h * t * Math.cos(a) * 0.95 + 0.17 * t * t * Math.abs(a)]), t => 0.026 * (1 - 0.55 * t) + (t > 0.93 ? 0.014 : 0)); },
        q => { q.scale(-1, 1); dragon(q); },
        q => { q.beginPath(); q.arc(0, 0, 0.2, 0, 7); q.fill(); for (let i = 0; i < 16; i++) { q.save(); q.rotate(i / 16 * 6.2832); q.beginPath(); if (i % 2) { q.moveTo(-0.035, -0.23); q.lineTo(0, -0.43); q.lineTo(0.035, -0.23); } else { q.moveTo(-0.04, -0.23); q.quadraticCurveTo(-0.07, -0.33, 0.03, -0.42); q.quadraticCurveTo(0.0, -0.33, 0.045, -0.23); } q.fill(); q.restore(); } },
        q => { q.beginPath(); q.moveTo(-0.42, 0.02); q.lineTo(0.26, 0.02); q.lineTo(0.26, 0.13); q.quadraticCurveTo(0.1, 0.15, 0.09, 0.27); q.lineTo(0.22, 0.4); q.lineTo(-0.24, 0.4); q.lineTo(-0.11, 0.27); q.quadraticCurveTo(-0.13, 0.14, -0.42, 0.02); q.fill(); q.save(); q.translate(0.1, -0.16); q.rotate(0.6); q.fillRect(-0.17, -0.1, 0.2, 0.2); q.fillRect(0.0, -0.028, 0.44, 0.056); q.restore(); for (let i = 0; i < 7; i++) { const a = -2.8 + i * 0.32, d = 0.27 + 0.06 * (i % 2); line(q, [[-0.1 + 0.16 * Math.cos(a), -0.02 + 0.16 * Math.sin(a)], [-0.1 + d * Math.cos(a), -0.02 + d * Math.sin(a)]], t => 0.014 * (1 - 0.6 * t)); } },
        q => { line(q, [[-0.24, 0.02], [0.02, 0.02], [0.18, -0.06]], t => 0.115 + 0.02 * t); q.beginPath(); q.arc(0.27, -0.16, 0.135, 0, 7); q.fill(); q.beginPath(); q.ellipse(0.39, -0.11, 0.075, 0.055, 0.2, 0, 7); q.fill(); for (let i = 0; i < 9; i++) { const a = 1.6 + i * 0.42; q.save(); q.translate(0.25, -0.15); q.rotate(a); flame(q, 0, -0.09, 0.15, 0.1); q.restore(); } for (const [x, y, z] of [[-0.3, 0.4, -0.1], [-0.14, 0.38, 0.06], [0.12, 0.4, 0.05], [0.24, 0.24, 0.16]]) line(q, [[x + 0.05, 0.08], [x + z * 0.4, 0.24], [x + z * 0.5, y], [x + z * 0.5 + 0.07, y + 0.01]], t => 0.045 - 0.014 * t); line(q, curve(12, t => [-0.3 - 0.2 * Math.sin(t * 2.2), 0.0 - 0.34 * t]), t => 0.022); flame(q, -0.46, -0.3, 0.15); },
    ];
    // How far each point stands out of the stone: soft at the edges, so that the figures look round.
    const draw = blur => { const c = sheet(W, H, q => { q.fillStyle = '#000'; q.fillRect(0, 0, W, H); q.fillStyle = q.strokeStyle = '#fff'; q.lineJoin = q.lineCap = 'round'; q.fillRect(0, 0, W, H * 0.055); q.fillRect(0, H * 0.945, W, H * 0.055); for (let i = 0; i < PANELS; i++) { q.save(); q.translate((i + 0.5) * P, H * 0.51); q.scale(u * 0.93, u * 0.93); figures[i](q); q.restore(); } }); if (!blur) return c; return sheet(W, H, q => { q.filter = `blur(${blur}px)`; for (const o of [-W, 0, W]) q.drawImage(c, o, 0); }); };
    const read = c => c.getContext('2d').getImageData(0, 0, W, H).data, sharp = read(draw(0)), soft = read(draw(H / 42)), wide = read(draw(H / 11)), r = seeded(9), out = sheet(W, H, q => {
        const im = q.createImageData(W, H), D = im.data, up = (x, y) => { const i = (Math.max(0, Math.min(H - 1, y)) * W + (x + W) % W) * 4; return soft[i] * 0.62 + sharp[i] * 0.22; };
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 4, m = sharp[i] / 255, light = (up(x + 1, y + 1) - up(x - 1, y - 1)) / 255 * (H / 160), near = wide[i] / 255, grain = 0.93 + 0.14 * r(), edge = y < H * 0.055 || y > H * 0.945;
            const v = Math.max(0.16, 1 + 2.7 * light) * grain * (m > 0.5 ? 0.86 + 0.2 * soft[i] / 255 : 1 - 0.42 * near), c = edge ? [222, 160, 66] : m > 0.5 ? [206, 178, 152] : [112, 58, 50];
            for (let k = 0; k < 3; k++) D[i + k] = c[k] * v; D[i + 3] = 255;
        }
        q.putImageData(im, 0, 0); q.globalCompositeOperation = 'multiply'; q.fillStyle = q.strokeStyle = '#ffc06a'; q.lineCap = 'round';
        // Gold on some of the parts.
        for (const [i, draw2] of [[5, figures[5]], [3, z => { for (const a of [-0.55, 0, 0.55]) { z.beginPath(); z.arc(Math.sin(a) * 0.3, -0.36, 0.05, 0, 7); z.fill(); } }], [0, ribs], [4, z => { z.scale(-1, 1); ribs(z); }]]) { q.save(); q.translate((i + 0.5) * P, H * 0.51); q.scale(u * 0.93, u * 0.93); draw2(q); q.restore(); }
    });
    return out;
}
