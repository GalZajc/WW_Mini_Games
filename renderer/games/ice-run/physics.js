/**
 * Ice Run: the random track and the motion of the sled. No drawing here.
 *
 * The ice is the inside of a tube of radius R around a centre line. Frame of the line: T ahead, S to the right
 * (horizontal), U up. phi is the angle on the ice: 0 at the bottom, positive to the right; e points along the ice
 * across the track and n from the ice to the centre of the tube. The frame turns with the distance s as
 *   T' = kh S + kv U,   S' = -kh T + tw U,   U' = -kv T - tw S.
 * The sled is a point that slides on this surface with v along T and w along e. From d/dt (v T + w e):
 *   ds/dt = v / m,                      m = 1 - R (kh sin(phi) - kv cos(phi))   (the inner side is shorter)
 *   dphi/dt = w / R - tw ds/dt
 *   dv/dt = w ke ds/dt + g sin(slope) - D v / V - A u w / V
 *   dw/dt = -v ke ds/dt - g cos(slope) sin(phi) - D w / V - c w + A u v / V
 *   N = v kn ds/dt + w^2 / R + g cos(slope) cos(phi)
 * with ke = kh cos(phi) + kv sin(phi), kn = -kh sin(phi) + kv cos(phi), V^2 = v^2 + w^2 and the loss
 *   D = mu N + drag V^2 + scrub u^2   (steering costs speed).
 * The runners only turn the velocity (A u is always square to it), so nobody gains speed by wriggling.
 * The runners follow the wish of the driver with a delay: du/dt = (wish - u) / lag, -1 <= wish <= 1.
 */
import { requireFiniteNumber, requirePositiveNumber } from '../../core/SettingsValidation.js';

export const DEFAULTS = Object.freeze({ length: 1200, slope: 11, tightness: 2.4, startSpeed: 8, steering: 7.5, friction: 0.012, trackNumber: 0, showLine: false });
export const ICE = Object.freeze({
    g: 9.81, R: 2.6, drag: 0.0008, scrub: 0.4, damping: 0.7, lag: 0.12,
    lipLow: 1.05, lipHigh: 1.7,         // radians: edge of the ice on a straight and on the outer side of a sharp curve
    lipCurvature: 0.02,                 // 1/m, curvature at which the outer wall is about two thirds higher
    easeMin: 0.8, easeMore: 0.4,        // s, how long the sled needs through the entry of a curve
    step: 1 / 240, ds: 1,
    clearance: 26,                      // m between two parts of the track
});

export const seeded = seed => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export function validateIceRun(settings) {
    const s = { ...DEFAULTS, ...settings };
    requireFiniteNumber(s.length, 'Track length', { minimum: 200, maximum: 5000 }); requireFiniteNumber(s.slope, 'Slope', { minimum: 2, maximum: 25 }); requireFiniteNumber(s.tightness, 'Curve force', { minimum: 0.5, maximum: 6 });
    requirePositiveNumber(s.startSpeed, 'Start speed'); requirePositiveNumber(s.steering, 'Steering'); requireFiniteNumber(s.friction, 'Ice friction', { minimum: 0 }); requireFiniteNumber(s.trackNumber, 'Track number', { minimum: 0 });
    if (Number(s.friction) >= Number(s.slope) / 100 * 0.6) throw new Error('With this much friction the sled would stop: choose a steeper slope or slicker ice.');
    return s;
}

