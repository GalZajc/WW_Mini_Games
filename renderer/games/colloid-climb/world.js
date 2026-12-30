/**
 * Colloid Climb — the solution and its particles, without any drawing.
 *
 * Lengths are micrometres, times seconds, y = 0 is the starting height.
 *
 *   flight          straight and with constant velocity; the velocity of a particle changes only
 *                   when it hits another one (and in the suction right at the mouth of a pipe)
 *   collision       elastic, masses ~ r^3; in the impact the water also takes and gives momentum:
 *                   v -> u + c (v - u) + sqrt(1 - c^2) * noise, which keeps the mean velocity at u(y)
 *                   and the spread at the chosen random speed
 *   mean velocity   u(y) = -gradient * y          above the start, 0 at and below it
 *   density         n(y) = n0 / (1 + y / thinning),   n0 = 1 / spacing^3
 *
 * High up n * u is constant, so the stream that falls in from above keeps this density by itself:
 * faster also means rarer. Pipes below the start take away what arrives; their pumps work just hard
 * enough to keep the density around the start at n0, so nothing piles up.
 *
 * Only a box around the player is simulated, a little larger than the player can see. Sideways it is
 * periodic; through top and bottom come exactly the particles that would fly in from outside.
 *
 * The player is either the particle itself (free version) or a microbe on its surface (surface: true).
 *
 * Crowd (crowd: true): the microbe stays on one particle, there is no stream and there are no pipes, but the
 * density grows as n0 * 2^(t / doubling). New particles appear only where they cannot be seen.
 */
import { requireFiniteNumber, requireOrderedRange, requirePositiveNumber } from '../../core/SettingsValidation.js';

export const FREE = Object.freeze({ gradient: 0.08, spacing: 7.5, thinning: 10, speed: 2.6, minRadius: 0.4, maxRadius: 3.2, visibility: 50, jumpSpeed: 45 });
export const MICROBE = Object.freeze({ gradient: 0.08, spacing: 17, thinning: 20, speed: 4, minRadius: 2.4, maxRadius: 8, visibility: 90, jumpSpeed: 55, walkSpeed: 9 });
export const CROWD = Object.freeze({ doubling: 35, spacing: 21, speed: 6, minRadius: 2.4, maxRadius: 8, visibility: 60, walkSpeed: 10 });
export const MODEL = Object.freeze({
    memory: 0.7,                    // c: share of its own velocity a particle keeps in an impact
    step: 1 / 60, maxParticles: 9000, minFlight: 0.14, spin: 0.35,
    pipeSize: 1.2, pipeSpacing: 12.8, pipeMouth: -5, pipeReach: 5, pipeSpeed: 5,    // the first in largest radii, the others in pipe radii
    body: 0.5, crush: 0.14, grace: 0.5, warning: 1.6, flightLimit: 8,               // microbe: height of its middle, how flat is too flat, s, s, s
    growth: 3,                                                                      // µm/s, new particles of the crowd version, out of sight
    crowdLimit: 0.4,                                                                // share of the volume at which the crowd stops growing
});

