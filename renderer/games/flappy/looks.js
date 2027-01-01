/** What all Flappy games share: green pipes and the bird (sculpted in tools/models/flyers.py). Everything flies towards -z. */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { mergeGeometries } from '../../../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';
import { model } from '../../models/load.js';
import BIRD from '../../models/bird.js';
import BIRD_FAR from '../../models/bird-far.js';
import WING from '../../models/bird-wing.js';
import WING_FAR from '../../models/bird-wing-far.js';

/** Hue of the plumage in each lane. */
const PLUMAGE = [0.125, 0.0, 0.57, 0.33, 0.79, 0.49, 0.92, 0.66], OWN_HUE = 0.125;

const pipe = (colour, glow, shine) => new THREE.MeshPhongMaterial({ color: colour, emissive: glow, specular: 0xdfffb0, shininess: shine });
export const pipeMaterials = () => ({ active: pipe(0x84dc36, 0x1a4208, 95), passed: pipe(0x5c8a48, 0x0c1c06, 30), pole: pipe(0x7acb34, 0x163806, 80), danger: new THREE.MeshPhongMaterial({ color: 0xc8301f, emissive: 0x4a0500 }) });

/** A hoop bent from pipe, with sleeves like the mouths of the pipes. `radius`: to the middle of the pipe; `far`: simple, for the distance. */
export function hoopGeometry(radius, tube, far = false) {
    if (far) return new THREE.TorusGeometry(radius, tube * 1.08, 7, 30);
    const parts = [new THREE.TorusGeometry(radius, tube, 12, 52)], n = 8;
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI * 2; for (const [wide, long] of [[1.3, 1.5], [1.14, 2.3]]) parts.push(new THREE.CylinderGeometry(tube * wide, tube * wide, tube * long, 14).translate(radius, 0, 0).rotateZ(a)); }
    return merged(parts);
}
/** An upright pipe whose mouth is at the top, at height / 2. */
export function poleGeometry(height, radius, far = false) {
    if (far) return new THREE.CylinderGeometry(radius * 1.04, radius * 1.04, height, 8);
    const top = height / 2, tube = (r, h, y) => new THREE.CylinderGeometry(r, r, h, 16).translate(0, y, 0), parts = [tube(radius, height, 0), tube(radius * 1.3, radius * 1.5, top - radius * 0.75), tube(radius * 1.12, radius * 0.25, top - radius * 1.62)];
    for (let y = top - 11; y > top - 75; y -= 11) parts.push(tube(radius * 1.1, radius * 0.5, y)); return merged(parts);
}
function merged(parts) { const g = mergeGeometries(parts); parts.forEach(p => p.dispose()); return g; }

/** `radius`: of the body. `lane`: chooses the plumage. userData.wings: left and right, turned about z to flap. */
export function makeBird(radius, { lane = 0, far = false } = {}) {
    const group = new THREE.Group(), look = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x554a30, shininess: 28 }), hue = PLUMAGE[lane % PLUMAGE.length];
    const shape = text => { const g = model(text).rotateY(Math.PI); if (hue !== OWN_HUE) dye(g, hue - OWN_HUE); return g; }, add = (g, to) => { const m = new THREE.Mesh(g, look); m.castShadow = true; to.add(m); return m; };
    const bird = new THREE.Group(); bird.scale.setScalar(radius * 0.98); group.add(bird); add(shape(far ? BIRD_FAR : BIRD), bird); const feathers = shape(far ? WING_FAR : WING);
    group.userData.wings = [-1, 1].map(side => { const wing = add(feathers, bird); wing.position.set(side * 0.74, 0.08, -0.02); wing.scale.x = -side; return wing; }); return group;
}
/** Turns the hue of the feathers; beak, eyes and belly stay. */
function dye(g, by) {
    const A = g.attributes.color, c = new THREE.Color(), v = {};
    for (let i = 0; i < A.count; i++) { c.fromBufferAttribute(A, i).getHSL(v, THREE.SRGBColorSpace); if (v.h > 0.082 && v.h < 0.165 && v.s > 0.5 && v.l < 0.72) { c.setHSL((v.h + by + 1) % 1, v.s * 0.86, v.l, THREE.SRGBColorSpace); A.setXYZ(i, c.r, c.g, c.b); } }
}
/** Hoops and poles in two kinds: fine ones near the camera, simple ones beyond `border`. */
export class Hoops {
    constructor(radius, tube, height, thick, border = 95) { this.border = border ** 2; this.fine = [hoopGeometry(radius, tube), poleGeometry(height, thick)]; this.plain = [hoopGeometry(radius, tube, true), poleGeometry(height, thick, true)]; }
    sort(cells, camera) { for (const { ring, pillar } of cells) { const p = ring.position, c = camera.position, kind = (p.x - c.x) ** 2 + (p.y - c.y) ** 2 + (p.z - c.z) ** 2 < this.border ? this.fine : this.plain; ring.geometry = kind[0]; pillar.geometry = kind[1]; } }
    dispose() { [...this.fine, ...this.plain].forEach(g => g.dispose()); }
}
/** Lowers the resolution a little whenever more than a third of the last pictures came late. */
export class Pace {
    constructor(renderer, resize, { least = 0.75, late = 19.5, span = 60 } = {}) { Object.assign(this, { renderer, resize, least, late, span, last: 0, n: 0, slow: 0, warm: 40 }); }
    tick() {
        const now = performance.now(), d = now - this.last; this.last = now; if (d > 200 || this.warm-- > 0) return; this.n++; if (d > this.late) this.slow++; if (this.n < this.span) return;
        const ratio = this.renderer.getPixelRatio(); if (this.slow > this.span / 3 && ratio > this.least) { this.renderer.setPixelRatio(Math.max(this.least, ratio * 0.86)); this.resize(); } this.n = this.slow = 0;
    }
}
export function dropMesh(scene, object) { scene.remove(object); object.traverse(o => { if (o.isMesh) { o.geometry.dispose(); [o.material].flat().forEach(m => { m.map?.dispose(); m.dispose(); }); } }); }
