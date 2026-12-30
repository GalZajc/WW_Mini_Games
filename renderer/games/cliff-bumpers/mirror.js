/**
 * Cliff Bumpers: a picture of the world all around, taken once from above the middle of the arena, when a place is new.
 * Water shows it (worlds/kit.js) and so does the paint of the cars. It costs four pictures once and hardly anything later.
 */
import * as THREE from '../../../node_modules/three/build/three.module.js';

/** m above the arena from which it is taken; what it holds from the lower to the upper edge, as height / distance. */
export const EYE = 3.5, LOW = -0.12, HIGH = 1;
/**
 * GLSL: `around(v)`, the colour as on the screen in the direction v; `mirrored(at, up, soft)`, what a mirror at the place
 * `at` shows in the direction `up`, when most of what it shows stands `reach` m (a number, or the name of a uniform) from the middle. Needs `picture`, `taken`.
 */
export const AROUND = (reach = 100) => `
    uniform sampler2D picture; uniform float taken;
    vec3 around(vec3 v, float soft){ bool side = abs(v.x) > abs(v.z); float m = max(side ? abs(v.x) : abs(v.z), 1e-4), u = side ? v.z / v.x : -v.x / v.z; vec2 cell = side ? (v.x > 0.0 ? vec2(1.0, 0.0) : vec2(1.0, 1.0)) : (v.z < 0.0 ? vec2(0.0, 0.0) : vec2(0.0, 1.0));
        return textureLod(picture, (clamp(vec2(u * 0.5 + 0.5, (v.y / m - ${LOW.toFixed(3)}) / ${(HIGH - LOW).toFixed(3)}), 0.006, 0.994) + cell) * 0.5, soft).rgb; }
    vec3 mirrored(vec3 at, vec3 up, float soft){ vec2 w = up.xz; float a = max(dot(w, w), 1e-5), b = dot(at.xz, w), c = dot(at.xz, at.xz) - ${typeof reach === 'number' ? (reach * reach).toFixed(1) : `${reach} * ${reach}`}, t = (sqrt(max(0.0, b * b - a * c)) - b) / a; vec3 v = c < 0.0 ? vec3(at.xz + w * t, at.y + up.y * t - ${EYE.toFixed(1)}).xzy : up; v.y = max(v.y, 0.045 * length(v.xz)); return around(v, soft); }`;

export class Mirror {
    constructor(renderer, scene) {
        this.renderer = renderer; this.scene = scene; this.camera = new THREE.PerspectiveCamera(); this.camera.matrixAutoUpdate = true; this.taken = { value: 0 }; this.picture = { value: new THREE.Texture() };
        const G = this.shape = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
        // The same picture as one map of all directions for the paint of the cars, with the sky above, the floor below and a few floodlights.
        this.wrap = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { picture: this.picture, taken: this.taken, sky: { value: null }, top: { value: 1 }, floor: { value: new THREE.Color() }, lamps: { value: new THREE.Color('#fff8f0') } }, vertexShader: 'varying vec2 at; void main(){ at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
            fragmentShader: `varying vec2 at; uniform sampler2D sky; uniform float top; uniform vec3 floor, lamps; ${AROUND()}
                void main(){ float a = at.x * 6.2831853, e = (at.y - 0.5) * 3.14159265; vec3 v = vec3(-cos(a) * cos(e), sin(e), sin(a) * cos(e) * -1.0), c = pow(around(v, 1.0), vec3(2.2)); float m = max(abs(v.x), abs(v.z)), h = v.y / max(m, 1e-3), most = max(c.r, max(c.g, c.b)); c *= 1.0 + 1.8 * smoothstep(0.55, 1.0, most);
                    vec3 high = texture2D(sky, at).rgb * top; c = mix(c, high, smoothstep(0.75, 0.98, h)); c = mix(floor * 0.6, c, smoothstep(-0.12, 0.0, h)); float k = fract(at.x * 8.0), row = mod(floor_(at.x * 8.0), 2.0) < 0.5 ? 0.67 : 0.735; c = mix(c, lamps * 1.15, step(0.12, k) * step(k, 0.72) * step(abs(at.y - row), 0.024)); gl_FragColor = vec4(c, 1.0); }`.replaceAll('floor_', 'floor').replace('uniform vec3 floor, lamps;', 'uniform vec3 below, lamps;').replace('mix(floor * 0.6', 'mix(below * 0.6') });
        this.wrap.uniforms.below = this.wrap.uniforms.floor; this.plane = new THREE.Mesh(G, this.wrap); this.plane.frustumCulled = false; this.flat = new THREE.Scene(); this.flat.add(this.plane);
    }
    /** Takes the picture without the things in `hide`; `sky`: picture above it, `floor`: colour below. */
    take(hide, { sky = null, floor = '#6d6058', lamps = '#fff8f0' } = {}) {
        const R = this.renderer, c = R.domElement, w = c.width >> 1, h = c.height >> 1, q = R.getPixelRatio(), seen = hide.filter(o => o?.visible); if (w < 8 || h < 8) return false; this.taken.value = 0;
        if (this.picture.value.image?.width !== w * 2 || this.picture.value.image?.height !== h * 2) { this.picture.value.dispose(); const t = this.picture.value = new THREE.FramebufferTexture(w * 2, h * 2); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; }
        for (const o of seen) o.visible = false; const C = this.camera, clear = R.autoClear; C.near = 0.5; C.far = 9000; C.projectionMatrix.makePerspective(-0.5, 0.5, HIGH * 0.5, LOW * 0.5, 0.5, 9000, R.coordinateSystem); C.projectionMatrixInverse.copy(C.projectionMatrix).invert(); C.position.set(0, EYE, 0); R.autoClear = true; R.setScissorTest(true);
        for (const [turn, x, y] of [[0, 0, 0], [-Math.PI / 2, 1, 0], [Math.PI, 0, 1], [Math.PI / 2, 1, 1]]) { C.rotation.set(0, turn, 0); C.updateMatrixWorld(true); R.setViewport(x * w / q, y * h / q, w / q, h / q); R.setScissor(x * w / q, y * h / q, w / q, h / q); R.render(this.scene, C); }
        R.setScissorTest(false); R.setViewport(0, 0, c.width / q, c.height / q); R.copyFramebufferToTexture(this.picture.value); { const gl = R.getContext(); R.state.bindTexture(gl.TEXTURE_2D, R.properties.get(this.picture.value).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); R.state.unbindTexture(); } for (const o of seen) o.visible = true; this.taken.value = 1;
        const u = this.wrap.uniforms; u.sky.value = sky; u.top.value = sky ? 1 : 0; u.floor.value.set(floor); u.lamps.value.set(lamps); const T = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false }); R.setRenderTarget(T); R.render(this.flat, C); R.setRenderTarget(null); R.autoClear = clear;
        T.texture.mapping = THREE.EquirectangularReflectionMapping; const maker = new THREE.PMREMGenerator(R), light = maker.fromEquirectangular(T.texture); maker.dispose(); T.dispose(); this.light?.dispose(); this.light = light; this.scene.environment = light.texture; return true;
    }
    dispose() { this.picture.value.dispose(); this.light?.dispose(); this.wrap.dispose(); this.shape.dispose(); }
}
