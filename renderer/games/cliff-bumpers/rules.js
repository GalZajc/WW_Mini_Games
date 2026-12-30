/**
 * Cliff Bumpers: cars with wheels and compressed-air thrusters on a round rock. No drawing here.
 *
 * Every car is a rigid rectangle in the plane (x to the right, z towards the viewer) with mass 1 and moment of inertia
 * (length^2 + width^2) / 12. Heading a: ahead is (sin a, -cos a), a grows when turning right. The wheels push along
 * the car up to the top speed and resist sideways sliding with at most `grip`; so a hard hit makes a car slide.
 * Two cars that touch exchange an impulse at the point of contact (bouncy rubber with a little friction).
 *
 * `friction` is the coefficient of friction of the tyres: the grip is friction * g, and on slippery ground the motor,
 * the brakes and the steering get weaker as well.
 *
 * The tank holds compressed air (0 to 1, enough for `tank` seconds of turbo) and fills only on the ground. The turbo
 * pushes with `thrust` as long as it is held. The jets below lift the car to `height`; hovering uses air all the time.
 * In the air there is no grip, only thrusters, and other cars pass below. With no air left it drops.
 * A car whose middle is over the edge while it is on the ground tips over it and falls; so does one that comes down there.
 *
 * The ground may be uneven (terrain.js). `y` is the height above the ground right below the car: slopes pull the car down,
 * and where the ground drops away faster than the car can fall, the wheels leave it.
 *
 * Every level has its place (places.js), which decides the outline of the arena (shape.js), how deep a fall is and how it ends.
 * The space station has a band around the whole ring instead of a rock; z runs along it, and saucers (guards.js) keep the player near the others.
 * What stands around or on the arena (solids.js) stops the cars; the pirate ship has a raised deck, where `deck` is 1 and `y` counts from its floor.
 * All cars start on the ground at the same moment. A level is won when all the others are off the rock. In the next one the drivers are better.
 */
import { Giant } from './giant.js';
import { Guards } from './guards.js';
import { placeOf } from './places.js';
import { Shape } from './shape.js';
import { gridOf, meets, ram, solidsOf, step } from './solids.js';
import { Terrain } from './terrain.js';
import { requireFiniteNumber, requirePositiveNumber } from '../../core/SettingsValidation.js';

export const DEFAULTS = Object.freeze({ radius: 14, carLength: 2.4, carWidth: 1.5, cars: 6, skill: 1, skillStep: 1, topSpeed: 10, bounce: 0.85, friction: 0.7, thrust: 32, tank: 1.2, refill: 7, height: 2.4, bumps: 0 }); // bumps, m: uneven ground still works, but the game does not offer it: level arenas play better
export const MODEL = Object.freeze({
    engine: 10, brake: 17, roll: 1.6, over: 6,  // m/s^2: driving, braking, letting go, faster than the top speed
    reverse: 0.65,                              // share of the top speed when driving backwards
    firm: 0.45, turn: 3.1, twist: 16,             // friction from which motor and steering work fully, rad/s, rad/s^2
    pivot: 0.65, turnSpeed: 2.6,                // share of the turning that works while standing with power, m/s for all of it
    rub: 0.18, g: 9.81, step: 1 / 120,
    burn: 0.36,                                 // s a computer driver holds the turbo
    hoverUse: 0.3, sinkUse: 0.13,               // use of air when hovering and when landing; the turbo uses 1
    lift: 22, climb: 5, sink: 3.4,              // m/s^2 the jets below give on top of the weight, m/s up and down
    airPush: 9, airDrag: 0.55, airSide: 3.5,    // m/s^2, 1/s, m/s^2: moving in the air
    tall: 0.4,                                  // height of a car as a share of its length
    travel: 0.07,                               // m the springs follow the ground before the wheels lose it
    maxCars: 24,
});

