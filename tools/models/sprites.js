/**
 * Pictures of the sculptures for the 2D games. Load it in the page of the app and write what it returns into renderer/assets/sprites:
 *   const { sprites } = await import('../tools/models/sprites.js'); await sprites()  ->  { name: data URL }
 * Each picture shows exactly the part of the model given in renderer/core/sprites.js.
 */
import * as THREE from '../../node_modules/three/build/three.module.js';
import { makeBird } from '../../renderer/games/flappy/looks.js';
import { ALIEN, BIRD, CAR, TYRE } from '../../renderer/core/sprites.js';
import { model } from '../../renderer/models/load.js';
import ALIEN_SHAPE from '../../renderer/models/alien.js';
import { bodyMaterial, carGeometry } from '../../renderer/games/cliff-bumpers/car.js';

const SHARP = 3; // drawn so many times larger and then reduced

export async function sprites() {
    const canvas = document.createElement('canvas'), R = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true }), out = {}; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.15; R.setClearColor(0, 0);
    /** view: { w, h, x, y } the part shown, in units of the model, x and y of its middle; cells pictures side by side. */
    const shoot = (scene, view, from, pixels, cells = 1, each = () => {}) => {
        R.toneMapping = scene.environment ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
        const w = pixels, h = Math.round(pixels * view.h / view.w), sheet = document.createElement('canvas'); sheet.width = w * cells; sheet.height = h; const c = sheet.getContext('2d'); c.imageSmoothingQuality = 'high'; R.setSize(w * SHARP, h * SHARP, false);
        const cam = new THREE.OrthographicCamera(view.x - view.w / 2, view.x + view.w / 2, view.y + view.h / 2, view.y - view.h / 2, 0.1, 50); cam.position.set(...from).normalize().multiplyScalar(20); cam.lookAt(0, 0, 0);
        for (let i = 0; i < cells; i++) { each(i); R.render(scene, cam); c.drawImage(canvas, i * w, 0, w, h); } return sheet.toDataURL('image/webp', 0.94);
    };
    const light = (sky, key, at) => { const s = new THREE.Scene(); s.add(new THREE.HemisphereLight('#f2f8ff', '#a08a66', sky)); const d = new THREE.DirectionalLight('#fff2dc', key); d.position.set(...at); s.add(d); const rim = new THREE.DirectionalLight('#cfe6ff', 0.6); rim.position.set(at[0], 2, -at[2]); s.add(rim); return s; };
    { // the bird flies towards -z: seen from +x it looks to the right
        const s = light(1.55, 1.75, [5, 7, -4]), b = makeBird(1), [l, r] = b.userData.wings; s.add(b); const n = BIRD.frames;
        out.bird = shoot(s, BIRD, [1, 0.16, -0.34], 208, n, i => { const a = Math.sin(i / n * Math.PI * 2) * 0.95 + 0.15, twist = Math.cos(i / n * Math.PI * 2) * 0.3; l.rotation.set(-twist, 0, -a); r.rotation.set(-twist, 0, a); });
    }
    { // the alien looks to +z: seen from -x it looks to the right
        const s = light(1.5, 1.8, [-5, 7, 4]); s.add(new THREE.Mesh(model(ALIEN_SHAPE), new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x6a6450, shininess: 45 }))); out.alien = shoot(s, ALIEN, [-1, 0.1, 0.5], 560);
    }
    { // the car of Cliff Bumpers from its right side; the tail is short and bent up so that it clears the road on two wheels
        const around = new THREE.Scene(), ball = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 v; void main(){ float h = v.y; vec3 c = h > 0. ? mix(vec3(1.15, 1.1, 1.), vec3(.25, .5, .95), smoothstep(0., .6, h)) : mix(vec3(.3, .29, .27), vec3(.1), -h); c += vec3(4.5) * smoothstep(.1, .02, abs(h - .62)) * step(.2, v.x); gl_FragColor = vec4(c, 1.); }' })); around.add(ball);
        const P = new THREE.PMREMGenerator(R), env = P.fromScene(around, 0.01).texture, s = light(0.5, 2.6, [6, 7, -3]); s.environment = env; const G = carGeometry(), n = G.body.attributes.position.count; G.body.setAttribute('own', new THREE.BufferAttribute(new Float32Array(n).fill(1), 1));
        const body = bodyMaterial(), old = body.onBeforeCompile; body.color.set('#d3120f'); body.side = THREE.DoubleSide;
        body.onBeforeCompile = (v, r) => { old.call(body, v, r); v.vertexShader = v.vertexShader.replace('vAt = position;', `vAt = position; { float far = max(0., transformed.z - ${CAR.tail.from.toFixed(3)}); transformed.z -= far * ${(1 - CAR.tail.keep).toFixed(3)}; float up = smoothstep(.8, 1.06, transformed.z) * ${CAR.tail.up.toFixed(3)}; transformed.y = max(transformed.y, .135 + up); }`); };
        const P2 = G.parts.attributes.position; for (let i = 0; i < P2.count; i++) { let z = P2.getZ(i), y = P2.getY(i); z -= Math.max(0, z - CAR.tail.from) * (1 - CAR.tail.keep); const t = Math.min(1, Math.max(0, (z - 0.8) / 0.26)); P2.setZ(i, z); P2.setY(i, Math.max(y, 0.1 + t * t * (3 - 2 * t) * CAR.tail.up)); }
        const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35, side: THREE.DoubleSide }); s.add(new THREE.Mesh(G.body, body), new THREE.Mesh(G.parts, metal)); out.car = shoot(s, CAR, [1, 0, 0], 1120);
        const t = light(0.9, 2.4, [6, 5, -3]); t.environment = env; t.add(new THREE.Mesh(G.wheel, metal)); out.tyre = shoot(t, TYRE, [1, 0, 0], 256);
    }
    R.dispose(); return out;
}
