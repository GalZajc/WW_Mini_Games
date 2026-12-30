/**
 * Material textures painted by the GPU: wood, marble, felt, leather, metal.
 * Rendering them with a shader takes a few milliseconds, needs no image files
 * and gives full resolution with mipmaps.
 */
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform vec3 uA, uB, uC;
uniform float uKind, uPass, uSeed, uRings, uWarp, uFigure, uPore, uRough;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21) + uSeed * 0.137); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0-15.0)+10.0);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ s += a * noise(p); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= 0.5; } return s; }
float ridge(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++){ s += a * (1.0 - abs(noise(p) * 2.0 - 1.0)); p = mat2(1.6,1.2,-1.2,1.6) * p; a *= 0.5; } return s; }
vec2 cell(vec2 p){ vec2 i = floor(p), f = fract(p); float d1 = 9.0, d2 = 9.0;
  for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec2 g = vec2(x,y); vec2 o = vec2(hash(i+g), hash(i+g+31.7)); float d = length(g+o-f); if (d<d1){ d2=d1; d1=d; } else if (d<d2) d2=d; }
  return vec2(d1, d2); }

void main(){
  vec2 uv = vUv; vec3 col; float h = 0.5, rough = uRough;
  if (uKind < 0.5) {
    // Flat-sawn wood: distorted growth rings cut by a plane, grain along x.
    vec2 q = vec2(uv.x * 0.9, uv.y * 4.0);
    float warp = fbm(q * vec2(1.2, 1.0) + uSeed) - 0.5;
    float fine = fbm(vec2(uv.x * 3.0, uv.y * 26.0) + uSeed * 2.0) - 0.5;
    float y = uv.y - 0.42 + warp * uWarp + fine * 0.012;
    float x = (uv.x - 0.5) * 0.34;
    float r = sqrt(y * y + x * x * 0.55 + 0.004);
    float f = fract(r * uRings + fbm(vec2(uv.x * 2.0, uv.y * 9.0)) * 0.35);
    float late = smoothstep(0.05, 0.82, f) * (1.0 - smoothstep(0.88, 1.0, f));
    float broad = fbm(vec2(uv.x * 1.4, uv.y * 5.0) + 7.0 + uSeed);
    float fibre = noise(vec2(uv.x * 9.0, uv.y * 420.0)) * 0.6 + noise(vec2(uv.x * 26.0, uv.y * 900.0)) * 0.4;
    float ray = noise(vec2(uv.x * 60.0 + warp * 20.0, uv.y * 7.0));
    float pore = smoothstep(0.70, 0.95, noise(vec2(uv.x * 85.0, uv.y * 1150.0) + uSeed)) * smoothstep(0.2, 0.8, late + 0.2);
    float figure = sin(uv.x * 58.0 + warp * 22.0 + sin(uv.y * 14.0) * 1.7) * 0.5 + 0.5;
    col = mix(uA, uB, clamp(late * 0.62 + (broad - 0.45) * 0.9, 0.0, 1.0));
    col *= 0.90 + 0.20 * fibre;
    col *= 1.0 + (figure - 0.5) * uFigure * (0.6 + 0.4 * ray);
    col = mix(col, uC, pore * uPore);
    h = 0.62 - pore * 0.35 * uPore - late * 0.06 + (fibre - 0.5) * 0.10;
    rough = uRough + pore * 0.25 - late * 0.05 + (fibre - 0.5) * 0.08;
  } else if (uKind < 1.5) {
    // Marble: warped sharp veins over soft clouds.
    vec2 p = uv * uRings + uSeed; vec2 w = vec2(fbm(p * 1.3), fbm(p * 1.3 + 9.2)) - 0.5;
    float v1 = pow(ridge(p * 0.9 + w * uWarp), 5.0) * 1.9;
    float v2 = pow(ridge(p * 2.6 + w * uWarp * 1.7 + 4.0), 9.0) * 1.7;
    float cloud = fbm(p * 1.1 + w * 1.2 + 3.0);
    col = mix(uA, mix(uA, uB, 0.5), smoothstep(0.35, 0.75, cloud));
    col = mix(col, uB, clamp(v1, 0.0, 1.0) * 0.65);
    col = mix(col, uC, clamp(v2, 0.0, 1.0) * uPore);
    rough = uRough + clamp(v1, 0.0, 1.0) * 0.05; h = 0.5;
  } else if (uKind < 2.5) {
    // Felt: short random fibres.
    float n = 0.0; vec2 p = uv * 420.0;
    for (int i = 0; i < 4; i++){ float a = float(i) * 0.9 + uSeed; vec2 d = mat2(cos(a), -sin(a), sin(a), cos(a)) * p; n += noise(d * vec2(0.35, 2.6)); }
    n *= 0.25; float big = fbm(uv * 9.0);
    col = mix(uB, uA, clamp(n * 1.1 + (big - 0.5) * 0.35, 0.0, 1.0)); h = n; rough = 0.96;
  } else if (uKind < 3.5) {
    // Leather: Voronoi creases.
    vec2 c = cell(uv * 90.0 + (fbm(uv * 30.0) - 0.5) * 1.5);
    float crease = smoothstep(0.02, 0.28, c.y - c.x);
    col = mix(uB, uA, crease) * (0.86 + 0.28 * fbm(uv * 6.0)); h = crease; rough = uRough + (1.0 - crease) * 0.2;
  } else {
    // Brushed metal or paper: fine streaks.
    float s = noise(vec2(uv.x * 7.0, uv.y * 900.0)) * 0.5 + noise(vec2(uv.x * 30.0, uv.y * 1800.0)) * 0.5;
    col = mix(uB, uA, s); h = s; rough = uRough + (s - 0.5) * 0.18;
  }
  gl_FragColor = uPass < 0.5 ? vec4(clamp(col, 0.0, 1.0), 1.0) : vec4(h, clamp(rough, 0.04, 1.0), 0.0, 1.0);
}`;

const KIND = { wood: 0, marble: 1, felt: 2, leather: 3, brushed: 4 };
const DEFAULTS = { rings: 34, warp: 0.16, figure: 0.06, pore: 0.7, rough: 0.5, seed: 1, size: 1024 };

export class TextureFactory {
    constructor(renderer) {
        this.renderer = renderer;
        this.cache = new Map();
        this.scene = new THREE.Scene();
        this.camera = new THREE.Camera();
        this.uniforms = Object.fromEntries(['uKind', 'uPass', 'uSeed', 'uRings', 'uWarp', 'uFigure', 'uPore', 'uRough'].map(k => [k, { value: 0 }]));
        for (const k of ['uA', 'uB', 'uC']) this.uniforms[k] = { value: new THREE.Color() };
        this.material = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false });
        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
        this.quad.frustumCulled = false;
        this.scene.add(this.quad);
    }

    /** Returns { map, surface }: surface packs height in R and roughness in G. */
    get(kind, options) {
        const o = { ...DEFAULTS, ...options };
        const key = kind + JSON.stringify(o);
        if (this.cache.has(key)) return this.cache.get(key);
        const u = this.uniforms;
        u.uKind.value = KIND[kind]; u.uSeed.value = o.seed; u.uRings.value = o.rings; u.uWarp.value = o.warp;
        u.uFigure.value = o.figure; u.uPore.value = o.pore; u.uRough.value = o.rough;
        u.uA.value.set(o.a); u.uB.value.set(o.b); u.uC.value.set(o.c ?? o.b);
        const paint = (pass, colorSpace) => {
            const target = new THREE.WebGLRenderTarget(o.size, o.size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace, depthBuffer: false });
            target.texture.wrapS = target.texture.wrapT = THREE.MirroredRepeatWrapping;
            target.texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
            u.uPass.value = pass;
            const before = this.renderer.getRenderTarget(), tone = this.renderer.toneMapping;
            this.renderer.toneMapping = THREE.NoToneMapping;
            this.renderer.setRenderTarget(target);
            this.renderer.render(this.scene, this.camera);
            this.renderer.setRenderTarget(before);
            this.renderer.toneMapping = tone;
            return target;
        };
        const color = paint(0, THREE.SRGBColorSpace), surface = paint(1, THREE.NoColorSpace);
        const result = { map: color.texture, surface: surface.texture, targets: [color, surface] };
        this.cache.set(key, result);
        return result;
    }

    dispose() {
        for (const item of this.cache.values()) item.targets.forEach(t => t.dispose());
        this.cache.clear(); this.material.dispose(); this.quad.geometry.dispose();
    }
}