const LURED = 1.6; // s after an attack in which a fall counts for the one who was to be hit and got out of the way
const MELT = 1.1; // m/s at which the lava takes a car in
export const seeded = seed => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function validateBumpers(settings) {
    const s = { ...DEFAULTS, ...settings };
    requirePositiveNumber(s.radius, 'Arena radius'); requirePositiveNumber(s.carLength, 'Car length'); requirePositiveNumber(s.carWidth, 'Car width'); requireFiniteNumber(s.cars, 'Number of cars', { minimum: 2, maximum: MODEL.maxCars });
    if (!Number.isInteger(Number(s.cars))) throw new Error('Number of cars must be a whole number.'); requireFiniteNumber(s.skill, 'Skill of the others in level 1', { minimum: 1, maximum: 10 }); requireFiniteNumber(s.skillStep, 'Skill added per level', { minimum: 0 }); requirePositiveNumber(s.friction, 'Tyre friction'); requirePositiveNumber(s.thrust, 'Turbo thrust'); requirePositiveNumber(s.tank, 'Air tank'); requirePositiveNumber(s.refill, 'Time to fill the tank'); requirePositiveNumber(s.height, 'Flying height'); requirePositiveNumber(s.topSpeed, 'Top speed'); requireFiniteNumber(s.bumps, 'Unevenness of the ground', { minimum: 0 }); requireFiniteNumber(s.bounce, 'Bounciness', { minimum: 0, maximum: 1 });
    const size = Math.hypot(Number(s.carLength), Number(s.carWidth)), ring = 2 * Math.PI * Number(s.radius) * 0.56; if (size > Number(s.radius) * 0.6 || ring < Number(s.cars) * size * 1.1) throw new Error('The cars do not fit on this rock: choose a larger radius, smaller cars or fewer of them.');
    return s;
}

const FIELDS = ['x', 'z', 'a', 'vx', 'vz', 'w', 'throttle', 'steer', 'id', 'state', 'y', 'vy', 'air', 'boost', 'burst', 'spent', 'jet', 'hover', 'glide', 'vg', 'fill', 'deck'];
export const copyCar = (c, o = {}) => { for (const f of FIELDS) o[f] = c[f]; return o; };

/** Space: up, or down again when flying. Any air at all is enough. */
export function toggleLift(c) { if (c.hover) { c.hover = false; return true; } if (c.air <= 0) return false; c.hover = c.glide = true; return true; }
/** In the air: flying with the jets (`glide` lasts until it lands), or thrown up by a bump or a hit. */
export const aloft = c => c.hover || (c.glide ? c.y > 0 || c.vy > 0 : c.y > MODEL.travel);
const beyond = (c, rules) => rules.shape ? rules.shape.out(c.x, c.z) : Math.hypot(c.x, c.z) - rules.radius;
/** Share of a full tank that a turbo of a computer driver takes. */
export const burstAir = rules => Math.min(0.9, MODEL.burn / rules.tank);

