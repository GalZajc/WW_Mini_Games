/** Cliff Bumpers: light that spreads around bright things. Takes the finished picture, blurs its bright parts at three sizes and adds them. */
import * as THREE from '../../../node_modules/three/build/three.module.js';

const SIZES = [2, 4, 8], FROM = 0.72; // the picture is divided by these; brightness at which it begins
export class Glow {
    constructor(renderer, strength) {
        this.renderer = renderer; this.eye = new THREE.Camera(); this.scene = new THREE.Scene(); const G = this.shape = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.mesh = new THREE.Mesh(G); this.mesh.frustumCulled = false; this.scene.add(this.mesh);
        const make = (uniforms, body, o = {}) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms, vertexShader: 'varying vec2 at; void main(){ at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `varying vec2 at; uniform sampler2D map; ${body}`, ...o });
        this.pick = make({ map: { value: null } }, `void main(){ vec3 c = texture2D(map, at).rgb; float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(${FROM}, 1.0, m), 1.0); }`);
        this.blur = make({ map: { value: null }, way: { value: new THREE.Vector2() } }, 'uniform vec2 way; void main(){ vec3 c = texture2D(map, at).rgb * 0.227; c += (texture2D(map, at + way * 1.385).rgb + texture2D(map, at - way * 1.385).rgb) * 0.316; c += (texture2D(map, at + way * 3.231).rgb + texture2D(map, at - way * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }');
        this.sum = make({ map: { value: null }, b: { value: null }, c: { value: null } }, `uniform sampler2D b, c; void main(){ gl_FragColor = vec4((texture2D(map, at).rgb * 0.3 + texture2D(b, at).rgb * 0.35 + texture2D(c, at).rgb * 0.45) * ${strength.toFixed(2)}, 1.0); }`, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor });
        this.w = 0;
    }
    _size(w, h) { this._free(); this.w = w; this.h = h; this.picture = new THREE.FramebufferTexture(w, h); this.picture.minFilter = this.picture.magFilter = THREE.LinearFilter; const T = d => new THREE.WebGLRenderTarget(Math.max(1, w / d | 0), Math.max(1, h / d | 0), { depthBuffer: false }); this.soft = SIZES.map(d => [T(d), T(d)]); }
    _pass(material, target) { this.mesh.material = material; this.renderer.setRenderTarget(target); this.renderer.render(this.scene, this.eye); }
    draw() {
        const R = this.renderer, c = R.domElement, clear = R.autoClear, shadows = R.shadowMap.autoUpdate; if (c.width !== this.w || c.height !== this.h) this._size(c.width, c.height); R.copyFramebufferToTexture(this.picture); R.autoClear = false; R.shadowMap.autoUpdate = false; let from = this.picture;
        this.soft.forEach(([a, b], i) => { if (i) { this.blur.uniforms.map.value = from; this.blur.uniforms.way.value.set(0, 0); this._pass(this.blur, a); } else { this.pick.uniforms.map.value = from; this._pass(this.pick, a); } for (let n = 1; n < 3; n++) { this.blur.uniforms.map.value = a.texture; this.blur.uniforms.way.value.set(n / a.width, 0); this._pass(this.blur, b); this.blur.uniforms.map.value = b.texture; this.blur.uniforms.way.value.set(0, n / a.height); this._pass(this.blur, a); } from = a.texture; });
        const u = this.sum.uniforms; u.map.value = this.soft[0][0].texture; u.b.value = this.soft[1][0].texture; u.c.value = this.soft[2][0].texture; this._pass(this.sum, null); R.autoClear = clear; R.shadowMap.autoUpdate = shadows;
    }
    _free() { this.picture?.dispose(); this.soft?.flat().forEach(t => t.dispose()); }
    dispose() { this._free(); this.shape.dispose(); for (const m of [this.pick, this.blur, this.sum]) m.dispose(); }
}
