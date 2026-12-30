/** Sculpted models (tools/models): turns the text of a model file into a geometry with the attributes position, normal and color. */
import * as THREE from '../../node_modules/three/build/three.module.js';

/** `smooth`: rounded; otherwise every triangle is a facet. Painted statues bring normals with sharp edges. The origin and size are those of the sculpture. */
export function model(text, smooth = true) {
    let whole = READ.get(text); if (!whole) { if (READ.size > 60) READ.clear(); READ.set(text, whole = read(text)); } const { P, C, N, index } = whole;
    let G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P.slice(), 3)); G.setAttribute('color', new THREE.BufferAttribute(C.slice(), 3)); G.setIndex(new THREE.BufferAttribute(index.slice(), 1)); if (N && smooth) { G.setAttribute('normal', new THREE.BufferAttribute(N.slice(), 3)); return G; } if (!smooth) { const flat = G.toNonIndexed(); G.dispose(); G = flat; } G.computeVertexNormals(); if (smooth) whole.N = G.attributes.normal.array.slice(); return G;
}
/** Sculptures that were read lately: most stand in many copies. */
const READ = new Map(), LIGHT = Float32Array.from({ length: 256 }, (_, v) => (v / 255) ** 2.2);
function read(text) {
    const raw = atob(text), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i); const [n, t, wide] = new Uint32Array(bytes.buffer, 0, 3), [x, y, z, size] = new Float32Array(bytes.buffer, 12, 4), at = new Uint16Array(bytes.buffer, 28, n * 3), tone = new Uint8Array(bytes.buffer, 28 + n * 6, n * 3), own = wide & 8, end = 28 + n * (own ? 12 : 9), from = end + (-end & 3), index = wide & 4 ? new Uint32Array(bytes.buffer, from, t * 3) : new Uint16Array(bytes.buffer, from, t * 3);
    const P = new Float32Array(n * 3), C = new Float32Array(n * 3), low = [x, y, z]; for (let i = 0; i < n * 3; i++) { P[i] = low[i % 3] + at[i] / 65535 * size; C[i] = LIGHT[tone[i]]; } return { P, C, index, N: own ? Float32Array.from(new Int8Array(bytes.buffer, 28 + n * 9, n * 3), v => v / 127) : null };
}
