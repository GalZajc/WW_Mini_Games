/** Jointed 2D person drawn in metres (y upwards); shared by the swinging games. */
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** Middle joint of a two-bone limb; `side` chooses which way it bends. */
export function joint(a, b, l1, l2, side = 1) {
    const dx = b.x - a.x, dy = b.y - a.y, d = clamp(Math.hypot(dx, dy), Math.abs(l1 - l2) + 1e-4, l1 + l2 - 1e-4), k = Math.hypot(dx, dy) || 1, ux = dx / k, uy = dy / k;
    const m = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - m * m)) * side; return { x: a.x + ux * m - uy * h, y: a.y + uy * m + ux * h };
}
/** End point of a limb that cannot reach farther than its bones. */
const reach = (a, b, l) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); return d <= l ? b : { x: a.x + dx * l / d, y: a.y + dy * l / d }; };

function limb(c, points, widths, colour, shade) {
    c.lineCap = c.lineJoin = 'round'; const [a, b, e] = points;
    for (const [grow, tint] of [[0.034, shade], [0, colour]]) { c.strokeStyle = tint; c.lineWidth = widths[0] + grow; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); c.lineWidth = widths[1] + grow; c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(e.x, e.y); c.stroke(); }
}
/**
 * pose: { hip, angle (of the trunk from the vertical), hands: [p, p], feet: [p, p], face: 1 | -1, hair: {x, y} }
 * look: { skin, skinDark, hair, top (or null), pants, shoes (or null), wild }
 */
