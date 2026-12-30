/**
 * Stage: renderer, lights, table surface, camera rig, picking and tweens.
 * Frames are drawn only when something changed, so a board game costs nothing
 * while the player is thinking.
 */
import * as THREE from 'three';
import { TextureFactory } from './textures.js';
import { Theme } from './theme.js';
import { boxUV, mergeGeometries, FLOOR } from './kit.js';

export const EASE = {
    linear: t => t,
    inOut: t => t * t * (3 - 2 * t),
    out: t => 1 - (1 - t) ** 3,
    in: t => t * t,
    drop: t => { // accelerate, then two small bounces
        if (t < 0.62) return (t / 0.62) ** 2;
        if (t < 0.84) { const k = (t - 0.73) / 0.11; return 1 - 0.07 * (1 - k * k); }
        const k = (t - 0.92) / 0.08; return 1 - 0.018 * (1 - k * k);
    },
};

/** Rendering limits, kept together so weak laptops can be tuned in one place. */
export const QUALITY = Object.freeze({ maxPixels: 3.2e6, maxPixelRatio: 2, shadowMap: 2048, ambientFps: 30 });

export class Stage {
    constructor(canvas, styleId) {
        this.canvas = canvas;
        const renderer = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
        renderer.shadowMap.enabled = true;
        renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        renderer.shadowMap.autoUpdate = false;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.textures = new TextureFactory(renderer);
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(26, 16 / 9, 0.1, 400);
        this.root = new THREE.Group();
        this.scene.add(this.root);
        this.tweens = [];
        this.pickables = [];
        this.raycaster = new THREE.Raycaster();
        this.rig = { yaw: 0, pitch: 0.95, zoom: 1, target: new THREE.Vector3(), box: { w: 10, d: 10, h: 1 }, base: null, margin: { top: 0.1, bottom: 0.06, x: 0.04 } };
        this.handlers = null;
        this.dirty = true;
        this._ambient = 0;
        this.key = new THREE.SpotLight('#fff', 4, 0, 0.6, 1, 0);
        this.key.castShadow = true;
        this.key.shadow.mapSize.set(QUALITY.shadowMap, QUALITY.shadowMap);
        this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.02; this.key.shadow.radius = 5;
        this.fill = new THREE.HemisphereLight('#cfe0ff', '#3a2414', 0.35);
        this.scene.add(this.key, this.key.target, this.fill);
        this.setStyle(styleId);
        this._bind();
        this.resize(window.innerWidth, window.innerHeight);
    }

    setStyle(id) {
        if (this.theme?.id === id) return;
        this.theme?.dispose();
        this.theme = new Theme(this.renderer, this.textures, id);
        this.scene.environment = this.theme.environment();
        this.scene.background = new THREE.Color(this.theme.background);
        this.renderer.toneMappingExposure = this.theme.exposure;
        this.key.color.set(this.theme.key);
        this.dirty = true;
    }

