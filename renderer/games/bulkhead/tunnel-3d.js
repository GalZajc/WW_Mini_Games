/** Bulkhead 3D: a closed, lit corridor of a starship; opaque walls slide open once the cube is in the hole. */
import * as THREE from '../../../node_modules/three/build/three.module.js';
import { RoundedBoxGeometry } from '../../../node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Overlay2D } from '../../core/overlay2d.js';
import { mixColour, seeded, sheet } from '../../core/scenery2d.js';
import { GridFlightBase } from './base.js';

// One cell is one unit. The cube stays at z = 0 and the ship moves past it.
export const LOOK = Object.freeze({ walls: 5, tile: 10, ahead: 260, behind: 60, fov: 46, open: 0.22, fog: '#4f6673', haze: 0.0135, light: '#f4fbff', beam: 0.95, mist: 14, reach: 70, shards: 900, shock: 34 });

/** Distance to whatever solid is behind this pixel, from the depth picture of the scene. */
const DEPTH = `uniform sampler2D depths; uniform vec2 pixels, range;
float solid(vec3 d) { float z = texture2D(depths, gl_FragCoord.xy / pixels).r, far = range.x * range.y / (range.y - z * (range.y - range.x)); return far / dot(d, -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])); }`;
/**
 * A square shaft of light in the haze. The fragment looks along the line of sight through the box from lo to hi
 * and adds up the lit haze there: soft edges, drifting wisps, weaker with the distance from the cube. It ends at
 * the first solid thing, so it never fights with a wall for the same pixel. Between the faces of the wall
 * around the cube (wall.x > z > wall.y) the light gets only as far as the slabs have opened (wall.z).
 */