export function drawFigure(c, pose, look, height = 1.72) {
    const k = height / 1.72, { hip, angle, face = 1 } = pose, up = { x: -Math.sin(angle), y: Math.cos(angle) }, side = { x: up.y * face, y: -up.x * face }, at = (u, v) => ({ x: hip.x + up.x * u * k + side.x * v * k, y: hip.y + up.y * u * k + side.y * v * k });
    const neck = at(0.5, 0), shoulder = at(0.44, 0.01), head = at(0.66, 0.035), arm = 0.29 * k, thigh = 0.42 * k, shin = 0.43 * k, W = k;
    const hands = pose.hands.map(p => reach(shoulder, p, arm * 2 - 1e-3)), feet = pose.feet.map(p => reach(hip, p, thigh + shin - 1e-3));
    const drawArm = (p, back) => { const e = joint(shoulder, p, arm, arm, -face * (pose.elbow ?? 1)); limb(c, [shoulder, e, p], [0.1 * W, 0.082 * W], back ? look.skinDark : look.skin, look.line); if (look.top) { c.strokeStyle = back ? look.topDark : look.top; c.lineWidth = 0.125 * W; c.beginPath(); c.moveTo(shoulder.x, shoulder.y); c.lineTo(shoulder.x + (e.x - shoulder.x) * 0.62, shoulder.y + (e.y - shoulder.y) * 0.62); c.stroke(); } c.fillStyle = back ? look.skinDark : look.skin; c.beginPath(); c.arc(p.x, p.y, 0.055 * W, 0, TAU); c.fill(); };
    const drawLeg = (p, back) => { const e = joint(hip, p, thigh, shin, face); limb(c, [hip, e, p], [0.15 * W, 0.105 * W], look.wild ? (back ? look.skinDark : look.skin) : (back ? look.pantsDark : look.pants), look.line); const a = Math.atan2(p.y - e.y, p.x - e.x) + Math.PI / 2 * face; c.strokeStyle = look.shoes || (back ? look.skinDark : look.skin); c.lineWidth = 0.085 * W; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + Math.cos(a) * 0.15 * W, p.y + Math.sin(a) * 0.15 * W); c.stroke(); };
    drawArm(hands[1], true); drawLeg(feet[1], true); drawLeg(feet[0], false);
    // Trunk: broad chest, narrow waist.
    const body = [at(0.02, -0.1), at(0.2, -0.105), at(0.42, -0.14), at(0.52, -0.05), at(0.52, 0.06), at(0.4, 0.15), at(0.2, 0.1), at(0.0, 0.1)]; c.beginPath(); c.moveTo((body[7].x + body[0].x) / 2, (body[7].y + body[0].y) / 2); body.forEach((p, i) => { const n = body[(i + 1) % 8]; c.quadraticCurveTo(p.x, p.y, (p.x + n.x) / 2, (p.y + n.y) / 2); }); c.closePath(); const g = c.createLinearGradient(...Object.values(at(0.25, -0.14)), ...Object.values(at(0.25, 0.15))); g.addColorStop(0, look.top ? look.topDark : look.skinDark); g.addColorStop(1, look.top || look.skin); c.fillStyle = g; c.fill(); c.strokeStyle = look.line; c.lineWidth = 0.017 * W; c.stroke();
    if (look.wild) { const flap = pose.hair || { x: 0, y: 0 }, tip = (u, v) => { const p = at(u, v); return { x: p.x - flap.x * 0.05, y: p.y - flap.y * 0.05 }; }; const f = [at(0.05, -0.13), at(0.05, 0.13), tip(-0.2, 0.17), tip(-0.12, 0.08), tip(-0.25, 0.03), tip(-0.14, -0.04), tip(-0.22, -0.13)]; c.beginPath(); f.forEach((p, i) => c[i ? 'lineTo' : 'moveTo'](p.x, p.y)); c.closePath(); c.fillStyle = look.pants; c.fill(); c.strokeStyle = look.line; c.stroke(); }
    c.strokeStyle = look.skinDark; c.lineWidth = 0.085 * W; c.beginPath(); c.moveTo(neck.x, neck.y); c.lineTo(head.x, head.y); c.stroke();
    const flow = pose.hair || { x: 0, y: 0 }, H = 0.125 * W; c.fillStyle = look.hair; c.beginPath(); const back = at(0.68, -0.1), end = { x: back.x - up.x * (look.wild ? 0.24 : 0.07) * k - flow.x * (look.wild ? 0.05 : 0.02), y: back.y - up.y * (look.wild ? 0.24 : 0.07) * k - flow.y * (look.wild ? 0.05 : 0.02) }, crown = at(0.82, -0.02); c.moveTo(crown.x, crown.y); c.quadraticCurveTo(back.x - side.x * 0.06, back.y - side.y * 0.06, end.x, end.y); const low = at(0.57, 0.0); c.quadraticCurveTo(low.x, low.y, head.x, head.y); c.fill();
    c.fillStyle = look.skin; c.strokeStyle = look.line; c.lineWidth = 0.015 * W; c.beginPath(); c.ellipse(head.x, head.y, H * 0.9, H * 1.06, angle, 0, TAU); c.fill(); c.stroke();
    c.save(); c.beginPath(); c.ellipse(head.x, head.y, H * 0.98, H * 1.14, angle, 0, TAU); c.clip(); c.fillStyle = look.hair; c.beginPath(); const h1 = at(0.7, 0.18), h2 = at(0.9, 0.12), h3 = at(0.9, -0.2), h4 = at(0.54, -0.2), h5 = at(0.62, -0.03); c.moveTo(h1.x, h1.y); for (const p of [h2, h3, h4, h5]) c.lineTo(p.x, p.y); const h6 = at(0.72, 0.03); c.quadraticCurveTo(h6.x, h6.y, h1.x, h1.y); c.fill(); c.restore();
    const eye = at(0.66, 0.095); c.fillStyle = '#20150f'; c.beginPath(); c.arc(eye.x, eye.y, 0.014 * W, 0, TAU); c.fill(); const nose = at(0.64, 0.152); c.fillStyle = look.skin; c.beginPath(); c.arc(nose.x, nose.y, 0.02 * W, 0, TAU); c.fill();
    if (look.wild) { const a = at(0.715, 0.13), b = at(0.70, -0.12); c.strokeStyle = '#a5301f'; c.lineWidth = 0.03 * W; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); }
    if (look.scarf) { const flap = pose.hair || { x: 0, y: 0 }, a = at(0.55, 0.06), b = at(0.53, -0.07), t = at(0.46, -0.24); c.strokeStyle = look.scarf; c.lineWidth = 0.06 * W; c.lineCap = 'round'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.quadraticCurveTo(b.x - flap.x * 0.02, b.y - flap.y * 0.02, t.x - flap.x * 0.04, t.y - flap.y * 0.04); c.stroke(); }
    if (look.hat) { const L = at(0.745, -0.2), R = at(0.725, 0.23), tl = at(0.9, -0.1), tr = at(0.89, 0.09), bl = at(0.75, -0.12), br = at(0.74, 0.125); c.fillStyle = look.hat; c.strokeStyle = look.line; c.lineWidth = 0.014 * W; c.beginPath(); c.moveTo(bl.x, bl.y); c.lineTo(tl.x, tl.y); c.lineTo(tr.x, tr.y); c.lineTo(br.x, br.y); c.closePath(); c.fill(); c.stroke(); c.strokeStyle = look.line; c.lineCap = 'round'; c.lineWidth = 0.052 * W; c.beginPath(); c.moveTo(L.x, L.y); c.lineTo(R.x, R.y); c.stroke(); c.strokeStyle = look.hat; c.lineWidth = 0.034 * W; c.stroke(); }
    drawArm(hands[0], false);
}
