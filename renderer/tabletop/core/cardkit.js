/** Playing cards, chips and card tables shared by all card games. A card lies in the xz plane, face up (+y). */
import * as THREE from 'three';
import * as kit from './kit.js';
import { RANKS, SUITS } from './cards.js';

export const CW = 1, CH = 1.42;
const PX = 300, PY = 426;

/** Rounded card body with three material groups: face, back, edge. */
function cardGeometry(w, h) {
    return kit.once(`card:${w}:${h}`, () => {
        const r = 0.075 * Math.min(1, w), t = 0.014, s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.quadraticCurveTo(x, -y, x, -y + r); s.lineTo(x, y - r); s.quadraticCurveTo(x, y, x - r, y); s.lineTo(-x + r, y); s.quadraticCurveTo(-x, y, -x, y - r); s.lineTo(-x, -y + r); s.quadraticCurveTo(-x, -y, -x + r, -y);
        const g = new THREE.ShapeGeometry(s, 5).toNonIndexed(), p = g.attributes.position, n = p.count, pos = [], nor = [], uv = [], ring = s.getPoints(5);
        for (let i = 0; i < n; i++) { pos.push(p.getX(i), t / 2, -p.getY(i)); nor.push(0, 1, 0); uv.push(p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); }
        for (let i = 0; i < n; i += 3) for (const j of [i, i + 2, i + 1]) { pos.push(p.getX(j), -t / 2, -p.getY(j)); nor.push(0, -1, 0); uv.push(0.5 - p.getX(j) / w, p.getY(j) / h + 0.5); }
        for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, nx = (b.y - a.y) / l, nz = (b.x - a.x) / l; for (const [q, v] of [[a, -1], [b, -1], [b, 1], [a, -1], [b, 1], [a, 1]]) { pos.push(q.x, v * t / 2, -q.y); nor.push(nx, 0, nz); uv.push(0, 0); } }
        const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); out.addGroup(0, n, 0); out.addGroup(n, n, 1); out.addGroup(n * 2, ring.length * 6, 2); return out;
    });
}
const cached = (theme, key, make) => { theme.paper ||= new Map(); if (!theme.paper.has(key)) { const m = make(); theme.paper.set(key, m); theme.materials.set(`paper:${key}`, m); } return theme.paper.get(key); };
/** Material with a painted canvas; holographic cards glow. */
export function printed(theme, key, w, h, paint) {
    return cached(theme, key, () => { const map = kit.canvasTexture(w, h, paint), holo = theme.id === 'orbital'; const m = new THREE.MeshStandardMaterial({ map, roughness: holo ? 0.45 : 0.92, envMapIntensity: holo ? 0.3 : 0.42, ...(holo && { emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.55 }) }); m.addEventListener('dispose', () => map.dispose()); return m; });
}
export function cardObject(theme, key, paint, { w = CW, h = CH, back = null } = {}) {
    const px = Math.round(PX * w), py = Math.round(PX * h), edge = cached(theme, 'edge', () => new THREE.MeshStandardMaterial({ color: theme.id === 'orbital' ? '#2fbfe0' : '#e9e1cf', roughness: 0.8, ...(theme.id === 'orbital' && { emissive: '#2fbfe0', emissiveIntensity: 0.5 }) }));
    const m = new THREE.Mesh(cardGeometry(w, h), [printed(theme, key, px, py, paint), printed(theme, `back:${w}:${h}`, px, py, back || ((c, a, b) => paintBack(c, a, b, theme))), edge]); m.castShadow = m.receiveShadow = true; return m;
}
export const paper = theme => theme.id === 'orbital' ? { bg: '#071325', red: '#ff5f8d', black: '#7fe9ff', line: '#2b7fa3', gold: '#ffd27a', skin: '#cfefff', soft: '#0e2440' } : theme.id === 'palazzo' ? { bg: '#fbf8f0', red: '#a3132a', black: '#17211d', line: '#c5a45a', gold: '#c79a3b', skin: '#f3dcc3', soft: '#efe7d4' } : { bg: '#f8efdb', red: '#a5261f', black: '#2a1c16', line: '#b99159', gold: '#bd8a35', skin: '#efd3b2', soft: '#efdfbd' };

