/**
 * Dino Runner — the rules, without any drawing. One runner for both modes: on a single track (seen from the side) or
 * on several lanes (seen from behind). Lengths in m, times in s; x runs forward, y up, lane 0 is the one on the left.
 */
import { requireFiniteNumber, requireInteger, requirePositiveNumber } from '../../core/SettingsValidation.js';

export const DINO_RUNNER_DEFAULTS = Object.freeze({
    runningSpeed: 7.2,          // [m/s]
    gravity: 23.5,              // [m/s²]
    jumpSpeed: 10.2,            // [m/s]
    meanObstacleGap: 7.6,       // [m]
    obstacleGapDeviation: 1.15, // [m]
    jumpBufferTime: 0.14,       // [s]
    duckOnlyBirds: 12,          // [% of the obstacles]
    chasmEvery: 18,             // [obstacles] on average from one chasm to the next, 0 = none
    sprintBoost: 60,            // [%] faster after running long enough with the sprint key held
});
export const DINO_LANES_DEFAULTS = Object.freeze({
    ...DINO_RUNNER_DEFAULTS, runningSpeed: 8, meanObstacleGap: 12, obstacleGapDeviation: 1.6, duckOnlyBirds: 18,
    lanes: 5, laneTime: 0.17,   // [s] from one lane to the next
    das: 170, arr: 110,         // [ms] a held key moves on to further lanes after this delay, then one lane each so often (0 = at once to the edge)
    speedGain: 0.35,            // [m/s] for every 100 m
    ledgeEvery: 22,             // [obstacles] on average from one ledge along a cliff to the next, 0 = none
    slideSpeed: 1.2,            // [lanes/s] with which the slope of a ledge pulls towards the abyss
});

export const MODEL = Object.freeze({
    fixedTimeStep: 1 / 240, maximumSubsteps: 18,
    dinosaurX: 2.65,            // the middle of the dinosaur is so far before `distance`
    dinosaurWidth: 0.72, dinosaurHeight: 1.12, dinosaurCrouchWidth: 1.05, dinosaurCrouchHeight: 0.62, dinosaurSide: 0.5,
    collisionInset: 0.08, firstObstacleDistance: 8.5, minimumGeneratedGap: 0.01, firstBird: 28,
    laneWidth: 1.5, ahead: 34, aheadLanes: 130, behind: 9,
    flockBottom: 0.7,           // over a ducking dinosaur, but not over a running one
    flockMargin: 0.45,          // so much higher than the highest jump does a flock reach
    wallHeight: 3.2,            // what nobody can jump over, at least
    runUp: 2,                   // obstacles before a chasm from which on it is time to sprint
    sprintGaps: 1.5,            // mean gaps until the sprint is at its fastest
    sprintFade: 0.9,            // [s] until it is lost again
    chasmNeeds: 0.5,            // share of the whole sprint that just carries over a chasm
    foothold: 0.3,              // [m] so far over the edge the feet still hold
    ledgeLength: [46, 64], ledgeNarrow: 1.15, // [m], [lanes] from the lane at the wall to the abyss
    push: 3.4,                  // [lanes/s] away from the abyss while the key is held
});

export function makeSeed() { return globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0] : Date.now() >>> 0; }
export function seededRandom(seed) { let state = seed >>> 0; return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 0x100000000; }; }
const normalRandom = random => { const first = Math.max(1e-12, random()); return Math.sqrt(-2 * Math.log(first)) * Math.cos(2 * Math.PI * random()); };

