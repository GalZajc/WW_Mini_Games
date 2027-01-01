/**
 * Bulkhead — the rules of the discrete flight, without any drawing.
 *
 * A cube of side 1 flies forward and always stands exactly in one cell of a
 * cols x rows grid. Every wall fills the whole grid except for one hole of
 * exactly one cell. Lengths are in cells, times in seconds.
 *   speed(t) = startSpeed + acceleration * t
 *
 * The dash (see `dash`) adds one period of a cosine to this straight line:
 *   v(t) = u + (w - u) t / T + A/2 (1 - cos(2 pi t / T)),   0 <= t <= T
 * u is the speed at the start and w = sqrt(u^2 + 2 a D) the speed the cube would
 * have in the next hole anyway, D cells away. The integral has to be D, so
 *   D = (u + w) T / 2 + A T / 2   =>   A = 2 D / T - (u + w).
 * A narrower hump is therefore higher, and at both ends v is exactly as without it.
 */
import { requireFiniteNumber, requireInteger, requireOrderedRange, requirePositiveNumber } from '../../core/SettingsValidation.js';

export const GRID_DEFAULTS = Object.freeze({
    cols: 15, rows: 10, startSpeed: 14, acceleration: 0.2, gapMin: 35, gapMax: 60, wallThickness: 1,
    holdRepeat: true, das: 130, arr: 50, turbo: 3, dashTime: 300,
});
export const DIRECTIONS = Object.freeze({ left: ['x', -1], right: ['x', 1], down: ['z', -1], up: ['z', 1] });
const TIME_STEP = 0.001;

export function validateGrid(settings, { flat = false } = {}) {
    const s = { ...GRID_DEFAULTS, ...settings };
    requireInteger(s.cols, flat ? 'Number of columns' : 'Grid width', { minimum: flat ? 2 : 1 });
    if (!flat) {
        requireInteger(s.rows, 'Grid height', { minimum: 1 });
        if (Number(s.cols) * Number(s.rows) < 2) throw new Error('The grid needs at least two cells.');
    }
    requirePositiveNumber(s.startSpeed, 'Starting speed');
    requireFiniteNumber(s.acceleration, 'Acceleration', { minimum: 0 });
    requireOrderedRange(s.gapMin, s.gapMax, 'Minimum wall distance', 'Maximum wall distance');
    // The cube is one cell long: with less room it would never leave the holes.
    if (Number(s.gapMin) <= 1) throw new Error('Minimum wall distance must be greater than 1, so the cube fits between two walls.');
    requirePositiveNumber(s.wallThickness, 'Wall thickness');
    requireFiniteNumber(s.das, 'DAS', { minimum: 0 });
    requireFiniteNumber(s.arr, 'ARR', { minimum: 0 });
    requireFiniteNumber(s.turbo, 'Turbo multiplier', { minimum: 1 });
    requirePositiveNumber(s.dashTime, 'Dash time');
    return s;
}

export class GridFlight {
    constructor(settings = {}, random = Math.random) {
        const s = validateGrid(settings, { flat: settings.flat });
        this.cols = Number(s.cols); this.rows = settings.flat ? 1 : Number(s.rows);
        this.startSpeed = Number(s.startSpeed); this.acceleration = Number(s.acceleration);
        this.gapMin = Number(s.gapMin); this.gapMax = Number(s.gapMax); this.thickness = Number(s.wallThickness);
        this.holdRepeat = Boolean(s.holdRepeat); this.das = Number(s.das) / 1000; this.arr = Number(s.arr) / 1000; this.turbo = Number(s.turbo); this.dashTime = Number(s.dashTime) / 1000;
        this.random = random;
        this.x = Math.floor((this.cols - 1) / 2); this.z = Math.floor((this.rows - 1) / 2);
        this.y = 0; this.time = 0; this.base = this.startSpeed; this.fast = false; this.dashing = null; this.score = 0; this.dead = false; this.hit = null;
        this.next = 0; this.first = 0; this.inside = null; this.walls = [];
        this.waiting = []; this.held = { x: [], z: [] };
        this.moves = 0;
    }

    /** Speed right now; `base` is the straight line without the hump of a dash. */
    get speed() { const d = this.dashing; return d ? d.u + (d.w - d.u) * d.t / d.T + d.A / 2 * (1 - Math.cos(2 * Math.PI * d.t / d.T)) : this.base; }
    get nextWall() { return this.wall(this.next); }