export function validateColloid(settings, surface = false, crowd = false) {
    const s = { ...(surface ? MICROBE : FREE), ...(crowd ? { ...CROWD, gradient: 0 } : {}), ...settings }; if (crowd) requirePositiveNumber(s.doubling, 'Doubling time');
    requireFiniteNumber(s.gradient, 'Stream gradient', { minimum: 0 }); requirePositiveNumber(s.spacing, 'Particle spacing'); requirePositiveNumber(s.thinning, 'Thinning height'); requireFiniteNumber(s.speed, 'Random speed', { minimum: 0 });
    requirePositiveNumber(s.minRadius, 'Smallest particle'); requirePositiveNumber(s.maxRadius, 'Largest particle'); requireOrderedRange(s.minRadius, s.maxRadius, 'Smallest particle', 'Largest particle'); requirePositiveNumber(s.visibility, 'Visibility'); requirePositiveNumber(s.jumpSpeed, 'Jump speed'); if (surface) requirePositiveNumber(s.walkSpeed, 'Walking speed');
    const a = Number(s.minRadius), b = Number(s.maxRadius), half = Number(s.visibility) + b + 2, volume = (2 * half) ** 3, cell = Number(s.spacing) ** 3, cube = b > a * 1.001 ? (b ** 3 - a ** 3) / (3 * Math.log(b / a)) : a ** 3, most = crowd ? volume * MODEL.crowdLimit / (4 / 3 * Math.PI * cube) : volume / cell;
    if (most > MODEL.maxParticles) throw new Error(crowd ? 'There would be too many particles to compute: choose larger particles or a smaller visibility.' : `Particle spacing must be at least ${Math.cbrt(volume / MODEL.maxParticles).toFixed(1)} at this visibility, otherwise there are too many particles to compute.`);
    if (4 / 3 * Math.PI * cube > 0.3 * cell) throw new Error('The particles are too large for this spacing.');
    if (surface && a < 1.2) throw new Error('The smallest particle must have a radius of at least 1.2, otherwise the microbe cannot stand on it.');
    return s;
}

/** Shape of a particle: its radius in a direction (unit vector, own frame), 1 on average. */
export const SHAPES = 3;
export function lump(shape, x, y, z) {
    const k = shape * 2.1; return 1 + 0.030 * Math.sin(2.3 * x + 1.7 * y + k) + 0.026 * Math.sin(2.9 * y - 2.1 * z + 2 * k) + 0.022 * Math.sin(3.7 * z + 2.6 * x + 3 * k) + 0.012 * Math.sin(6.1 * x - 5.3 * y + 4.7 * z + k);
}

const length = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
/** A cell itself and one half of its neighbours: every pair of cells is visited once. */
const HALF = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 0, 1, -1, 0, 1, 0, 1, 1, 0, -1, 0, 1, 1, 0, 1, -1, 1, 1, 1, 1, 1, -1, 1, -1, 1, 1, -1, -1];

export class ColloidWorld {
    constructor(settings = {}, random = Math.random, { surface = false, crowd = false } = {}) {
        const s = validateColloid(settings, surface, crowd); for (const key of Object.keys({ ...(surface ? MICROBE : FREE), ...(crowd ? CROWD : {}) })) this[key] = Number(s[key]);
        this.surface = surface; this.crowd = crowd; this.random = random; this.spare = undefined; this.n0 = 1 / this.spacing ** 3; this.logRadius = Math.log(this.maxRadius / this.minRadius); this.meanRadius = this.logRadius > 1e-3 ? (this.maxRadius - this.minRadius) / this.logRadius : this.minRadius; this.fastest = 4 * this._spread(this.minRadius);
        this.half = this.visibility + this.maxRadius + 2; this.pipeRadius = this.maxRadius * MODEL.pipeSize; this.pipeSpacing = this.pipeRadius * MODEL.pipeSpacing; this.pipeMouth = this.pipeRadius * MODEL.pipeMouth; this.pipeReach = this.pipeRadius * MODEL.pipeReach; this.pipeSpeed = this.pipeRadius * MODEL.pipeSpeed; if (crowd) this.pipeMouth = -Infinity;
        this.meanVolume = 4 / 3 * Math.PI * (this.logRadius > 1e-3 ? (this.maxRadius ** 3 - this.minRadius ** 3) / (3 * this.logRadius) : this.minRadius ** 3);
        this.particles = []; this.nextId = 1; this.time = 0; this.sucked = 0; this.pump = 0.4; this.dead = false; this.cause = null; this.jump = null; this.queued = null; this.maxHeight = 0; this.jumps = 0; this.landed = 0; this.threat = null;
        // The first particle: right at the start, between the pipes, calm and of middle size.
        const away = this.pipeSpacing / 2; this.centre = { x: away, y: 0, z: away }; this.ride = this._add(away, 0, away, this.meanRadius); this.ride.vx = this.ride.vy = this.ride.vz = 0;
        this.normal = { x: 0, y: 1, z: 0 }; this.zero = surface ? this.meanRadius : 0; this.player = { x: away, y: this.zero, z: away }; this._fill(-this.half, this.half);
        // Nobody is hit in the first moments.
        this.particles = this.particles.filter(p => p === this.ride || this.distance(p) > 1.5 * this.meanRadius + this.speed);
    }

