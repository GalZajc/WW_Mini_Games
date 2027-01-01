/** Backgrounds of the 2D games: five forests in layers that repeat sideways without a seam. The pictures come from tools/models/strips.py. */
export const FORESTS = Object.freeze(['autumn', 'blossom', 'summer', 'jungle', 'winter']);

/** Top of each strip in heights of the picture, and how fast it moves with the camera sideways and upwards. */
const LAYERS = Object.freeze([['far', 0, 0.1, 0.16], ['mid', 0, 0.34, 0.5], ['near', 0.66, 1, 1]]), WIDE = 3.2, GROUND = 0.84;
const FADE = 0.12; // the last part of every stage in which the next forest appears
/** What is in the air: number on a plain and a strong computer, size in heights, speed down and sideways in heights per second, colours. */
const AIR = Object.freeze({
    autumn: { n: [34, 110], size: 0.0095, fall: 0.055, wind: 0.05, kind: 'leaf', colours: ['#e0561c', '#f09a24', '#f7c63c', '#b8341c'] }, blossom: { n: [38, 130], size: 0.0062, fall: 0.04, wind: 0.045, kind: 'leaf', colours: ['#ffb3d1', '#ffd6e7', '#fff2f8'] },
    summer: { n: [16, 60], size: 0.0028, fall: -0.008, wind: 0.02, kind: 'dust', colours: ['#fffbe0'] }, jungle: { n: [16, 70], size: 0.003, fall: 0.006, wind: 0.015, kind: 'dust', colours: ['#f2ffd0'] }, winter: { n: [70, 260], size: 0.0038, fall: 0.075, wind: 0.03, kind: 'dust', colours: ['#ffffff'] },
});
const RAYS = Object.freeze({ autumn: 'rgba(255,214,140,.5)', blossom: 'rgba(255,240,225,.34)', summer: 'rgba(255,250,215,.36)', jungle: 'rgba(240,255,205,.5)', winter: 'rgba(255,225,200,.28)' });

