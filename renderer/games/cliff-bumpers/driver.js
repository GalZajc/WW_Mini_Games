/**
 * Cliff Bumpers: the computer drivers. All cars are equal; only the driving differs.
 *
 * Drivers attack like people do. An attack picks a victim, goes for it with the pedal down and often with the turbo, and goes on
 * until it hits, passes by or sees the edge coming. The victim is seen as it was a moment ago (`see`), and once a beginner has the victim in front it hardly corrects its way any more, least of all with the turbo on. As long as the driver
 * believes it will hit, it does not think of the edge. So whoever waits near the edge and jumps aside at the last moment sends it
 * into the abyss. Good drivers see sooner, aim ahead, trust less in the hit and keep room to brake.
 *
 * Between two attacks a driver looks ahead with the real physics: it tries every combination of pedal and steering for a moment, continues
 * it either the same way or by driving back towards the middle, and lets the nearest cars go on as they do now. At the end it judges
 *   how close it is itself to an unavoidable fall, how close the others are, and whether it stands well for the next push
 *   (behind an opponent, on the line from the middle to the edge).
 * The compressed air is part of the plan: a turbo is one more thing to try, and taking off is the way out when every
 * plan on the ground ends in the abyss. In the air it flies home and lands where nobody stands.
 * A decision is worked out from one snapshot over a few frames (SLICES), so that good drivers do not make the picture stutter.
 * What the others do without this car is worked out once; a plan simulates one of them only from the moment it comes near.
 * Skill 1 to 10 sets how far it looks ahead, how often it thinks again, how late it reacts and how often it chooses badly, and in an
 * attack how well it aims and how much it cares about the edge; beginners attack as eagerly as the others.
 * Above skill MASTER a learned driver (brain.js) takes over, at first with a slow hand (`master`), at skill 10 without it.
 */
import { Learned } from './brain.js';
import { MODEL, block, burstAir, copyCar, drive, isOff, meet, toggleLift } from './rules.js';

/** What the drivers care about: own danger, a push over the edge, danger of the others, the middle, a good place behind a target. */
const TASTE = Object.freeze({ own: 3.5, push: 6.5, risk: 4, middle: 0.5, line: 1.6 });
const H = 1 / 24, SLICES = 4, mix = (a, b, t) => a + (b - a) * t;
/** How well the attacking drivers drive (1-10) in levels 1, 2, 3 … up to MASTER: chosen so that every level is about equally much stronger than the one before (measured with tools/cliff-drivers/ladder.mjs). */
const CRAFT = Object.freeze([1, 4, 5.3, 6.4, 7, 8.3, 9.4, 10]);
const craft = level => { const x = Math.max(0, Math.min(CRAFT.length - 1.001, level - 1)), i = Math.floor(x); return mix(CRAFT[i], CRAFT[i + 1], x - i); };
export const skill = level => { const t = (craft(level) - 1) / 9; return { ahead: mix(0.45, 1.35, t), every: mix(0.34, 0.09, t), late: mix(0.36, 0.03, t), noise: 1.5 * (1 - t) ** 1.5, near: Math.round(mix(1, 4, t)), jets: mix(0.12, 1, t),
    pause: mix(1.5, 0.6, t), see: mix(0.5, 0.08, t), hand: mix(0.4, 1, t), lead: mix(0.1, 1, t), skew: 0.2 * (1 - t), care: mix(0.12, 1.2, t ** 1.6), trust: mix(0.95, 0.35, t), dash: mix(0.6, 0.9, t), line: mix(0.1, 1, t) }; };
