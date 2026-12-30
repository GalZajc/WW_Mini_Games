/**
 * Billiard physics in ball radii-free SI-like units (metres, seconds): sliding, rolling and
 * spinning cloth friction, inelastic ball contacts with throw, cushions with side spin, pockets.
 */
export const BALL = 0.028575, G = 9.81;
export const CLOTH = { slide: 0.2, roll: 0.011, spin: 0.045, ball: 0.955, contact: 0.05, cushion: 0.84, cushionGrip: 0.17 };
const STEP = 1 / 480;

/** Table: playing surface w x h (centre 0,0) with six pockets; `scale` widens the pockets. */
export function makeTable({ w = 2.54, h = 1.27, pocket = 1 } = {}) {
    const x = w / 2, y = h / 2, r = 0.058 * pocket, m = 0.052 * pocket;
    const pockets = [[-x - r * 0.28, -y - r * 0.28, r * 1.05], [0, -y - r * 0.72, r], [x + r * 0.28, -y - r * 0.28, r * 1.05], [-x - r * 0.28, y + r * 0.28, r * 1.05], [0, y + r * 0.72, r], [x + r * 0.28, y + r * 0.28, r * 1.05]].map(([a, b, c]) => ({ x: a, y: b, r: c }));
    const c = r * 1.32, jaw = 0.05 * pocket, walls = []; // cushion noses and the angled jaws beside each mouth
    const add = (x1, y1, x2, y2) => { const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy); let nx = -dy / l, ny = dx / l; if (nx * -(x1 + x2) + ny * -(y1 + y2) < 0) { nx = -nx; ny = -ny; } walls.push({ x1, y1, x2, y2, nx, ny, l, tx: dx / l, ty: dy / l }); };
    for (const s of [-1, 1]) { add(-x + c, s * y, -m, s * y); add(m, s * y, x - c, s * y); add(s * x, -y + c, s * x, y - c); add(-m, s * y, -m * 0.72, s * (y + jaw)); add(m, s * y, m * 0.72, s * (y + jaw)); for (const t of [-1, 1]) { add(t * (x - c), s * y, t * (x - c + jaw), s * (y + jaw)); add(t * x, s * (y - c), t * (x + jaw), s * (y - c + jaw)); } }
    return { w, h, pocket, pockets, walls };
}

