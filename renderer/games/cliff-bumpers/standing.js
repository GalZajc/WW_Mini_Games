/**
 * Cliff Bumpers: the shadows of all that stands still, and the darkness in corners, under trees and at the feet of walls.
 * Both are drawn once when a place is new and only read later: `sunlit`, what the sun sees, and `tall`, how high everything
 * reaches seen from above, whose smaller levels hold the height around a point. What moves by itself throws no such shadow.
 * A ring that turns under the sun gets only the second one, unrolled into a long strip.
 */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { told } from './worlds/kit.js';

/**
 * `stands` in the look of a world: shade, corner (both as below) and `ripple`: [m across one picture, strength, m/s], light that
 * plays under water, or, with a strength below 0, the shadows of clouds that drift over the land.
 */
/** m around the arena that get them; how much sunlight a shadow takes; how dark a deep corner is; how high a thing counts at most. */
const SPAN = 125, SHADE = 0.72, CORNER = 0.62, TOP = 26, SOLID = 5, AIRY = 6;

const READ = `
    uniform highp sampler2DShadow sunlit; uniform sampler2D tall; uniform mat4 toSun, toTall; uniform vec2 standing; uniform sampler2D ripples; uniform vec4 ripple;
    vec2 standsIn(vec3 p, vec3 n){ vec2 o = vec2(1.0); if (standing.x + standing.y == 0.0) return o; vec4 at = vec4(p + n * 0.28, 1.0); vec3 a = (toSun * at).xyz, h = (toTall * at).xyz, e = abs(a - 0.5); vec2 g = abs(h.xy - 0.5); float inside = 1.0 - smoothstep(0.44, 0.5, max(e.x, max(e.y, e.z)));
        if (inside > 0.0) o.x = 1.0 - standing.x * inside * (1.0 - SUN);
        if (ripple.y > 0.0) { vec2 q = h.xy * ripple.x + h.z * 0.013; float c = 1.0 - smoothstep(0.02, 0.5, 0.55 * texture2D(ripples, q + ripple.zw).r + 0.55 * texture2D(ripples, q.yx * 1.31 - ripple.zw * 1.2).r); o.x *= 1.0 + ripple.y * (c * c * 2.6 - 0.42); } else if (ripple.y < 0.0) o.x *= 1.0 + ripple.y * smoothstep(0.5, 0.62, texture2D(ripples, h.xy * ripple.x + ripple.zw).g);
        inside = 1.0 - smoothstep(0.42, 0.5, max(g.x, g.y));
        if (inside > 0.0) o.y = 1.0 - standing.y * inside * CORNER; return o; }`;
/** In the plain graphics the places in both pictures are worked out at the corners of the faces instead of at every point. */
const CORNERS = both => `{ vec3 out_ = transformedNormal / max(1e-6, length(transformedNormal)); ${both ? 'if (dot(out_, mvPosition.xyz) > 0.0) out_ = -out_;' : ''} vec4 at_ = vec4(mvPosition.xyz + out_ * 0.28, 1.0); vSun = (toSun * at_).xyz; vTall = (toTall * at_).xyz; }`;
const SUN = { 1: 'texture(sunlit, a)', 4: '(texture(sunlit, a + vec3(-w.x, -w.y, 0.0)) + texture(sunlit, a + vec3(w.x, -w.y, 0.0)) + texture(sunlit, a + vec3(-w.x, w.y, 0.0)) + texture(sunlit, a + vec3(w.x, w.y, 0.0))) * 0.25' };

/** The same on a ring of the radius `big` whose strip shows `wide` m to both sides; toTall leads into the ring's own directions. */
const ROUND = (big, wide) => `
    uniform sampler2D tall; uniform mat4 toTall; uniform vec2 standing;
    vec2 standsIn(vec3 p, vec3 n){ if (standing.y == 0.0) return vec2(1.0); vec3 l = (toTall * vec4(p + n * 0.28, 1.0)).xyz, h = vec3(atan(l.z, ${big.toFixed(2)} - l.y) / 6.2831853 + 0.5, l.x / ${(2 * wide).toFixed(2)} + 0.5, ${big.toFixed(2)} - length(vec2(${big.toFixed(2)} - l.y, l.z))); return vec2(1.0, 1.0 - standing.y * (1.0 - smoothstep(0.46, 0.5, abs(h.y - 0.5))) * CORNER); }`;