/** An attack: how much a victim that others attack already is worth less, s it lasts at most, s after a hit, and after one that sent the victim towards the edge, how far it reaches (share of the arena), angle and distance (car lengths) at which the turbo goes on. */
const RAID = Object.freeze({ crowd: 0.35, time: 3.2, follow: 0.25, press: 1.3, reach: 1.5, turbo: 0.17, from: 1.3, to: 5 });
/** When nobody has fallen for `calm` s the drivers lose their patience, completely after `more` s: shorter pauses, less thought of the edge. */
const TEMPER = Object.freeze({ calm: 6, more: 14, pause: 0.7, care: 0.65 });
const temper = arena => Math.max(0, Math.min(1, (arena.now - (arena.fellAt || 0) - TEMPER.calm) / TEMPER.more));
/** From where the learned drivers drive, and what holds them back: s from seeing to doing, and how often they do not take the best choice. */
export const MASTER = 7.5; export const master = level => { const t = Math.min(1, level - 9); return t < 0 ? { late: mix(0.1, 0.115, -t), loose: mix(0.5, 0.53, -t) } : { late: mix(0.1, 0, t), loose: mix(0.5, 0.15, t) }; };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** Slowing down in the direction of travel, m/s^2: the brakes work along the car, across it only the tyres. */
const braking = (arena, c) => { const v = Math.hypot(c.vx, c.vz), k = v > 0.5 ? Math.abs(c.vx * Math.sin(c.a) - c.vz * Math.cos(c.a)) / v : 0; return mix(arena.friction * MODEL.g, MODEL.brake * Math.min(2, arena.friction / MODEL.firm), k * k); };
const PLANS = []; for (const throttle of [1, 0, -1]) for (const steer of [0, -1, 1]) if (throttle || !steer) for (const home of [false, true]) PLANS.push({ throttle, steer, home }); const TURBO = []; for (const steer of [0, -1, 1]) for (const home of [false, true]) TURBO.push({ throttle: 1, steer, home, turbo: true }); const RISE = { throttle: 0, steer: 0, home: true, lift: true };

/** 0: safe, 1: over the edge even with full brakes. */
export function danger(arena, c) { const n = arena.shape.normal(c.x, c.z), out = c.vx * n.x + c.vz * n.z, room = -arena.shape.out(c.x, c.z) - (out > 0 ? out * out / (2 * braking(arena, c)) : 0); return 1 / (1 + Math.exp((room - 0.09 * arena.radius) / (0.045 * arena.radius))); }

/** Towards the middle; on a band to its middle line, and to the others. */
function homeward(c, arena) { const x = -c.x, z = arena.shape.band ? Math.max(-0.7, Math.min(0.7, (arena.middle - c.z) / arena.radius)) * arena.radius : -c.z, r = Math.hypot(x, z), want = Math.atan2(x, -z), d = Math.atan2(Math.sin(want - c.a), Math.cos(want - c.a)), back = Math.abs(d) > 1.9; if (r < 0.5) { c.throttle = 0; c.steer = 0; return; } const e = back ? Math.atan2(Math.sin(d - Math.PI), Math.cos(d - Math.PI)) : d; c.throttle = back ? -1 : 1; c.steer = Math.abs(e) < 0.1 ? 0 : Math.sign(e) * c.throttle; }