/** balls: [{ id, x, y, in }]; shot: { angle, speed, side (-1..1 left/right), top (-1..1) }. Returns events and, with `record`, the path. */
export function simulate(table, balls, shot, { record = false, limit = 25 } = {}) {
    const R = BALL, b = balls.map(o => ({ id: o.id, x: o.x, y: o.y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, on: !o.in, move: false })), cue = b.find(o => o.id === 0), events = [], frames = [];
    const c = Math.cos(shot.angle), s = Math.sin(shot.angle); cue.vx = c * shot.speed; cue.vy = s * shot.speed; const w = shot.speed / R * 1.25; cue.wx = -s * w * (shot.top || 0); cue.wy = c * w * (shot.top || 0); cue.wz = -(shot.side || 0) * w; cue.move = true;
    let t = 0, frame = 0; const active = b.filter(o => o.on);
    const snap = () => frames.push(b.map(o => o.on ? [o.x, o.y, o.wx, o.wy, o.wz] : null));
    if (record) snap();
    while (t < limit) {
        let moving = false; t += STEP;
        for (const o of active) {
            if (!o.on || !o.move) continue;
            // Contact point velocity: v + w x (0,0,-R)
            const ux = o.vx - R * o.wy, uy = o.vy + R * o.wx, u = Math.hypot(ux, uy);
            if (u > 0.004) { const a = CLOTH.slide * G * STEP, f = Math.min(a, u * 2 / 7) / u; o.vx -= ux * f; o.vy -= uy * f; const k = 5 / (2 * R); o.wy += ux * f * k; o.wx -= uy * f * k; }
            else { const v = Math.hypot(o.vx, o.vy), d = CLOTH.roll * G * STEP; if (v <= d) { o.vx = o.vy = 0; o.wx = o.wy = 0; } else { o.vx -= o.vx / v * d; o.vy -= o.vy / v * d; o.wy = o.vx / R; o.wx = -o.vy / R; } }
            const z = CLOTH.spin * G / R * STEP * 1.1; o.wz = Math.abs(o.wz) <= z ? 0 : o.wz - Math.sign(o.wz) * z;
            o.x += o.vx * STEP; o.y += o.vy * STEP; if (o.vx || o.vy) moving = true; else if (!o.wz) o.move = false; else moving = moving || Math.abs(o.wz) > 8;
        }
        for (let i = 0; i < active.length; i++) {
            const p = active[i]; if (!p.on) continue;
            for (let j = i + 1; j < active.length; j++) {
                const q = active[j]; if (!q.on || (!p.move && !q.move)) continue; const dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy; if (d2 >= 4 * R * R || d2 === 0) continue;
                const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, over = (2 * R - d) / 2; p.x -= nx * over; p.y -= ny * over; q.x += nx * over; q.y += ny * over; const vn = (p.vx - q.vx) * nx + (p.vy - q.vy) * ny; if (vn <= 0) continue;
                const J = vn * (1 + CLOTH.ball) / 2; p.vx -= J * nx; p.vy -= J * ny; q.vx += J * nx; q.vy += J * ny;
                const vt = (p.vx - q.vx) * -ny + (p.vy - q.vy) * nx + R * (p.wz + q.wz), F = Math.sign(vt) * Math.min(CLOTH.contact * J, Math.abs(vt) / 7); p.vx += ny * F; p.vy -= nx * F; q.vx -= ny * F; q.vy += nx * F; const dw = 2.5 * F / R; p.wz -= dw; q.wz -= dw; // throw
                if (events.length < 400) events.push({ t, kind: 'ball', a: p.id, b: q.id, v: vn }); p.move = q.move = true;
            }
            if (!p.move) continue;
            const ax = Math.abs(p.x) + R, ay = Math.abs(p.y) + R;
            if (ax > table.w / 2 || ay > table.h / 2) {
                for (const l of table.walls) {
                    const rx = p.x - l.x1, ry = p.y - l.y1, along = Math.max(0, Math.min(l.l, rx * l.tx + ry * l.ty)), px = p.x - l.x1 - along * l.tx, py = p.y - l.y1 - along * l.ty, d = Math.hypot(px, py); let nx = l.nx, ny = l.ny, gap = px * nx + py * ny;
                    if (along <= 0 || along >= l.l) { if (d >= R || d === 0) continue; nx = px / d; ny = py / d; gap = d; } else if (gap >= R || gap < -R * 1.5) continue;
                    p.x += nx * (R - gap); p.y += ny * (R - gap); const vn = p.vx * nx + p.vy * ny; if (vn >= 0) continue;
                    const e = CLOTH.cushion - Math.min(0.22, -vn * 0.045), J = -vn * (1 + e); p.vx += J * nx; p.vy += J * ny; const tx = -ny, ty = nx, vt = p.vx * tx + p.vy * ty + R * -p.wz * -1, F = -Math.sign(vt) * Math.min(CLOTH.cushionGrip * J, Math.abs(vt) * 2 / 7); p.vx += tx * F; p.vy += ty * F; p.wz += F * 2.5 / R; p.wx *= 0.75; p.wy *= 0.75;
                    if (events.length < 400) events.push({ t, kind: 'rail', a: p.id, v: -vn });
                }
                for (const k of table.pockets) if ((p.x - k.x) ** 2 + (p.y - k.y) ** 2 < k.r * k.r) { p.on = false; p.move = false; events.push({ t, kind: 'pocket', a: p.id, x: k.x, y: k.y }); }
                if (p.on && (Math.abs(p.x) > table.w / 2 + 0.12 || Math.abs(p.y) > table.h / 2 + 0.12)) { const k = table.pockets.reduce((a, o) => Math.hypot(p.x - o.x, p.y - o.y) < Math.hypot(p.x - a.x, p.y - a.y) ? o : a); p.on = false; events.push({ t, kind: 'pocket', a: p.id, x: k.x, y: k.y }); }
            }
        }
        if (record && ++frame % 8 === 0) snap(); if (!moving) break;
    }
    if (record) snap();
    return { balls: b.map(o => ({ id: o.id, x: o.x, y: o.y, in: !o.on })), events, frames, time: t };
}