    /** Remove everything a game built. */
    clear() {
        this.tweens.length = 0;
        this.pickables.length = 0;
        this.handlers = null;
        this.root.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); });
        this.root.clear();
        this.surface = null;
        this.dirty = true;
    }

    /** Softly lit wall behind upright games. */
    _wall() {
        const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d'), [mid, edge] = { atelier: ['#5a3a24', '#150c07'], palazzo: ['#46525a', '#0b0e10'], orbital: ['#0d3558', '#02050c'] }[this.theme.id], r = g.createRadialGradient(256, 130, 10, 256, 130, 330);
        r.addColorStop(0, mid); r.addColorStop(1, edge); g.fillStyle = r; g.fillRect(0, 0, 512, 288); const d = g.getImageData(0, 0, 512, 288); for (let i = 0; i < d.data.length; i += 4) { const n = Math.random() * 3 - 1.5; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0);
        this.wall?.dispose(); this.wall = new THREE.CanvasTexture(c); this.wall.colorSpace = THREE.SRGBColorSpace; return this.wall;
    }

    /** Describe the playing area: the camera, the light and the table scale from it. */
    setup({ w, d, h = 1, pitch = 0.95, yaw = 0, target = [0, 0, 0], margin, light = 'back', table = true, floor = FLOOR, minPitch = 0.2, maxPitch = 1.55, orbit = true }) {
        const rig = this.rig;
        rig.box = { w, d, h }; rig.yaw = yaw; rig.pitch = pitch; rig.zoom = 1; rig.target.set(...target);
        rig.minPitch = minPitch; rig.maxPitch = maxPitch; rig.orbit = orbit;
        rig.margin = { top: 0.1, bottom: 0.06, x: 0.04, ...margin };
        rig.base = { yaw, pitch };
        const size = Math.max(w, d);
        // Boards are lit from the left, so that the lamp is mirrored beside them; upright games from the viewer's side.
        const front = light === 'front'; this.key.position.set(target[0] - size * (front ? 0.55 : 1.25), size * (front ? 1.15 : 1.6), target[2] + size * (front ? 1.35 : -0.3));
        this.scene.background = front ? this._wall() : new THREE.Color(this.theme.background);
        this.key.target.position.set(...target);
        const reach = this.key.position.distanceTo(this.key.target.position);
        this.key.angle = Math.min(1.1, Math.atan(size * 1.05 / reach));
        this.key.intensity = 3.6 * this.theme.keyPower;
        this.key.shadow.camera.near = reach * 0.3; this.key.shadow.camera.far = reach * 2;
        this.key.shadow.camera.updateProjectionMatrix();
        this.fill.intensity = this.theme.id === 'orbital' ? 0.25 : light === 'front' ? 0.7 : 0.32;
        this.fill.color.set(this.theme.id === 'orbital' ? '#7fb8ff' : '#dfe8ff');
        this.scene.environmentIntensity = 0.62;
        if (table) this._table(size, floor);
        this.fit();
    }

    _table(size, floor) {
        const theme = this.theme, group = this.surface = new THREE.Group();
        const material = theme.mat('table'), extent = size * 7, span = size * 1.15;
        let geometry;
        if (theme.id === 'atelier') {
            const planks = [], width = size * 0.42;
            for (let i = -6; i <= 6; i++) {
                const g = new THREE.PlaneGeometry(extent, width * 0.996); g.rotateX(-Math.PI / 2); g.translate(0, 0, (i + 0.5) * width);
                boxUV(g, { scale: span, seed: i * 3.7 + 11 }); planks.push(g);
            }
            geometry = mergeGeometries(planks);
            const gap = new THREE.Mesh(new THREE.PlaneGeometry(extent, extent).rotateX(-Math.PI / 2), theme.mat('hole'));
            gap.position.y = floor - size * 0.0012; group.add(gap);
        } else {
            geometry = new THREE.PlaneGeometry(extent, extent); geometry.rotateX(-Math.PI / 2); boxUV(geometry, { scale: span * 1.3, seed: 2 });
        }
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.y = floor; mesh.receiveShadow = true; group.add(mesh);
        if (theme.id === 'orbital') {
            const grid = new THREE.GridHelper(extent, 84, '#1f7f9c', '#0c3a4d');
            grid.position.y = floor + size * 0.001; grid.material.transparent = true; grid.material.opacity = 0.55; group.add(grid);
        }
        this.root.add(group);
    }

    /** Distance at which the whole box fits the viewport for the current angles. */
    fit() {
        const { rig, camera } = this, corners = [];
        const { w, d, h } = rig.box;
        for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) for (const y of [0, h]) corners.push(new THREE.Vector3(x, y, z).add(rig.target));
        let lo = 1, hi = 400;
        const p = new THREE.Vector3();
        for (let i = 0; i < 26; i++) {
            const mid = (lo + hi) / 2;
            this._place(mid, 0);
            let ok = true, minY = 9, maxY = -9;
            for (const c of corners) { p.copy(c).project(camera); if (Math.abs(p.x) > 1 - rig.margin.x * 2 || p.z > 1) ok = false; minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
            if (maxY - minY > 2 - (rig.margin.top + rig.margin.bottom) * 2) ok = false;
            if (ok) { hi = mid; rig.centre = (minY + maxY) / 2; } else lo = mid;
        }
        rig.distance = hi;
        this.apply();
    }

    _place(distance, shift) {
        const { rig, camera } = this, c = Math.cos(rig.pitch);
        camera.position.set(Math.sin(rig.yaw) * c, Math.sin(rig.pitch), Math.cos(rig.yaw) * c).multiplyScalar(distance).add(rig.target);
        camera.up.set(0, 1, 0);
        camera.lookAt(rig.target);
        camera.near = distance * 0.05; camera.far = distance * 8;
        // setViewOffset also derives the aspect ratio, so it needs the real size.
        camera.setViewOffset(this.width, this.height, 0, shift * this.height, this.width, this.height);
        camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    }

    apply() {
        const { rig } = this, distance = rig.distance * rig.zoom;
        // Centre the board between the top and bottom margins without tilting the view.
        const shift = -((rig.centre || 0) + (rig.margin.top - rig.margin.bottom)) / 2 / rig.zoom;
        this._place(distance, shift);
        this.scene.fog = new THREE.Fog(this.theme.background, distance * 1.25, distance * 3.1);
        this.dirty = true;
    }

    resize(width, height) {
        this.width = Math.max(1, width); this.height = Math.max(1, height);
        const ratio = Math.min(window.devicePixelRatio || 1, QUALITY.maxPixelRatio, Math.sqrt(QUALITY.maxPixels / (this.width * this.height)));
        this.renderer.setPixelRatio(Math.max(0.75, ratio));
        this.renderer.setSize(this.width, this.height);
        this.fit();
    }

    /* ── Tweens ─────────────────────────────────────────────── */

    /** `rate` speeds every animation up (used by the tests). */
    tween(duration, step, { delay = 0, ease = EASE.inOut } = {}) {
        return new Promise(resolve => {
            if (duration <= 0 && delay <= 0) { step(1); this.touch(); resolve(); return; }
            this.tweens.push({ time: -delay / (this.rate || 1), duration: Math.max(1e-6, duration / (this.rate || 1)), step, ease, resolve });
        });
    }

    get busy() { return this.tweens.length > 0; }
    touch() { this.dirty = true; this.shadows = true; }

    update(dt) {
        if (this.tweens.length) {
            for (const t of [...this.tweens]) {
                t.time += dt;
                if (t.time < 0) continue;
                const k = Math.min(1, t.time / t.duration);
                t.step(t.ease(k));
                if (k >= 1) { const i = this.tweens.indexOf(t); if (i >= 0) this.tweens.splice(i, 1); t.resolve(); }
            }
            this.touch();
        }
        if (this.theme.animated) {
            this.theme.time.value += dt; this._ambient += dt;
            if (this._ambient > 1 / QUALITY.ambientFps) { this._ambient = 0; this.dirty = true; }
        }
    }

    render() {
        if (!this.dirty) return;
        this.dirty = false;
        if (this.shadows !== false) { this.renderer.shadowMap.needsUpdate = true; this.shadows = false; }
        this.renderer.render(this.scene, this.camera);
    }

    /* ── Pointer ────────────────────────────────────────────── */

    pick(event, objects = this.pickables) {
        this.aim(event);
        for (const hit of this.raycaster.intersectObjects(objects, true)) {
            for (let o = hit.object; o; o = o.parent) if (o.userData.pick !== undefined) return { pick: o.userData.pick, object: o, point: hit.point };
        }
        return null;
    }

    aim(event) {
        const rect = this.canvas.getBoundingClientRect();
        this.raycaster.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2), this.camera);
    }

    /** Point where the pointer ray meets the horizontal plane at `height`. */
    ground(event, height = 0) {
        this.aim(event);
        const { origin, direction } = this.raycaster.ray;
        if (Math.abs(direction.y) < 1e-6) return null;
        const t = (height - origin.y) / direction.y;
        return t > 0 ? origin.clone().addScaledVector(direction, t) : null;
    }

    project(x, y, z) {
        const p = new THREE.Vector3(x, y, z).project(this.camera);
        return { x: (p.x + 1) / 2 * this.width, y: (1 - p.y) / 2 * this.height };
    }

    _bind() {
        let orbit = null;
        this._events = {
            pointerdown: e => {
                if ((e.button === 2 || e.button === 1) && !this.handlers?.captureRight?.(e)) {
                    if (this.rig.orbit) { orbit = { x: e.clientX, y: e.clientY, yaw: this.rig.yaw, pitch: this.rig.pitch }; this.canvas.setPointerCapture?.(e.pointerId); }
                    e.preventDefault(); return;
                }
                if (e.button === 0) { this.canvas.setPointerCapture?.(e.pointerId); this.handlers?.down?.(e); }
            },
            pointermove: e => {
                if (orbit) {
                    this.rig.yaw = orbit.yaw - (e.clientX - orbit.x) * 0.006;
                    this.rig.pitch = Math.max(this.rig.minPitch ?? 0.2, Math.min(this.rig.maxPitch ?? 1.55, orbit.pitch + (e.clientY - orbit.y) * 0.005));
                    this.handlers?.orbited?.(); this.apply(); return;
                }
                this.handlers?.move?.(e);
            },
            pointerup: e => { if (orbit) { orbit = null; return; } if (e.button === 0) this.handlers?.up?.(e); },
            wheel: e => {
                e.preventDefault();
                if (this.handlers?.wheel?.(e)) return;
                this.rig.zoom = Math.max(0.35, Math.min(1.8, this.rig.zoom * Math.exp(e.deltaY * 0.0009))); this.apply();
            },
            contextmenu: e => e.preventDefault(),
        };
        for (const [name, fn] of Object.entries(this._events)) this.canvas.addEventListener(name, fn, { passive: false });
    }

    resetView() { Object.assign(this.rig, this.rig.base, { zoom: 1 }); this.fit(); }
    topView() { this.rig.pitch = 1.55; this.rig.zoom = 1; this.fit(); }

    dispose() {
        for (const [name, fn] of Object.entries(this._events)) this.canvas.removeEventListener(name, fn);
        this.clear(); this.theme.dispose(); this.textures.dispose();
        this.renderer.dispose(); this.renderer.forceContextLoss();
        delete document.documentElement.dataset.tableStyle;
    }
}
