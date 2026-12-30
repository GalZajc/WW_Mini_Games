import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window = { api: { onMobileEvent() {} } };
const { MobileControllerManager, tiltBetween } = await import('../renderer/core/MobileControllerManager.js');
const D = Math.PI / 180, rot = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = v[0] * k[0] + v[1] * k[1] + v[2] * k[2], x = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]]; return v.map((q, i) => q * c + x[i] * s + k[i] * d * (1 - c)); };
/** The two conventions the phone may send: the Android app (beta within ±90°) and browsers (gamma within ±90°). */
const android = u => ({ beta: Math.asin(Math.max(-1, Math.min(1, u[1]))) / D, gamma: Math.atan2(-u[0], u[2]) / D });
const browser = u => { const s = u[2] < 0 ? -1 : 1, g = Math.atan2(-u[0] * s, u[2] * s); return { beta: Math.atan2(u[1], s * Math.hypot(u[0], u[2])) / D, gamma: g / D }; };
const POSES = { flat: [0, 0, 1], slanted: [0, Math.sin(50 * D), Math.cos(50 * D)], upright: [0, 1, 0], 'past upright': [0, Math.sin(100 * D), Math.cos(100 * D)], landscape: [1, 0, 0] };
const axes = up => { const h = Math.abs(up[0]) < 0.9 ? [1, 0, 0] : [0, 0, -1], d = h[0] * up[0] + h[1] * up[1] + h[2] * up[2], q = h.map((v, i) => v - d * up[i]), l = Math.hypot(...q); return q.map(v => v / l); };

for (const [name, up] of Object.entries(POSES)) for (const [kind, angles] of Object.entries({ android, browser })) test(`a 20° tilt measures 20° in every direction: ${name}, ${kind}`, () => {
    const a = axes(up); let last = null; for (let i = 0; i <= 72; i++) { const k = rot(a, up, i * 5 * D), t = tiltBetween(angles(up), angles(rot(up, k, 20 * D))); assert.ok(Math.abs(Math.hypot(t.x, t.y) - 20) < 1e-6, `${i * 5}°: ${Math.hypot(t.x, t.y)}`); if (last) assert.ok(Math.hypot(t.x - last.x, t.y - last.y) < 2.2, 'no jumps between neighbouring directions'); last = t; }
});
test('the old difference of angles failed when upright, the new one does not', () => {
    const up = POSES.upright, wrap = v => ((v + 540) % 360) - 180, n = android(up); let worst = 0; for (let i = 0; i < 72; i++) { const o = android(rot(up, rot([1, 0, 0], up, i * 5 * D), 20 * D)); worst = Math.max(worst, Math.abs(Math.hypot(wrap(o.gamma - n.gamma), wrap(o.beta - n.beta)) - 20)); } assert.ok(worst > 100, `old error ${worst}°`);
});
test('a flat phone keeps its familiar reading and old calibrations still work', () => {
    const t = tiltBetween({ beta: 0, gamma: 0 }, { beta: 0, gamma: 12 }); assert.ok(Math.abs(t.x - 12) < 1e-9 && Math.abs(t.y) < 1e-9); const m = new MobileControllerManager(), old = { neutral: { beta: 40, gamma: 0 }, forward: { x: 0, y: -20 }, right: { x: 25, y: 0 } };
    const f = m.getMappedTilt({ orientation: { beta: 20, gamma: 0 } }, old), r = m.getMappedTilt({ orientation: { beta: 40, gamma: 25 } }, old); assert.ok(Math.abs(f.y - 1) < 1e-6 && Math.abs(f.x) < 1e-6); assert.ok(Math.abs(r.x - 1) < 1e-6 && Math.abs(r.y) < 1e-6);
    assert.equal(m.getMappedTilt({ orientation: { beta: -24, gamma: 0 } }).y, 1, 'top edge down means forward');
});
test('acceleration follows the room, not the phone', () => { const m = new MobileControllerManager(); for (const [name, up] of Object.entries(POSES)) { const o = android(up), a = up.map(v => v * 7), r = m.getMotion({ orientation: o, motion: { acceleration: { x: a[0], y: a[1], z: a[2] } } }, null, o).accel; assert.ok(Math.abs(r.up - 7) < 1e-6 && Math.abs(r.right) < 1e-6 && Math.abs(r.forward) < 1e-6, name); } });
test('sideways and depth movements keep their direction while the upright phone leans', () => {
    const m = new MobileControllerManager(), n = android([0, 1, 0]); for (const lean of [-0.5, -0.1, 0, 0.1, 0.5]) { const up = [-Math.sin(lean), Math.cos(lean), 0], right = [Math.cos(lean), Math.sin(lean), 0], shot = a => ({ orientation: android(up), motion: { acceleration: { x: a[0], y: a[1], z: a[2] } } });
        const r = m.getMotion(shot(right.map(v => v * 5)), null, n), f = m.getMotion(shot([0, 0, -5]), null, n); assert.ok(Math.abs(r.accel.right - 5) < 1e-6 && Math.abs(r.accel.up) < 1e-6 && Math.abs(r.accel.forward) < 1e-6); assert.ok(Math.abs(f.accel.forward - 5) < 1e-6 && Math.abs(f.accel.right) < 1e-6); assert.ok(Math.abs(r.tilt.right - lean) < 1e-6 && Math.abs(r.tilt.forward) < 1e-6); }
});