/** Wheels, jets and motion of one car for h seconds; `rules` has topSpeed, friction, thrust, tank, refill, height, radius and perhaps the ground. `boost` holds the turbo, `burst` does so for some seconds. */
export function drive(c, h, rules) {
    const M = MODEL, top = rules.topSpeed, up = aloft(c), land = rules.ground ? rules.ground.at(c.x, c.z) : null, gx = land ? land.gx : 0, gz = land ? land.gz : 0; if (!up) { c.vx -= M.g * gx * h; c.vz -= M.g * gz * h; }
    const s = Math.sin(c.a), k = Math.cos(c.a), ahead = c.vx * s - c.vz * k, side = c.vx * k + c.vz * s, t = c.throttle; let f = ahead, l = side, want; c.landed = 0; const push = c.boost || c.burst > 0; if (!push) c.spent = false; c.jet = push && !c.spent && c.air > 0 ? 1 : 0; if (c.burst > 0) c.burst -= h;
    if (up) { f += t * M.airPush * h; const drag = Math.exp(-M.airDrag * h); f *= drag; l = l * drag - Math.sign(l) * Math.min(Math.abs(l) * drag, M.airSide * h); want = c.steer * M.turn; }
    else {
        const firm = Math.min(1, rules.friction / M.firm), limit = t < 0 ? top * M.reverse : top, along = Math.abs(ahead);
        if (along > limit && t * ahead >= 0) f -= Math.sign(ahead) * Math.min(along - limit, (c.jet ? 0 : t ? M.over : M.over + M.roll) * firm * h); else if (t * ahead < 0) f += t * Math.min(M.brake * Math.min(2, rules.friction / M.firm) * h, along + M.engine * firm * h); else if (t) f += t * M.engine * firm * (1 - (ahead / limit) ** 2) * h + t * M.roll * 0.2 * h; else f -= Math.sign(ahead) * Math.min(along, M.roll * h);
        l = side - Math.sign(side) * Math.min(Math.abs(side), rules.friction * M.g * h); let bite = Math.max(-1, Math.min(1, f / M.turnSpeed)); if (t && Math.abs(bite) < M.pivot && t * bite >= -0.02) bite = t * M.pivot; want = c.steer * M.turn * bite; if (!c.hover && !c.jet) c.air = Math.min(1, c.air + h * (c.fill || 1) / rules.refill);
    }
    if (c.jet) { f += rules.thrust * h; c.air -= h / rules.tank; if (c.air <= 0) { c.air = 0; c.spent = true; } } // an empty tank stays quiet until the key is pressed again
    const d = want - c.w; c.w += Math.sign(d) * Math.min(Math.abs(d), M.twist * (up ? 1 : Math.min(1, rules.friction / M.firm)) * h); c.vx = f * s + l * k; c.vz = -f * k + l * s; c.x += c.vx * h; c.z += c.vz * h; c.a += c.w * h;
    const vg = c.vx * gx + c.vz * gz, rise = vg - (c.vg || 0); c.vg = vg; // the ground under the car goes up at this speed
    if (c.hover || c.glide) {
        if (c.air > 0) { c.air = Math.max(0, c.air - (c.hover ? M.hoverUse : M.sinkUse) * h / rules.tank); const aim = c.hover ? Math.max(-M.sink, Math.min(M.climb, (rules.height - c.y) * 4)) : -Math.max(1, Math.min(M.sink, 1 + c.y * 2.4)), e = aim - c.vy; c.vy += Math.max(-M.g * h, Math.min(M.lift * h, e)); } else { c.hover = false; c.vy -= M.g * h; }
        c.y += c.vy * h; if (c.y <= 0 && c.vy <= 0 && beyond(c, rules) <= 0) { c.landed = -c.vy; c.y = 0; c.vy = 0; c.glide = false; }
    } else { c.vy -= M.g * h + rise; c.y += c.vy * h; if (c.y <= 0 && beyond(c, rules) <= 0) { if (c.vy < -0.4) c.landed = -c.vy; c.y = 0; c.vy = 0; } }
}
/** Over the edge with nothing under the wheels. */
export const isOff = (c, rules) => c.y <= 0 && beyond(c, rules) > 0;