export const BEAM = {
    vertex: 'varying vec3 at; void main() { vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragment: `varying vec3 at; uniform vec3 lo, hi, from, axis, wall; uniform float strength, reach, time, drift, haze; ${DEPTH}
    float wisp(vec3 p) { return .5 + .5 * sin(p.x * 1.7 + sin(p.z * .55 + time * .5) * 1.6) * sin(p.y * 1.9 + sin(p.z * .43 - time * .4) * 1.5) * cos(p.z * .8 + p.x * .6); }
    void main() {
        vec3 d = normalize(at - cameraPosition), inv = 1. / (d + vec3(1e-5)), a = (lo - cameraPosition) * inv, b = (hi - cameraPosition) * inv, n = min(a, b), f = max(a, b);
        float t0 = max(.3, max(n.x, max(n.y, n.z))), t1 = min(solid(d), min(f.x, min(f.y, f.z))); if (t1 <= t0) discard; float sum = 0., h = (t1 - t0) / 12., dither = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
        for (int i = 0; i < 12; i++) {
            float t = t0 + (float(i) + dither) * h; vec3 p = cameraPosition + d * t, q = p - from; float along = dot(q, axis); vec3 side = abs(q - axis * along); float r = max(side.x, max(side.y, side.z)), inside = smoothstep(wall.x + .04, wall.x - .04, p.z) * smoothstep(wall.y - .04, wall.y + .04, p.z);
            sum += smoothstep(.5, .3, r) * exp(-max(0., along) / reach) * (.62 + .5 * wisp(p - vec3(0., 0., drift))) * exp(-haze * t) * (1. - inside * smoothstep(wall.z + .45, wall.z + .55, along));
        }
        float light = 1. - exp(-sum * h * strength); gl_FragColor = vec4(vec3(.94, .98, 1.) * light, light);
    }`,
};
/** Drifting banks of mist; they fade out in front of everything solid and right before the eye. */
const MIST = {
    vertex: 'varying vec3 at; varying vec2 spot; void main() { spot = uv; vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragment: `varying vec3 at; varying vec2 spot; uniform sampler2D puffs; uniform vec3 colour; uniform float strength, seed, time; ${DEPTH}
    void main() { vec3 away = at - cameraPosition; float t = length(away), rest = solid(away / t) - t, v = texture2D(puffs, spot * vec2(.7, .5) + seed + time * vec2(.012, .004)).r * texture2D(puffs, spot * vec2(1.3, .9) - seed * 1.7 - time * vec2(.009, .007)).r;
        gl_FragColor = vec4(colour, strength * smoothstep(.12, .62, v) * smoothstep(0., 3., rest) * smoothstep(2., 9., t) * smoothstep(95., 40., t)); }`,
};

const texture = (canvas, repeat = false) => { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
function plateRow(q, x, y, w, h, colour, r) {
    q.fillStyle = colour; q.beginPath(); q.roundRect(x + 1.5, y + 1.5, w - 3, h - 3, Math.min(7, h * 0.12)); q.fill();
    const g = q.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(190,228,255,.16)'); g.addColorStop(0.12, 'rgba(190,228,255,.03)'); g.addColorStop(1, 'rgba(0,4,10,.34)'); q.fillStyle = g; q.fill();
    if (r() < 0.16) { q.fillStyle = 'rgba(0,6,12,.55)'; for (let i = 0; i < 5; i++) q.fillRect(x + w * 0.2, y + h * (0.26 + i * 0.1), w * 0.6, h * 0.045); }
}
/** One side of the corridor, n cells wide; the lighting is painted, so it costs nothing while flying. */
function corridor(n, seed, warm) {
    const px = Math.max(12, Math.min(72, Math.floor(2048 / Math.max(n, LOOK.tile)))), w = n * px, h = LOOK.tile * px;
    return texture(sheet(w, h, q => {
        const r = seeded(seed); q.fillStyle = '#04080e'; q.fillRect(0, 0, w, h);
        for (let y = 0; y < LOOK.tile; y += 2) for (let x = 0; x < n;) { const wide = Math.min(n - x, 1 + Math.floor(r() * 3)); plateRow(q, x * px, y * px, wide * px, 2 * px, mixColour(warm ? '#26303c' : '#1c2a38', warm ? '#3a4552' : '#2f4354', r()), r); x += wide; }
        // Seams between the cells: they show the columns and rows of the grid.
        q.fillStyle = 'rgba(200,226,238,.22)'; for (let x = 1; x < n; x++) q.fillRect(x * px - 0.75, 0, 1.5, h);
        // Light from the long lamps in the corners.
        for (const side of [0, 1]) { const g = q.createLinearGradient(side ? w : 0, 0, side ? w - px * Math.min(3, n / 2) : px * Math.min(3, n / 2), 0); g.addColorStop(0, 'rgba(226,244,252,.95)'); g.addColorStop(0.05, 'rgba(198,228,242,.55)'); g.addColorStop(0.3, 'rgba(150,190,210,.16)'); g.addColorStop(1, 'rgba(120,165,190,0)'); q.fillStyle = g; q.fillRect(0, 0, w, h); q.fillStyle = '#eafcff'; q.fillRect(side ? w - px * 0.09 : 0, 0, px * 0.09, h); }
        // A lamp across the corridor once per tile, with its glow on the plates.
        for (const [y, size, a] of [[h / 2, px * 2.6, 0.5]]) { const g = q.createLinearGradient(0, y - size, 0, y + size); g.addColorStop(0, 'rgba(200,228,242,0)'); g.addColorStop(0.5, `rgba(222,240,250,${a})`); g.addColorStop(1, 'rgba(200,228,242,0)'); q.fillStyle = g; q.fillRect(0, y - size, w, 2 * size); q.fillStyle = '#f2fdff'; for (let x = 0; x < n; x++) q.fillRect((x + 0.08) * px, y - px * 0.1, px * 0.84, px * 0.2); }
    }), true);
}
/** Front of a whole bulkhead: heavy plates, a visible cell grid and hazard stripes around the edge. */
function bulkhead(cols, rows) {
    const px = Math.max(12, Math.min(110, Math.floor(2048 / Math.max(cols, rows)))), w = cols * px, h = rows * px;
    return texture(sheet(w, h, q => {
        const r = seeded(41); q.fillStyle = '#1a232e'; q.fillRect(0, 0, w, h);
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
            const a = x * px, b = y * px, m = px * 0.04, tone = mixColour('#5a6b7c', '#7d90a1', r()); q.fillStyle = tone; q.beginPath(); q.roundRect(a + m, b + m, px - 2 * m, px - 2 * m, px * 0.1); q.fill();
            const g = q.createLinearGradient(a, b, a + px * 0.4, b + px); g.addColorStop(0, 'rgba(255,255,255,.28)'); g.addColorStop(0.25, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(0,8,18,.42)'); q.fillStyle = g; q.fill();
            q.strokeStyle = 'rgba(8,16,26,.55)'; q.lineWidth = Math.max(1, px * 0.02); q.beginPath(); q.roundRect(a + px * 0.2, b + px * 0.2, px * 0.6, px * 0.6, px * 0.06); q.stroke(); q.fillStyle = 'rgba(8,14,22,.7)'; for (const u of [0.12, 0.88]) for (const v of [0.12, 0.88]) { q.beginPath(); q.arc(a + u * px, b + v * px, px * 0.025, 0, 6.3); q.fill(); }
        }
        const s = px * 0.16; q.save(); q.beginPath(); q.rect(0, 0, w, h); q.rect(s, s, w - 2 * s, h - 2 * s); q.clip('evenodd'); q.fillStyle = '#11161c'; q.fillRect(0, 0, w, h); q.fillStyle = '#8a98a4'; for (let x = -h; x < w + h; x += px * 0.5) { q.beginPath(); q.moveTo(x, 0); q.lineTo(x + px * 0.25, 0); q.lineTo(x + px * 0.25 - h, h); q.lineTo(x - h, h); q.fill(); } q.restore();
    }));
}
function hullPlate() {
    const paint = lights => sheet(256, 256, (q, n) => {
        q.fillStyle = lights ? '#000' : '#e4ecf2'; q.fillRect(0, 0, n, n);
        if (!lights) { const g = q.createLinearGradient(0, 0, n, n); g.addColorStop(0, 'rgba(255,255,255,.7)'); g.addColorStop(1, 'rgba(70,96,118,.55)'); q.fillStyle = g; q.fillRect(0, 0, n, n); q.fillStyle = '#26323e'; q.beginPath(); q.roundRect(58, 58, 140, 140, 18); q.fill(); q.strokeStyle = 'rgba(38,50,62,.8)'; q.lineWidth = 3; for (const [a, b, c, d] of [[0, 0, 62, 62], [256, 0, 194, 62], [0, 256, 62, 194], [256, 256, 194, 194]]) { q.beginPath(); q.moveTo(a, b); q.lineTo(c, d); q.stroke(); } }
        q.strokeStyle = '#ffffff'; q.lineWidth = 9; q.beginPath(); q.roundRect(20, 20, 216, 216, 16); q.stroke(); q.lineWidth = 7; q.beginPath(); q.arc(128, 128, 44, 0, 6.3); q.stroke(); q.fillStyle = '#ffffff'; q.beginPath(); q.arc(128, 128, 20, 0, 6.3); q.fill();
    });
    return [texture(paint(false)), texture(paint(true))];
}
const softSpot = () => texture(sheet(128, 128, (q, n) => { const g = q.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.fillRect(0, 0, n, n); }));
/** Flat square frame; the inside is exactly w x h. */
function flatFrame(w, h, bar) {
    const a = w / 2, b = h / 2, c = a + bar, d = b + bar, s = new THREE.Shape([[-c, -d], [c, -d], [c, d], [-c, d]].map(p => new THREE.Vector2(...p))); s.holes.push(new THREE.Path([[-a, -b], [-a, b], [a, b], [a, -b]].map(p => new THREE.Vector2(...p)))); return new THREE.ShapeGeometry(s);
}

export default class Tunnel3D extends GridFlightBase {
    static title = 'Starship Tunnel';
    static haze = LOOK.haze;

    build() {
        const f = this.flight; this.W = f.cols; this.H = f.rows; this.own = []; const keep = o => { this.own.push(o); return o; };
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true }); this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5)); this.renderer.setSize(window.innerWidth, window.innerHeight, false);
        this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(LOOK.fog); this.scene.fog = new THREE.FogExp2(LOOK.fog, this.constructor.haze); this.camera = new THREE.PerspectiveCamera(LOOK.fov, window.innerWidth / window.innerHeight, 0.25, LOOK.ahead + 90);
        // Depth of everything solid, drawn before the picture; light and mist read it.
        this.depth = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType) }); this.solidMaterial = keep(new THREE.MeshBasicMaterial({ colorWrite: false })); this.soft = []; this.seen = { depths: { value: this.depth.depthTexture }, pixels: { value: new THREE.Vector2() }, range: { value: new THREE.Vector2(this.camera.near, this.camera.far) } };
        this.scene.add(new THREE.HemisphereLight('#e2f6ff', '#4a6478', 1.7)); this.lamp = new THREE.PointLight('#dff7ff', 60, 60, 1.6); this.nose = new THREE.PointLight(LOOK.light, 22, 26, 1.6); this.scene.add(this.lamp, this.nose);

        const length = LOOK.ahead + LOOK.behind; this.sides = [[0, -this.H / 2, this.W, -Math.PI / 2, 0, 3, true], [0, this.H / 2, this.W, Math.PI / 2, 0, 5, false], [-this.W / 2, 0, this.H, 0, Math.PI / 2, 7, false], [this.W / 2, 0, this.H, 0, -Math.PI / 2, 9, false]].map(([x, y, n, rx, ry, seed, warm]) => {
            const map = keep(corridor(n, seed, warm)), geometry = keep(ry ? new THREE.PlaneGeometry(length, n) : new THREE.PlaneGeometry(n, length)); map.repeat.set(1, length / LOOK.tile);
            // On the side walls the picture is turned, so its long axis also runs along the corridor.
            if (ry) { const p = geometry.attributes.position, uv = geometry.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getY(i) / n + 0.5, (ry > 0 ? 1 : -1) * p.getX(i) / length + 0.5); }
            const m = new THREE.Mesh(geometry, keep(new THREE.MeshBasicMaterial({ map }))); m.rotation.set(rx, ry, 0); m.position.set(x, y, LOOK.behind - length / 2); this.scene.add(m); return { map, sign: rx > 0 ? -1 : 1 };
        });

        this.front = keep(new THREE.MeshStandardMaterial({ map: keep(bulkhead(f.cols, f.rows)), roughness: 0.5, metalness: 0.15, emissive: '#16242f', emissiveIntensity: 0.6 })); this.lining = keep(new THREE.MeshBasicMaterial({ color: '#dfeaf0' })); this.rimMaterial = keep(new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false }));
        this.spot = keep(softSpot()); const light = (colour, opacity, extra) => keep(new THREE.MeshBasicMaterial({ color: colour, map: this.spot, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, ...extra })), square = keep(new THREE.PlaneGeometry(1, 1)), rim = keep(flatFrame(1, 1, 0.07)), halo = light(LOOK.light, 0.32, { fog: false });
        this.square = square; this._walls(keep, square, rim, halo);

        const [hull, lights] = hullPlate(); keep(hull); keep(lights); this._body(keep, keep(new THREE.MeshStandardMaterial({ map: hull, emissiveMap: lights, emissive: '#ffffff', emissiveIntensity: 1.1, roughness: 0.35, metalness: 0.1 })));
        this.flame = new THREE.Mesh(square, light(LOOK.light, 0.9)); this.scene.add(this.flame); this._shafts(keep, square);
        const puffs = keep(new THREE.CanvasTexture(sheet(256, 256, (q, n) => { const r = seeded(19); q.fillStyle = '#000'; q.fillRect(0, 0, n, n); for (let i = 0; i < 150; i++) { const x = r() * n, y = r() * n, a = 16 + r() * 46; for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) { const g = q.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, a); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = g; q.fillRect(x + dx - a, y + dy - a, 2 * a, 2 * a); } } }))); puffs.wrapS = puffs.wrapT = THREE.RepeatWrapping;
        this.mist = Array.from({ length: LOOK.mist }, (_, i) => { const m = new THREE.Mesh(square, keep(new THREE.ShaderMaterial({ uniforms: { puffs: { value: puffs }, colour: { value: new THREE.Color('#a9bfca') }, strength: { value: 0.3 }, seed: { value: i * 0.618 }, time: { value: 0 }, ...this.seen }, vertexShader: MIST.vertex, fragmentShader: MIST.fragment, transparent: true, depthWrite: false, depthTest: false }))); m.scale.set(this.W, this.H, 1); m.renderOrder = 2; m.frustumCulled = false; this.scene.add(m); return m; });

        const r = seeded(3); this.streakMaterial = keep(new THREE.MeshBasicMaterial({ color: '#d8f8ff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.streaks = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.03, 0.03, 9)), this.streakMaterial, 90); this.streaks.frustumCulled = false;
        const at = new THREE.Matrix4(); for (let i = 0; i < 90; i++) { const u = (r() - 0.5) * 0.96, side = i % 4; this.streaks.setMatrixAt(i, side < 2 ? at.makeTranslation(u * this.W, (side ? 1 : -1) * this.H * (0.36 + r() * 0.12), -r() * 80) : at.makeTranslation((side === 2 ? 1 : -1) * this.W * (0.36 + r() * 0.12), u * this.H, -r() * 80)); } this.scene.add(this.streaks);
        // What is left after a crash: pieces of the whole wall, sparks, smoke and a flash.
        const cells = this.W * this.H, cut = Math.max(1, Math.min(3, Math.floor(Math.sqrt(LOOK.shards / cells)))), block = Math.max(1, Math.ceil(Math.sqrt(cells / LOOK.shards))); this.piece = block / cut; this.nx = Math.ceil(this.W / this.piece); this.ny = Math.ceil(this.H / this.piece);
        this.shards = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(this.piece * 0.97, this.piece * 0.97, f.thickness)), keep(new THREE.MeshStandardMaterial({ color: '#8496a6', roughness: 0.42, metalness: 0.35, emissive: '#1a2731', emissiveIntensity: 0.7 })), this.nx * this.ny); this.shards.frustumCulled = false; this.shards.visible = false; this.scene.add(this.shards); this.debris = [];
        this.sparks = new THREE.InstancedMesh(keep(new THREE.BoxGeometry(0.045, 0.045, 1)), keep(new THREE.MeshBasicMaterial({ color: '#fff3dc', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })), 160); this.sparks.frustumCulled = false; this.sparks.visible = false; this.scene.add(this.sparks); this.fly = [];
        this.smoke = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(square, keep(new THREE.MeshBasicMaterial({ color: '#a9bcc8', map: this.spot, transparent: true, depthWrite: false }))); m.visible = false; m.renderOrder = 6; this.scene.add(m); return { m, v: new THREE.Vector3() }; });
        this.flash = new THREE.Mesh(square, light('#ffffff', 1, { fog: false, depthTest: false })); this.flash.visible = false; this.flash.renderOrder = 8; this.scene.add(this.flash); this.blast = new THREE.PointLight('#fff0da', 0, 60, 1.3); this.scene.add(this.blast);
        const chip = keep(new THREE.BoxGeometry(0.31, 0.31, 0.31)); this.chips = Array.from({ length: 27 }, () => { const mesh = new THREE.Mesh(chip, this.cube.material); mesh.visible = false; this.scene.add(mesh); return { mesh, v: new THREE.Vector3(), w: new THREE.Vector3() }; });
        this.overlay = new Overlay2D(); this.look = null;
        // Draws the wreckage once, out of sight, so the first crash does not wait for the graphics card.
        const parts = [this.shards, this.sparks, this.flash, this.streaks, ...this.smoke.map(s => s.m), ...this.chips.map(c => c.mesh)], shown = parts.map(o => o.visible); parts.forEach(o => { o.visible = true; o.frustumCulled = false; }); this.soft = [...this.beams.flatMap(b => [b.mesh, b.spot]), ...this.mist, ...this.smoke.map(s => s.m), ...this.pool.map(p => p.glow), this.flame, this.flash, this.sparks, this.streaks]; this._draw(); parts.forEach((o, i) => { o.visible = shown[i]; });
    }
    /** The walls that are in sight, used again and again. */
    _walls(keep, square, rim, halo) {
        this.pool = Array.from({ length: LOOK.walls }, () => {
            const group = new THREE.Group(), slabs = Array.from({ length: 4 }, () => new THREE.Mesh(new THREE.BufferGeometry(), [this.lining, this.lining, this.lining, this.lining, this.front, this.front])), edge = new THREE.Mesh(rim, this.rimMaterial), glow = new THREE.Mesh(square, halo); glow.scale.setScalar(3.4); group.add(...slabs, edge, glow); this.scene.add(group); return { group, slabs, edge, glow, wall: null };
        });
    }
    _body(keep, material) { this.cube = new THREE.Mesh(keep(new RoundedBoxGeometry(0.985, 0.985, 0.985, 3, 0.05)), material); this.scene.add(this.cube); }
    _shafts(keep, square) {
        // Six shafts of white light out of the cube, one through each face, and the bright squares where they land.
        const lit = keep(texture(sheet(96, 96, (q, n) => { q.filter = 'blur(6px)'; q.fillStyle = '#fff'; q.fillRect(16, 16, n - 32, n - 32); }))), cell = keep(new THREE.BoxGeometry(1, 1, 1)), v = (...a) => ({ value: new THREE.Vector3(...a) }); 
        this.beams = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]].map(axis => {
            const uniforms = { lo: v(), hi: v(), from: v(), axis: v(...axis), strength: { value: LOOK.beam }, reach: { value: LOOK.reach }, time: { value: 0 }, drift: { value: 0 }, haze: { value: LOOK.haze }, wall: v(), ...this.seen };
            const mesh = new THREE.Mesh(cell, keep(new THREE.ShaderMaterial({ uniforms, vertexShader: BEAM.vertex, fragmentShader: BEAM.fragment, transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor }))); mesh.frustumCulled = false; mesh.renderOrder = 4;
            const spot = new THREE.Mesh(square, keep(new THREE.MeshBasicMaterial({ color: LOOK.light, map: lit, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))); spot.rotation.set(axis[1] * Math.PI / 2, -axis[0] * Math.PI / 2, 0); spot.renderOrder = 3; this.scene.add(mesh, spot); return { axis, mesh, uniforms, spot };
        });
    }

    _x(x) { return x - (this.flight.cols - 1) / 2; }
    _h(z) { return z - (this.flight.rows - 1) / 2; }

    onReset() { this.cube.visible = this.flame.visible = true; this.fade = 1; this.burst = null; this.shards.visible = this.sparks.visible = this.flash.visible = false; this.blast.intensity = 0; for (const s of this.smoke) s.m.visible = false; for (const c of this.chips) c.mesh.visible = false; for (const p of this.pool) p.wall = null; this.look = null; }
    crashSound() { this.audio.playExplosion(this.volume); }
    onCrash() {
        this.cube.visible = this.flame.visible = false; const v = Math.min(30, 8 + this.flight.base * 0.6), q = Math.random; let i = 0; this._burst(v);
        for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) { const c = this.chips[i++]; c.mesh.visible = true; c.mesh.position.copy(this._origin()).add(new THREE.Vector3(x, y, z).multiplyScalar(0.33)); c.v.set(x * 5 + q() * 8 - 4, y * 5 + 2 + q() * 5, q() * v * 0.9 - 2); c.w.set(q() * 12 - 6, q() * 12 - 6, q() * 12 - 6); }
    }

    /** Where a piece of the destroyed body starts; whether the wall is open at this place. */
    _origin() { return this.cube.position; }
    _isHole(wall, x, y) { return Math.abs(x - this._x(wall.x)) < 0.5 && Math.abs(y - this._h(wall.z)) < 0.5; }

    /** The wall breaks up around the point of impact; the shock runs outwards, so the far pieces start later. */
    _burst(power) {
        const f = this.flight, wall = f.hit, q = Math.random, at = this.cube.position, z = -f.front - f.thickness / 2; this.burst = { t: 0, x: at.x, y: at.y }; this.debris.length = 0; this.fly.length = 0;
        for (let i = 0; i < this.nx; i++) for (let j = 0; j < this.ny; j++) {
            const x = Math.min(this.W / 2 - this.piece / 2, -this.W / 2 + (i + 0.5) * this.piece), y = Math.min(this.H / 2 - this.piece / 2, -this.H / 2 + (j + 0.5) * this.piece); if (wall && this.piece <= 1 && this._isHole(wall, x, y)) continue;
            const dx = x - at.x, dy = y - at.y, d = Math.hypot(dx, dy) || 0.1, near = 1 / (1 + d * 0.22), push = power * (0.35 + near) * (0.6 + q() * 0.7), side = push * (0.35 + 0.5 * q()); const back = q() < 0.38 ? 0.55 : -1;
            this.debris.push({ p: new THREE.Vector3(x, y, z), v: new THREE.Vector3(dx / d * side + (q() - 0.5) * 3, dy / d * side + (q() - 0.2) * 4, back * push * (0.5 + q() * 0.8)), r: new THREE.Quaternion(), axis: new THREE.Vector3(q() - 0.5, q() - 0.5, q() - 0.5).normalize(), w: (3 + q() * 13) * (0.4 + near), wait: d / LOOK.shock, size: 0.55 + q() * 0.45 });
        }
        for (let i = 0; i < 160; i++) { const a = q() * 6.283, u = q() * 1.5 - 0.9, k = Math.sqrt(1 - Math.min(1, u * u)), v = 14 + q() * 34; this.fly.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * k * v, Math.sin(a) * k * v, u * -v * 0.8), life: 0.35 + q() * 0.75 }); }
        for (const s of this.smoke) { const a = q() * 6.283, k = 1 + q() * 7; s.m.visible = true; s.m.position.set(at.x + (q() - 0.5) * 2, at.y + (q() - 0.5) * 2, z + (q() - 0.2) * 2); s.v.set(Math.cos(a) * k, Math.sin(a) * k + 0.8, (q() - 0.35) * 7); s.size = 2 + q() * 2.5; }
        this.shards.count = this.debris.length; this.shards.visible = this.sparks.visible = this.flash.visible = true; this.flash.position.set(at.x, at.y, 0.3); this.blast.position.set(at.x, at.y, 1.5); this._debris(0);
    }
    _debris(dt) {
        const b = this.burst; if (!b) return; b.t += dt; const at = this.at ||= new THREE.Matrix4(), turn = this.turn ||= new THREE.Quaternion(), size = this.sized ||= new THREE.Vector3(), forward = this.forward ||= new THREE.Vector3(0, 0, 1), way = this.way ||= new THREE.Vector3(), X = this.W / 2 - 0.15, Y = this.H / 2 - 0.15, drag = Math.exp(-dt * 0.35);
        this.debris.forEach((s, i) => {
            const go = b.t > s.wait; if (go) {
                s.v.y -= 7 * dt; s.v.multiplyScalar(drag); s.p.addScaledVector(s.v, dt); s.r.premultiply(turn.setFromAxisAngle(s.axis, s.w * dt));
                if (Math.abs(s.p.x) > X) { s.p.x = Math.sign(s.p.x) * X; s.v.x *= -0.45; s.w *= 0.7; } if (s.p.y > Y) { s.p.y = Y; s.v.y *= -0.4; } if (s.p.y < -Y) { s.p.y = -Y; s.v.y = Math.abs(s.v.y) > 1 ? -s.v.y * 0.35 : 0; s.v.x *= 0.7; s.v.z *= 0.7; s.w *= 0.5; }
            }
            this.shards.setMatrixAt(i, at.compose(s.p, s.r, size.setScalar(go ? 1 + (s.size - 1) * Math.min(1, (b.t - s.wait) * 5) : 1)));
        }); this.shards.instanceMatrix.needsUpdate = true;
        this.fly.forEach((s, i) => { s.v.multiplyScalar(Math.exp(-dt * 1.6)); s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); const left = Math.max(0, 1 - b.t / s.life); this.sparks.setMatrixAt(i, at.compose(s.p, turn.setFromUnitVectors(forward, way.copy(s.v).normalize()), size.set(left, left, left * Math.min(2.4, s.v.length() * 0.06)))); }); this.sparks.instanceMatrix.needsUpdate = true;
        for (const s of this.smoke) { s.v.multiplyScalar(Math.exp(-dt * 1.8)); s.m.position.addScaledVector(s.v, dt); s.m.scale.setScalar(s.size * (1 + 2.6 * (1 - Math.exp(-b.t * 1.7)))); s.m.material.opacity = 0.5 * Math.min(1, b.t * 9) * Math.exp(-b.t * 0.9); }
        const glow = Math.exp(-b.t * 7); this.flash.scale.setScalar(4 + 17 * (1 - Math.exp(-b.t * 12))); this.flash.material.opacity = glow; this.flash.visible = glow > 0.01; this.blast.intensity = 260 * Math.exp(-b.t * 5);
    }

    /** Four slabs around the hole share one picture, so the wall looks whole until it opens. */
    _place(p, wall) {
        if (p.wall === wall) return; p.wall = wall; p.passedAt = null; const W = this.W, H = this.H, T = this.flight.thickness, x = wall.x - W / 2, y = wall.z - H / 2;
        [[-W / 2, x, -H / 2, H / 2, -1, 0], [x + 1, W / 2, -H / 2, H / 2, 1, 0], [x, x + 1, y + 1, H / 2, 0, 1], [x, x + 1, -H / 2, y, 0, -1]].forEach(([x0, x1, y0, y1, dx, dy], i) => {
            const m = p.slabs[i]; m.geometry.dispose(); m.visible = x1 - x0 > 0.01 && y1 - y0 > 0.01; if (!m.visible) return;
            m.geometry = new THREE.BoxGeometry(x1 - x0, y1 - y0, T).translate((x0 + x1) / 2, (y0 + y1) / 2, 0); const at = m.geometry.attributes; for (let k = 16; k < 24; k++) at.uv.setXY(k, at.position.getX(k) / W + 0.5, at.position.getY(k) / H + 0.5);
            m.userData = { dx, dy, way: dx ? x1 - x0 : y1 - y0 };
        });
        p.edge.position.set(this._x(wall.x), this._h(wall.z), T / 2 + 0.012); p.glow.position.set(this._x(wall.x), this._h(wall.z), T / 2 + 0.03);
    }

    update(dt) {
        super.update(dt); const f = this.flight, rush = f.dashing ? Math.min(1, (f.speed / f.base - 1) / 6) : 0; this.rush = (this.rush ?? 0) + (rush - (this.rush ?? 0)) * (1 - Math.exp(-dt * 18));
        // Close to the wall the cube catches up with its cell, so it slides into the hole without a jump.
        const room = f.inside ? 0 : Math.max(0, (f.nextWall.y - f.y - f.front) * 0.6); this.viewX = f.x + Math.max(-room, Math.min(room, this.viewX - f.x)); this.viewZ = f.z + Math.max(-room, Math.min(room, this.viewZ - f.z)); this._debris(dt);
        if (this.phase === 'dead') for (const c of this.chips) { c.v.y -= 7 * dt; c.mesh.position.addScaledVector(c.v, dt); c.mesh.rotation.x += c.w.x * dt; c.mesh.rotation.y += c.w.y * dt; if (c.mesh.position.y < -this.H / 2) { c.mesh.position.y = -this.H / 2; c.v.y *= -0.35; } }
        const x = this._x(this.viewX), y = this._h(this.viewZ); this.cube.position.set(x, y, 0); const size = 1.5 + this.rush * 1.6 + Math.sin(this.clock * 31) * 0.08; this.flame.position.set(x, y, 0.52); this.flame.scale.set(size, size, 1); this.flame.material.opacity = 0.35 + this.rush * 0.6;
        for (const s of this.sides) s.map.offset.y = s.sign * f.y / LOOK.tile % 1;

        const first = Math.max(f.first, f.next - 2), depth = (this.look?.d ?? 15) * 0.55; for (const p of this.pool) p.group.visible = false;
        for (let i = first; i < first + LOOK.walls; i++) {
            const wall = f.wall(i), p = this.pool[i % LOOK.walls]; this._place(p, wall); p.group.position.z = -(wall.y + f.thickness / 2 - f.y); let open = 0;
            // The wall opens only when the last face of the cube has entered the hole.
            const deep = f.y - f.back - wall.y; if (i < f.next && (p.passedAt != null || deep >= -1e-6)) { p.passedAt ??= this.clock; open = Math.min(1, Math.max((this.clock - p.passedAt) / LOOK.open, deep / depth)); open = open * open * (3 - 2 * open); }
            if (this.burst && wall === f.hit) open = 1; p.open = open;
            p.group.visible = open < 1 && p.group.position.z > -LOOK.ahead; for (const m of p.slabs) if (m.userData.way) m.position.set(m.userData.dx * m.userData.way * open, m.userData.dy * m.userData.way * open, 0); p.edge.visible = p.glow.visible = i >= f.next;
        }
        // The banks of mist stand in the ship, a new one far ahead for each that has passed.
        const span = 112, step = span / LOOK.mist; this.mist.forEach((m, i) => { m.position.set(0, 0, 14 - (((i * step - f.y) % span + span) % span)); m.material.uniforms.time.value = this.clock; }); this.mist.forEach(m => { m.renderOrder = 2 + m.position.z / 1000; });
        this._beams(x, y, dt); this.nose.position.set(x, y, -2.5);
        this.streaks.visible = this.rush > 0.02; this.streakMaterial.opacity = this.rush * 0.7; this.streaks.position.z = (f.y * 1.3) % 40; this._view(dt);
    }
    /** Sideways the light reaches the hull; ahead it shines through every hole that fits and ends on the first wall that does not. */
    _beams(x, y, dt) {
        const f = this.flight, alive = this.phase !== 'dead'; this.fade = Math.max(0, Math.min(1, (this.fade ?? 1) + (alive ? 1 : -dt * 5))); let end = -LOOK.ahead * 0.8, stop = false;
        for (let i = f.next; ; i++) { const w = f.wall(i), z = -(w.y - f.y); if (z < end) break; if (w.x !== f.x || w.z !== f.z) { end = Math.min(-0.51, z); stop = true; break; } }
        // The wall that the cube is passing right now; inside it the light goes only as far sideways as the slabs have opened.
        const wall = [f.next - 1, f.next - 2].map(i => i >= f.first ? f.wall(i) : null).find(w => w && f.y - 0.6 < w.y + f.thickness), slabs = wall && this.pool[wall.index % LOOK.walls], gap = k => slabs?.wall === wall ? slabs.slabs[k].userData.way * (slabs.open ?? 0) : 0;
        for (const b of this.beams) {
            const [ax, ay, az] = b.axis, u = b.uniforms, lo = u.lo.value, hi = u.hi.value; b.mesh.visible = b.spot.visible = this.showAim && this.fade > 0; if (!b.mesh.visible) continue; lo.set(x - 0.5, y - 0.5, -0.5); hi.set(x + 0.5, y + 0.5, 0.5);
            if (ax < 0) { lo.x = -this.W / 2; hi.x = x - 0.49; } else if (ax > 0) { hi.x = this.W / 2; lo.x = x + 0.49; } else if (ay < 0) { lo.y = -this.H / 2; hi.y = y - 0.49; } else if (ay > 0) { hi.y = this.H / 2; lo.y = y + 0.49; } else if (az < 0) { lo.z = end; hi.z = -0.49; } else { lo.z = 0.49; hi.z = LOOK.behind; }
            const long = Math.max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z); if (ax && hi.x - lo.x < 0.05 || ay && hi.y - lo.y < 0.05 || long < 0.05) b.mesh.visible = false; b.mesh.position.addVectors(lo, hi).multiplyScalar(0.5); b.mesh.scale.subVectors(hi, lo);
            u.from.value.set(x, y, 0); if (wall && !az) u.wall.value.set(f.y - wall.y, f.y - wall.y - f.thickness, gap(ax ? (ax < 0 ? 0 : 1) : ay > 0 ? 2 : 3)); else u.wall.value.set(-1e4, -1e4, 0); u.time.value = this.clock; u.drift.value = f.y % 1000; u.strength.value = LOOK.beam * this.fade * (az > 0 ? 0.12 : 1); u.reach.value = az > 0 ? 5 : LOOK.reach;
            const far = az ? -end : Math.abs(ax ? (ax < 0 ? lo.x : hi.x) - x : (ay < 0 ? lo.y : hi.y) - y), size = 1.45 + far * 0.012; b.spot.visible &&= az ? az < 0 && stop : true; b.spot.scale.setScalar(size); b.spot.material.opacity = this.fade * (az ? 0.95 : 0.8); b.spot.position.set(ax ? ax * (this.W / 2 - 0.03) : x, ay ? ay * (this.H / 2 - 0.03) : y, az ? end + 0.06 : 0);
        }
    }
    /** How far the camera stands aside from its usual place, and how many times farther than usual. */
    _aside() { return [0, 0, 1]; }
    _view(dt) {
        const tan = Math.tan(LOOK.fov * Math.PI / 360), [ax, ay, far] = this._aside(), d = Math.max(this.H * 0.66, this.W * 0.66 / this.camera.aspect, 3) / tan * far, x = this._x(this.viewX) * 0.55, y = this._h(this.viewZ) * 0.55 + Math.min(0.9, this.H * 0.1), k = this.look ? 1 - Math.exp(-dt * 11) : 1, l = this.look ||= { x, y };
        l.x += (x - l.x) * k; l.y += (y - l.y) * k; l.d = d; const room = v => Math.max(0, v / 2 - 0.3), cx = Math.max(-room(this.W), Math.min(room(this.W), l.x + ax)), cy = Math.max(-room(this.H), Math.min(room(this.H), l.y + ay));
        this.camera.fov = LOOK.fov + this.rush * 22; this.camera.updateProjectionMatrix(); const shake = this.burst ? 0.55 * Math.exp(-this.burst.t * 3.4) : 0, t = this.clock * 60; this.camera.position.set(cx + shake * Math.sin(t * 1.3), cy + shake * Math.sin(t * 1.7 + 2), d - this.rush * d * 0.25); this.camera.lookAt(cx * 0.8 - ax * 1.5, cy * 0.72 - ay * 1.5, -d * 2.5); this.lamp.position.set(cx, cy, d * 0.4);
    }
    /** First the depth of everything solid, then the picture. */
    _draw() {
        const r = this.renderer, size = r.getDrawingBufferSize(this.seen.pixels.value); if (this.depth.width !== size.x || this.depth.height !== size.y) this.depth.setSize(size.x, size.y);
        const shown = this.soft.map(o => o.visible), background = this.scene.background; for (const o of this.soft) o.visible = false; this.scene.background = null; this.scene.overrideMaterial = this.solidMaterial; r.setRenderTarget(this.depth); r.render(this.scene, this.camera); r.setRenderTarget(null); this.scene.overrideMaterial = null; this.scene.background = background; this.soft.forEach((o, i) => { o.visible = shown[i]; });
        r.render(this.scene, this.camera);
    }
    render() { if (!this.renderer) return; this._draw(); this.overlay.show(this.rows(), this.note()); }
    onResize(w, h) { if (!this.renderer) return; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
    dispose() {
        this.overlay?.dispose(); this.pool?.forEach(p => p.slabs.forEach(m => m.geometry.dispose())); this.streaks?.dispose(); this.shards?.dispose(); this.sparks?.dispose(); this.depth?.depthTexture.dispose(); this.depth?.dispose(); this.own?.forEach(o => o.dispose()); this.renderer?.dispose(); this.renderer?.forceContextLoss(); this.renderer = null;
    }
}