    /** Share of the volume that the particles should take up in the crowd version; `filled` is the measured one. */
    get concentration() { return Math.min(MODEL.crowdLimit, this.meanVolume * this.n0 * 2 ** (this.time / this.doubling)); }
    density(y) { if (this.crowd) return this.concentration / this.meanVolume; return this.n0 / (1 + Math.max(0, y) / this.thinning); }
    /** Mean vertical velocity of the solution. */
    stream(y) { return y > 0 ? -this.gradient * y : 0; }
    get height() { return this.player.y - this.zero; }

    _gauss() { if (this.spare !== undefined) { const g = this.spare; this.spare = undefined; return g; } const m = Math.sqrt(-2 * Math.log(1 - this.random())), v = 6.283185307 * this.random(); this.spare = m * Math.sin(v); return m * Math.cos(v); }
    _spread(r) { return this.speed * Math.min(1.6, Math.sqrt(this.meanRadius / r)); }
    /** Every size between the smallest and the largest is as likely as its double or its half. */
    _radius() { return this.minRadius * Math.exp(this.random() * this.logRadius); }
    _add(x, y, z, r = this._radius()) {
        const s = this._spread(r), u = this.stream(y), g = () => this._gauss(), a = [g(), g(), g(), g()], l = Math.hypot(...a) || 1, p = { id: this.nextId++, x, y, z, r, s, vx: s * g(), vy: u + s * g(), vz: s * g(), q0: a[0] / l, q1: a[1] / l, q2: a[2] / l, q3: a[3] / l, wx: MODEL.spin * g() / 2, wy: MODEL.spin * g() / 2, wz: MODEL.spin * g() / 2, shape: Math.floor(this.random() * SHAPES), seed: this.random(), gone: false, inPipe: false, full: 0, hit: -9, cx: 0, cy: 0, cz: 0 };
        this.particles.push(p); return p;
    }
    _room(x, y, z, r) { for (const p of this.particles) { const d = p.r + r, dx = p.x - x, dy = p.y - y, dz = p.z - z; if (dx < d && dx > -d && dx * dx + dy * dy + dz * dz < d * d) return false; } return true; }
    _side() { return (this.random() * 2 - 1) * this.half; }
    /** Random particles between two heights with the density that belongs there. */
    _fill(y0, y1) {
        const area = 4 * this.half ** 2, slices = Math.max(1, Math.ceil((y1 - y0) / 4)), h = (y1 - y0) / slices;
        for (let i = 0; i < slices; i++) { const y = y0 + i * h, mean = this.density(y + h / 2) * area * h; let n = Math.floor(mean); if (this.random() < mean - n) n++; while (n-- > 0) { const r = this._radius(); for (let k = 0; k < 12; k++) { const a = this.centre.x + this._side(), b = y + this.random() * h, c = this.centre.z + this._side(); if (this._room(a, b, c, r)) { this._add(a, b, c, r); break; } } } }
    }
    _wrap(p) { const L = 2 * this.half; p.x -= Math.round((p.x - this.centre.x) / L) * L; p.z -= Math.round((p.z - this.centre.z) / L) * L; }