export function validateDinoRunnerSettings(settings = {}, { lanes = false } = {}) {
    const s = { ...(lanes ? DINO_LANES_DEFAULTS : DINO_RUNNER_DEFAULTS), ...(settings || {}) };
    requirePositiveNumber(s.runningSpeed, 'Running speed'); requirePositiveNumber(s.gravity, 'Gravity'); requirePositiveNumber(s.jumpSpeed, 'Jump speed'); requirePositiveNumber(s.meanObstacleGap, 'Mean obstacle gap');
    requireFiniteNumber(s.obstacleGapDeviation, 'Obstacle-gap standard deviation', { minimum: 0 }); requireFiniteNumber(s.jumpBufferTime, 'Jump buffer time', { minimum: 0 }); requireFiniteNumber(s.duckOnlyBirds, 'Duck-only birds', { minimum: 0, maximum: 100 });
    requireFiniteNumber(s.chasmEvery, 'Obstacles between chasms', { minimum: 0 }); requirePositiveNumber(s.sprintBoost, 'Sprint boost');
    if (lanes) { requireFiniteNumber(s.ledgeEvery, 'Obstacles between ledges', { minimum: 0 }); requireFiniteNumber(s.slideSpeed, 'Slide speed', { minimum: 0 }); requireInteger(s.lanes, 'Number of lanes', { minimum: 2 }); requirePositiveNumber(s.laneTime, 'Lane change time'); requireFiniteNumber(s.das, 'DAS', { minimum: 0 }); requireFiniteNumber(s.arr, 'ARR', { minimum: 0 }); requireFiniteNumber(s.speedGain, 'Speed gain', { minimum: 0 }); }
    return s;
}
export function readDinoRunnerSettings(settings = {}, { lanes = false } = {}) {
    const s = validateDinoRunnerSettings(settings, { lanes }); return Object.freeze(Object.fromEntries(Object.keys(lanes ? DINO_LANES_DEFAULTS : DINO_RUNNER_DEFAULTS).map(key => [key, Number(s[key])])));
}
export function nextDinoObstacleGap(p, random) { return Math.max(MODEL.minimumGeneratedGap, p.meanObstacleGap + p.obstacleGapDeviation * normalRandom(random)); }