    /** Wall number i; walls are made only when somebody needs them. */
    wall(i) {
        while (this.first + this.walls.length <= i) {
            const last = this.walls[this.walls.length - 1], gap = this.gapMin + this.random() * (this.gapMax - this.gapMin);
            // The first wall is one second further away, so the player can look around.
            const y = last ? last.y + this.thickness + gap : 0.5 + this.gapMax + this.startSpeed;
            this.walls.push({ index: this.first + this.walls.length, y, ...this._hole(last) });
        }
        return this.walls[i - this.first];
    }
    /** Any cell except the previous one, each with the same chance. */
    _hole(last) {
        const cells = this.cols * this.rows, previous = last ? last.z * this.cols + last.x : -1;
        let cell = Math.floor(this.random() * (last ? cells - 1 : cells)); if (last && cell >= previous) cell++;
        return { x: cell % this.cols, z: Math.floor(cell / this.cols) };
    }
    /** From the middle of the body to its front and back face; it is out of a hole when its middle is `clear` behind the wall. */
    get front() { return 0.5; } get back() { return 0.5; } get clear() { return 0.5; }
    fits(wall) { return wall.x === this.x && wall.z === this.z; }
    _limit(axis) { return [0, (axis === 'x' ? this.cols : this.rows) - 1]; }
    /** Right after the body has left a wall. */
    _out() {}
    /** Does something that was pressed inside a hole. */
    _do(action) { return this._move(action); }
    /** Forgets walls that are far behind the cube. */
    forget(behind = 40) {
        while (this.first < this.next && this.walls.length > 1 && this.walls[0].y + this.thickness < this.y - behind) { this.walls.shift(); this.first++; }
    }

    press(direction) {
        const [axis] = DIRECTIONS[direction]; if (this.dead || (axis === 'z' && this.rows === 1)) return;
        this.held[axis] = this.held[axis].filter(h => h.direction !== direction);
        this.held[axis].push({ direction, due: this.time + this.das, repeating: false });
        // A cube inside a hole cannot move sideways; the click counts as soon as it is out.
        if (this.inside) this.waiting.push(direction); else this._move(direction);
    }
    release(direction) { const [axis] = DIRECTIONS[direction]; this.held[axis] = this.held[axis].filter(h => h.direction !== direction); }
    releaseAll() { this.held = { x: [], z: [] }; this.fast = false; }
    /** Turbo: keys that already repeat do so `turbo` times faster. */
    setTurbo(on) { this.fast = on; if (on) for (const list of Object.values(this.held)) for (const key of list) if (key.repeating) key.due = Math.min(key.due, this.time + this._interval()); }
    _interval() { return this.arr / (this.fast ? this.turbo : 1); }

    /** Shoots to the middle of the next hole and is there as fast as it would be without the dash. */
    dash() {
        if (this.dead || this.dashing) return false;
        const from = this.y, D = this.nextWall.y + this.thickness / 2 - from, u = this.base, w = Math.sqrt(u * u + 2 * this.acceleration * D), T = this.dashTime, A = 2 * D / T - (u + w);
        if (A <= 0) return false; // Already so close that the hump would have to slow the cube down.
        this.dashing = { from, D, u, w, T, A, t: 0 }; return true;
    }

    _move(direction) {
        const [axis, sign] = DIRECTIONS[direction], to = this[axis] + sign, [low, high] = this._limit(axis);
        if (to < low || to > high) return false;
        this[axis] = to; this.moves++; return true;
    }
    _repeat() {
        if (!this.holdRepeat || this.inside) return;
        for (const axis of ['x', 'z']) {
            const key = this.held[axis][this.held[axis].length - 1]; if (!key || this.time < key.due - 1e-9) continue;
            if (this.arr === 0) { while (this._move(key.direction)); continue; }
            key.repeating = true; this._move(key.direction); key.due = Math.max(key.due, this.time - TIME_STEP) + this._interval();
        }
    }

    /** events: [{ t, direction, down }], t = seconds after the start of this step; direction may also be 'turbo' or 'dash'. */
    step(dt, events = []) {
        let done = 0, i = 0;
        while (!this.dead) {
            while (i < events.length && events[i].t <= done + 1e-9) { const e = events[i++]; if (e.direction === 'turbo') this.setTurbo(e.down); else if (e.direction === 'dash') { if (e.down) this.dash(); } else if (e.down) this.press(e.direction); else this.release(e.direction); }
            if (dt - done <= 1e-9) break;
            this._repeat();
            const h = Math.min(TIME_STEP, dt - done, i < events.length ? Math.max(1e-6, events[i].t - done) : Infinity);
            this._advance(h); this.time += h; done += h;
            this._walls();
        }
        this.forget();
    }
    _advance(h) {
        const d = this.dashing; if (!d) { this.y += this.base * h + this.acceleration * h * h / 2; this.base += this.acceleration * h; return; }
        d.t += h; const t = Math.min(d.t, d.T), rest = d.t - d.T;
        this.y = d.from + d.u * t + (d.w - d.u) * t * t / (2 * d.T) + d.A / 2 * (t - d.T / (2 * Math.PI) * Math.sin(2 * Math.PI * t / d.T)); this.base = d.u + (d.w - d.u) * t / d.T;
        if (rest >= -1e-9) { this.y = d.from + d.D; this.base = d.w; this.dashing = null; if (rest > 1e-9) this._advance(rest); }
    }
    _walls() {
        for (;;) {
            if (this.inside) {
                if (this.y - this.clear <= this.inside.y + this.thickness) return;
                this.inside = null; this._out(); for (const action of this.waiting.splice(0)) this._do(action);
            }
            const wall = this.nextWall; if (this.y + this.front < wall.y) return;
            if (!this.fits(wall)) { this.y = wall.y - this.front; this.dead = true; this.hit = wall; return; }
            this.inside = wall; this.next++; this.score++;
        }
    }
}