/** Tables at every metre: x, y, z of the centre of the tube, heading, slope, kh, kv, tw. */
export class Track {
    constructor(settings = {}, seed = 1) {
        const s = validateIceRun(settings); this.settings = s; this.friction = Number(s.friction); this.steering = Number(s.steering); this.seed = seed; this.length = Math.round(Number(s.length)); this.n = this.length + 80; // a run-out after the finish
        for (let attempt = 0; ; attempt++) { const random = seeded(seed * 7919 + attempt); this._plan(random); if (this._layout() || attempt > 300) break; }
    }
    /** Curves whose sideways force at the speed expected there is about the chosen one, with soft entries and exits. */
    _plan(random) {
        const s = this.settings, g = ICE.g, grade = Number(s.slope) / 100, turn = this.turn = new Float64Array(this.n + 1), incline = this.incline = new Float64Array(this.n + 1); this.curves = [];
        const a = random() * 6.28, b = random() * 6.28; for (let i = 0; i <= this.n; i++) { const wave = 1 + 0.28 * Math.sin(i / 47 + a) + 0.2 * Math.sin(i / 19 + b), start = 1 + 0.9 * Math.exp(-i / 25), out = Math.max(0, Math.min(1, (i - this.length) / 40)); incline[i] = grade * (wave * start * (1 - out) - 0.6 * out); }
        let v2 = Number(s.startSpeed) ** 2, heading = 0, at = 25 + random() * 15, last = 0; const speed = new Float64Array(this.n + 1);
        for (let i = 0; i <= this.n; i++) { speed[i] = Math.sqrt(v2); v2 = Math.max(9, v2 + 2 * (g * incline[i] - Number(s.friction) * g * 1.6 - ICE.drag * v2)); }
        while (at < this.length - 30) {
            // Mostly the other way than before; the track must keep going down the mountain.
            let side = last ? (random() < 0.78 ? -last : last) : random() < 0.5 ? 1 : -1; const v = speed[Math.round(at)], force = Number(s.tightness) * g * (0.55 + 0.75 * random()), k = Math.min(1 / 16, force / (v * v)); let angle = 0.45 + 2.1 * random() ** 1.3;
            if (Math.abs(heading + side * angle) > 1.75) side = -Math.sign(heading) || side; angle = Math.min(angle, 1.75 - side * heading); if (angle < 0.3) { at += 8; continue; }
            // The curvature rises and falls as a smooth step over the time the sled needs to climb.
            const ease = Math.max(8, v * (ICE.easeMin + ICE.easeMore * random())), hold = Math.max(0, angle / k - ease), end = at + 2 * ease + hold, top = angle / (ease + hold); if (end > this.length - 15) break;
            for (let i = Math.floor(at); i <= Math.ceil(end); i++) { const u = Math.max(0, Math.min(1, (i - at) / ease, (end - i) / ease)); turn[i] += side * top * u * u * (3 - 2 * u); }
            this.curves.push({ from: at, to: end, side, angle }); heading += side * angle; last = side; at = end + (random() < 0.3 ? 2 : 10 + 45 * random() ** 1.5);
        }
    }
    _layout() {
        const n = this.n, f = k => this[k] = new Float64Array(n + 1), x = f('x'), y = f('y'), z = f('z'), kh = f('kh'), kv = f('kv'), tw = f('tw'), heading = f('heading'), slope = f('slope'), gs = f('gs'), gc = f('gc'), lipLeft = f('lipLeft'), lipRight = f('lipRight');
        for (let i = 0; i <= n; i++) {
            slope[i] = Math.atan(this.incline[i]); if (i) { const h = (heading[i - 1] + heading[i - 1] + (this.turn[i - 1] + this.turn[i]) / 2) / 2, p = (slope[i - 1] + slope[i]) / 2; heading[i] = heading[i - 1] + (this.turn[i - 1] + this.turn[i]) / 2; x[i] = x[i - 1] + Math.sin(h) * Math.cos(p); z[i] = z[i - 1] - Math.cos(h) * Math.cos(p); y[i] = y[i - 1] - Math.sin(p); }
        }
        for (let i = 0; i <= n; i++) {
            const a = Math.max(0, i - 1), b = Math.min(n, i + 1); kh[i] = this.turn[i] * Math.cos(slope[i]); kv[i] = -(slope[b] - slope[a]) / (b - a); tw[i] = -this.turn[i] * Math.sin(slope[i]); gs[i] = ICE.g * Math.sin(slope[i]); gc[i] = ICE.g * Math.cos(slope[i]);
        }
        this.bend = kv.map(v => -v); this.dx = x.map((_, i) => Math.sin(heading[i]) * Math.cos(slope[i])); this.dy = x.map((_, i) => -Math.sin(slope[i])); this.dz = x.map((_, i) => -Math.cos(heading[i]) * Math.cos(slope[i]));
        // The outer wall is higher before, in and after a curve.
        for (let i = 0; i <= n; i++) { let l = 0, r = 0; for (let j = Math.max(0, i - 24); j <= Math.min(n, i + 34); j += 2) { const w = j < i ? 1 - (i - j) / 34 : 1 - (j - i) / 44; l = Math.max(l, this.turn[j] * w); r = Math.max(r, -this.turn[j] * w); } const lip = k => ICE.lipLow + (ICE.lipHigh - ICE.lipLow) * (1 - Math.exp(-k / ICE.lipCurvature)); lipLeft[i] = lip(l); lipRight[i] = lip(r); }
        const D = ICE.clearance; for (let i = 0; i <= n; i += 6) for (let j = i + 90; j <= n; j += 6) if ((x[i] - x[j]) ** 2 + (z[i] - z[j]) ** 2 < D * D) return false; return true;
    }
    at(name, s) { const a = this[name], i = Math.max(0, Math.min(this.n - 1, Math.floor(s))), f = Math.max(0, Math.min(1, s - i)); return a[i] + (a[i + 1] - a[i]) * f; }
    /** Frame of the line at s; `ice` gives a point at a height above the ice and the normal there. */
    frame(s) {
        const h = this._smooth('heading', this.turn, s), p = this._smooth('slope', this.bend, s), sh = Math.sin(h), ch = Math.cos(h), sp = Math.sin(p), cp = Math.cos(p);
        return { x: this._smooth('x', this.dx, s), y: this._smooth('y', this.dy, s), z: this._smooth('z', this.dz, s), T: [sh * cp, -sp, -ch * cp], S: [ch, 0, sh], U: [sh * sp, cp, -ch * sp] };
    }
    /** Cubic through the table with the given slopes, so the line has no corners at the metres. */
    _smooth(name, d, s) { const a = this[name], i = Math.max(0, Math.min(this.n - 1, Math.floor(s))), f = Math.max(0, Math.min(1, s - i)), g = 1 - f; return a[i] * g * g * (1 + 2 * f) + a[i + 1] * f * f * (3 - 2 * f) + d[i] * f * g * g - d[i + 1] * f * f * g; }
    ice(s, phi, height = 0, f = this.frame(s)) { const a = Math.sin(phi), b = -Math.cos(phi), r = ICE.R - height, n = [0, 1, 2].map(i => -(a * f.S[i] + b * f.U[i])); return { p: [f.x - n[0] * r, f.y - n[1] * r, f.z - n[2] * r], n, e: [0, 1, 2].map(i => -b * f.S[i] + a * f.U[i]), f }; }
    lip(s, side) { return side > 0 ? this.at('lipRight', s) : this.at('lipLeft', s); }
}