    /** Distance from the player to the surface of a particle. */
    distance(p) { const a = this.player; return length(p.x - a.x, p.y - a.y, p.z - a.z) - p.r; }
    /** The microbe cannot jump through the particle it stands on. */
    covered(p) {
        const o = this.ride; if (!this.surface || !o) return false; const n = this.normal, x = p.x - this.player.x - n.x * MODEL.body, y = p.y - this.player.y - n.y * MODEL.body, z = p.z - this.player.z - n.z * MODEL.body, d = length(x, y, z), k = o.r + MODEL.body;
        const down = -(x * n.x + y * n.y + z * n.z) / d; return down > 0 && k * Math.sqrt(1 - Math.min(1, down * down)) < o.r;
    }
    /** Whatever can be seen can be reached. */
    reachable(p) { return !this.crowd && !p.gone && !p.inPipe && p !== this.ride && p !== this.jump?.to && this.distance(p) <= this.visibility && !this.covered(p); }
    /** Leaps to a particle; during a leap the wish is remembered until the landing. */
    leap(p) {
        if (this.dead || !p || p.gone) return false; if (this.jump) { this.queued = p; return true; } if (!this.reachable(p)) return false;
        const a = this.player, n = this.normal; if (this.surface) { a.x += n.x * MODEL.body; a.y += n.y * MODEL.body; a.z += n.z * MODEL.body; }
        this.jump = { from: { ...a }, to: p, t: 0, T: Math.max(MODEL.minFlight, length(p.x - a.x, p.y - a.y, p.z - a.z) / this.jumpSpeed), left: this.ride, way: { x: n.x, y: n.y, z: n.z } }; this.ride = null; this.threat = null; this.queued = null; this.jumps++; return true;
    }

