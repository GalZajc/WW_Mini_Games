import { Settings } from './vendor/planck/dist/planck.mjs';

// Private to the collapse worker. The public Planck simulation remains the
// reference implementation and exposes its full diagnostic contact API.
let compiled;
export function loadCollapseKernel() {
    return compiled ??= new Promise((resolve, reject) => {
        const request = new XMLHttpRequest();
        request.open('GET', new URL('./collapse-kernel.wasm', import.meta.url));
        request.responseType = 'arraybuffer';
        request.onload = () => resolve(WebAssembly.compile(request.response));
        request.onerror = () => reject(new Error('Cannot read the local collapse kernel'));
        request.send();
    });
}

const PAGE = 65536;
const MAX_BYTES = 256 * 1024 * 1024;

// A piece's fat AABBs are valid until at least one vertex can reach an
// edge. For all local vertices the per-axis change is bounded by the
// translation plus max(|dc|, |ds|) * max(|x|+|y|). Use the actual rotation
// coefficients, not an angle threshold. The original tree still handles
// every possible escape, with the original previous/current transforms.
function syncPiece() {
    const { p, q } = this.m_xf, cache = this.kernelBounds;
    const distance = Math.max(Math.abs(p.x-cache.x), Math.abs(p.y-cache.y)) +
        Math.max(Math.abs(q.c-cache.c), Math.abs(q.s-cache.s)) * cache.radius;
    if (distance < cache.slack) return;
    cache.sync.call(this);
    cache.x = p.x; cache.y = p.y; cache.c = q.c; cache.s = q.s;
    let slack = Infinity;
    const tree = this.m_world.m_broadPhase;
    for (let f = this.m_fixtureList; f; f = f.m_next) {
        const proxy = f.m_proxies[0], a = proxy.aabb, fat = tree.getFatAABB(proxy.proxyId);
        slack = Math.min(slack, a.lowerBound.x-fat.lowerBound.x, a.lowerBound.y-fat.lowerBound.y,
            fat.upperBound.x-a.upperBound.x, fat.upperBound.y-a.upperBound.y);
    }
    const roundoff = 32 * Number.EPSILON * (1 + Math.abs(p.x) + Math.abs(p.y) + cache.radius);
    cache.slack = slack - roundoff;
}

