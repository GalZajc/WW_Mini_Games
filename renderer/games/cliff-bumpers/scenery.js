/**
 * Cliff Bumpers: chooses the world of a level (places.js, worlds/) and holds the lights, which are the same three for
 * all of them, so that no shader has to be made again. Nothing here matters for the game. `event` is set for one frame
 * for the sounds.
 */
import { ORDER, THREE, table, fbm, noise, seeded, sheet, smooth } from './worlds/kit.js';
import { WORLDS } from './worlds/index.js';
import { Standing } from './standing.js';

export { ORDER, table, fbm, noise, seeded, sheet, smooth };

export class Scenery {
    constructor(renderer, scene, fine) {
        this.renderer = renderer; this.fine = fine; this.height = 72; this.standing = new Standing(renderer, scene, fine); const far = this.height * 2 + 6, k = 150 / far; this.scene = scene; const sun = new THREE.DirectionalLight(), rim = new THREE.DirectionalLight(), sky = new THREE.HemisphereLight(); sun.castShadow = true; sun.shadow.mapSize.setScalar(fine.shadow); Object.assign(sun.shadow.camera, { near: 1, far }); sun.shadow.bias = -0.0008 * k; sun.shadow.normalBias = fine.whole ? 0.07 : 0.03; this.lights = { sun, rim, sky }; this.beam = new THREE.Vector3(); this.across = new THREE.Vector3(); this.along = new THREE.Vector3(); scene.fog = new THREE.FogExp2('#000000', 0.001); scene.add(sun, sun.target, rim, sky);
    }
    /** Builds the world of a place; the old one goes. */
    set(spot, shape) {
        if (this.spot === spot) return false; this.world?.dispose(); const Kind = WORLDS[spot.key], look = this.look = { exposure: 1.1, ...Kind.look }, { sun, rim, sky } = this.lights; this.spot = spot; this.scene.fog.color.set(look.fog[0]); this.scene.fog.density = look.fog[1]; sun.color.set(look.sun[0]); sun.intensity = look.sun[1]; this.beam.set(...look.sun[2]).normalize(); this.across.set(0, 1, 0).cross(this.beam).normalize(); this.along.crossVectors(this.beam, this.across); rim.color.set(look.rim[0]); rim.intensity = look.rim[1]; rim.position.set(...look.rim[2]).multiplyScalar(100); sky.color.set(look.sky[0]); sky.groundColor.set(look.sky[1]); sky.intensity = look.sky[2]; this.renderer.toneMappingExposure = look.exposure;
        // On a ring the world turns under the sun, so nothing there can have a lasting shadow.
        this.world = new Kind(this.renderer, this.scene, shape, spot, this.fine); this.world.lights = this.lights; this.world.fogged = look.sea ?? look.fog[1] * 0.8; this.world.make(); this.still = !shape.band; if (this.still) { this.world.watch(); this.world.scene.traverse(o => { if (o.isMesh && !Array.isArray(o.material)) { this.standing.dress(o.material); if (!this.world.moving.has(o)) o.castShadow = false; } }); } else { this.standing.off(); const { wheel, round } = this.world; wheel?.traverse(o => { if (o.isMesh && !Array.isArray(o.material)) this.standing.dress(o.material, round); }); } this.world.split(); return true;
    }
    /** The shadows of what stands still, once for each place; under a roof (`roofed`) only the darkness of corners. */
    settle(floor) { if (!this.still && this.world.round) this.standing.unroll(this.world, this.world.wheel, this.world.round, this.look.stands); if (this.still) { this.standing.take(this.world, this.beam, floor, { roof: this.look.roof, ...(this.look.roofed && { shade: 0 }), ...this.look.stands }); this.world.lean(); } }
    /** On a ring: the picture stands on this place now, in m along it. */
    turn(z) { this.world.turn?.(z); }
    get event() { return this.world.event; }
    /** Shadows only around a place, in steps of whole pixels so that their edges do not flicker. */
    shade(x, z, half) {
        const s = this.lights.sun, c = s.shadow.camera, step = 2 * half / this.fine.shadow, p = this.spotAt ||= new THREE.Vector3(); p.set(x, 0, z); const a = p.dot(this.across), b = p.dot(this.along); if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half }); c.updateProjectionMatrix(); } p.addScaledVector(this.across, Math.round(a / step) * step - a).addScaledVector(this.along, Math.round(b / step) * step - b); s.target.position.copy(p); s.position.copy(p).addScaledVector(this.beam, this.height); s.target.updateMatrixWorld();
    }
    update(dt, camera, scale) { this.world.update(dt, camera, scale); }
    dispose() { this.standing.dispose(); this.world?.dispose(); this.lights.sun.shadow.map?.dispose(); }
}