    /** `walk`: direction in which the microbe walks (any vector, length up to 1). */
    step(dt, walk = null) { let left = dt; while (left > 1e-9 && !this.dead) { const h = Math.min(MODEL.step, left); this._step(h, walk); left -= h; } }
    _step(h, walk) {
        this.time += h; const list = this.particles, D = this.pipeSpacing, mouth = this.pipeMouth, R = this.pipeRadius, reach = this.pipeReach, pull = 1 - Math.exp(-3 * h), band = this.thinning; let near = 0;
        for (const p of list) {
            if (p.y < mouth + reach) this._suck(p, D, mouth, R, reach, pull); p.x += p.vx * h; p.y += p.vy * h; p.z += p.vz * h;
            if (p.y > -band && p.y < band && !p.inPipe) near++;
            // Rotation: q += (w q) h / 2
            const { q0, q1, q2, q3, wx, wy, wz } = p, k = h / 2; p.q0 += k * (wx * q3 + wy * q2 - wz * q1); p.q1 += k * (wy * q3 + wz * q0 - wx * q2); p.q2 += k * (wz * q3 + wx * q1 - wy * q0); p.q3 -= k * (wx * q0 + wy * q1 + wz * q2); const l = 1 / Math.sqrt(p.q0 ** 2 + p.q1 ** 2 + p.q2 ** 2 + p.q3 ** 2); p.q0 *= l; p.q1 *= l; p.q2 *= l; p.q3 *= l;
        }
        if (!this.crowd && this.centre.y < this.half - band && this.centre.y > band - this.half) { const wanted = this.n0 * 4 * this.half ** 2 * band * (1 + Math.log(2)); this.pump += (Math.max(0, Math.min(1, 0.5 + 3 * (near / wanted - 1))) - this.pump) * (1 - Math.exp(-h)); }
        this._collide(); if (this.surface) this._microbe(h, walk); else this._inside(h); this._box(h);
    }
    _suck(p, D, mouth, R, reach, pull) {
        const x = Math.round(p.x / D) * D - p.x, z = Math.round(p.z / D) * D - p.z, y = mouth - p.y, flat = Math.sqrt(x * x + z * z), d = Math.sqrt(flat * flat + y * y);
        if (p.inPipe || y > -R * 0.3 && y < R && flat < R) { p.inPipe = true; p.vx = x * 5; p.vz = z * 5; p.vy = -this.pipeSpeed * 1.5; return; }
        if (d > reach || y > R) return; const v = this.pump * this.pipeSpeed * (1 - d / reach) ** 0.5 / Math.max(d, 0.1); const k = pull * this.pump; p.vx += (x * v - p.vx) * k; p.vy += (y * v - p.vy) * k; p.vz += (z * v - p.vz) * k;
    }
    /** All pairs that touch, found with a hash grid in flat arrays. */
    _collide() {
        const size = 2 * this.maxRadius * 1.01, list = this.particles, n = list.length, B = 8191, heads = this.heads ||= new Int32Array(B + 1); heads.fill(-1); if (!this.links || this.links.length < n) this.links = new Int32Array(n * 2);
        const links = this.links, bucket = (a, b, c) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & B;
        for (let i = 0; i < n; i++) { const p = list[i]; p.cx = Math.floor(p.x / size); p.cy = Math.floor(p.y / size); p.cz = Math.floor(p.z / size); const k = bucket(p.cx, p.cy, p.cz); links[i] = heads[k]; heads[k] = i; }
        for (let i = 0; i < n; i++) { const p = list[i]; if (p.inPipe) continue; const { cx, cy, cz } = p; for (let o = 0; o < 42; o += 3) for (let a = cx + HALF[o], b = cy + HALF[o + 1], c = cz + HALF[o + 2], j = heads[bucket(a, b, c)]; j >= 0; j = links[j]) {
            const q = list[j]; if (o === 0 && j <= i || q.inPipe || q.cx !== a || q.cy !== b || q.cz !== c) continue; const dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z, touch = p.r + q.r, d2 = dx * dx + dy * dy + dz * dz; if (d2 < touch * touch && d2 > 1e-9) this._impact(p, q, dx, dy, dz, Math.sqrt(d2), touch);
        } }
    }
    _impact(p, q, dx, dy, dz, d, touch) {
        const nx = dx / d, ny = dy / d, nz = dz / d, mp = p.r ** 3, mq = q.r ** 3, w = mq / (mp + mq), gap = touch - d; p.x -= nx * gap * w; p.y -= ny * gap * w; p.z -= nz * gap * w; q.x += nx * gap * (1 - w); q.y += ny * gap * (1 - w); q.z += nz * gap * (1 - w);
        const ax = q.vx - p.vx, ay = q.vy - p.vy, az = q.vz - p.vz, speed = ax * nx + ay * ny + az * nz; if (speed >= 0) return; p.hit = q.hit = this.time;
        const bounce = v => { p.vx += v * w * nx; p.vy += v * w * ny; p.vz += v * w * nz; q.vx -= v * (1 - w) * nx; q.vy -= v * (1 - w) * ny; q.vz -= v * (1 - w) * nz; }; bounce(2 * speed);
        // Friction of the two surfaces sets both spinning.
        const sx = ny * az - nz * ay, sy = nz * ax - nx * az, sz = nx * ay - ny * ax; for (const o of [p, q]) { const f = MODEL.spin * 0.5 / o.r; o.wx = o.wx * 0.6 + sx * f; o.wy = o.wy * 0.6 + sy * f; o.wz = o.wz * 0.6 + sz * f; }
        const c = MODEL.memory, k = Math.sqrt(1 - c * c); for (const o of [p, q]) { const u = this.stream(o.y); o.vx = o.vx * c + o.s * k * this._gauss(); o.vy = u + (o.vy - u) * c + o.s * k * this._gauss(); o.vz = o.vz * c + o.s * k * this._gauss(); }
        const after = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny + (q.vz - p.vz) * nz; if (after < 0) bounce(2 * after);
    }

    /* Free version: the player is the particle. */
    _inside(h) {
        const a = this.player, j = this.jump;
        if (j) {
            j.t += h; const u = Math.min(1, j.t / j.T), e = u * u * (3 - 2 * u) * 0.4 + u * 0.6, p = j.to; if (p.gone || p.inPipe) return this._die('pipe'); a.x = j.from.x + (p.x - j.from.x) * e; a.y = j.from.y + (p.y - j.from.y) * e; a.z = j.from.z + (p.z - j.from.z) * e; if (u >= 1) this._land(p);
        }
        const p = this.ride; if (!p) return; a.x = p.x; a.y = p.y; a.z = p.z; this.maxHeight = Math.max(this.maxHeight, this.height); if (p.inPipe && p.y < this.pipeMouth - 0.4 * this.pipeRadius) this._die('pipe');
    }
    _land(p) { this.jump = null; this.ride = p; this.landed = this.time; const next = this.queued; this.queued = null; if (next && !this.surface) this.leap(next); }
    _die(cause) { this.dead = true; this.cause = cause; }