/** Contact of two rectangles (half sizes l, w): normal from p to q, depth and point, or null. */
const AX = new Float64Array(8), out = { nx: 0, nz: 0, depth: 0, x: 0, z: 0 };
export function contact(p, q, l, w) {
    const dx = q.x - p.x, dz = q.z - p.z, reach = 2 * Math.sqrt(l * l + w * w); if (dx * dx + dz * dz > reach * reach) return null;
    const ps = Math.sin(p.a), pk = Math.cos(p.a), qs = Math.sin(q.a), qk = Math.cos(q.a); AX[0] = ps; AX[1] = -pk; AX[2] = pk; AX[3] = ps; AX[4] = qs; AX[5] = -qk; AX[6] = qk; AX[7] = qs; let best = Infinity, axis = 0, sign = 1;
    for (let i = 0; i < 4; i++) { const x = AX[i * 2], z = AX[i * 2 + 1], d = dx * x + dz * z, rp = l * Math.abs(ps * x - pk * z) + w * Math.abs(pk * x + ps * z), rq = l * Math.abs(qs * x - qk * z) + w * Math.abs(qk * x + qs * z), depth = rp + rq - Math.abs(d); if (depth <= 0) return null; if (depth < best - 1e-6) { best = depth; axis = i; sign = d < 0 ? -1 : 1; } }
    out.nx = AX[axis * 2] * sign; out.nz = AX[axis * 2 + 1] * sign; out.depth = best;
    // The face of one car, and the corners of the other that are behind it; two of them make a flat hit without twist.
    const face = axis < 2 ? p : q, other = axis < 2 ? q : p, inward = axis < 2 ? 1 : -1, nx = out.nx * inward, nz = out.nz * inward, fs = Math.sin(face.a), fk = Math.cos(face.a), os = Math.sin(other.a), ok = Math.cos(other.a), flat = axis % 2 === 0, tx = -nz, tz = nx, half = flat ? w : l, front = flat ? l : w; let lo = Infinity, hi = -Infinity, n = 0, deepest = Infinity, dt = 0;
    for (let i = 0; i < 4; i++) { const a = i & 1 ? l : -l, b = i & 2 ? w : -w, x = other.x + a * os + b * ok - face.x, z = other.z - a * ok + b * os - face.z, d = x * nx + z * nz - front, t = x * tx + z * tz; if (d < deepest) { deepest = d; dt = t; } if (d < 0.04) { lo = Math.min(lo, t); hi = Math.max(hi, t); n++; } }
    const t = n > 1 ? (Math.max(-half, Math.min(half, lo)) + Math.max(-half, Math.min(half, hi))) / 2 : Math.max(-half, Math.min(half, dt)); out.x = face.x + nx * front + tx * t; out.z = face.z + nz * front + tz * t; return out;
}
/** Pushes the two apart and exchanges the impulse; returns its size. */
export function collide(p, q, l, w, bounce) {
    const c = contact(p, q, l, w); if (!c) return 0; const { nx, nz } = c, inertia = (l * l + w * w) / 3, move = c.depth * 0.5; p.x -= nx * move; p.z -= nz * move; q.x += nx * move; q.z += nz * move;
    const ax = c.x - p.x, az = c.z - p.z, bx = c.x - q.x, bz = c.z - q.z, vx = q.vx - q.w * bz - p.vx + p.w * az, vz = q.vz + q.w * bx - p.vz - p.w * ax, vn = vx * nx + vz * nz; if (vn >= 0) return 0;
    const an = ax * nz - az * nx, bn = bx * nz - bz * nx, j = -(1 + bounce) * vn / (2 + (an * an + bn * bn) / inertia), give = (ix, iz) => { p.vx -= ix; p.vz -= iz; p.w -= (ax * iz - az * ix) / inertia; q.vx += ix; q.vz += iz; q.w += (bx * iz - bz * ix) / inertia; }; give(nx * j, nz * j);
    // Friction acts on the sliding that is left after the bounce, so it can only slow it down.
    const tx = -nz, tz = nx, at = ax * tz - az * tx, bt = bx * tz - bz * tx, vt = (q.vx - q.w * bz - p.vx + p.w * az) * tx + (q.vz + q.w * bx - p.vz - p.w * ax) * tz, f = Math.max(-MODEL.rub * j, Math.min(MODEL.rub * j, -vt / (2 + (at * at + bt * bt) / inertia))); give(tx * f, tz * f); return j;
}

/** Posts on the arena and the wall of a raised deck; returns how hard the car hit them. `near`: the posts at a place (gridOf); a look ahead only needs those at the arena. */
export function block(c, rules, h, near = rules.near) { let hard = rules.deck ? step(c, rules.deck, rules.l, rules.w, h) : 0; if (near) { const y = altitude(c, rules); for (const p of near(c.x, c.z)) if (meets(p, y)) hard = Math.max(hard, ram(c, p, rules.l, rules.w, 0.45)); } return hard; }
/** Height above the lower floor. */
export const altitude = (c, rules) => c.y + (c.deck ? rules.deck.rise : 0);
/** Two cars that may be at different heights: they pass, bounce off a roof, or hit each other. Returns how hard. */
export function meet(p, q, rules) {
    const dy = altitude(q, rules) - altitude(p, rules), gap = Math.abs(dy), tall = rules.l * 2 * MODEL.tall; if (gap >= tall) return 0; if (gap < tall * 0.6) return collide(p, q, rules.l, rules.w, rules.bounce);
    const c = contact(p, q, rules.l, rules.w); if (!c) return 0; const [up, low] = dy < 0 ? [p, q] : [q, p], speed = low.vy - up.vy; if (speed <= 0) return 0; up.vy = low.vy + Math.max(2.4, speed * 0.4); const kick = 1.6 + 0.2 * speed; p.vx -= c.nx * kick; p.vz -= c.nz * kick; q.vx += c.nx * kick; q.vz += c.nz * kick; return speed + 1;
}

