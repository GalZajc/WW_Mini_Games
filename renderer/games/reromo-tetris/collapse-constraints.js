// Scalar specialization of Planck 1.5.0 Contact for our discrete polygon
// worlds. Copyright (c) Erin Catto, Ali Shakiba. MIT, vendor/planck/LICENSE.txt.
// Preserve the original point order, arithmetic grouping and warm impulses.
// Avoid copying vector scratch objects on every solver iteration.
import { Contact, ManifoldType, Settings } from './vendor/planck/dist/planck.mjs';

export function specializeContact(contact) {
    contact.solveVelocityConstraint = solveVelocity;
    contact.solvePositionConstraint = solvePosition;
}

function relativeSpeed(p, a, b, nx, ny) {
    const dx = b.v.x - b.w * p.rB.y - a.v.x + a.w * p.rA.y;
    const dy = b.v.y + b.w * p.rB.x - a.v.y - a.w * p.rA.x;
    return dx * nx + dy * ny;
}

function impulse(contact, p, a, b, x, y) {
    a.v.x -= contact.v_invMassA * x;
    a.v.y -= contact.v_invMassA * y;
    a.w -= contact.v_invIA * (p.rA.x * y - p.rA.y * x);
    b.v.x += contact.v_invMassB * x;
    b.v.y += contact.v_invMassB * y;
    b.w += contact.v_invIB * (p.rB.x * y - p.rB.y * x);
}

function solveVelocity(step) {
    const a = this.m_fixtureA.m_body.c_velocity, b = this.m_fixtureB.m_body.c_velocity;
    const nx = this.v_normal.x, ny = this.v_normal.y;
    for (let i = 0; i < this.v_pointCount; i++) {
        const p = this.v_points[i];
        const max = this.v_friction * p.normalImpulse;
        if (max === 0 && p.tangentImpulse === 0) continue;
        const speed = relativeSpeed(p, a, b, ny, -nx) - this.v_tangentSpeed;
        const next = Math.min(max, Math.max(-max, p.tangentImpulse + p.tangentMass * -speed));
        const change = next - p.tangentImpulse;
        p.tangentImpulse = next;
        impulse(this, p, a, b, change * ny, change * -nx);
    }
    if (this.v_pointCount !== 2 || !step.blockSolve) {
        for (let i = 0; i < this.v_pointCount; i++) {
            const p = this.v_points[i];
            const speed = relativeSpeed(p, a, b, nx, ny) - p.velocityBias;
            const next = Math.max(0, p.normalImpulse - p.normalMass * speed);
            const change = next - p.normalImpulse;
            p.normalImpulse = next;
            impulse(this, p, a, b, change * nx, change * ny);
        }
        return;
    }
    // Coupled two-point normal solve. Try both active, either endpoint,
    // then both separating, in exactly the original complementarity order.
    const p = this.v_points[0], q = this.v_points[1], k = this.v_K, m = this.v_normalMass;
    const u = relativeSpeed(p, a, b, nx, ny) - p.velocityBias
        - (k.ex.x * p.normalImpulse + k.ey.x * q.normalImpulse);
    const v = relativeSpeed(q, a, b, nx, ny) - q.velocityBias
        - (k.ex.y * p.normalImpulse + k.ey.y * q.normalImpulse);
    let x = -(m.ex.x * u + m.ey.x * v), y = -(m.ex.y * u + m.ey.y * v);
    if (!(x >= 0 && y >= 0)) {
        x = -p.normalMass * u;
        y = 0;
        if (!(x >= 0 && k.ex.y * x + v >= 0)) {
            x = 0;
            y = -q.normalMass * v;
            if (!(y >= 0 && k.ey.x * y + u >= 0)) {
                if (!(u >= 0 && v >= 0)) return;
                y = 0;
            }
        }
    }
    const px = (x - p.normalImpulse) * nx, py = (x - p.normalImpulse) * ny;
    const qx = (y - q.normalImpulse) * nx, qy = (y - q.normalImpulse) * ny;
    const ma = -this.v_invMassA, mb = this.v_invMassB;
    a.v.x = ma * px + ma * qx + a.v.x;
    a.v.y = ma * py + ma * qy + a.v.y;
    a.w -= this.v_invIA * ((p.rA.x * py - p.rA.y * px) + (q.rA.x * qy - q.rA.y * qx));
    b.v.x = mb * px + mb * qx + b.v.x;
    b.v.y = mb * py + mb * qy + b.v.y;
    b.w += this.v_invIB * ((p.rB.x * py - p.rB.y * px) + (q.rB.x * qy - q.rB.y * qx));
    p.normalImpulse = x;
    q.normalImpulse = y;
}

function solvePosition(step) {
    const faceA = this.p_type === ManifoldType.e_faceA;
    if (!faceA && this.p_type !== ManifoldType.e_faceB) return Contact.prototype.solvePositionConstraint.call(this, step);
    const a = this.m_fixtureA.m_body.c_position, b = this.m_fixtureB.m_body.c_position;
    const ref = faceA ? a : b, other = faceA ? b : a;
    const rc = faceA ? this.p_localCenterA : this.p_localCenterB;
    const oc = faceA ? this.p_localCenterB : this.p_localCenterA;
    const plane = this.p_localPoint, normal = this.p_localNormal;
    const ma = this.p_invMassA, mb = this.p_invMassB, ia = this.p_invIA, ib = this.p_invIB;
    const slop = Settings.linearSlop * Settings.lengthUnitsPerMeter;
    const limit = Settings.maxLinearCorrection * Settings.lengthUnitsPerMeter;
    let minimum = 0;
    for (let j = 0; j < this.p_pointCount; j++) {
        const clip = this.p_localPoints[j];
        const cr = Math.cos(ref.a), sr = Math.sin(ref.a), co = Math.cos(other.a), so = Math.sin(other.a);
        let nx = cr * normal.x - sr * normal.y, ny = sr * normal.x + cr * normal.y;
        const px = cr * plane.x - sr * plane.y + (ref.c.x - (cr * rc.x - sr * rc.y));
        const py = sr * plane.x + cr * plane.y + (ref.c.y - (sr * rc.x + cr * rc.y));
        const x = co * clip.x - so * clip.y + (other.c.x - (co * oc.x - so * oc.y));
        const y = so * clip.x + co * clip.y + (other.c.y - (so * oc.x + co * oc.y));
        const gap = (x * nx + y * ny) - (px * nx + py * ny) - this.p_radiusA - this.p_radiusB;
        minimum = Math.min(minimum, gap);
        if (gap >= -slop) continue;
        if (!faceA) { nx = -nx; ny = -ny; }
        const ax = x - a.c.x, ay = y - a.c.y, bx = x - b.c.x, by = y - b.c.y;
        const ra = ax * ny - ay * nx, rb = bx * ny - by * nx;
        const k = ma + mb + ia * ra * ra + ib * rb * rb;
        const correction = k > 0 ? -Math.max(-limit, Settings.baumgarte * (gap + slop)) / k : 0;
        const ix = correction * nx, iy = correction * ny;
        a.c.x -= ma * ix;
        a.c.y -= ma * iy;
        a.a -= ia * (ax * iy - ay * ix);
        b.c.x += mb * ix;
        b.c.y += mb * iy;
        b.a += ib * (bx * iy - by * ix);
    }
    return minimum;
}