// This adapter is specific to Planck 1.5.0 and immutable Tetris fixtures.
// Keep its dynamic tree, pair creation order, energy guard and rolling
// contact callbacks. Batch the iterative solver and polygon tests.
export function accelerateCollapse(world, module) {
    const { memory, layout, solve } = new WebAssembly.Instance(module, { env: Math }).exports;
    const bodies = [], fixtures = [], special = [];
    let vertexCount = 0;
    for (let b = world.m_bodyList; b; b = b.m_next) {
        if (b.m_linearDamping || b.m_angularDamping || b.m_gravityScale !== 1) return false;
        b.kernelIndex = bodies.length;
        bodies.push(b);
        for (let f = b.m_fixtureList; f; f = f.m_next) {
            if (f.m_restitution || f.m_isSensor) return false;
            f.kernelIndex = fixtures.length;
            fixtures.push(f);
            vertexCount += f.m_shape.m_count || 0;
        }
    }

    for (const b of bodies) if (b.m_userData.kind === 'piece') {
        let radius = 0;
        for (let f = b.m_fixtureList; f; f = f.m_next) {
            for (const v of f.m_shape.m_vertices) radius = Math.max(radius, Math.abs(v.x) + Math.abs(v.y));
        }
        b.kernelBounds = { x: 0, y: 0, c: 1, s: 0, radius, slack: 0, sync: b.synchronizeFixtures };
        b.synchronizeFixtures = syncPiece;
    }

    // layout() allocates in this order. Body and pair records have internal
    // scratch fields after the doubles exposed to JS. No per-step allocation.
    let capacity = 0, values, order, bodyStart, bodyStride, pairStart, pairStride;
    function reserve(required) {
        if (required <= capacity) return;
        capacity = Math.max(32, required * 2);
        const field = i => layout(bodies.length, fixtures.length, vertexCount, capacity, i);
        const bytes = field(0);
        if (bytes > MAX_BYTES || bytes <= 0) throw new RangeError('Collapse kernel capacity exceeded');
        if (bytes > memory.buffer.byteLength) memory.grow(Math.ceil((bytes - memory.buffer.byteLength) / PAGE));
        values = new Float64Array(memory.buffer);
        order = new Int32Array(memory.buffer, field(8), capacity);
        bodyStart = field(2)/8; bodyStride = field(3)/8;
        pairStart = field(6)/8; pairStride = field(7)/8;
        const s = Settings, unit = s.lengthUnitsPerMeter;
        values.set([s.linearSlop * unit, s.maxLinearCorrection * unit, s.baumgarte,
            s.maxTranslation * unit, s.maxRotation,
            s.linearSleepTolerance * unit * s.linearSleepTolerance * unit,
            s.angularSleepTolerance * s.angularSleepTolerance, s.timeToSleep], field(1)/8);
        let shape = field(4)/8, vertex = field(5)/8, first = 0;
        for (const f of fixtures) {
            const poly = f.m_shape, count = poly.m_count || 0;
            values.set([f.m_body.kernelIndex, first, count, poly.m_radius], shape);
            shape += 4;
            for (let j = 0; j < count; j++) {
                const v = poly.m_vertices[j], n = poly.m_normals[j];
                values.set([v.x, v.y, n.x, n.y], vertex);
                vertex += 4;
            }
            first += count;
        }
    }

    const contacts = [], slots = new Map(), free = [];
    let allocated = 0, changed = true;
    function updatePairs() {
        reserve(Math.max(1, world.m_contactCount));
        contacts.length = special.length = 0;
        const tree = world.m_broadPhase;
        for (let contact = world.m_contactList, next; contact; contact = next) {
            next = contact.m_next;
            const a = contact.m_fixtureA, b = contact.m_fixtureB;
            if ((a.m_body.m_awakeFlag && a.m_body.m_invMass || b.m_body.m_awakeFlag && b.m_body.m_invMass)
                && !tree.testOverlap(a.m_proxies[0].proxyId, b.m_proxies[0].proxyId)) {
                if (slots.has(contact)) {
                    free.push(slots.get(contact));
                    slots.delete(contact);
                }
                world.destroyContact(contact);
                continue;
            }
            let slot = slots.get(contact);
            if (slot === undefined) {
                slot = free.length ? free.pop() : allocated++;
                slots.set(contact, slot);
                const i = pairStart + slot * pairStride;
                values.fill(0, i, i + pairStride);
                values[i] = a.kernelIndex;
                values[i+1] = b.kernelIndex;
                // Piece friction is constant for the entire life of a pair.
                // Keep the original callback for walls, deck and floor.
                world.preSolve(contact, contact.m_manifold);
                values[i+2] = contact.m_friction;
                const ka = a.m_userData.kind, kb = b.m_userData.kind;
                values[i+3] = Number(ka === 'platform' && kb === 'ground' || kb === 'platform' && ka === 'ground');
                values[i+4] = contact.m_manifold.pointCount;
            }
            if (values[pairStart + slot * pairStride + 3]) special.push(contact);
            order[contacts.length] = slot;
            contacts.push(contact);
        }
        changed = false;
    }

    function updateGround(c) {
        const a = c.m_fixtureA.m_body, b = c.m_fixtureB.m_body;
        if (a.m_invMass && a.m_awakeFlag || b.m_invMass && b.m_awakeFlag) c.update(world);
        const i = pairStart + slots.get(c) * pairStride, m = c.m_manifold;
        values[i+2] = c.m_friction;
        values[i+4] = m.pointCount;
        values[i+5] = m.type;
        values[i+6] = m.localNormal.x; values[i+7] = m.localNormal.y;
        values[i+8] = m.localPoint.x; values[i+9] = m.localPoint.y;
        for (let j = 0; j < m.pointCount; j++) {
            const point = m.points[j], k = i + 2*j;
            values[k+10] = point.localPoint.x; values[k+11] = point.localPoint.y;
            values[k+14] = point.normalImpulse; values[k+15] = point.tangentImpulse;
        }
        values[i+18] = Number(!c.m_enabledFlag);
    }

    // Only the dynamic tree can create or separate potential pairs. Reuse
    // slot IDs across tree updates so that warm impulses survive reordering.
    const findNewContacts = world.findNewContacts;
    world.findNewContacts = function () {
        if (!this.m_broadPhase.m_moveBuffer.length) return;
        changed = true;
        findNewContacts.call(this);
    };
    world.updateContacts = function () {
        if (changed) updatePairs();
        for (const c of special) updateGround(c);
    };
    // Materialize the last local contact geometry only when a diagnostic
    // asks Planck for world-space points. Game frames only need body poses.
    world.syncCollapseManifolds = () => {
        for (let j = 0; j < contacts.length; j++) {
            const c = contacts[j], i = pairStart + order[j] * pairStride;
            if (!c.m_touchingFlag || values[i+3]) continue;
            const m = c.m_manifold;
            m.type = values[i+5];
            m.localNormal.x = values[i+6]; m.localNormal.y = values[i+7];
            m.localPoint.x = values[i+8]; m.localPoint.y = values[i+9];
            for (let k = 0; k < m.pointCount; k++) {
                const pt = m.points[k], base = i + k*2;
                pt.localPoint.x = values[base+10]; pt.localPoint.y = values[base+11];
                pt.normalImpulse = values[base+14];
                pt.tangentImpulse = values[base+15];
            }
        }
    };
    world.m_solver.solveWorld = function (step) {
        for (let j = 0, i = bodyStart; j < bodies.length; j++, i += bodyStride) {
            const b = bodies[j], sweep = b.m_sweep;
            values[i] = sweep.c.x; values[i+1] = sweep.c.y; values[i+2] = sweep.a;
            values[i+3] = b.m_linearVelocity.x; values[i+4] = b.m_linearVelocity.y;
            values[i+5] = b.m_angularVelocity; values[i+6] = b.m_invMass; values[i+7] = b.m_invI;
            values[i+8] = sweep.localCenter.x; values[i+9] = sweep.localCenter.y;
            values[i+10] = b.m_torque; values[i+11] = Number(b.m_awakeFlag && b.m_invMass !== 0);
            values[i+12] = b.m_sleepTime;
        }
        solve(contacts.length, step.dt, step.dtRatio, world.m_gravity.y,
            step.velocityIterations, step.positionIterations);
        for (let j = 0, i = bodyStart; j < bodies.length; j++, i += bodyStride) {
            const b = bodies[j], sweep = b.m_sweep;
            b.m_islandFlag = Boolean(values[i+13]);
            if (!b.m_islandFlag) continue;
            sweep.c0.x = sweep.c.x; sweep.c0.y = sweep.c.y; sweep.a0 = sweep.a;
            sweep.c.x = values[i]; sweep.c.y = values[i+1]; sweep.a = values[i+2];
            b.m_linearVelocity.x = values[i+3]; b.m_linearVelocity.y = values[i+4];
            b.m_angularVelocity = values[i+5]; b.m_awakeFlag = Boolean(values[i+11]);
            b.m_sleepTime = values[i+12];
            const xf = b.m_xf;
            xf.p.x = values[i+14]; xf.p.y = values[i+15];
            xf.q.c = values[i+16]; xf.q.s = values[i+17];
        }
        for (let j = 0; j < contacts.length; j++) {
            const c = contacts[j], i = pairStart + order[j] * pairStride, n = values[i+4];
            c.m_touchingFlag = n > 0;
            c.m_manifold.pointCount = n;
        }
        for (const c of special) {
            if (!c.m_touchingFlag || !c.m_enabledFlag) continue;
            const i = pairStart + slots.get(c) * pairStride;
            for (let j = 0; j < 2; j++) {
                const point = c.m_manifold.points[j], active = j < c.m_manifold.pointCount;
                point.normalImpulse = c.v_points[j].normalImpulse = active ? values[i+14+2*j] : 0;
                point.tangentImpulse = c.v_points[j].tangentImpulse = active ? values[i+15+2*j] : 0;
            }
            world.postSolve(c, c.m_impulse);
        }
    };
    return true;
}