/** One level. Car 0 is the player. */
export class Arena {
    constructor(settings = {}, random = Math.random, level = 1) {
        const s = validateBumpers(settings); for (const k of ['radius', 'topSpeed', 'bounce', 'friction', 'thrust', 'tank', 'refill', 'height']) this[k] = Number(s[k]); this.random = random; this.level = level; this.place = placeOf(level, settings.scenery); this.shape = new Shape(this.radius, this.place.shape); const S = this.solids = solidsOf(this.place, this.shape); this.deck = S.deck;  this.ground = Number(s.bumps) > 0 ? new Terrain(this.shape, Number(s.bumps), Number(s.carLength), random) : null; this.skill = Number(s.skill) + Number(s.skillStep) * (level - 1); this.l = Number(s.carLength) / 2; this.w = Number(s.carWidth) / 2; { const reach = Math.hypot(this.l, this.w), near = S.posts.filter(p => this.shape.out(p.x, p.z) < 2); this.near = near.length ? gridOf(near, reach) : null; this.all = S.posts.length ? gridOf(S.posts, reach) : null; } this.time = 0; this.now = 0; this.hits = []; this.knocked = 0; this.fallen = 0; this.dead = false; this.won = false; this.left = 0; this.cars = []; const n = Number(s.cars); this.others = n - 1;
        for (let i = 0; i < n; i++) { const { x, z, a } = this._start(i, n); this.cars.push({ id: i, x, z, a, deck: 0, vx: 0, vz: 0, w: 0, throttle: 0, steer: 0, state: 'drive', y: 0, vy: 0, vg: 0, air: 1, boost: false, burst: 0, spent: false, jet: 0, hover: false, glide: false, fill: i ? this.otherFill : 1, landed: 0, touched: null, touchedAt: -9 }); }
        this.middle = 0; this.guards = this.place.patrol ? new Guards(this) : null; this.giant = S.river ? new Giant(this) : null;
    }
    /** Where car i of n starts: on a circle, stretched on a long arena; on a ship along both sides of the lower deck. All look at the middle. */
    _start(i, n) {
        const S = this.shape; if (S.hull) { const rows = Math.ceil(n / 2), from = this.deck.z - 1.6 * this.l, to = -0.6 * S.outer, z = rows > 1 ? from + (to - from) * Math.floor(i / 2) / (rows - 1) : 0, x = (i % 2 ? 1 : -1) * 0.56 * S.half(z); return { x, z, a: Math.atan2(-x, z) }; }
        const t = 2 * Math.PI * i / n + Math.PI / 2, r = this.radius * 0.56, k = Math.sqrt(S.long || 1), x = r * Math.cos(t) / k, z = r * Math.sin(t) * k; return { x, z, a: Math.atan2(-x, z) };
    }
    /** On a ring: whoever is more than half way round is reached sooner the other way. `middle` is where the others are. */
    _round(h) {
        const loop = this.shape.loop, z = this.player.z; let sum = 0, n = 0; for (const c of this.cars) { if (c === this.player) continue; const turn = Math.round((c.z - z) / loop) * loop; if (turn) { c.z -= turn; if (c.edge) c.edge.pz -= turn; } if (c.state === 'drive') { sum += c.z; n++; } } const aim = n ? sum / n : z; this.middle = Math.abs(aim - this.middle) > loop / 3 ? aim : this.middle + (aim - this.middle) * (1 - Math.exp(-3 * h)); if (this.guards) { for (const g of this.guards.list) g.z -= Math.round((g.z - z) / loop) * loop; this.guards.step(h); }
    }
    get player() { return this.cars[0]; }
    /** Nobody drives better than 10; after that the tanks of the others fill faster. */
    get otherFill() { return 1 + 0.15 * Math.max(0, this.skill - 10); }
    /** Level reached and the share of the others that the player pushed off in it, or that went over the edge because they missed the player. */
    get score() { return this.level + this.knocked / this.others; }

