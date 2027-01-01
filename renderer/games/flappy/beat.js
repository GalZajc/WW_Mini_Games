/** Beating wings of the Flappy birds. Every press starts a strong stroke down; between presses the wings keep beating calmly. */
const BEAT = Object.freeze({ calm: 11, hard: 24, fade: 3.6, wide: 0.72, wider: 0.42, lift: 0.14, twist: 0.3, hand: 0.55, late: 0.95 }); // rad/s, rad/s more after a press, 1/s, rad ...

export class Beat {
    constructor() { this.phase = Math.random() * 6; this.force = 0; }
    press() { this.phase = Math.PI * 0.42; this.force = 1; }
    tick(dt) { this.force *= Math.exp(-BEAT.fade * dt); this.phase += (BEAT.calm + BEAT.hard * this.force) * dt; }
    /** Angle of the wings above the horizontal. */
    get angle() { return BEAT.lift + Math.sin(this.phase) * (BEAT.wide + BEAT.wider * this.force); }
    /** Part of a whole beat, from 0 to 1, for pictures; 0.25: wings up. */
    get part() { const p = this.phase / (Math.PI * 2) % 1; return p < 0 ? p + 1 : p; }
    /** left, right: wings that lie along x and turn about z. */
    pose([left, right]) { const a = this.angle, twist = Math.cos(this.phase) * BEAT.twist; left.rotation.set(-twist, 0, -a); right.rotation.set(-twist, 0, a); const late = BEAT.hand * Math.sin(this.phase - BEAT.late) * (0.7 + 0.5 * this.force) - 0.06; for (const w of [left, right]) if (w.userData.tip) w.userData.tip.rotation.z = late; }
}