export function base(c, w, h, P) {
    c.fillStyle = P.bg; c.fillRect(0, 0, w, h); const g = c.createRadialGradient(w / 2, h * 0.45, h * 0.1, w / 2, h / 2, h * 0.75); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(80,40,0,.09)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
}
/** Vector suit symbol centred at (x, y). */
export function suit(c, s, x, y, r) {
    c.save(); c.translate(x, y); c.scale(r, r); c.beginPath();
    if (s === 1) { c.moveTo(0, 0.95); c.bezierCurveTo(-0.35, 0.5, -1, 0.15, -1, -0.38); c.bezierCurveTo(-1, -0.98, -0.2, -1.05, 0, -0.45); c.bezierCurveTo(0.2, -1.05, 1, -0.98, 1, -0.38); c.bezierCurveTo(1, 0.15, 0.35, 0.5, 0, 0.95); }
    else if (s === 2) { c.moveTo(0, -1.05); c.quadraticCurveTo(0.28, -0.42, 0.78, 0); c.quadraticCurveTo(0.28, 0.42, 0, 1.05); c.quadraticCurveTo(-0.28, 0.42, -0.78, 0); c.quadraticCurveTo(-0.28, -0.42, 0, -1.05); }
    else if (s === 0) { c.moveTo(0, -1); c.bezierCurveTo(0.3, -0.5, 0.98, -0.2, 0.98, 0.32); c.bezierCurveTo(0.98, 0.85, 0.3, 0.85, 0.1, 0.42); c.quadraticCurveTo(0.12, 0.8, 0.38, 1); c.lineTo(-0.38, 1); c.quadraticCurveTo(-0.12, 0.8, -0.1, 0.42); c.bezierCurveTo(-0.3, 0.85, -0.98, 0.85, -0.98, 0.32); c.bezierCurveTo(-0.98, -0.2, -0.3, -0.5, 0, -1); }
    else { for (const [a, b] of [[0, -0.52], [-0.5, 0.2], [0.5, 0.2]]) { c.moveTo(a + 0.45, b); c.arc(a, b, 0.45, 0, 7); } c.moveTo(0.1, 0.1); c.quadraticCurveTo(0.12, 0.75, 0.38, 1); c.lineTo(-0.38, 1); c.quadraticCurveTo(-0.12, 0.75, -0.1, 0.1); c.rect(-0.16, -0.2, 0.32, 0.45); }
    c.fill(); c.restore();
}
const PIPS = { 2: [[0, -3], [0, 3]], 3: [[0, -3], [0, 0], [0, 3]], 4: [[-1, -3], [1, -3], [-1, 3], [1, 3]], 5: [[-1, -3], [1, -3], [0, 0], [-1, 3], [1, 3]], 6: [[-1, -3], [1, -3], [-1, 0], [1, 0], [-1, 3], [1, 3]], 7: [[-1, -3], [1, -3], [0, -1.5], [-1, 0], [1, 0], [-1, 3], [1, 3]], 8: [[-1, -3], [1, -3], [0, -1.5], [-1, 0], [1, 0], [0, 1.5], [-1, 3], [1, 3]], 9: [[-1, -3], [1, -3], [-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1], [-1, 3], [1, 3]], 10: [[-1, -3], [1, -3], [0, -2], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 2], [-1, 3], [1, 3]] };