export class Driver {
    constructor(random = Math.random) { this.random = random; this.think = random() * 0.2; this.queue = []; this.pool = Array.from({ length: 6 }, () => ({})); this.seen = Array.from({ length: MODEL.maxCars + 1 }, () => ({})); this.path = []; this.live = new Array(this.pool.length).fill(false); this.job = null; this.raid = null; this.rest = 0.3 + 1.2 * random(); }
    /** Sets the pedals of its car; call once per frame. */
    update(arena, me, dt, level = arena.skill) {
        if (level > MASTER) { this.master ||= new Learned(undefined, undefined, this.random); Object.assign(this.master, master(level)); this.master.update(arena, me, dt); return; }
        if (me.state !== 'drive') { this.queue.length = 0; this.job = this.raid = null; return; } const s = skill(level);
        if (this.raid) { if (this._charge(arena, me, s)) return; this.raid = null; this.queue.length = 0; this.job = null; this.think = 0; this.rest = s.pause * (0.4 + 1.2 * this.random()) * (1 - TEMPER.pause * temper(arena)); }
        if ((this.rest -= dt) < 0 && !me.glide) { this.rest = 0.15; const prey = this._prey(arena, me, s); if (prey) { this.raid = { prey, from: arena.now, left: arena.now + RAID.time, skew: s.skew * (this.random() - this.random()), nerve: (0.2 + 1.6 * this.random()) * (1 - TEMPER.care * temper(arena)), dash: this.random() < s.dash, seen: [] }; this.queue.length = 0; this.job = null; return; } }
        this.think -= dt;
        if (this.think <= 0 && !this.job) { this.think = s.every * (0.8 + 0.4 * this.random()); this.job = this._begin(arena, me, s); this.job.at = arena.now + s.late; }
        if (this.job) { const plan = this._work(arena, this.job); if (plan) { this.queue.push({ ...plan, at: this.job.at }); this.job = null; } }
        while (this.queue.length && this.queue[0].at <= arena.now) { const q = this.queue.shift(); me.throttle = q.throttle; me.steer = q.steer; if (q.turbo) me.burst = MODEL.burn; if (q.lift && !me.hover || q.land && me.hover) toggleLift(me); }
    }
    /** Whom to attack: near, ahead, close to the edge, and rather the one who gave it the last hit. Good drivers want to stand further inside than the victim. */
    _prey(arena, me, s) {
        let best = null, low = 0.75; const { size } = arena.shape; if (danger(arena, me) > 0.6) return null; for (const c of arena.cars) {
            if (c === me || c.state !== 'drive' || c.y > 0.5 || c.deck !== me.deck) continue; const dx = c.x - me.x, dz = c.z - me.z, d = Math.hypot(dx, dz) || 1e-6; if (d > RAID.reach * size) continue; const n = arena.shape.normal(c.x, c.z), turn = Math.abs(wrap(Math.atan2(dx, -dz) - me.a)) / Math.PI, line = (dx * n.x + dz * n.z) / d;
            const cost = 0.55 * d / size + 0.6 * turn - s.line * 0.45 * line - 0.25 * danger(arena, c) - (me.touched === c && arena.now - me.touchedAt < 5 ? 0.25 : 0) + 0.25 * this.random() + RAID.crowd * arena.cars.reduce((n, q) => n + (q !== me && q.prey === c && arena.now - q.preyAt < 0.2), 0); if (cost < low) { low = cost; best = c; } } return best;
    }
    /** One moment of an attack; false when it is over. */
    _charge(arena, me, s) {
        const R = this.raid, c = R.prey, now = arena.now, S = R.seen; S.push({ at: now, x: c.x, z: c.z, vx: c.vx, vz: c.vz }); while (S.length > 1 && S[1].at <= now - s.see) S.shift(); if (now > R.left || c.state !== 'drive' || c.y > 0.8 || me.glide || c.deck !== me.deck) return false; me.prey = c; me.preyAt = now;
        if (me.touched && me.touchedAt > R.from && !R.hit) { const n = arena.shape.normal(c.x, c.z), away = me.touched === c && (c.x - me.x) * n.x + (c.z - me.z) * n.z > 0.35 * Math.hypot(c.x - me.x, c.z - me.z); R.hit = true; R.left = Math.min(R.left, now + (away ? RAID.press : RAID.follow)); if (away) R.dash = true; }
        const o = S[0], v = Math.hypot(me.vx, me.vz), ago = (now - o.at) * s.lead, x = o.x + o.vx * ago, z = o.z + o.vz * ago, d = Math.hypot(x - me.x, z - me.z) || 1e-6, soon = Math.min(0.9, d / Math.max(5, v)) * s.lead, dx = x + o.vx * soon - me.x, dz = z + o.vz * soon - me.z, e = wrap(Math.atan2(dx, -dz) + R.skew - me.a);
        // It has gone by, which a driver takes in a little later, or it has stood against something for a while.
        if (!R.miss && v > 3 && dx * me.vx + dz * me.vz < 0 && now - R.from > 0.5) R.miss = now + s.late * (R.hit ? 0 : 0.2 + 1.1 * this.random()); const passed = R.miss && now >= R.miss, stuck = v < 0.6 && now - R.from > 1.2, n = arena.shape.normal(me.x, me.z), out = me.vx * n.x + me.vz * n.z, room = -arena.shape.out(me.x, me.z), sure = Math.abs(e) < 0.5 && d < room + 2 * arena.l ? 1 - s.trust : 1;
        if (passed || stuck || out > 0 && room < s.care * R.nerve * sure * (out * out / (2 * braking(arena, me)) + out * s.late + arena.l)) { me.throttle = me.vx * Math.sin(me.a) - me.vz * Math.cos(me.a) > 0 ? -1 : 1; me.steer = 0; me.burst = 0; return false; }
        if (R.miss) { me.steer = 0; return true; } me.throttle = Math.abs(e) > 1 && v > 0.55 * arena.topSpeed ? 0 : 1; if (Math.abs(e) < 0.35) R.set = true; const hand = R.set ? s.hand * (me.jet ? s.hand : 1) : 1; me.steer = Math.max(-hand, Math.min(hand, 4 * e)); if (R.dash && Math.abs(e) < RAID.turbo && d > RAID.from * 2 * arena.l && d < RAID.to * 2 * arena.l && me.air >= burstAir(arena)) { R.dash = false; me.burst = MODEL.burn; } return true;
    }
    /** A decision that is ready at once (`plan`), or the plans to be tried from a snapshot of the cars. */
    _begin(arena, me, s) {
        if (me.glide) { const c = copyCar(me, this.pool[0]), r = arena.radius + arena.shape.out(c.x, c.z), n = arena.shape.normal(c.x, c.z), out = c.vx * n.x + c.vz * n.z; homeward(c, arena); const free = !arena.cars.some(o => o !== me && o.state === 'drive' && o.y < 1 && Math.hypot(o.x + 0.4 * o.vx - me.x - 0.4 * me.vx, o.z + 0.4 * o.vz - me.z - 0.4 * me.vz) < 2.4 * arena.l); return { plan: { throttle: c.throttle, steer: c.steer, land: r + Math.max(0, out) * 0.8 < 0.72 * arena.radius && (free || me.air * arena.tank < 0.3), lift: r > 0.85 * arena.radius && !me.hover && me.air > 0 } }; }
        const others = arena.cars.filter(c => c !== me && c.state === 'drive').map((c, i) => copyCar(c, this.seen[i + 1])).map(c => ({ c, d: Math.hypot(c.x - me.x, c.z - me.z) })).sort((a, b) => a.d - b.d); const target = this._target(arena, me, others), near = others.slice(0, s.near).map(o => o.c); if (target && !near.includes(target)) near[near.length - 1] = target;
        const steps = Math.round(s.ahead / H), jets = this.random() < s.jets, plans = jets && me.air >= burstAir(arena) && !me.jet ? [...PLANS, ...TURBO] : PLANS; return { me: copyCar(me, this.seen[0]), near, target, plans, jets, steps, first: Math.max(3, Math.round(steps * 0.4)), noise: s.noise, next: 0, best: PLANS[0], top: -Infinity, known: false };
    }
    /** Tries some more plans; returns the decision when it is made. */
    _work(arena, J) {
        if (J.plan) return J.plan; if (!J.known) { this._foresee(arena, J); J.known = true; } const { me, near, target, plans, steps, first } = J, end = Math.min(plans.length, J.next + Math.ceil(plans.length / SLICES)); for (; J.next < end; J.next++) { const v = this._try(arena, me, near, target, plans[J.next], steps, first) + J.noise * (this.random() + this.random() - 1); if (v > J.top) { J.top = v; J.best = plans[J.next]; } } if (end < plans.length) return null;
        return J.top < -3 && J.jets && me.air * arena.tank >= 0.25 && this._try(arena, me, near, target, RISE, steps, first) > J.top ? RISE : J.best;
    }
    /** The one that is easiest to push off from here. */
    _target(arena, me, others) {
        let best = null, low = Infinity; for (const { c, d } of others) { const r = arena.radius + arena.shape.out(c.x, c.z), { x: ox, z: oz } = arena.shape.normal(c.x, c.z), line = ((c.x - me.x) * ox + (c.z - me.z) * oz) / (d || 1e-6), cost = d - 0.55 * arena.radius * danger(arena, c) - 0.3 * r - 0.25 * arena.radius * line; if (cost < low) { low = cost; best = c; } } return best;
    }
    /** Where the others will be at every step if this car keeps out of their way: path[step][car], with `out` once it has fallen. */
    _foresee(arena, { near, steps }) {
        const P = this.pool, n = near.length; near.forEach((o, i) => { copyCar(o, P[i + 1]); P[i + 1].out = false; });
        for (let k = 0; k < steps; k++) { for (let i = 1; i <= n; i++) if (!P[i].out) this._go(arena, i); for (let i = 1; i <= n; i++) if (!P[i].out) for (let j = i + 1; j <= n; j++) if (!P[j].out) meet(P[i], P[j], arena); const row = this.path[k] ||= Array.from({ length: P.length - 1 }, () => ({})); for (let i = 1; i <= n; i++) { if (!P[i].out && isOff(P[i], arena)) P[i].out = true; copyCar(P[i], row[i - 1]); row[i - 1].out = P[i].out; } }
    }
    /** One step of car i of the pool on its own. */
    _go(arena, i) { const p = this.pool[i]; drive(p, H, arena); if (arena.near || arena.deck) block(p, arena, H); }
    _try(arena, me, near, target, plan, steps, first) {
        const P = this.pool, W = this.path, n = near.length + 1, L = arena.l, S = arena.shape, reach = (2 * Math.hypot(arena.l, arena.w) + 0.6) ** 2, close = (p, q) => { const x = p.x - q.x, z = p.z - q.z; return x * x + z * z < reach; }, live = this.live; copyCar(me, P[0]); live.fill(false);
        const c = P[0]; c.out = false; c.throttle = plan.throttle; c.steer = plan.steer; if (plan.turbo) c.burst = MODEL.burn; if (plan.lift) toggleLift(c); let score = plan.turbo ? -0.7 : 0, any = 0; // air is worth something
        for (let k = 0; k < steps; k++) {
            if (plan.home && k >= first) homeward(c, arena); this._go(arena, 0); if (any) for (let i = 1; i < n; i++) if (live[i] && !P[i].out) this._go(arena, i);
            // Whoever comes near this car, or near one that it has touched, leaves the foreseen path; so does one that would have met such a car on it.
            const now = W[k], old = k ? W[k - 1] : null; for (let more = any < n - 1; more;) { more = false; for (let i = 1; i < n; i++) { if (live[i] || old && old[i - 1].out) continue; const o = now[i - 1]; let hit = close(o, c); if (any) for (let q = 1; q < n && !hit; q++) hit = live[q] && (!P[q].out && close(o, P[q]) || close(o, now[q - 1])); if (hit) { copyCar(old ? old[i - 1] : near[i - 1], P[i]); P[i].out = false; live[i] = true; any++; more = true; this._go(arena, i); } } }
            if (any) for (let i = 0; i < n; i++) if (!i || live[i] && !P[i].out) for (let j = i + 1; j < n; j++) if (live[j] && !P[j].out) meet(P[i], P[j], arena);
            if (isOff(c, arena)) return -12 + 4 * k / steps + score; for (let i = 1; i < n; i++) if (live[i] ? !P[i].out && isOff(P[i], arena) : now[i - 1].out && !(old && old[i - 1].out)) { if (live[i]) P[i].out = true; score += TASTE.push - k / steps; }
        }
        for (let i = 1; i < n; i++) if (!live[i]) { copyCar(W[steps - 1][i - 1], P[i]); P[i].out = W[steps - 1][i - 1].out; } const at = near.indexOf(target), aim = at < 0 ? null : P[at + 1];
        score -= TASTE.own * danger(arena, c) + TASTE.middle * Math.max(0, 1 + S.out(c.x, c.z) / S.size) ** 4; for (let i = 1; i < n; i++) if (!P[i].out) score += TASTE.risk * danger(arena, P[i]);
        if (aim && !aim.out) { const { x: ox, z: oz } = S.normal(aim.x, aim.z), back = 2.2 * L, px = aim.x - ox * back - c.x, pz = aim.z - oz * back - c.z, far = Math.hypot(px, pz), tx = aim.x - c.x, tz = aim.z - c.z, d = Math.hypot(tx, tz) || 1e-6, facing = (tx * Math.sin(c.a) - tz * Math.cos(c.a)) / d; score += -TASTE.line * far / arena.radius + 0.35 * facing; }
        return score;
    }
}