    /* Microbe on the surface; `normal` points from the particle to the microbe. */
    _microbe(h, walk) {
        const a = this.player, n = this.normal, j = this.jump, B = MODEL.body;
        if (j) {
            j.t += h; const to = j.to; if (!to.gone && !to.inPipe) { const x = to.x - a.x, y = to.y - a.y, z = to.z - a.z, d = length(x, y, z) || 1; j.way = { x: x / d, y: y / d, z: z / d }; }
            const v = this.jumpSpeed * h; a.x += j.way.x * v; a.y += j.way.y * v; a.z += j.way.z * v; if (a.y < this.pipeMouth - this.pipeRadius || j.t > MODEL.flightLimit) return this._die('pipe');
            // It lands on the first particle it touches, whichever it was aimed at.
            for (const p of this.particles) { const x = a.x - p.x, y = a.y - p.y, z = a.z - p.z, d = length(x, y, z); if (p === j.left) { if (d > p.r + B + 0.3) j.left = null; continue; } if (d < p.r + 0.2 && !p.inPipe) { n.x = x / d; n.y = y / d; n.z = z / d; this._land(p); break; } }
            if (!this.ride) return;
        }
        const p = this.ride; if (p.inPipe) return this._die('pipe');
        { const { x, y, z } = n; n.x += (p.wy * z - p.wz * y) * h; n.y += (p.wz * x - p.wx * z) * h; n.z += (p.wx * y - p.wy * x) * h; }
        if (walk) { const s = walk.x * n.x + walk.y * n.y + walk.z * n.z, x = walk.x - s * n.x, y = walk.y - s * n.y, z = walk.z - s * n.z, angle = this.walkSpeed * h / p.r, m = { x: n.x + x * angle, y: n.y + y * angle, z: n.z + z * angle }; if (!this._blocked(p, m)) Object.assign(n, m); }
        const l = length(n.x, n.y, n.z); n.x /= l; n.y /= l; n.z /= l; a.x = p.x + n.x * p.r; a.y = p.y + n.y * p.r; a.z = p.z + n.z * p.r; this.maxHeight = Math.max(this.maxHeight, this.height); this._crush(p);
    }
    /** Another particle stands in the way: walking into it does no harm. */
    _blocked(p, m) {
        const l = (p.r + MODEL.body) / length(m.x, m.y, m.z), x = p.x + m.x * l, y = p.y + m.y * l, z = p.z + m.z * l, k = p.r + MODEL.body, n = this.normal;
        for (const q of this.particles) { if (q === p) continue; const d = length(q.x - x, q.y - y, q.z - z); if (d < q.r + MODEL.body + 0.1 && d < length(q.x - p.x - n.x * k, q.y - p.y - n.y * k, q.z - p.z - n.z * k)) return true; } return false;
    }
    /** Squashed between two particles? Also finds the one that will get there first. */
    _crush(p) {
        const n = this.normal, k = p.r + MODEL.body, x = p.x + n.x * k, y = p.y + n.y * k, z = p.z + n.z * k; let soon = MODEL.warning, threat = null;
        for (const q of this.particles) {
            if (q === p || q.inPipe) continue; const dx = q.x - x, dy = q.y - y, dz = q.z - z, d = length(dx, dy, dz); if (d > q.r + 40) continue; if (d < q.r + MODEL.crush && this.time - this.landed > MODEL.grace) return this._die('crush');
            const vx = q.vx - p.vx, vy = q.vy - p.vy, vz = q.vz - p.vz, b = dx * vx + dy * vy + dz * vz; if (b >= 0) continue; const a = vx * vx + vy * vy + vz * vz, reach = q.r + 2 * MODEL.body, root = b * b - a * (d * d - reach * reach); if (d < reach) { soon = 0; threat = q; } else if (root > 0) { const t = (-b - Math.sqrt(root)) / a; if (t < soon) { soon = t; threat = q; } }
        }
        this.threat = threat && { particle: threat, time: soon };
    }

