/**
 * Cliff Bumpers: smooth edges for the plain graphics. The picture is drawn with hard edges, which costs a third less than
 * the smoothing of the graphics card, and then blended a little along every edge that stands out in brightness.
 */
import * as THREE from '../../../node_modules/three/build/three.module.js';

const EDGE = Object.freeze({ least: 0.035, share: 0.11, far: 7 }); // contrast from which on it counts (as such, and as a share of the brightest), points it may reach along an edge
export class Edges {
    constructor(renderer) {
        this.renderer = renderer; this.eye = new THREE.Camera(); this.scene = new THREE.Scene(); const G = this.shape = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); const f = x => x.toFixed(4);
        this.blend = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { map: { value: null }, one: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 at; void main(){ at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 at; uniform sampler2D map; uniform vec2 one;
            float light(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); } vec3 see(vec2 p){ return textureLod(map, p, 0.0).rgb; }
            void main(){ vec3 c = see(at); float m = light(c), a = light(see(at + one * vec2(-0.5, 0.5))), b = light(see(at + one * vec2(0.5, 0.5))), d = light(see(at + one * vec2(-0.5, -0.5))), e = light(see(at + one * vec2(0.5, -0.5))), low = min(m, min(min(a, b), min(d, e))), high = max(m, max(max(a, b), max(d, e)));
                if (high - low > max(${f(EDGE.least)}, high * ${f(EDGE.share)})) { vec2 way = vec2((d + e) - (a + b), (a + d) - (b + e)); way = clamp(way / (min(abs(way.x), abs(way.y)) + max((a + b + d + e) * 0.03, 0.004)), ${f(-EDGE.far)}, ${f(EDGE.far)}) * one;
                    vec3 near = 0.5 * (see(at - way / 6.0) + see(at + way / 6.0)), wide = 0.5 * near + 0.25 * (see(at - way * 0.5) + see(at + way * 0.5)); float l = light(wide); c = l < low || l > high ? near : wide; }
                gl_FragColor = vec4(c, 1.0); }` });
        const mesh = new THREE.Mesh(G, this.blend); mesh.frustumCulled = false; this.scene.add(mesh); this.w = 0;
    }
    draw() {
        const R = this.renderer, c = R.domElement, clear = R.autoClear, shadows = R.shadowMap.autoUpdate, U = this.blend.uniforms; if (c.width !== this.w || c.height !== this.h) { this.picture?.dispose(); this.w = c.width; this.h = c.height; U.map.value = this.picture = new THREE.FramebufferTexture(this.w, this.h); this.picture.minFilter = this.picture.magFilter = THREE.LinearFilter; U.one.value.set(1 / this.w, 1 / this.h); }
        R.copyFramebufferToTexture(this.picture); R.autoClear = false; R.shadowMap.autoUpdate = false; R.render(this.scene, this.eye); R.autoClear = clear; R.shadowMap.autoUpdate = shadows;
    }
    dispose() { this.picture?.dispose(); this.shape.dispose(); this.blend.dispose(); }
}