    step(dt) { this.hits.length = 0; this.left += dt; while (this.left >= MODEL.step - 1e-12) { this.left -= MODEL.step; this._step(MODEL.step); } }
    _step(h) {
        const list = this.cars, n = list.length; this.now += h; if (!this.dead && !this.won) this.time += h; // `now` goes on after the end, for the drivers
        for (const c of list) if (c.state === 'fall') this._tumble(c, h); else if (c.state === 'drive') { drive(c, h, this); this._solid(c, h); if (c.landed > 1.5) this.hits.push({ x: c.x, z: c.z, power: c.landed, landed: c }); }
        for (let i = 0; i < n; i++) if (list[i].state === 'drive') for (let j = i + 1; j < n; j++) if (list[j].state === 'drive') { const p = list[i], q = list[j], power = meet(p, q, this); if (power > 0.4) { p.touched = q; q.touched = p; p.touchedAt = q.touchedAt = this.now; this.hits.push({ x: out.x, z: out.z, y: (p.y + q.y) / 2, power, p, q }); } }
        if (this.shape.band) this._round(h); if (this.solids.wall) for (const c of list) this._wall(c); this.giant?.step(h); for (const c of list) if (c.state === 'drive' && isOff(c, this)) this._over(c);
        if (!this.dead && !this.won && list.every((c, i) => !i || c.state === 'fall')) this.won = true;
    }
    _solid(c, h) { const hard = block(c, this, h, this.all); if (hard > 0.8) this.hits.push({ x: c.x + Math.sin(c.a) * this.l, z: c.z - Math.cos(c.a) * this.l, y: altitude(c, this), power: Math.min(9, hard), p: c }); }
    /** Whoever flies too far bounces off the wall around. */
    _wall(c) { if (c.state === 'held' || c.sunk) return; const W = this.solids.wall, over = W.out(c.x, c.z) + this.l; if (over <= 0 || c.y < W.below) return; const { x, z } = W.normal(c.x, c.z), v = c.vx * x + c.vz * z; c.x -= x * over; c.z -= z * over; if (v > 0) { c.vx -= 1.35 * v * x; c.vz -= 1.35 * v * z; this.hits.push({ x: c.x + x * this.l, z: c.z + z * this.l, y: c.y, power: Math.min(9, v), p: c }); } }
    /** The giant has a car, and lets it go. */
    seize(c) { const over = this.shape.out(c.x, c.z), { x, z } = this.shape.normal(c.x, c.z); Object.assign(c, { state: 'held', hover: false, glide: false, boost: false, jet: 0, burst: 0, vx: 0, vz: 0, vy: 0, w: 0, throttle: 0, steer: 0, edge: { x, z, tip: 0, rate: 0, beyond: over, px: c.x - x * over, pz: c.z - z * over, speed: 0, free: true } }); this.hits.push({ x: c.x, z: c.z, y: c.y, power: 7, p: c }); }
    toss(c, vx, vy, vz) { const e = c.edge; this._over(c); Object.assign(c, { vx, vy, vz, w: 3, edge: { ...e, rate: 5.5 } }); }
    _over(c) {
        const { x, z } = this.shape.normal(c.x, c.z), over = this.shape.out(c.x, c.z), flying = c.y < -0.05 || c.vy < -0.5 || c.state === 'held', base = c.deck ? this.deck.rise : 0, y = c.y; c.state = 'fall'; c.deck = 0; c.hover = c.glide = c.boost = false; if (!flying) c.vy = 0; c.y = flying ? y + base : base; c.jet = c.burst = 0; c.edge = { x, z, tip: 0, rate: flying ? 0.7 : 0.4, beyond: over, px: c.x - x * over, pz: c.z - z * over, speed: Math.max(0.6, c.vx * x + c.vz * z), free: flying, base }; c.throttle = c.steer = 0; this.fallen++; this.fellAt = this.now; const hit = c.touched && this.now - c.touchedAt < 4 ? c.touched : null; c.lured = !!c.prey && this.now - c.preyAt < LURED && (!hit || c.preyAt > c.touchedAt + 0.6); c.by = c.lured ? c.prey : hit;
        if (c === this.player) { if (!this.won) this.dead = true; } else if (c.by === this.player && !this.dead) this.knocked++;
    }
    /** First it tips around the edge of the rock, then it falls freely. `tip` is the angle around the edge. */
    _tumble(c, h) {
        if (c.sunk) return; const P = this.place, tall = this.l * 0.8, up = this.l * Math.abs(Math.sin(c.edge.tip)) + Math.max(0, -tall * Math.cos(c.edge.tip)); // from the lowest corner of the turned car to its origin
        if (c.y < -P.deep + (P.end === 'rest' ? 0.6 * up : 0) && !c.down) { c.down = true; c.sunk = P.end === 'splash'; this.hits.push({ x: c.x, z: c.z, power: 9, sunk: c }); if (P.end === 'rest') c.vy = Math.max(c.vy, -9); if (c.sunk) return; }
        if (c.down && P.end === 'melt') { const slow = Math.exp(-5 * h); c.vx *= slow; c.vz *= slow; c.w *= slow; c.edge.rate *= slow; c.vy += (-MELT - c.vy) * (1 - slow); c.x += c.vx * h; c.z += c.vz * h; c.y += c.vy * h; c.edge.tip += c.edge.rate * h; if (c.y < -P.deep - P.sink) c.sunk = true; return; }
        if (c.down && P.end === 'rest') { const slow = Math.exp(-7 * h), low = -P.deep - P.sink + 0.8 * up; c.vx *= slow; c.vz *= slow; c.w *= slow; c.edge.rate *= slow; c.vy = (c.vy + (low - c.y) * (P.settle || 90) * h) * Math.exp(-20 * h); c.x += c.vx * h; c.z += c.vz * h; c.y += c.vy * h; c.edge.tip += c.edge.rate * h; c.a += c.w * 0.3 * h; return; } // soft ground takes the car in and holds it
        if (P.end === 'gone' && c.y < -P.far) { c.sunk = true; return; }
        const e = c.edge, g = MODEL.g; if (!e.free) { const k = (this.l ** 2) / 3; e.rate += g * Math.cos(e.tip) * e.beyond / (e.beyond ** 2 + k) * h; e.tip += e.rate * h; e.speed += g * Math.sin(e.tip) * h; e.beyond += e.speed * h; const flat = e.beyond * Math.cos(e.tip); c.x = e.px + e.x * flat; c.z = e.pz + e.z * flat; c.y = e.base - e.beyond * Math.sin(e.tip); if (e.beyond > this.l * (this.shape.hull ? 1.4 : 1.1) || e.tip > 1.1) { e.free = true; const u = Math.max(this.shape.hull ? 3.8 : 2.8, e.speed * Math.cos(e.tip) - e.beyond * e.rate * Math.sin(e.tip)); c.vx = e.x * u; c.vz = e.z * u; c.vy = -e.speed * Math.sin(e.tip) - e.beyond * e.rate * Math.cos(e.tip); } return; }
        c.vy -= g * h; c.x += c.vx * h; c.z += c.vz * h; c.y += c.vy * h; e.tip += e.rate * h; c.a += c.w * 0.3 * h; for (const p of this.solids.posts) if (meets(p, c.y) && c.y > -P.deep) { const hard = ram(c, p, this.l, this.w, 0.35); if (hard > 1) this.hits.push({ x: c.x, z: c.z, y: c.y, power: Math.min(9, hard), p: c }); } if (!P.steps) return;
        // Stairs: it jumps from one to the next and turns over on the way.
        const over = this.shape.out(c.x, c.z), step = over < 0 ? 0 : -P.steps.rise * (Math.floor(over / P.steps.tread) + 1); if (step > -P.deep + 0.1 && c.y < step + up && c.vy < 0) { const hard = -c.vy; c.y = step + up; c.vy = 0.34 * hard + 0.6; const v = c.vx * e.x + c.vz * e.z, go = Math.max(3.4, 0.82 * v) - v; c.vx += e.x * go; c.vz += e.z * go; e.rate = Math.min(4.6, 0.7 * e.rate + 1.5); if (hard > 2) this.hits.push({ x: c.x, z: c.z, y: step, power: Math.min(8, hard), p: c }); }
    }
}