const DARK = { 1: 'smoothstep(0.2, 5.0, textureLod(tall, h.xy, 2.9).r - h.z)', 4: 'min(1.0, 0.55 * smoothstep(0.15, 2.2, textureLod(tall, h.xy, 1.6).r - h.z) + 0.6 * smoothstep(0.3, 8.0, textureLod(tall, h.xy, 4.2).r - h.z))' };
/** The shadows of the cars are normally read 17 times for every point of a surface; 9 times with a soft weight look smoother and cost half. */
const FEW = (chunk => { const a = chunk.indexOf('#if defined( SHADOWMAP_TYPE_PCF )'), b = chunk.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )'); if (a < 0 || b < a) return chunk; return `${chunk.slice(0, a)}#if defined( SHADOWMAP_TYPE_PCF )
    { vec2 one = 1.0 / shadowMapSize, at = shadowCoord.xy * shadowMapSize, m = floor(at) + 0.5, f = at - m, a = 0.5 * (0.5 - f) * (0.5 - f), c = 0.5 * (0.5 + f) * (0.5 + f), b = 1.0 - a - c; float z = shadowCoord.z; m *= one;
    shadow = a.y * dot(vec3(a.x, b.x, c.x), vec3(texture2DCompare(shadowMap, m - one, z), texture2DCompare(shadowMap, m + vec2(0.0, -one.y), z), texture2DCompare(shadowMap, m + vec2(one.x, -one.y), z)))
        + b.y * dot(vec3(a.x, b.x, c.x), vec3(texture2DCompare(shadowMap, m - vec2(one.x, 0.0), z), texture2DCompare(shadowMap, m, z), texture2DCompare(shadowMap, m + vec2(one.x, 0.0), z)))
        + c.y * dot(vec3(a.x, b.x, c.x), vec3(texture2DCompare(shadowMap, m + vec2(-one.x, one.y), z), texture2DCompare(shadowMap, m + vec2(0.0, one.y), z), texture2DCompare(shadowMap, m + one, z))); }
    ${chunk.slice(b)}`; })(THREE.ShaderChunk.shadowmap_pars_fragment);
export const fewer = s => { s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', FEW); };
export class Standing {
    constructor(renderer, scene, fine) {
        this.renderer = renderer; this.scene = scene; this.size = fine.standing; this.taps = fine.taps; this.sun = new THREE.Matrix4(); this.map = new THREE.Matrix4(); this.uniforms = { sunlit: { value: null }, tall: { value: null }, toSun: { value: new THREE.Matrix4() }, toTall: { value: new THREE.Matrix4() }, standing: { value: new THREE.Vector2() }, ripples: { value: null }, ripple: { value: new THREE.Vector4() } }; this.drift = 0;
        const make = holes => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { most: { value: 0 }, map: { value: null } }, vertexShader: 'varying float high; varying vec2 at; void main(){ vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\np = modelMatrix * p; high = p.y; at = uv; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: `varying float high; varying vec2 at; uniform float most; uniform sampler2D map; void main(){ ${holes ? 'if (texture2D(map, at).a < 0.42) discard;' : ''} gl_FragColor = vec4(min(high, most), 0.0, 0.0, 1.0); }` });
        this.solid = make(false); this.airy = make(true); this.camera = new THREE.OrthographicCamera();
        const lens = this.lens = new THREE.Matrix4(); scene.onBeforeRender = (_, __, camera) => { lens.copy(camera.matrixWorld); if (this.world) this.uniforms.ripple.value.z = this.world.clock * this.drift; this.uniforms.toSun.value.multiplyMatrices(this.sun, lens); this.uniforms.toTall.value.multiplyMatrices(this.wheel ? this.map.copy(this.wheel.matrixWorld).invert() : this.map, lens); };
    }
    /** Lets a material show them; before it is used for the first time. */
    dress(M, ring = null) {
        if (M.userData.dressed || M.transparent || !(M.isMeshLambertMaterial || M.isMeshPhongMaterial)) return; M.userData.dressed = true; const old = Object.hasOwn(M, 'onBeforeCompile') ? M.onBeforeCompile : null, U = this.uniforms, one = 'getDirectionalLightInfo( directionalLight, directLight );', chunk = THREE.ShaderChunk.lights_fragment_begin.replace(one, `${one}\n#if UNROLLED_LOOP_INDEX == 0\ndirectLight.color *= stands.x * mix(1.0, stands.y, 0.45);\n#endif`), w = (1.3 / this.size).toFixed(6);
        const early = this.taps < 4 && !ring; M.onBeforeCompile = s => { old?.call(M, s); if (this.taps < 4) fewer(s); if (early) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 toSun, toTall; varying vec3 vSun, vTall;').replace(/\}\s*$/, `${CORNERS(M.side === THREE.DoubleSide)} }`); Object.assign(s.uniforms, U); s.fragmentShader = s.fragmentShader.replace('void main() {', (ring ? ROUND(ring.big, ring.wide) : early ? READ.replace('0.55 * texture2D(ripples, q + ripple.zw).r + 0.55 * texture2D(ripples, q.yx * 1.31 - ripple.zw * 1.2).r', '1.1 * texture2D(ripples, q + ripple.zw).r').replace('uniform mat4 toSun, toTall;', 'varying vec3 vSun, vTall;').replace('standsIn(vec3 p, vec3 n)', 'standsIn()').replace('vec4 at = vec4(p + n * 0.28, 1.0); vec3 a = (toSun * at).xyz, h = (toTall * at).xyz,', 'vec3 a = vSun, h = vTall,') : READ).replace('SUN', SUN[this.taps]).replace('CORNER', DARK[this.taps]).replaceAll('w.x', w).replaceAll('w.y', w) + '\nvoid main() {').replace('#include <lights_fragment_begin>', `${early ? 'vec2 stands = standsIn();' : 'vec3 faces = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)) + 1e-9); vec2 stands = standsIn(-vViewPosition, dot(faces, vViewPosition) < 0.0 ? -faces : faces);'}\n${chunk}`).replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= stands.y;'); }; told(M);
    }
    /** Draws both pictures for a world; `beam` points to the sun, `roof`: height in m under which one has to look down into a hall. */
    take(world, beam, floor, { roof = 0, shade = SHADE, corner = CORNER, ripple = null } = {}) {
        const R = this.renderer, S = this.scene, U = this.uniforms, C = this.camera, half = world.radius + SPAN, holes = [], seen = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; }; S.updateMatrixWorld(true); U.standing.value.set(0, 0); this.wheel = null; this.world = world; U.ripples.value = world.crust.value; U.ripple.value.set(ripple ? 2 * half / ripple[0] : 0, ripple ? ripple[1] : 0, 0, 0); this.drift = ripple ? ripple[2] / ripple[0] : 0;
        const all = []; world.scene.traverse(o => { const M = o.material; if (!o.isMesh || Array.isArray(M) || !(M.isMeshLambertMaterial || M.isMeshPhongMaterial) || M.transparent || M.userData.airy || o.geometry.isInstancedBufferGeometry || world.moving.has(o) || !seen(o)) return; const hole = M.alphaTest > 0 && M.map; o.layers.enable(hole ? AIRY : SOLID); if (hole) holes[0] = M.map; all.push(o); }); if (floor) { floor.layers.enable(SOLID); all.push(floor); }
        this.first ||= new THREE.WebGLRenderTarget(this.size, this.size, { format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false, depthTexture: Object.assign(new THREE.DepthTexture(this.size, this.size, THREE.UnsignedIntType), { compareFunction: THREE.LessEqualCompare, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter }) });
        this.second ||= new THREE.WebGLRenderTarget(512, 512, { format: THREE.RedFormat, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
        const was = { over: S.overrideMaterial, back: S.background, auto: R.shadowMap.autoUpdate, clear: R.autoClear, alpha: R.getClearAlpha(), tone: R.toneMapping }, tint = R.getClearColor(new THREE.Color()); S.background = null; R.shadowMap.autoUpdate = false; R.autoClear = false; R.toneMapping = THREE.NoToneMapping; this.solid.uniforms.most.value = this.airy.uniforms.most.value = roof || TOP; this.airy.uniforms.map.value = holes[0] || null;
        const draw = target => { R.setRenderTarget(target); R.setClearColor(new THREE.Color(-world.deep, 0, 0), 1); R.clear(); for (const [layer, M] of [[SOLID, this.solid], [AIRY, this.airy]]) { if (layer === AIRY && !holes.length) continue; C.layers.set(layer); S.overrideMaterial = M; R.render(S, C); } }, square = (near, far) => { Object.assign(C, { left: -half, right: half, top: half, bottom: -half, near, far }); C.updateProjectionMatrix(); C.updateMatrixWorld(true); }, unit = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
        { C.up.set(0, 1, 0); C.position.copy(beam).multiplyScalar(520); C.lookAt(0, 0, 0); square(1, 1100); draw(this.first); this.sun.copy(unit).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse); }
        C.up.set(0, 0, -1); C.position.set(0, roof || 600, 0); C.lookAt(0, 0, 0); C.position.y = roof || 600; square(0.1, 1400); draw(this.second); this.map.copy(unit).multiply(C.projectionMatrix).multiply(C.matrixWorldInverse); { const e = this.map.elements; e[2] = 0; e[6] = 1; e[10] = 0; e[14] = 0; } // z: the height itself
        S.overrideMaterial = was.over; S.background = was.back; R.shadowMap.autoUpdate = was.auto; R.autoClear = was.clear; R.toneMapping = was.tone; R.setRenderTarget(null); R.setClearColor(tint, was.alpha); for (const o of all) { o.layers.disable(SOLID); o.layers.disable(AIRY); }
        U.sunlit.value = this.first.depthTexture; U.tall.value = this.second.texture; U.standing.value.set(shade, corner);
    }
    /** The strip of a ring: `wheel` is the group that turns, `wide` m to both sides of its middle. */
    unroll(world, wheel, { big, wide }, { corner = CORNER } = {}) {
        const R = this.renderer, S = this.scene, U = this.uniforms, C = this.camera, all = []; this.wheel = wheel; S.updateMatrixWorld(true); wheel.traverse(o => { const M = o.material; if (!o.isMesh || Array.isArray(M) || !(M.isMeshLambertMaterial || M.isMeshPhongMaterial) || M.transparent || M.alphaTest > 0 || o.geometry.isInstancedBufferGeometry || world.moving?.has(o)) return; all.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; o.layers.enable(SOLID); });
        this.strip ||= new THREE.WebGLRenderTarget(Math.min(8192, R.capabilities.maxTextureSize), 256, { format: THREE.RedFormat, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
        const M = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { home: { value: wheel.matrixWorld.clone().invert() } }, vertexShader: `uniform mat4 home; varying vec3 l; void main(){ vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\np = instanceMatrix * p;\n#endif\nl = (home * modelMatrix * p).xyz; l.y = ${big.toFixed(2)} - l.y; gl_Position = vec4(atan(l.z, l.y) / 3.14159265, l.x / ${wide.toFixed(2)}, (length(l.yz) - ${big.toFixed(2)}) / 400.0, 1.0); }`,
            fragmentShader: `varying vec3 l; void main(){ float at = gl_FragCoord.x / ${this.strip.width.toFixed(1)}, is = atan(l.z, l.y) / 6.2831853 + 0.5; if (abs(at - is) > 0.02) discard; gl_FragColor = vec4(min(${big.toFixed(2)} - length(l.yz), ${TOP.toFixed(1)}), 0.0, 0.0, 1.0); }` });
        const back = S.background, auto = R.shadowMap.autoUpdate, clear = R.autoClear, alpha = R.getClearAlpha(), tone = R.toneMapping, tint = R.getClearColor(new THREE.Color()); S.background = null; R.shadowMap.autoUpdate = false; R.autoClear = false; R.toneMapping = THREE.NoToneMapping; R.setRenderTarget(this.strip); R.setClearColor(new THREE.Color(-40, 0, 0), 1); R.clear(); C.layers.set(SOLID); S.overrideMaterial = M; R.render(S, C);
        S.overrideMaterial = null; S.background = back; R.shadowMap.autoUpdate = auto; R.autoClear = clear; R.toneMapping = tone; R.setRenderTarget(null); R.setClearColor(tint, alpha); M.dispose(); for (const [o, seen, culled] of all) { o.visible = seen; o.frustumCulled = culled; o.layers.disable(SOLID); } U.tall.value = this.strip.texture; U.standing.value.set(0, corner);
    }
    off() { this.wheel = null; this.uniforms.standing.value.set(0, 0); }
    dispose() { this.first?.depthTexture.dispose(); this.first?.dispose(); this.second?.dispose(); this.strip?.dispose(); this.solid.dispose(); this.airy.dispose(); }
}