/** The equations of motion at one place; `out` receives d/dt of phi, w, v, u, s and then N. One function for player and perfect run. */
export function motion(T, s, phi, w, v, u, wish, out) {
    const i = s <= 0 ? 0 : s >= T.n ? T.n - 1 : Math.floor(s), f = s <= 0 ? 0 : s >= T.n ? 1 : s - i, kh = T.kh[i] + (T.kh[i + 1] - T.kh[i]) * f, kv = T.kv[i] + (T.kv[i + 1] - T.kv[i]) * f, tw = T.tw[i] + (T.tw[i + 1] - T.tw[i]) * f, gs = T.gs[i] + (T.gs[i + 1] - T.gs[i]) * f, gc = T.gc[i] + (T.gc[i + 1] - T.gc[i]) * f, sin = Math.sin(phi), cos = Math.cos(phi), R = ICE.R;
    const m = 1 - R * (kh * sin - kv * cos), ds = v / m, ke = kh * cos + kv * sin, kn = -kh * sin + kv * cos, N = v * kn * ds + w * w / R + gc * cos, press = 0.5 * (N + Math.sqrt(N * N + 1)), V = Math.sqrt(v * v + w * w), D = T.friction * press + ICE.drag * V * V + ICE.scrub * u * u, a = T.steering * u;
    out[4] = ds; out[5] = N; out[0] = w / R - tw * ds; out[2] = w * ke * ds + gs - (D * v + a * w) / V; out[1] = -v * ke * ds - gc * sin - (D * w - a * v) / V - ICE.damping * w; out[3] = (wish - u) / ICE.lag; return out;
}

export class Sled {
    constructor(track) { this.track = track; this.s = 0; this.phi = 0; this.w = 0; this.v = Number(track.settings.startSpeed); this.u = 0; this.time = 0; this.out = false; this.finished = 0; this.N = ICE.g; this.left = 0; }
    get speed() { return Math.hypot(this.v, this.w); }
    step(dt, wish) { this.left += dt; while (this.left >= ICE.step - 1e-12 && !this.out && !this.finished) { this.left -= ICE.step; this._step(ICE.step, wish); } }
    _step(h, wish) {
        const T = this.track, k = this.k ||= [0, 1, 2, 3].map(() => new Float64Array(6)), { s, phi, w, v, u } = this; wish = Math.max(-1, Math.min(1, wish));
        motion(T, s, phi, w, v, u, wish, k[0]); for (let i = 1; i < 4; i++) { const q = k[i - 1], c = i === 3 ? h : h / 2; motion(T, s + q[4] * c, phi + q[0] * c, w + q[1] * c, v + q[2] * c, u + q[3] * c, wish, k[i]); }
        const sum = i => h / 6 * (k[0][i] + 2 * k[1][i] + 2 * k[2][i] + k[3][i]); this.s += sum(4); this.phi += sum(0); this.w += sum(1); this.v = Math.max(0.5, v + sum(2)); this.u += sum(3); this.N = k[0][5]; this.time += h;
        if (this.s >= T.length) { this.finished = this.time - h * (this.s - T.length) / (this.s - s); return; }
        if (Math.abs(this.phi) > T.lip(this.s, Math.sign(this.phi))) this.out = true;
    }
}