/** Half-length portrait drawn twice, the second time upside down. */
function court(c, w, h, r, s, P) {
    const ink = s === 1 || s === 2 ? P.red : P.black, second = s === 1 ? '#1f4d7a' : s === 2 ? '#7a5a1c' : s === 3 ? '#2f6b45' : '#7d2030', x0 = w * 0.235, y0 = h * 0.095, W = w * 0.53, H = h * 0.81;
    c.save(); c.fillStyle = P.soft; c.fillRect(x0, y0, W, H); c.beginPath(); c.rect(x0, y0, W, H); c.clip();
    for (const turn of [0, 1]) {
        c.save(); c.translate(w / 2, h / 2); if (turn) c.rotate(Math.PI); c.beginPath(); c.moveTo(-W, 0); c.lineTo(W, -0.001); c.lineTo(W, -H); c.lineTo(-W, -H); c.clip(); const u = H / 2 / 109; c.scale(u, u);
        const fill = (f, path) => { c.fillStyle = f; c.beginPath(); path(); c.closePath(); c.fill(); c.strokeStyle = P.black; c.lineWidth = 1.1; c.stroke(); };
        // robe with a diamond pattern, collar and sleeves
        fill(ink, () => { c.moveTo(-70, 12); c.lineTo(-66, -14); c.bezierCurveTo(-60, -36, -34, -41, -13, -45); c.lineTo(13, -45); c.bezierCurveTo(34, -41, 60, -36, 66, -14); c.lineTo(70, 12); }); c.save(); c.clip(); c.fillStyle = P.gold; for (let i = -5; i <= 5; i++) for (let j = -4; j <= 1; j++) { const a = i * 12 + (j % 2 ? 6 : 0), b = j * 10; c.beginPath(); c.moveTo(a, b - 3.2); c.lineTo(a + 2.6, b); c.lineTo(a, b + 3.2); c.lineTo(a - 2.6, b); c.fill(); } c.restore();
        fill(second, () => { c.moveTo(-15, -45); c.lineTo(0, 10); c.lineTo(15, -45); c.lineTo(9, -50); c.lineTo(-9, -50); }); c.fillStyle = P.gold; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(0, -34 + i * 10, 2.1, 0, 7); c.fill(); }
        fill(P.gold, () => { c.moveTo(-22, -43); c.quadraticCurveTo(0, -30, 22, -43); c.lineTo(19, -49); c.quadraticCurveTo(0, -38, -19, -49); });
        // hair behind, face
        const hair = r === 11 ? '#6b4423' : r === 12 ? '#8f8678' : '#c79a4a'; fill(hair, () => { if (r === 11) { c.moveTo(-19, -76); c.bezierCurveTo(-32, -60, -24, -44, -28, -34); c.lineTo(-12, -44); c.lineTo(12, -44); c.lineTo(28, -34); c.bezierCurveTo(24, -44, 32, -60, 19, -76); } else { c.moveTo(-18, -78); c.bezierCurveTo(-25, -64, -21, -54, -24, -47); c.lineTo(24, -47); c.bezierCurveTo(21, -54, 25, -64, 18, -78); } });
        fill(P.skin, () => { c.ellipse(0, -65, 14, 18, 0, 0, 7); }); c.strokeStyle = P.black; c.lineWidth = 1; c.beginPath(); for (const e of [-1, 1]) { c.moveTo(e * 9, -71); c.quadraticCurveTo(e * 6, -73.5, e * 3, -71); } c.moveTo(0, -69); c.lineTo(-1.8, -61); c.lineTo(1, -60.6); c.moveTo(-4, -55); c.quadraticCurveTo(0, -53, 4, -55); c.stroke(); c.fillStyle = P.black; for (const e of [-1, 1]) { c.beginPath(); c.arc(e * 6, -68.3, 1.35, 0, 7); c.fill(); }
        if (r === 12) { fill(hair, () => { c.moveTo(-14, -62); c.bezierCurveTo(-13, -40, -4, -37, 0, -35); c.bezierCurveTo(4, -37, 13, -40, 14, -62); c.bezierCurveTo(8, -54, 4, -58, 0, -57); c.bezierCurveTo(-4, -58, -8, -54, -14, -62); }); }
        if (r === 10) fill(ink, () => { c.moveTo(-20, -77); c.lineTo(20, -77); c.lineTo(24, -84); c.bezierCurveTo(14, -98, -18, -96, -22, -84); }); else { fill(P.gold, () => { c.moveTo(-19, -76); c.lineTo(-23, -95); c.lineTo(-11, -86); c.lineTo(0, r === 12 ? -102 : -98); c.lineTo(11, -86); c.lineTo(23, -95); c.lineTo(19, -76); }); c.fillStyle = ink; for (const [a, b] of [[-23, -96], [0, r === 12 ? -103 : -99], [23, -96]]) { c.beginPath(); c.arc(a, b, 2.6, 0, 7); c.fill(); } }
        if (r === 10) { c.strokeStyle = P.gold; c.lineWidth = 2.4; c.beginPath(); c.moveTo(18, -86); c.quadraticCurveTo(34, -100, 40, -86); c.stroke(); }
        // attribute: sceptre, rose or halberd
        c.strokeStyle = second; c.lineWidth = 3.2; c.beginPath(); c.moveTo(-44, 12); c.lineTo(-44, -74); c.stroke(); if (r === 12) fill(P.gold, () => { c.arc(-44, -80, 6.5, 0, 7); }); else if (r === 11) for (let k = 0; k < 5; k++) fill(ink, () => { c.arc(-44 + Math.cos(k * 1.257) * 5, -78 + Math.sin(k * 1.257) * 5, 4.6, 0, 7); }); else fill(P.line, () => { c.moveTo(-44, -92); c.lineTo(-36, -76); c.lineTo(-44, -68); c.lineTo(-52, -76); });
        c.fillStyle = ink; suit(c, s, 42, -80, 10); c.restore();
    }
    c.restore(); c.strokeStyle = P.gold; c.lineWidth = 2.5; c.strokeRect(x0, y0, W, H); c.lineWidth = 1; c.strokeRect(x0 + 5, y0 + 5, W - 10, H - 10); c.beginPath(); c.moveTo(x0, h / 2); c.lineTo(x0 + W, h / 2); c.stroke();
}
export function corner(c, w, h, text, color, draw) { for (const t of [0, 1]) { c.save(); if (t) { c.translate(w, h); c.rotate(Math.PI); } c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${w * (text.length > 1 ? 0.19 : 0.21)}px "Palatino Linotype", Georgia, serif`; c.save(); c.translate(w * 0.125, h * 0.095); if (text.length > 1) c.scale(0.78, 1); c.fillText(text, 0, 0); c.restore(); draw?.(c); c.restore(); } }
export function paintCard(c, w, h, card, theme) {
    const P = paper(theme), r = card % 13, s = Math.floor(card / 13) % 4, ink = s === 1 || s === 2 ? P.red : P.black; base(c, w, h, P); c.strokeStyle = P.line; c.globalAlpha = 0.35; c.lineWidth = 1.5; c.strokeRect(w * 0.025, w * 0.025, w * 0.95, h - w * 0.05); c.globalAlpha = 1;
    corner(c, w, h, RANKS[r], ink, k => suit(k, s, w * 0.125, h * 0.215, w * 0.062)); c.fillStyle = ink;
    if (r === 12) { suit(c, s, w / 2, h / 2, w * 0.22); c.strokeStyle = P.gold; c.lineWidth = 2; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12; c.beginPath(); c.ellipse(w / 2 + Math.cos(a) * w * 0.31, h / 2 + Math.sin(a) * w * 0.31, w * 0.045, w * 0.018, a, 0, 7); c.stroke(); } c.beginPath(); c.arc(w / 2, h / 2, w * 0.365, 0, 7); c.stroke(); }
    else if (r > 8) court(c, w, h, r + 1 === 10 ? 10 : r + 1, s, P);
    else for (const [a, b] of PIPS[r + 2]) { c.save(); c.translate(w / 2 + a * w * 0.175, h / 2 + b * h * 0.115); if (b > 0) c.rotate(Math.PI); suit(c, s, 0, 0, w * 0.083); c.restore(); }
}
/** Engine-turned ornament for the card backs. */
export function paintBack(c, w, h, theme) {
    const [bg, deep, line, gold] = theme.id === 'orbital' ? ['#0a2036', '#04101e', '#38c9f0', '#ff6bb0'] : theme.id === 'palazzo' ? ['#174434', '#0a241b', '#d3b25e', '#efd58c'] : ['#6d1f1c', '#3c0d0d', '#d1a258', '#efcb87'];
    c.fillStyle = theme.id === 'orbital' ? '#04101e' : '#f4ead3'; c.fillRect(0, 0, w, h); const m = w * 0.055; const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, h * 0.6); g.addColorStop(0, bg); g.addColorStop(1, deep); c.fillStyle = g; c.beginPath(); c.roundRect(m, m, w - 2 * m, h - 2 * m, w * 0.035); c.fill(); c.save(); c.clip(); c.strokeStyle = line; c.lineWidth = Math.max(0.7, w * 0.0035); c.globalAlpha = 0.42;
    const d = w * 0.085; for (let i = -12; i < 24; i++) { c.beginPath(); c.moveTo(i * d, 0); c.lineTo(i * d + h, h); c.stroke(); c.beginPath(); c.moveTo(i * d + w * 0.1, 0); c.lineTo(i * d + w * 0.1 - h, h); c.stroke(); } c.globalAlpha = 1; c.fillStyle = g; c.beginPath(); c.arc(w / 2, h / 2, w * 0.31, 0, 7); c.fill();
    for (const [R, r, k, col] of [[0.3, 0.1, 18, gold], [0.2, 0.09, 14, line], [0.11, 0.05, 10, gold]]) { c.strokeStyle = col; c.beginPath(); for (let i = 0; i <= 720; i++) { const a = i * Math.PI / 360, q = (R - r + r * Math.cos(k * a)) * w; c[i ? 'lineTo' : 'moveTo'](w / 2 + Math.cos(a) * q, h / 2 + Math.sin(a) * q); } c.stroke(); }
    for (const [x, y] of [[0.17, 0.12], [0.83, 0.12], [0.17, 0.88], [0.83, 0.88]]) { c.strokeStyle = gold; for (const q of [0.075, 0.05]) { c.beginPath(); for (let i = 0; i <= 120; i++) { const a = i * Math.PI / 60, z = q * w * (0.75 + 0.25 * Math.cos(6 * a)); c[i ? 'lineTo' : 'moveTo'](x * w + Math.cos(a) * z, y * h + Math.sin(a) * z); } c.stroke(); } }
    c.restore(); c.strokeStyle = gold; c.lineWidth = w * 0.008; c.beginPath(); c.roundRect(m * 1.6, m * 1.6, w - 3.2 * m, h - 3.2 * m, w * 0.025); c.stroke();
}
export const playingCard = (theme, card) => cardObject(theme, `card:${card % 52}`, (c, w, h) => paintCard(c, w, h, card % 52, theme));

/** Oval gaming table: cloth in a turned wooden rail with a padded edge. */
export function cardTable(view, { w = 15, d = 9.4, cloth = 'felt', pitch = 0.98, h = 0.6, corner: r = null, margin } = {}) {
    view.stage.setup({ w: w + 1.4, d: d + 1.2, h, pitch, floor: -0.5, margin: { top: 0.05, bottom: 0.045, x: 0.02, ...margin } }); const q = r ?? Math.min(w, d) * 0.34;
    const round = o => { const pts = [], x = w / 2 + o, y = d / 2 + o, k = Math.max(0.05, q + o), N = 22; for (const [cx, cy, a0] of [[x - k, -y + k, -0.5], [x - k, y - k, 0], [-x + k, y - k, 0.5], [-x + k, -y + k, 1]]) for (let i = 0; i <= N; i++) { const a = (a0 + i / N / 2) * Math.PI; pts.push(new THREE.Vector2(cx + Math.cos(a) * k, cy + Math.sin(a) * k)); } return pts; };
    const outline = o => new THREE.Shape(round(o));
    const plate = new THREE.Mesh(kit.boxUV(new THREE.ShapeGeometry(outline(0)).rotateX(-Math.PI / 2), { scale: 4 }), view.mat(cloth)); plate.receiveShadow = true; view.add(plate);
    const ringOf = (a, b, height, y, role, bevel) => { const s = outline(b); s.holes.push(new THREE.Path(round(a).reverse())); const m = kit.slab(s, height, view.mat(role), { bevel, curve: 20, scale: 9 }); m.position.y = y; return view.add(m); };
    ringOf(-0.02, 0.09, 0.14, -0.05, 'accent', 0.03); ringOf(0.07, 0.62, 0.72, -0.5, 'rail', 0.12);
    const inlay = round(-0.42); view.add(kit.flat(inlay.map((p, i) => { const n = inlay[(i + 1) % inlay.length]; return kit.strip([p.x, -p.y], [n.x, -n.y], 0.022, 0.006); }), view.mat('lineLight'))); return { w, d };
}

const CHIP = [[1, '#e9e1d0'], [5, '#a5261f'], [25, '#2f6b45'], [100, '#22252b'], [500, '#5b2f7d'], [1000, '#b8892f'], [5000, '#1f4d7a'], [25000, '#7a4a21'], [100000, '#c05a8a']];
/** Stacks of chips worth `amount`. */
export function chips(theme, amount, { r = 0.2, max = 12 } = {}) {
    const group = new THREE.Group(); let rest = Math.max(0, Math.round(amount)), list = []; for (let i = CHIP.length - 1; i >= 0; i--) { const n = Math.floor(rest / CHIP[i][0]); rest -= n * CHIP[i][0]; for (let k = 0; k < Math.min(n, 14); k++) list.push(i); } list = list.slice(0, max * 4); const per = Math.max(5, Math.ceil(list.length / Math.ceil(list.length / max || 1)));
    list.forEach((i, k) => {
        const stack = Math.floor(k / per), level = k % per, mat = printed(theme, `chip:${i}`, 128, 128, (c, w) => { c.fillStyle = CHIP[i][1]; c.fillRect(0, 0, w, w); c.translate(w / 2, w / 2); c.fillStyle = '#f5ecd8'; for (let j = 0; j < 8; j++) { c.save(); c.rotate(j * Math.PI / 4); c.fillRect(-7, -64, 14, 17); c.restore(); } c.beginPath(); c.arc(0, 0, 40, 0, 7); c.fillStyle = 'rgba(255,255,255,.16)'; c.fill(); c.strokeStyle = '#e6c884'; c.lineWidth = 2; c.stroke(); c.fillStyle = i ? '#fff4da' : '#4b3524'; c.font = `700 ${CHIP[i][0] > 999 ? 22 : 30}px Georgia`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(CHIP[i][0] > 999 ? `${CHIP[i][0] / 1000}K` : CHIP[i][0], 0, 2); });
        const m = kit.solid(kit.once(`chip:${r}`, () => { const g = new THREE.CylinderGeometry(r, r, 0.052, 32); const u = g.attributes.uv, p = g.attributes.position; for (let j = 0; j < u.count; j++) { const a = p.getX(j) / r, b = p.getZ(j) / r, q = Math.abs(g.attributes.normal.getY(j)) > 0.5 ? 0.5 : 0.47; u.setXY(j, 0.5 + a * q, 0.5 + b * q); } return g; }), mat);
        m.position.set((stack - (Math.ceil(list.length / per) - 1) / 2) * r * 2.12 + Math.sin(k * 7) * 0.008, 0.026 + level * 0.054, Math.cos(k * 5) * 0.008); m.rotation.y = k * 0.7; group.add(m);
    }); return group;
}
export { SUITS };
