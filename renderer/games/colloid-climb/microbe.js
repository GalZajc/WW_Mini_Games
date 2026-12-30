/** Colloid Climb, microbe version: a water bear walks on its particle, leaps from the side it stands on and must not be squashed. */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { ColloidView, waterBear } from './view.js';
import { MICROBE, MODEL, lump } from './world.js';

const CAMERA = Object.freeze({ back: 5.6, up: 2.1, clear: 0.45, flip: 0.38, level: 1.6 });
const UP = new THREE.Vector3(0, 1, 0), AHEAD = new THREE.Vector3(0, 0, -1);

export default class MicrobeColloid extends ColloidView {
    static title = 'Microbe';
    static surface = true;
    help() { return ['W A S D: walk around your particle. Mouse: look around. Click: leap.', 'Your own particle hides what is behind it: walk to its top to see up and leap up.', 'Other particles can squash you. A white arc shows where the next one comes from.']; }
    static getSettingsSchema() { return ColloidView.settings(MICROBE); }
    static getControlsSchema() { return [...ColloidView.getControlsSchema(), ...[['forward', 'Walk Forward', 'KeyW'], ['back', 'Walk Back', 'KeyS'], ['left', 'Walk Left', 'KeyA'], ['right', 'Walk Right', 'KeyD']].map(([a, label, code]) => ({ action: `colloid_${a}`, label, defaultBindings: [{ type: 'keyboard', code }] }))]; }