    _box(h) {
        const c = this.centre, a = this.player, top0 = c.y + this.half, bottom0 = c.y - this.half; c.x = a.x; c.y = a.y; c.z = a.z; const top = c.y + this.half, bottom = c.y - this.half; let lost = false;
        for (const p of this.particles) { this._wrap(p); if (p === this.ride || p === this.jump?.to) continue; if (p.inPipe && p.y < this.pipeMouth - 5 * this.pipeRadius) { p.gone = lost = true; this.sucked++; } else if (p.y > top || p.y < bottom) p.gone = lost = true; }
        if (lost) this.particles = this.particles.filter(p => !p.gone);
        // New ones: outside the box there is the same solution; those that would cross the border in this step come in.
        this._enter(top0, top, 1, h); this._enter(bottom0, bottom, -1, h); if (this.crowd) this._thicken(h);
    }
    /**
     * Adds what is missing to the volume, in the corners of the box that lie beyond the visibility. A new particle
     * starts small and grows there to its size, pushing the others together: just placing them stops at about 26 %.
     */
    _thicken(h) {
        let volume = 0, coming = 0; for (const p of this.particles) { if (p.full) { p.r = Math.min(p.full, p.r + MODEL.growth * h); if (p.r === p.full) p.full = 0; } volume += p.r ** 3; coming += (p.full || p.r) ** 3; }
        const box = (2 * this.half) ** 3, unit = 4 / 3 * Math.PI, a = this.player; this.filled = unit * volume / box; let missing = this.concentration * box - unit * coming;
        for (let k = 0; k < 20 && missing > 0; k++) { const x = this.centre.x + this._side(), y = this.centre.y + this._side(), z = this.centre.z + this._side(), r = this._radius(), small = this.minRadius * 0.5; if (length(x - a.x, y - a.y, z - a.z) - r > this.visibility && this._room(x, y, z, small)) { const p = this._add(x, y, z, r); p.full = r; p.r = small; missing -= unit * r ** 3; } }
    }
    _enter(before, now, side, h) {
        const u = this.stream(before), deep = Math.max(0, side * (now - before - u * h)) + this.fastest * h, mean = this.density(before) * 4 * this.half ** 2 * deep; let n = Math.floor(mean); if (this.random() < mean - n) n++;
        while (n-- > 0) { const r = this._radius(), s = this._spread(r), v = u + s * this._gauss(), y = before + side * this.random() * deep + v * h; if (side * (now - y) < 0) continue; const x = this.centre.x + this._side(), z = this.centre.z + this._side(); if (this._room(x, y, z, r)) this._add(x, y, z, r).vy = v; }
    }

    /** What a line of sight (unit vector d from o) points at: the first particle it hits, else the one it misses least. */
    pick(o, d, forgiving = 0.03) {
        let best = null, score = Infinity, wall = Infinity; const own = this.surface ? this.ride : null;
        const hit = p => { const x = p.x - o.x, y = p.y - o.y, z = p.z - o.z, along = x * d.x + y * d.y + z * d.z, off2 = x * x + y * y + z * z - along * along; return along > 0 && off2 < p.r * p.r ? along - Math.sqrt(p.r * p.r - off2) : Infinity; }; if (own) wall = hit(own);
        for (const p of this.particles) {
            const x = p.x - o.x, y = p.y - o.y, z = p.z - o.z, along = x * d.x + y * d.y + z * d.z; if (along < 0.3) continue; const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - along * along)), miss = (off - p.r) / along; if (miss > forgiving || miss > 0 && along > wall) continue;
            const s = miss <= 0 ? along - Math.sqrt(p.r * p.r - off * off) : 1e4 + miss * 1e5; if (s < score && s < (miss <= 0 ? wall : Infinity) && s > 0 && this.reachable(p)) { score = s; best = p; }
        }
        return best;
    }
}