const kept = new Map(), hash = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
/** The pictures of a forest, scaled once to the height h; null until they have been read. */
function forest(name, h) {
    let f = kept.get(name); if (!f) { f = { raw: {}, left: 4, used: 0 }; kept.set(name, f); for (const l of ['sky', 'far', 'mid', 'near']) { const i = new Image(); i.onload = () => { f.raw[l] = i; f.left--; }; i.src = new URL(`../assets/forests/${name}-${l}.webp`, import.meta.url).href; } }
    f.used = performance.now(); if (f.left) return null; if (f.h === h) return f.ready;
    const scaled = (i, w, q) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(q)); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, c.width, c.height); return c; };
    f.h = h; f.ready = { sky: f.raw.sky }; for (const [l] of LAYERS) { const i = f.raw[l], w = WIDE * h; f.ready[l] = scaled(i, w, w * i.height / i.width); }
    for (const [other, g] of kept) if (g.h && performance.now() - g.used > 20000) { kept.get(other).h = 0; g.ready = null; } return f.ready; // only the forests in use stay in memory at full size
}
function paint(c, w, h, name, L, { x, lift, t, shift, near, better }) {
    const k = Math.max(w / L.sky.width, h / L.sky.height), sw = L.sky.width * k, sh = L.sky.height * k; c.drawImage(L.sky, (w - sw) / 2, h - sh + lift * 0.02, sw, sh + 1); if (lift > 0) c.drawImage(L.sky, 0, 0, L.sky.width, 2, 0, 0, w, Math.max(0, h - sh + lift * 0.02) + 1);
    for (const [l, top, along, up] of LAYERS) {
        if (l === 'near' && !near) continue; const i = L[l], y = Math.round((top + shift) * h + lift * up); if (y > h) continue; let from = -(((x * along) % i.width + i.width) % i.width); for (from = Math.round(from); from < w; from += i.width) c.drawImage(i, from, y);
        if (better && l === 'mid') rays(c, w, h, name, t, lift);
    }
    air(c, w, h, AIR[name], t, x, lift, better);
}
function rays(c, w, h, name, t, lift) {
    c.save(); c.globalCompositeOperation = 'screen'; c.translate(w * 0.72, -h * 0.25 + lift * 0.1); for (let i = 0; i < 7; i++) { const a = 0.35 + i * 0.16 + 0.03 * Math.sin(t * 0.13 + i * 2), wide = h * (0.05 + 0.05 * hash(i)), g = c.createLinearGradient(0, h * 0.2, 0, h * 1.25); g.addColorStop(0, RAYS[name]); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.rotate(a); c.globalAlpha = 0.34 + 0.2 * Math.sin(t * 0.4 + i * 1.7); c.fillStyle = g; c.beginPath(); c.moveTo(-wide * 0.3, 0); c.lineTo(wide * 0.3, 0); c.lineTo(wide * 1.6, h * 1.4); c.lineTo(-wide * 1.6, h * 1.4); c.fill(); c.restore(); } c.restore();
}
function air(c, w, h, A, t, x, lift, better) {
    const n = A.n[better ? 1 : 0], wrap = (v, m) => ((v % m) + m) % m, W = w + h * 0.1, H = h * 1.1; c.save();
    for (let i = 0; i < n; i++) {
        const deep = 0.45 + 0.9 * hash(i + 3), px = wrap(hash(i) * W - A.wind * h * t * deep - x * 0.5 * deep + h * 0.03 * Math.sin(t * 0.9 + i), W) - h * 0.05, py = wrap(hash(i + 90) * H + A.fall * h * t * deep + lift * 0.6 * deep, H) - h * 0.05, s = A.size * h * deep; c.fillStyle = A.colours[i % A.colours.length];
        if (A.kind === 'dust') { c.globalAlpha = 0.35 + 0.45 * hash(i + 7); c.beginPath(); c.arc(px, py, s, 0, 6.3); c.fill(); } else { const turn = t * (0.7 + hash(i + 40)) + i; c.globalAlpha = 0.92; c.save(); c.translate(px, py); c.rotate(turn); c.scale(1, 0.25 + 0.75 * Math.abs(Math.sin(turn * 1.3))); c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * 0.85, s, 0); c.quadraticCurveTo(0, s * 0.85, -s, 0); c.fill(); c.restore(); }
    } c.restore();
}
/** Turf of the same forest below a road: fills the picture from `top` down; the caller clips it. */
export function verge(c, w, h, { x = 0, stage = 0, top = 0.8 * h } = {}) {
    const i = Math.floor(stage), n = FORESTS.length, f = Math.max(0, Math.min(1, (stage - i - 1 + FADE) / FADE)); c.save();
    for (const [k, a] of [[i, 1], [i + 1, f * f * (3 - 2 * f)]]) { const L = a > 0 && forest(FORESTS[((k % n) + n) % n], Math.round(h)); if (!L) continue; const p = L.near, from = p.height * 0.42; c.globalAlpha = a; for (let q = Math.round(-(((x % p.width) + p.width) % p.width)); q < w; q += p.width) c.drawImage(p, 0, from, p.width, p.height - from, q, top, p.width, h - top + 1); }
    c.restore();
}
let second = null;
/** Draws the forests. x: camera in pixels; lift: how far it has risen; t: seconds; stage: grows with the way, every whole number is another forest; near: with the meadow in front. */
export function forests(c, w, h, { x = 0, lift = 0, t = 0, stage = 0, ground = GROUND, near = true, better = false } = {}) {
    w = Math.round(w); h = Math.round(h); const i = Math.floor(stage), name = FORESTS[((i % FORESTS.length) + FORESTS.length) % FORESTS.length], next = FORESTS[(((i + 1) % FORESTS.length) + FORESTS.length) % FORESTS.length], part = stage - i, L = forest(name, h), look = { x, lift, t, shift: ground - GROUND, near, better };
    if (!L) { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#9cc0d8'); g.addColorStop(0.7, '#f4d3a2'); g.addColorStop(1, '#b98a3a'); c.fillStyle = g; c.fillRect(0, 0, w, h); return; }
    paint(c, w, h, name, L, look); if (stage && part > 0.6) { const M = forest(next, h), f = Math.min(1, (part - 1 + FADE) / FADE); if (M && f > 0) { second ||= document.createElement('canvas'); if (second.width !== w || second.height !== h) { second.width = w; second.height = h; } paint(second.getContext('2d'), w, h, next, M, look); c.save(); c.globalAlpha = f * f * (3 - 2 * f); c.drawImage(second, 0, 0); c.restore(); } }
}