    furnish() { this.bear = waterBear(this.keep); this.scene.add(this.bear); this.up = new THREE.Vector3(0, 1, 0); this.was = new THREE.Vector3(0, 1, 0); this.way = new THREE.Vector3(0, 0, -1); }
    onReset() { this.up.set(0, 1, 0); this.was.set(0, 1, 0); this.way.set(0, 0, -1).applyQuaternion(this.turn).setY(0).normalize(); this.turn.setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), this.way, this.up)); this.flip = null; this.squash = 0; this.pace = 0; this.steps = 0; this.lift = 1; }
    hidden() { return false; }
    get normal() { const n = this.world.normal; return new THREE.Vector3(n.x, n.y, n.z); }

    /** Along the surface, as seen by the player; looking straight at the ground, "ahead" is the upper edge of the picture. */
    walk() {
        const held = a => this.input.isActionDown(`colloid_${a}`) ? 1 : 0, f = held('forward') - held('back'), r = held('right') - held('left'); this.moving = Boolean(this.world.ride && (f || r)); if (!this.moving) return null;
        const n = this.normal, ahead = this._ahead(this.turn, n), side = new THREE.Vector3().crossVectors(ahead, n); return ahead.multiplyScalar(f).addScaledVector(side, r).normalize();
    }
    _ahead(turn, n) { const look = AHEAD.clone().applyQuaternion(turn), top = UP.clone().applyQuaternion(turn), s = look.dot(n), v = look.addScaledVector(top, -s * 1.0); v.addScaledVector(n, -v.dot(n)); if (v.lengthSq() < 1e-6) v.copy(top).addScaledVector(n, -top.dot(n)); return v.normalize(); }
    /** After the landing the ground is where the particle is: the view tips back until it lies on the surface. */
    onLand() {
        const n = this.normal, ahead = UP.clone().applyQuaternion(this.turn); ahead.addScaledVector(n, -ahead.dot(n)); if (ahead.lengthSq() < 0.05) { ahead.copy(AHEAD).applyQuaternion(this.turn); ahead.addScaledVector(n, -ahead.dot(n)); } ahead.normalize().addScaledVector(n, 0.12).normalize();
        this.flip = { t: 0, from: this.turn.clone(), to: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), ahead, n)), up: this.up.clone() }; this.was.copy(n); this.squash = 1; this.way.copy(ahead);
    }
    turnView(q) { super.turnView(q); if (this.flip) { this.flip.from.multiply(q); this.flip.to.multiply(q); } }

    place(dt) {
        const w = this.world, a = w.player, n = this.normal, j = w.jump;
        if (w.ride) {
            // The view turns with the ground under the feet.
            const carry = new THREE.Quaternion().setFromUnitVectors(this.was, n); this.was.copy(n); this.way.applyQuaternion(carry); if (this.flip) { this.flip.from.premultiply(carry); this.flip.to.premultiply(carry); } else this.turn.premultiply(carry);
            if (this.flip) { this.flip.t += dt / CAMERA.flip; const u = Math.min(1, this.flip.t), e = u * u * (3 - 2 * u); this.turn.slerpQuaternions(this.flip.from, this.flip.to, e); this.up.copy(this.flip.up).lerp(n, e).normalize(); if (u >= 1) this.flip = null; }
            else {
                this.up.copy(n);
                // A tilted horizon levels out by itself; looking along the axis of the particle there is nothing to level.
                const look = AHEAD.clone().applyQuaternion(this.turn), right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.turn), flat = Math.sqrt(Math.max(0, 1 - look.dot(n) ** 2)), top = UP.clone().applyQuaternion(this.turn), roll = Math.atan2(right.dot(n), top.dot(n)); if (flat > 0.05) this.turn.multiply(new THREE.Quaternion().setFromAxisAngle(AHEAD, roll * (1 - Math.exp(-dt * CAMERA.level * 2.2 * flat * flat))));
            }
        }
        // The bear stands on the bumpy surface and looks where it walks or leaps.
        const p = w.ride, foot = new THREE.Vector3(a.x, a.y, a.z); if (p) { const q = new THREE.Quaternion(p.q0, p.q1, p.q2, p.q3).invert(), o = n.clone().applyQuaternion(q); foot.addScaledVector(n, p.r * (lump(p.shape, o.x, o.y, o.z) - 1)); } else if (j) foot.addScaledVector(this.up, -0.5);
        const walk = p && this.moving ? this.walk() : null, want = j ? new THREE.Vector3(j.way.x, j.way.y, j.way.z) : walk || this._ahead(this.turn, this.up); this.way.lerp(want, 1 - Math.exp(-dt * 10)); const top = this.up.clone(); if (!j) this.way.addScaledVector(top, -this.way.dot(top)); if (this.way.lengthSq() < 1e-6) this.way.copy(want); this.way.normalize();
        const m = new THREE.Matrix4().lookAt(new THREE.Vector3(), this.way, top); this.bear.quaternion.setFromRotationMatrix(m); this.bear.position.copy(foot); this.squash *= Math.exp(-dt * 9); const s = this.squash * Math.cos(this.clock * 26) * 0.28, flat = this.phase === 'dead' && w.cause === 'crush' ? Math.max(0.08, 1 - this.deadFor * 9) : 1, size = this.phase === 'dead' && w.cause === 'pipe' ? Math.max(0.01, 1 - this.deadFor * 2) : 1; this.bear.scale.set((1 + s * 0.5) * (2 - flat) ** 0.6, (1 - s) * flat, (1 + s * 0.5) * (2 - flat) ** 0.6).multiplyScalar(size);
        this.pace += ((this.moving && p ? 1 : 0) - this.pace) * (1 - Math.exp(-dt * 12)); this.steps += dt * (4 + this.pace * 13); for (const { leg, s: side, i } of this.bear.userData.legs) { const t = this.steps + i * 1.6 + (side > 0 ? Math.PI : 0); leg.rotation.set(j ? (i < 2 ? 1.15 : -1.15) : Math.sin(t) * (0.1 + 0.5 * this.pace), 0, side * (j ? 0.55 : 0.12 + Math.max(0, Math.cos(t)) * 0.25 * this.pace)); } this.bear.userData.head.rotation.set(0, Math.sin(this.clock * 1.3) * 0.14, 0);

        // Behind and above the bear, but never inside its particle.
        const look = AHEAD.clone().applyQuaternion(this.turn), start = foot.clone().addScaledVector(this.up, CAMERA.up), hold = p || j?.left; let back = CAMERA.back; if (hold) { const free = b => Math.hypot(start.x - look.x * b - hold.x, start.y - look.y * b - hold.y, start.z - look.z * b - hold.z) > hold.r * 1.06 + CAMERA.clear; if (!free(back)) { let lo = 0, hi = back; for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (free(mid)) lo = mid; else hi = mid; } back = lo; } }
        this.back = this.back === undefined || back < this.back ? back : this.back + (back - this.back) * (1 - Math.exp(-dt * 7)); this.eye.copy(start).addScaledVector(look, -this.back); this.bear.visible = this.back > 1.2;
        const shadow = this.shared.foot.value, other = this.shared.other.value; shadow.set(foot.x, foot.y, foot.z, p ? 1.15 : 0); const t = w.threat?.particle; if (t && !t.gone) other.set(t.x, t.y, t.z, t.r); else other.w = 0;
    }
    /** Direction and closeness of the particle that will hit the microbe first. */
    danger() {
        const { particle: p, time } = this.world.threat, v = new THREE.Vector3(p.x - this.eye.x, p.y - this.eye.y, p.z - this.eye.z).applyQuaternion(this.turn.clone().invert()), near = 1 - time / MODEL.warning, now = this.clock; if (now > (this.beep ?? 0)) { this.beep = now + 0.12 + time * 0.3; if (this.phase === 'playing') this.audio.playTone(180 + 160 * near, 0.06, 'sine', 0.16 * near * this.volume); }
        return { angle: Math.atan2(-v.y, v.x), near };
    }
    again() { this.beep = 0; this.back = undefined; super.again(); }
}