/** What can be jumped over; the numbers are the boxes that count for a collision. */
const CACTI = [[0.35, { look: 'small', width: 0.40, height: 0.68, cluster: 1 }], [0.62, { look: 'double', width: 0.76, height: 0.72, cluster: 2 }], [0.84, { look: 'tall', width: 0.44, height: 1.14, cluster: 1 }], [1, { look: 'cluster', width: 1.05, height: 1.15, cluster: 3 }]];
const cactus = roll => ({ type: 'cactus', y: 0, ...CACTI.find(([limit]) => roll < limit)[1] });
const LOW = [[0.4, () => cactus(0.1)], [0.6, () => cactus(0.7)], [0.82, () => ({ type: 'rock', look: 'rock', y: 0, width: 0.8, height: 0.62 })], [1, () => ({ type: 'bones', look: 'bones', y: 0, width: 0.9, height: 0.6 })]];
const ease = (a, b, v) => { const u = Math.max(0, Math.min(1, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
/** How steep a ledge is at the place x: 0 at its ends, 1 in between. */
export const ledgeSlope = (l, x) => ease(0, 7, x - l.x0) * ease(0, 7, l.x1 - x);
/** So many lanes from the lane at the wall does the ground reach at the place x. */
export const ledgeWidth = (l, x) => { const k = ledgeSlope(l, x); return (l.lanes + 2) * (1 - k) + (MODEL.ledgeNarrow + 0.2 * Math.sin((x - l.x0) * 0.33)) * k; };
const HIGH = [[0.55, 'saguaro', 0.9], [0.8, 'boulder', 1.25], [1, 'termites', 1.05]];

export class DinoRun {
    constructor(settings = {}, { lanes = false, seed = makeSeed() } = {}) {
        this.p = readDinoRunnerSettings(settings, { lanes }); this.seed = seed >>> 0; this.random = seededRandom(this.seed); this.lanes = lanes ? this.p.lanes : 1;
        this.distance = 0; this.time = 0; this.y = 0; this.vy = 0; this.onGround = true; this.ducking = false; this.dead = null; this.wanted = -1; this.accumulator = 0;
        this.lane = Math.floor(this.lanes / 2); this.side = this.lane; this.obstacles = []; this.nextX = MODEL.firstObstacleDistance + (lanes ? 6 : 0); this.safe = this.lane; this.events = []; this.made = 0;
        this.sprint = 0; this.sprinting = false; this.held = 0; this.slip = 0; this.lands = []; this.toChasm = this._pause(this.p.chasmEvery, 0.6); this.toLedge = lanes ? this._pause(this.p.ledgeEvery, 0.5) : Infinity;
        this.apex = this.p.jumpSpeed ** 2 / (2 * this.p.gravity); this._spawn();
    }
    /** Without the sprint. */
    get pace() { return this.p.runningSpeed + (this.p.speedGain || 0) * this.distance / 100; }
    get speed() { return this.pace * (1 + this.p.sprintBoost / 100 * this.sprint); }
    /** The middle of the dinosaur along the track. */
    get x() { return this.distance + MODEL.dinosaurX; }

    /* The course */
    /** Once the sign of a chasm is set, the way is made up to that chasm, so that the sign is there long before it comes into view. */
    _spawn() { const ahead = this.lanes > 1 ? MODEL.aheadLanes : MODEL.ahead; while (this.nextX < this.distance + ahead || this.toChasm < MODEL.runUp) { this._next(); } }
    _pause(mean, part = 1) { return mean > 0 ? Math.max(MODEL.runUp + 2, Math.round(mean * part * (0.7 + 0.6 * this.random()))) : Infinity; }
    _next() {
        const lanes = this.lanes > 1; if (this.toChasm <= 0) return this._chasm(); if (this.toLedge <= 0 && this.toChasm > MODEL.runUp + 1) return this._ledge();
        if (this.toChasm === MODEL.runUp) this.signAt = this.nextX - 3; const x = this.nextX; if (lanes) this._row(); else this._single();
        // at a sprint everything comes sooner, so there is a little more room before a chasm
        if (this.toChasm <= MODEL.runUp) { const v = this._speedAt(x) * (1 + this.p.sprintBoost / 100), flight = 2 * this.p.jumpSpeed / this.p.gravity * v; this.nextX = x + Math.max((this.nextX - x) * 1.25, flight * (this.toChasm === 1 ? 0.62 : 0.55) + 2.2); this.gap = this.nextX - x; } this.toChasm--; this.toLedge--;
    }
    /** Too wide for a usual jump, but not at a sprint. */
    _chasm() {
        const v = this._speedAt(this.nextX), time = 2 * this.p.jumpSpeed / this.p.gravity, boost = this.p.sprintBoost / 100, width = v * time * (1 + boost * MODEL.chasmNeeds) + 2 * MODEL.foothold - 0.1, x0 = this.nextX; this.lands.push({ id: this.made++, type: 'chasm', x0, x1: x0 + width, sign: this.signAt });
        this.nextX = x0 + width + v * (1 + boost) * time * 0.55 + 4.5; this.gap = this.nextX - x0 - width; this.toChasm = this._pause(this.p.chasmEvery); this.toLedge = Math.max(this.toLedge, 4);
    }
    /** A narrow path along a cliff that slopes towards an abyss: who does not hold against it slides down. */
    _ledge() {
        const r = this.random, n = this.lanes, wall = r() < 0.5 ? -1 : 1, v = this._speedAt(this.nextX), [a, b] = MODEL.ledgeLength, x0 = this.nextX + n * this.p.laneTime * v * 0.6, x1 = x0 + (a + (b - a) * r()) * Math.sqrt(v / 8), lane = wall < 0 ? 0 : n - 1, l = { id: this.made++, type: 'ledge', x0, x1, wall, lanes: n, lane, sign: this.nextX - 4 }; this.lands.push(l);
        let x = x0 + 12 + 3 * r(); while (x < x1 - 11) { this.nextX = x; const k = r(); if (k < 0.42) this._put({ type: 'rocks', y: 0, width: 0.8, height: 0.58, lane, span: n, ledge: wall }); else if (k < 0.62 && this.p.duckOnlyBirds > 0) this._put({ ...this._flock(), lane, span: n, ledge: wall }); else if (k < 0.85) this._put({ type: 'wall', look: 'boulder', lane, y: 0, width: 0.9, height: Math.max(MODEL.wallHeight, this.apex + 1), ledge: wall }); x += Math.max(this.p.meanObstacleGap * (0.95 + 0.3 * r()), v * 1.35); }
        this.safe = lane; this.nextX = x1 + 7; this.gap = 9; this.toLedge = this._pause(this.p.ledgeEvery); this.toChasm = Math.max(this.toChasm, MODEL.runUp + 1);
    }
    /** The chasm that comes next, once it is time to sprint. */
    get chasm() { return this.lands.find(l => l.type === 'chasm' && l.x1 > this.x && l.sign < this.x + 4) || null; }
    get ledge() { return this.lands.find(l => l.type === 'ledge' && l.x0 <= this.x && this.x <= l.x1) || null; }
    _put(o) { this.obstacles.push({ id: this.made++, x: this.nextX, lane: 0, span: 1, ...o }); }
    /** Birds one above the other, from just over a ducking dinosaur to above the highest jump. */
    _flock() { return { type: 'flock', y: MODEL.flockBottom, width: 0.78, height: this.apex + MODEL.flockMargin - MODEL.flockBottom + (this.lanes > 1 ? 0 : MODEL.dinosaurHeight * 0.5) }; }
    _single() {
        const r = this.random, birds = this.nextX > MODEL.firstBird;
        if (birds && this.p.duckOnlyBirds > 0 && r() * 100 < this.p.duckOnlyBirds) this._put(this._flock());
        else if (birds && r() < 0.32) { const a = r(); this._put({ type: 'bird', width: 0.78, height: 0.44, ...(a < 0.35 ? { altitude: 'low', y: 0.36 } : a > 0.75 ? { altitude: 'high', y: 1.34 } : { altitude: 'mid', y: 0.78 }) }); }
        else this._put(cactus(r()));
        this.nextX += nextDinoObstacleGap(this.p, r);
    }
    /** How fast it will be at the place x; the gaps grow a little slower than the speed, so it gets harder. */
    _speedAt(x) { return this.p.runningSpeed + (this.p.speedGain || 0) * Math.max(0, x - MODEL.dinosaurX) / 100; }
    /** One row across all lanes. One lane, `safe`, can always be reached from the one before. */
    _row() {
        const r = this.random, n = this.lanes, pick = list => list.find(([limit]) => limit > this._roll), v = this._speedAt(this.nextX), wall = Math.max(MODEL.wallHeight, this.apex + 1);
        const reach = Math.min(2, Math.floor((this.gap ?? 9) * 0.45 / (v * this.p.laneTime))), from = Math.max(0, this.safe - reach), to = Math.min(n - 1, this.safe + reach); this.safe = from + Math.floor(r() * (to - from + 1));
        const birds = this.nextX > MODEL.firstBird, kind = r(), low = lane => { this._roll = r(); this._put({ lane, ...pick(LOW)[1]() }); }, duck = this.p.duckOnlyBirds / 100;
        if (kind < 0.12) this._put({ type: 'log', look: 'log', y: 0, width: 0.62, height: 0.62, span: n });
        else if (birds && kind < 0.12 + duck * 0.45) this._put({ ...this._flock(), span: n });
        else for (let lane = 0; lane < n; lane++) {
            const t = r(); if (lane === this.safe) { if (t < 0.3) low(lane); else if (birds && t < 0.3 + duck) this._put({ lane, ...this._flock() }); continue; }
            if (t < 0.52) { this._roll = r(); const [, look, width] = pick(HIGH); this._put({ type: 'wall', look, lane, y: 0, width, height: wall * (0.9 + 0.25 * r()) }); } else if (t < 0.74) low(lane); else if (birds && t < 0.74 + duck * 0.5) this._put({ lane, ...this._flock() });
        }
        const flight = 2 * this.p.jumpSpeed / this.p.gravity * v, scaled = nextDinoObstacleGap(this.p, r) * (v / this.p.runningSpeed) ** 0.7; this.gap = Math.max(scaled, flight * 0.55 + 1.6); this.nextX += this.gap;
    }

    /* Keys */
    jump() { if (this.dead) return; if (this.onGround) this._leap(); else this.wanted = this.time + this.p.jumpBufferTime; }
    _leap() { this.vy = this.p.jumpSpeed; this.onGround = false; this.ducking = false; this.wanted = -1; this.events.push('jump'); }
    duck(held) { if (held && !this.ducking && this.onGround && !this.dead) this.events.push('duck'); this.ducking = held; if (held && !this.onGround) { if (!this.diving) this.events.push('dive'); this.diving = true; this.vy = Math.min(this.vy, -this.p.jumpSpeed * 0.95); } }
    /** The sprint key is down or not. */
    run(held) { if (held && !this.sprinting && !this.dead) this.events.push('sprint'); this.sprinting = held; }
    /** -1 or 1 while the key for the left or right is held, otherwise 0; it counts on a ledge. */
    lean(way) { if (way !== this.held) this.charge = 0; this.held = way; }
    /** A held key goes on from lane to lane, as in Tetris: first the delay DAS, then a lane every ARR. */
    _repeat(h) {
        if (this.lanes < 2 || !this.held || this.ledge) { this.charge = 0; return; } const das = this.p.das / 1000, arr = this.p.arr / 1000; this.charge += h; while (this.charge >= das - 1e-9) { const from = this.lane; this.steer(this.held); if (this.lane === from) { this.charge = das; if (arr > 0) this.charge -= Math.min(h, arr); break; } this.rush = true; if (arr > 0) this.charge -= arr; }
    }
    /** One lane to the left (-1) or right (1). */
    steer(way) { if (this.ledge) return; const to = Math.max(0, Math.min(this.lanes - 1, this.lane + way)); if (this.dead || to === this.lane) return; this.lane = to; this.events.push('side'); }

    advance(dt) {
        this.accumulator = Math.min(this.accumulator + Math.min(0.05, Number(dt) || 0), MODEL.fixedTimeStep * MODEL.maximumSubsteps);
        while (this.accumulator >= MODEL.fixedTimeStep && !this.dead) { this.step(MODEL.fixedTimeStep); this.accumulator -= MODEL.fixedTimeStep; }
    }
    step(h) {
        const go0 = this.speed * h, room = MODEL.sprintGaps * this.p.meanObstacleGap * (this.pace / this.p.runningSpeed) ** 0.7; this.sprint = this.sprinting && !(this.ducking && !this.onGround) ? Math.min(1, this.sprint + go0 / room) : Math.max(0, this.sprint - h / MODEL.sprintFade);
        this.time += h; this.distance += go0; this.vy -= this.p.gravity * h; this.y += this.vy * h;
        if (this.y <= 0) { this.y = 0; this.vy = 0; if (!this.onGround) this.events.push('land'); this.onGround = true; this.diving = false; if (this.time <= this.wanted) this._leap(); }
        const l = this.lanes > 1 ? this.ledge : null; if (l) { // no lanes here: the slope pulls, the key pushes back
            const k = ledgeSlope(l, this.x), aim = (-l.wall * this.p.slideSpeed * k * (this.onGround ? 1 : 0.6)) + this.held * MODEL.push; this.slip += (aim - this.slip) * Math.min(1, h * 14); this.side += this.slip * h; const most = l.lane + l.wall * 0.12; if ((this.side - most) * l.wall > 0) { this.side = most; this.slip = 0; }
            this.side = Math.max(-0.4, Math.min(this.lanes - 0.6, this.side)); if (l.wall < 0 ? this.side > this.lanes - 1 : this.side < 0) this.side = l.wall < 0 ? this.lanes - 1 : 0; this.lane = Math.max(0, Math.min(this.lanes - 1, Math.round(this.side)));
        } else this.slip = 0;
        this._repeat(h); const off = l ? 0 : this.lane - this.side, go = h / ((this.rush ? Math.min(this.p.laneTime, Math.max(0.02, this.p.arr / 1000)) : this.p.laneTime) || 1); if (!l) this.side = Math.abs(off) <= go ? this.lane : this.side + Math.sign(off) * go; if (this.side === this.lane) this.rush = false;
        this._spawn(); while (this.obstacles.length && this.obstacles[0].x < this.distance - MODEL.behind) this.obstacles.shift();
        while (this.lands.length && this.lands[0].x1 < this.distance - MODEL.behind - 14) this.lands.shift();
        const hole = this.y <= 0 && this._hole(); if (hole) { this.dead = hole; this.events.push('fall'); return; } const hit = this._hit(); if (hit) { this.dead = hit; this.events.push('crash'); }
    }
    /** The chasm or ledge over whose edge the feet are. */
    _hole() { const x = this.x, e = MODEL.foothold; return this.lands.find(l => x > l.x0 + e && x < l.x1 - e && (l.type === 'chasm' || (this.side - l.lane) * -l.wall > ledgeWidth(l, x) + e / MODEL.laneWidth)) || null; }
    _hit() {
        const low = this.ducking && this.onGround, w = low ? MODEL.dinosaurCrouchWidth : MODEL.dinosaurWidth, tall = low ? MODEL.dinosaurCrouchHeight : MODEL.dinosaurHeight, x = this.x + (low ? 0.08 : 0), left = x - w / 2 + MODEL.collisionInset, right = x + w / 2 - MODEL.collisionInset, bottom = this.y + MODEL.collisionInset, top = this.y + tall - MODEL.collisionInset;
        return this.obstacles.find(o => o.x - o.width / 2 + 0.05 < right && o.x + o.width / 2 - 0.05 > left && top > o.y + 0.04 && bottom < o.y + o.height - 0.04 && (this.lanes === 1 || o.span > 1 || Math.abs(this.side - o.lane) * MODEL.laneWidth < (MODEL.dinosaurSide + Math.min(o.width, 1.1)) / 2 - 0.06)) || null;
    }
}
