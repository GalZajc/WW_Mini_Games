/**
 * Bulkhead — the rules of the shape modes: the same flight, but the body is made of several cubes,
 * can be turned, and may rearrange itself after every wall. Some holes are traps.
 */
import { requireInteger } from '../../core/SettingsValidation.js';
import { GRID_DEFAULTS, GridFlight, validateGrid } from './rules.js';
import { TURNS, decoys, extent, grow, silhouette, tightest, turned, keyOf } from './shapes.js';

export const SHAPE_DEFAULTS = Object.freeze({ ...GRID_DEFAULTS, cols: 12, rows: 9, startSpeed: 10, acceleration: 0.1, gapMin: 40, gapMax: 55, cubes: 5, traps: 1, changeShape: true });
/** Turning in space takes much longer to think through: slower flight, smaller grid. */
export const SOLID_DEFAULTS = Object.freeze({ ...SHAPE_DEFAULTS, cols: 9, rows: 7, startSpeed: 6, acceleration: 0.04, gapMin: 55, gapMax: 70, cubes: 6 });
const TRIES = 60;

export function validateShapes(settings, { solid = false } = {}) {
    const s = validateGrid({ ...(solid ? SOLID_DEFAULTS : SHAPE_DEFAULTS), ...settings });
    requireInteger(s.cubes, 'Number of cubes', { minimum: 1 }); requireInteger(s.traps, 'Trap holes', { minimum: 0 });
    if (Math.min(Number(s.cols), Number(s.rows)) < Number(s.cubes)) throw new Error('Grid width and height must be at least the number of cubes, so the shape can turn.');
    if (solid && Number(s.gapMin) <= 2 * Number(s.cubes)) throw new Error('Minimum wall distance must be greater than twice the number of cubes, so the shape fits between two walls.');
    return s;
}

export class ShapeFlight extends GridFlight {
    constructor(settings = {}, random = Math.random) {
        const s = validateShapes(settings, { solid: settings.solid }); super(s, random);
        this.solid = Boolean(settings.solid); this.cubes = Number(s.cubes); this.traps = Number(s.traps); this.changeShape = Boolean(s.changeShape);
        this.cells = this.wall(0).shape; this.changes = []; this._stay();
    }
    /** From the pivot to the front and to the back face, in cells. */
    get front() { return 0.5 + extent(this.cells)[2][1]; }
    get back() { return 0.5 - extent(this.cells)[2][0]; }
    /** So far must the pivot be behind a wall that this body and the next one can turn freely. */
    get clear() { return this.solid ? 0.5 + Math.max(...[...this.cells, ...this.nextWall.shape].flat().map(Math.abs)) : 0.5; }
    fits(wall) { return this.cells.every(([x, z]) => wall.open.has(this.x + x + this.cols * (this.z + z))); }
    _limit(axis) { const [a, b] = extent(this.cells)[axis === 'x' ? 0 : 1]; return [-a, (axis === 'x' ? this.cols : this.rows) - 1 - b]; }
    /** Pushes the body back into the grid. */
    _stay() { for (const axis of ['x', 'z']) { const [a, b] = this._limit(axis); this[axis] = Math.max(a, Math.min(b, this[axis])); } }

    /** Names of turns and of moves overlap, so the keys use rollLeft and rollRight for the turns about the line of flight. */
    press(name) {
        const turn = { rollLeft: 'left', rollRight: 'right' }[name] || (name === 'left' || name === 'right' ? null : TURNS[name] && name);
        if (!turn) return super.press(name); if (this.dead || (!this.solid && turn !== 'left' && turn !== 'right')) return;
        if (this.inside) this.waiting.push({ turn }); else this._turn(turn);
    }
    release(name) { if (name === 'left' || name === 'right' || !(TURNS[name] || name.startsWith('roll'))) super.release(name); }
    _do(action) { return action.turn ? this._turn(action.turn) : super._do(action); }
    _turn(name) {
        const old = [this.cells, this.x, this.z]; this.cells = turned(this.cells, name); this._stay();
        // So close to a wall that the turned body would stick into it: only if it fits into the hole.
        const wall = this.nextWall; if (this.y + this.front > wall.y && !this.fits(wall)) { [this.cells, this.x, this.z] = old; return false; }
        this.changes.push({ turn: name }); this.moves++; return true;
    }
    _out() { if (!this.changeShape) return; const from = this.cells; this.cells = this.nextWall.shape; this.changes.push({ from, to: this.cells }); this._stay(); }

    /** The next wall: the body that flies to it, the hole for it and the traps. */
    _hole(last) {
        const { random, cols, rows } = this, any = list => list[Math.floor(random() * list.length)], fresh = !last || this.changeShape, shape = fresh ? grow(this.cubes, this.solid, random) : last.shape;
        // It always has to be turned, unless it looks the same from all sides.
        const before = keyOf(silhouette(fresh ? shape : last.goal)), ways = tightest(shape, this.solid), other = ways.filter(o => keyOf(silhouette(o)) !== before), goal = any(other.length ? other : ways);
        const place = cells => { const [[a, b], [c, d]] = extent(cells), x = -a + Math.floor(random() * (cols - b + a)), z = -c + Math.floor(random() * (rows - d + c)); return { x, z, cells: cells.map(([u, v]) => [u + x, v + z]) }; };
        const at = place(silhouette(goal)), open = new Set(at.cells.map(([x, z]) => x + cols * z)), traps = [], wrong = this.traps ? decoys(shape, this.solid) : [];
        // Between two holes there is always solid wall, also diagonally.
        const free = ([x, z]) => { for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) if (x + i >= 0 && x + i < cols && open.has(x + i + cols * (z + k))) return false; return true; };
        for (let t = 0; t < this.traps && wrong.length; t++) for (let i = 0; i < TRIES; i++) { const trap = place(any(wrong)); if (!trap.cells.every(free)) continue; for (const [x, z] of trap.cells) open.add(x + cols * z); traps.push(trap.cells); break; }
        return { x: at.x, z: at.z, shape, goal, hole: at.cells, traps, open };
    }
}
