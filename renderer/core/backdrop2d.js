/** Painted backgrounds shared by the 2D games. Everything is drawn once per size and then only copied. */
import { forests } from './forests.js';
import { SERIF, SANS, foliage, glow, mixColour, seeded, sheet, tile, trunk, wrapped } from './scenery2d.js';

export const INK = Object.freeze({ dark: '#2c180c', soft: '#6b4a30', cream: '#f4e4c4', dim: 'rgba(244,228,196,.62)', brass: '#dcae5e', good: '#4f7d36', goodLight: '#b4d777', bad: '#a8321f', badLight: '#ff9a7a', blue: '#264a6e' });
const cache = new Map();
const keep = (key, make) => { if (!cache.has(key)) { if (cache.size > 24) cache.clear(); cache.set(key, make()); } return cache.get(key); };

/** Dark walnut table top seen from above, with a pool of lamp light. */
export function desk(ctx, w, h) {
    ctx.drawImage(keep(`desk:${w}:${h}`, () => sheet(w, h, c => {
        const r = seeded(11), plank = Math.max(90, h / 6); for (let y = 0, i = 0; y < h; y += plank, i++) {
            c.fillStyle = mixColour('#4a2a17', '#5f3a20', r()); c.fillRect(0, y, w, plank + 1); c.save(); c.beginPath(); c.rect(0, y, w, plank); c.clip(); const wave = r() * 9, cx = r() * w, spread = w * (0.12 + r() * 0.12);
            for (let j = 0; j < 46; j++) { const base = y + plank * (j / 46 + (r() - 0.5) * 0.02), knot = Math.exp(-(((j - 23) / 9) ** 2)) * plank * 0.16 * (j < 23 ? -1 : 1); c.strokeStyle = r() < 0.55 ? `rgba(28,12,4,${0.1 + r() * 0.2})` : `rgba(190,122,66,${0.05 + r() * 0.1})`; c.lineWidth = 0.6 + r() * 2.1; c.beginPath(); for (let x = -10; x <= w + 24; x += 24) c.lineTo(x, base + Math.sin(x / w * 5 + wave + j * 0.05) * plank * 0.05 + knot * Math.exp(-(((x - cx) / spread) ** 2))); c.stroke(); }
            for (let j = 0; j < w / 4; j++) { c.fillStyle = `rgba(20,8,2,${0.08 + r() * 0.14})`; c.fillRect(r() * w, y + r() * plank, 5 + r() * 22, 0.8); } c.restore(); c.fillStyle = 'rgba(14,5,1,.6)'; c.fillRect(0, y, w, 1.6); c.fillStyle = 'rgba(255,196,130,.10)'; c.fillRect(0, y + 1.6, w, 1.2);
        }
        let g = c.createRadialGradient(w * 0.42, h * 0.3, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.56); g.addColorStop(0, 'rgba(255,190,110,.26)'); g.addColorStop(0.45, 'rgba(60,24,8,.06)'); g.addColorStop(1, 'rgba(8,3,1,.74)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    })), 0, 0);
}

/** A sheet of heavy paper lying on the table. */
export function paper(ctx, x, y, w, h, radius = 7) {
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h); const m = 26; ctx.drawImage(keep(`paper:${w}:${h}:${radius}`, () => sheet(w + 2 * m, h + 2 * m, c => {
        const r = seeded(7); c.save(); c.shadowColor = 'rgba(8,3,0,.6)'; c.shadowBlur = 18; c.shadowOffsetY = 7; c.fillStyle = '#f3e6cb'; c.beginPath(); c.roundRect(m, m, w, h, radius); c.fill(); c.restore(); c.save(); c.beginPath(); c.roundRect(m, m, w, h, radius); c.clip(); const g = c.createRadialGradient(m + w * 0.4, m + h * 0.3, 0, m + w / 2, m + h / 2, Math.hypot(w, h) * 0.6); g.addColorStop(0, '#fbf2de'); g.addColorStop(1, '#e7d3ac'); c.fillStyle = g; c.fillRect(m, m, w, h);
        for (let i = 0; i < w * h / 420; i++) { c.fillStyle = `rgba(120,80,36,${0.03 + r() * 0.06})`; c.fillRect(m + r() * w, m + r() * h, 1 + r() * 5, 0.8); } c.restore(); c.strokeStyle = 'rgba(122,78,34,.55)'; c.lineWidth = 1; c.beginPath(); c.roundRect(m + 7.5, m + 7.5, w - 15, h - 15, Math.max(1, radius - 3)); c.stroke();
    })), x - m, y - m);
}

/** Centred serif title. */
export function title(ctx, text, x, y, size, colour = INK.cream, align = 'center') { ctx.font = `600 ${size}px ${SERIF}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = colour; ctx.fillText(text, x, y); }
export function text(ctx, value, x, y, size = 13, colour = INK.dim, align = 'center') { ctx.font = `${size}px ${SANS}`; ctx.textAlign = align; ctx.textBaseline = 'middle'; ctx.fillStyle = colour; ctx.fillText(value, x, y); }

const ridge = (c, w, q, base, size, colours, r, waves) => { const ph = waves.map(() => r() * 6.28), g = c.createLinearGradient(0, q * (base - size), 0, q * (base + size)); g.addColorStop(0, colours[0]); g.addColorStop(1, colours[1]); c.fillStyle = g; c.beginPath(); c.moveTo(0, q); for (let x = 0; x < w + 3; x += 3) { let y = 0; waves.forEach(([n, a], i) => { y += a * Math.sin(x / w * 6.2832 * n + ph[i]); }); c.lineTo(x, q * (base - size * y)); } c.lineTo(w + 3, q); c.fill(); };

/** Layers of a sunny park; each one repeats sideways. ground = height of the grass edge as a part of h. */
export function meadowLayers(h, ground = 0.82) {
    return keep(`meadow:${h}:${ground}`, () => {
        const W = Math.round(h * 2.2), make = (seed, draw) => sheet(W, h, (c, w, q) => draw(c, w, q, seeded(seed))), d = ground - 0.82;
        const sky = sheet(16, h, (c, w, q) => { const g = c.createLinearGradient(0, 0, 0, q * (0.85 + d)); g.addColorStop(0, '#4d8fc9'); g.addColorStop(0.42, '#a9d3e6'); g.addColorStop(0.72, '#fbe3b8'); g.addColorStop(1, '#f7c58c'); c.fillStyle = g; c.fillRect(0, 0, w, q); });
        const clouds = make(4, (c, w, q, r) => { for (let i = 0; i < 9; i++) { const x = r() * w, high = q * (0.07 + r() * 0.3), s = q * (0.05 + r() * 0.06), y = Math.max(high, s * 1.8), seed = r() * 1e9; /* whole clouds: the layer also moves down */ wrapped(c, w, x, s * 5, () => { const o = seeded(seed); for (let j = 0; j < 26; j++) { const u = (o() - 0.5) * 2, px = u * s * 3, py = y - o() * s * 0.9 * (1 - u * u), g = c.createRadialGradient(px - s * 0.2, py - s * 0.25, 0, px, py, s * 0.8); g.addColorStop(0, 'rgba(255,255,250,.5)'); g.addColorStop(0.6, 'rgba(255,240,222,.22)'); g.addColorStop(1, 'rgba(255,230,205,0)'); c.fillStyle = g; c.beginPath(); c.arc(px, py, s * 0.8, 0, 6.3); c.fill(); } }); } });
        const hills = make(9, (c, w, q, r) => { ridge(c, w, q, 0.63 + d, 0.05, ['#8fb0c4', '#c3cfc6'], r, [[2, 1], [5, 0.6], [11, 0.25], [23, 0.1]]); ridge(c, w, q, 0.71 + d, 0.04, ['#7fa98a', '#c5d2a4'], r, [[1, 1], [3, 0.8], [8, 0.2]]); });
        const trees = make(15, (c, w, q, r) => { ridge(c, w, q, 0.79 + d, 0.018, ['#7aa650', '#8fb95a'], r, [[2, 1], [5, 0.5]]); for (let i = 0; i < 17; i++) { const x = r() * w, s = q * (0.055 + r() * 0.06), y = q * (0.795 + d + r() * 0.015), seed = r() * 1e9, warm = r(); wrapped(c, w, x, s * 2, () => { const o = seeded(seed); trunk(c, 0, y - s * 1.3, y, s * 0.16, '#4b3322', '#8a6440', o); foliage(c, 0, y - s * 1.75, s, s * 1.05, mixColour('#2f5f2d', '#6d6a22', warm * 0.5), mixColour('#a4c95a', '#f0c257', warm), o, 210, 0.12); }); } });
        const field = make(22, (c, w, q, r) => { const top = ground - 0.005, g = c.createLinearGradient(0, q * top, 0, q); g.addColorStop(0, '#9cc75a'); g.addColorStop(0.45, '#6fa63c'); g.addColorStop(1, '#3f7426'); c.fillStyle = g; c.fillRect(0, q * top, w, q); const depth = 1 - ground; for (let i = 0; i < 9000 * depth; i++) { const x = r() * w, t = r(), py = q * (ground + 0.005 + t * depth), s = q * (0.004 + t * 0.012); c.strokeStyle = mixColour('#4c8a2b', '#c3df79', r()); c.globalAlpha = 0.5; c.lineWidth = Math.max(0.7, s * 0.14); c.beginPath(); c.moveTo(x, py); c.lineTo(x + (r() - 0.4) * s, py - s); c.stroke(); } c.globalAlpha = 1; for (let i = 0; i < 90; i++) { const t = r(), x = r() * w, py = q * (ground + 0.01 + t * 0.06), s = q * 0.0024 * (1 + t); c.fillStyle = ['#fff', '#ffd94a', '#e9698a'][i % 3]; c.beginPath(); c.arc(x, py, s, 0, 6.3); c.fill(); } });
        return { sky, clouds, hills, trees, field };
    });
}
/** Draws a forest; x = camera in pixels, lift = how far the camera has risen, t = time for the clouds. */
export function meadow(c, w, h, { x = 0, lift = 0, t = 0, ground = 0.82, field = true, stage = 0, better = false } = {}) {
    forests(c, w, h, { x, lift, t, ground, near: field, stage, better });
}

/** Look of small HTML panels and buttons above the painted games. */
export const PANEL = `border:1px solid rgba(220,174,94,.45);border-radius:6px;background:linear-gradient(180deg,rgba(52,33,20,.94),rgba(31,18,10,.95));color:#f0dfbd;box-shadow:0 6px 20px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,222,160,.12);font-family:${SANS.replace(/"/g, "'")}`;
export const BUTTON = `border:1px solid #6d4517;border-radius:5px;background:linear-gradient(180deg,#e9c57c,#b9853a);color:#2c180c;box-shadow:0 2px 6px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,245,210,.6);font-weight:600;cursor:pointer;font-family:${SANS.replace(/"/g, "'")}`;

/** Runs draw(canvasWidth, canvasHeight) in plain pixels, whatever scale the game has set. */
export function inPixels(c, draw) { const m = c.getTransform(); c.setTransform(1, 0, 0, 1, 0, 0); draw(c.canvas.width, c.canvas.height, m.a || 1); c.setTransform(m); }

/** Warm sea with a low sun, far islands and glitter. horizon = part of the height. */
export function seascape(c, w, h, { horizon = 0.5, t = 0 } = {}) {
    const L = meadowLayers(h), y = Math.round(h * horizon), still = keep(`sea:${w}:${h}:${horizon}`, () => sheet(w, h, q => {
        const r = seeded(31); q.save(); q.beginPath(); q.rect(0, 0, w, y); q.clip(); q.drawImage(L.sky, 0, 0, w, y * 1.18); q.restore(); const sx = w * 0.8, sy = y * 0.5; let g = q.createRadialGradient(sx, sy, 0, sx, sy, h * 0.5); g.addColorStop(0, 'rgba(255,240,190,.85)'); g.addColorStop(0.12, 'rgba(255,222,150,.4)'); g.addColorStop(1, 'rgba(255,210,130,0)'); q.fillStyle = g; q.fillRect(0, 0, w, y); q.fillStyle = '#fffbe8'; q.beginPath(); q.arc(sx, sy, h * 0.036, 0, 6.3); q.fill();
        for (const [x, a, b, col] of [[0.1, 0.16, 0.055, '#8fb3c4'], [0.24, 0.12, 0.034, '#7fa7b4'], [0.62, 0.2, 0.045, '#9dbdc8']]) { q.fillStyle = col; q.beginPath(); q.moveTo((x - a / 2) * w, y); for (let i = 0; i <= 40; i++) { const u = i / 40; q.lineTo((x - a / 2 + a * u) * w, y - h * b * Math.sin(u * Math.PI) ** 0.8 * (0.75 + 0.25 * Math.sin(u * 13 + x * 40) + 0.08 * Math.sin(u * 41))); } q.fill(); }
        g = q.createLinearGradient(0, y, 0, h); g.addColorStop(0, '#9fd0d8'); g.addColorStop(0.08, '#4fa3bd'); g.addColorStop(0.4, '#1f7ba3'); g.addColorStop(1, '#0c4467'); q.fillStyle = g; q.fillRect(0, y, w, h - y); for (let i = 0; i < 900; i++) { const u = r() ** 1.6, py = y + u * (h - y), l = 6 + u * 90 * r(); q.fillStyle = r() < 0.55 ? `rgba(190,238,240,${0.05 + 0.1 * r()})` : `rgba(4,40,66,${0.06 + 0.12 * r()})`; q.beginPath(); q.ellipse(r() * w, py, l, 0.8 + u * 3.2, 0, 0, 6.3); q.fill(); }
    })); c.drawImage(still, 0, 0); c.save(); c.beginPath(); c.rect(0, 0, w, y); c.clip(); tile(c, L.clouds, t * 5, w, y - h * 0.62); c.restore();
    const r = seeded(77); for (let i = 0; i < 110; i++) { const u = r() ** 1.5, side = (r() - 0.5) * (0.05 + u * 0.3), phase = r() * 6.3, a = Math.max(0, Math.sin(t * (1.1 + r()) + phase)); if (a < 0.1) continue; c.fillStyle = `rgba(255,244,205,${a * 0.75 * (1 - u * 0.6)})`; c.beginPath(); c.ellipse(w * (0.8 + side), y + 3 + u * (h - y), 3 + u * 26, 0.8 + u * 2.4, 0, 0, 6.3); c.fill(); }
    c.lineCap = 'round'; for (let i = 0; i < 16; i++) { const u = (i / 16) ** 1.5, py = y + 10 + u * (h - y), amp = 1 + u * 6, len = 60 + u * 190, off = Math.sin(t * 0.7 + i) * 14 + i * 97; c.strokeStyle = `rgba(226,250,248,${0.13 + 0.12 * u})`; c.lineWidth = 0.8 + u * 1.8; c.beginPath(); for (let x = -((off + t * 6 * (1 + u * 3)) % (len * 2)); x < w; x += len * 2) { c.moveTo(x, py); c.quadraticCurveTo(x + len / 2, py - amp * (1.2 + Math.sin(t * 1.3 + x * 0.01)), x + len, py); } c.stroke(); }
}

/** Red-rock desert layers for side-scrolling games; ground = height of the soil as a part of h. */
export function desertLayers(h, ground) {
    return keep(`desert:${h}:${ground}`, () => {
        const W = Math.round(h * 2.4), base = h * ground, make = (seed, draw) => sheet(W, h, (c, w, q) => draw(c, w, q, seeded(seed)));
        const mesa = (c, x, w, top, light, dark, r) => { const s = []; for (let i = 0; i <= 10; i++) s.push([-w / 2 * (1 + 0.55 * (i / 10) ** 2.2) + (r() - 0.5) * w * 0.05, base - top + top * i / 10]); const e = s.map(([a, y]) => [-a * (0.92 + r() * 0.12), y]).reverse(); c.save(); c.translate(x, 0); c.beginPath(); [...s, ...e].forEach(([a, y], i) => i ? c.lineTo(a, y) : c.moveTo(a, y)); c.closePath(); const g = c.createLinearGradient(-w * 0.7, 0, w * 0.8, 0); g.addColorStop(0, light); g.addColorStop(0.55, mixColour(light, dark, 0.55)); g.addColorStop(1, dark); c.fillStyle = g; c.fill(); c.clip(); for (let i = 0; i < 16; i++) { const y = base - top + top * (i / 16) + r() * 4; c.fillStyle = r() < 0.5 ? 'rgba(255,214,160,.16)' : 'rgba(84,28,20,.16)'; c.fillRect(-w * 1.6, y, w * 3.2, 1 + r() * top * 0.035); } for (let i = 0; i < 12; i++) { const a = (r() - 0.5) * w * 1.1; c.strokeStyle = 'rgba(78,24,18,.22)'; c.lineWidth = 1 + r() * w * 0.02; c.beginPath(); c.moveTo(a, base - top); c.lineTo(a + (r() - 0.5) * w * 0.12, base); c.stroke(); } c.restore(); };
        const far = make(3, (c, w, q, r) => { for (let i = 0; i < 9; i++) { const x = r() * w, a = q * (0.1 + r() * 0.14), t = q * (0.09 + r() * 0.12), seed = r() * 1e9; wrapped(c, w, x, a * 1.7, () => mesa(c, 0, a, t, '#e2a98a', '#a97683', seeded(seed))); } }), near = make(8, (c, w, q, r) => { for (let i = 0; i < 6; i++) { const x = (i + r() * 0.7) / 6 * w, a = q * (0.12 + r() * 0.2), t = q * (0.12 + r() * 0.2), seed = r() * 1e9; wrapped(c, w, x, a * 1.7, () => mesa(c, 0, a, t, '#e58a52', '#8a3a33', seeded(seed))); } });
        const dunes = make(12, (c, w, q, r) => { for (const [b, size, col] of [[0.06, 0.02, ['#f3bd78', '#dd9454']], [0.022, 0.017, ['#eeb062', '#cf7f3c']]]) { ridge(c, w, q, ground - b, size, col, r, [[2, 1], [5, 0.7], [9, 0.25]]); } for (let i = 0; i < 60; i++) { const x = r() * w, y = base - r() * q * 0.02, s = q * (0.006 + r() * 0.013); c.strokeStyle = mixColour('#6b7a35', '#b9a24c', r()); c.lineWidth = 1; for (let j = -3; j <= 3; j++) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + j * s * 0.25, y - s * 0.8, x + j * s * 0.5, y - s * (1.2 - Math.abs(j) * 0.15)); c.stroke(); } } }); return { far, near, dunes };
    });
}

/** Slowly breathing lava: dark plates with glowing cracks. x, y = camera in pixels. */
export function lava(c, w, h, { x = 0, y = 0, t = 0 } = {}) {
    const S = 640, plates = keep('lava', () => sheet(S, S, q => { const r = seeded(19), n = 46, P = []; for (let tries = 0; P.length < n && tries < 9000; tries++) { const a = r() * S, b = r() * S; if (P.every(([u, v]) => Math.hypot(Math.min(Math.abs(a - u), S - Math.abs(a - u)), Math.min(Math.abs(b - v), S - Math.abs(b - v))) > 66)) P.push([a, b, r()]); } const im = q.createImageData(S, S), D = im.data; for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) { const wx = a + 14 * Math.sin(b * 6.2832 * 3 / S) + 6 * Math.sin(b * 6.2832 * 8 / S + 1), wy = b + 14 * Math.sin(a * 6.2832 * 3 / S + 2) + 6 * Math.sin(a * 6.2832 * 7 / S); let d1 = 1e9, d2 = 1e9, k = 0; for (let i = 0; i < P.length; i++) { let u = Math.abs(wx - P[i][0]) % S, v = Math.abs(wy - P[i][1]) % S; if (u > S / 2) u = S - u; if (v > S / 2) v = S - v; const d = u * u + v * v; if (d < d1) { d2 = d1; d1 = d; k = i; } else if (d < d2) d2 = d; } const e = Math.sqrt(d2) - Math.sqrt(d1), hot = Math.exp(-e / 5.5), warm = Math.exp(-e / 20), g = 0.8 + 0.35 * P[k][2] + 0.12 * Math.sin(a * 0.21 + b * 0.13) * Math.sin(b * 0.17), i = (b * S + a) * 4; D[i] = Math.min(255, 34 * g + 150 * warm + 190 * hot); D[i + 1] = Math.min(255, 18 * g + 38 * warm + 190 * hot * hot); D[i + 2] = Math.min(255, 16 * g + 8 * warm + 90 * hot ** 4); D[i + 3] = 255; } q.putImageData(im, 0, 0); }));
    const ox = -(((x % S) + S) % S), oy = -(((y % S) + S) % S); for (let a = ox; a < w; a += S) for (let b = oy; b < h; b += S) c.drawImage(plates, Math.floor(a), Math.floor(b)); c.save(); c.globalCompositeOperation = 'lighter'; const r = seeded(5); for (let i = 0; i < 9; i++) { const size = 150 + r() * 170, px = ((r() * 2400 - x) % (w + 2 * size) + w + 2 * size) % (w + 2 * size) - size, py = ((r() * 2400 - y) % (h + 2 * size) + h + 2 * size) % (h + 2 * size) - size; glow(c, px, py, size, 'rgba(255, 96, 20, 1)', 0.12 + 0.1 * Math.sin(t * (0.5 + r() * 0.6) + i)); } c.restore(); const g = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.6); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(12,2,0,.6)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
}

/** Wooden plank for platforms and tracks, painted in the current scale. */
export function plank(c, x, y, w, h, seed = 1) { const r = seeded(seed), g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#e5ad6b'); g.addColorStop(0.18, '#c98945'); g.addColorStop(0.75, '#99602b'); g.addColorStop(1, '#5d3414'); c.save(); c.fillStyle = 'rgba(30,14,4,.22)'; c.beginPath(); c.roundRect(x + 3, y + h, w - 6, h * 0.35, h * 0.17); c.fill(); c.beginPath(); c.roundRect(x, y, w, h, Math.min(5, h * 0.25)); c.fillStyle = g; c.fill(); c.save(); c.clip(); c.strokeStyle = 'rgba(74,36,10,.4)'; c.lineWidth = 0.9; for (let i = 0; i < 3; i++) { const b = y + h * (0.28 + i * 0.23); c.beginPath(); for (let q = 0; q <= w; q += 14) c.lineTo(x + q, b + Math.sin(q * 0.035 + r() * 0.5 + i * 2) * h * 0.05); c.stroke(); } c.restore(); c.strokeStyle = 'rgba(70,34,10,.75)'; c.lineWidth = 1; c.stroke(); for (const q of [x + 9, x + w - 9]) { c.fillStyle = '#d9ab58'; c.beginPath(); c.arc(q, y + h / 2, Math.min(2.6, h * 0.16), 0, 6.3); c.fill(); c.strokeStyle = 'rgba(60,30,6,.8)'; c.lineWidth = 0.7; c.stroke(); } c.restore(); }
