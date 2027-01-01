/** The aeroplane of Sky Pilot: sculpted hull (tools/models/flyers.py) with glass over the cockpit and a turning propeller. It flies towards -z. */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { mergeGeometries } from '../../../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js';
import { model } from '../../models/load.js';
import HULL from '../../models/skyplane.js';

const tint = (g, colour) => { const c = new THREE.Color(colour), n = g.attributes.position.count, A = new Float32Array(n * 3); for (let i = 0; i < n; i++) A.set([c.r, c.g, c.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(A, 3)); return g; };
/** Half an egg of glass and its metal hoops, `z` along the hull. */
const GLASS = Object.freeze({ wide: 0.32, high: 0.42, long: 0.66, y: 0.44, z: 0.1 });

export function makePlane() {
    const plane = new THREE.Group(), add = (g, m, shade = true, to = plane) => { const o = new THREE.Mesh(g, m); o.castShadow = shade; to.add(o); return o; }, paint = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x8a7a70, shininess: 75 });
    add(model(HULL).rotateY(Math.PI), paint); const { wide, high, long, y, z } = GLASS;
    const glass = add(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(wide, high, long).translate(0, y, z), new THREE.MeshPhongMaterial({ color: 0xa8dcf4, emissive: 0x0c1a22, specular: 0xffffff, shininess: 160, transparent: true, opacity: 0.34, depthWrite: false }), false); glass.renderOrder = 2;
    const hoops = [-0.55, 0, 0.5].map(t => { const k = Math.sqrt(1 - t * t); return new THREE.TorusGeometry(1, 0.045, 6, 22, Math.PI).scale(wide * k, high * k, 0.5).translate(0, y, z + t * long); }); add(tint(mergeGeometries(hoops), '#e9e2d4'), paint);
    const propeller = new THREE.Group(); propeller.position.z = -1.78; plane.add(propeller);
    const parts = [tint(new THREE.SphereGeometry(0.19, 20, 12).scale(1, 1, 1.9), '#ffc22e'), tint(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 20).rotateX(Math.PI / 2).translate(0, 0, 0.02), '#c9ced6')];
    for (let i = 0; i < 3; i++) for (const [from, to, colour] of [[0.1, 1.0, '#2a2420'], [1.0, 1.16, '#ffc22e']]) { const long_ = to - from, g = new THREE.CapsuleGeometry(0.085, long_ - 0.06, 4, 10).scale(1, 1, 0.22).rotateY(0.5).translate(0, (from + to) / 2, 0).rotateZ(i * Math.PI * 2 / 3); parts.push(tint(g, colour)); }
    add(mergeGeometries(parts.map(g => { const v = g.index ? g.toNonIndexed() : g; v.deleteAttribute('uv'); return v; })), paint, true, propeller);
    // the blur of the turning blades
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), g = x.createRadialGradient(64, 64, 8, 64, 64, 63); g.addColorStop(0, 'rgba(60,54,48,.0)'); g.addColorStop(0.3, 'rgba(60,54,48,.34)'); g.addColorStop(0.82, 'rgba(60,54,48,.22)'); g.addColorStop(0.86, 'rgba(255,200,60,.5)'); g.addColorStop(0.97, 'rgba(255,200,60,.42)'); g.addColorStop(1, 'rgba(255,200,60,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; add(new THREE.CircleGeometry(1.18, 40), new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }), false).position.z = -1.8;
    plane.userData.propeller = propeller; return plane;
}
