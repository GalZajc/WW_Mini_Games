/** Dice that tumble over the table and come to rest with the rolled numbers on top. */
import * as THREE from 'three';
import * as kit from './kit.js';

export class DiceSet {
    /** places: rest positions [{x, z}]; from: where the hand throws from. */
    constructor(view, { sides = 6, count = 2, size = 0.62, role = 'ivory', places, y = 0, from = { x: 3, z: 5 }, pick = 'dice' }) {
        Object.assign(this, { view, sides, size, places, y, from }); this.rest = kit.dieRest(sides, size); this.dice = Array.from({ length: count }, (_, i) => { const d = kit.die(view.theme, sides, size, Array.isArray(role) ? role[i % role.length] : role); d.userData.pick = typeof pick === 'function' ? pick(i) : pick; view.pieces.add(d); return d; }); this.values = []; places.forEach((_, i) => this.set(i, 1, false));
    }
    _spin(i, value) { return Math.sin(i * 7.3 + value * 3.1 + this.turns * 1.7) * 0.5; }
    turns = 0;
    set(i, value, visible = true) { const d = this.dice[i], p = this.places[i]; d.visible = visible; d.position.set(p.x, this.y + this.rest, p.z); d.quaternion.copy(kit.dieQuaternion(this.sides, value, this._spin(i, value))); this.values[i] = value; this.view.stage.touch(); }
    hide() { this.dice.forEach(d => { d.visible = false; }); this.view.stage.touch(); }
    async roll(values, rolling = null) {
        this.turns++; this.view.audio.playWood?.(0.45, 1.5); await Promise.all(values.map((value, i) => {
            if (rolling && !rolling[i]) return null; const d = this.dice[i], p = this.places[i], end = kit.dieQuaternion(this.sides, value, this._spin(i, value)), axis = new THREE.Vector3(Math.sin(i * 5 + this.turns), 0.35, Math.cos(i * 3 + this.turns * 2)).normalize(), a = { x: this.from.x + i * 0.4, z: this.from.z + (i % 2) * 0.5 }, q = new THREE.Quaternion(); d.visible = true; this.values[i] = value; let bumps = 0;
            return this.view.stage.tween(0.85 + i * 0.07, t => { const e = 1 - (1 - t) ** 2.2, hop = Math.abs(Math.cos(t * Math.PI * 2.5)) * (1 - t) ** 1.6 * 1.7; d.position.set(a.x + (p.x - a.x) * e, this.y + this.rest + hop, a.z + (p.z - a.z) * e); d.quaternion.copy(q.setFromAxisAngle(axis, (1 - e) * 15)).multiply(end); const n = Math.floor(t * 2.5 + 0.5); if (n > bumps) { bumps = n; this.view.audio.playWood?.(0.3 * (1 - t), 1.8); } if (t === 1) { d.quaternion.copy(end); } }, { ease: t => t });
        }).filter(Boolean));
    }
    /** Slide a die to another place without turning it. */
    move(i, place, time = 0.22) { this.places[i] = place; const d = this.dice[i], a = d.position.clone(); return this.view.stage.tween(time, t => d.position.set(a.x + (place.x - a.x) * t, this.y + this.rest + Math.sin(Math.PI * t) * 0.25, a.z + (place.z - a.z) * t)); }
}
