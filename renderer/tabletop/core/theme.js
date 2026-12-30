/**
 * The three house styles. Every game asks for materials by role
 * (theme.mat('dark'), theme.mat('pieceA') ...), so a style change restyles all
 * board and card games together.
 */
import * as THREE from 'three';

export const STYLES = Object.freeze([
    { value: 'atelier', label: 'Fine wood' },
    { value: 'palazzo', label: 'Marble and gold' },
    { value: 'orbital', label: 'Holographic' },
]);

const PLAYER_NAMES = ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'];

const WOODS = {
    walnut: { a: '#6e4527', b: '#3b2112', c: '#1c0e07', rings: 30, warp: 0.2, pore: 0.65, rough: 0.46 },
    walnutDark: { a: '#4a2d1a', b: '#271409', c: '#120804', rings: 26, warp: 0.24, pore: 0.6, rough: 0.5 },
    maple: { a: '#ecd0a0', b: '#d3a869', c: '#a67a45', rings: 24, warp: 0.13, figure: 0.13, pore: 0.18, rough: 0.42 },
    boxwood: { a: '#f0d59c', b: '#dcb067', c: '#b68646', rings: 20, warp: 0.08, figure: 0.04, pore: 0.12, rough: 0.36 },
    ebony: { a: '#35271f', b: '#170f0c', c: '#080504', rings: 36, warp: 0.08, figure: 0.03, pore: 0.4, rough: 0.34 },
    rosewood: { a: '#5c2816', b: '#280e08', c: '#140604', rings: 40, warp: 0.17, figure: 0.05, pore: 0.6, rough: 0.36 },
    cherry: { a: '#b3683b', b: '#8a4424', c: '#552613', rings: 26, warp: 0.14, figure: 0.08, pore: 0.25, rough: 0.42 },
};
const STAINS = [
    ['#b23428', '#6d1712'], ['#2c62a6', '#163766'], ['#d9a52b', '#a06c10'],
    ['#3d8447', '#1d4c28'], ['#7b4699', '#45235c'], ['#d9702a', '#94400f'],
];
const GEMS = ['#a81c2b', '#1d4fa3', '#d99a1c', '#127a4b', '#6b2f98', '#d4601a'];
const NEONS = ['#ff4468', '#37a8ff', '#ffd23f', '#3dff9a', '#b87cff', '#ff9340'];

export class Theme {
    constructor(renderer, textures, id) {
        this.renderer = renderer;
        this.textures = textures;
        this.id = STYLES.some(s => s.value === id) ? id : 'atelier';
        this.materials = new Map();
        this.time = { value: 0 };
        this.animated = this.id === 'orbital';
        const look = {
            atelier: { background: '#0d0805', ink: '#2a160b', inkLight: '#f3dcae', duo: ['#ecd0a0', '#3a2a20'], glow: '#ffc766', good: '#ffd27a', bad: '#ff7a55', exposure: 1.12, key: '#ffe2b8', keyPower: 1, players: STAINS.map(s => s[0]) },
            palazzo: { background: '#07090a', ink: '#2b2a28', inkLight: '#f4e3b5', duo: ['#f6f1e6', '#2c2c2b'], glow: '#ffd87a', good: '#ffe08c', bad: '#ff6d5e', exposure: 1.06, key: '#fff3e0', keyPower: 1.05, players: GEMS },
            orbital: { background: '#02050c', ink: '#c9f4ff', inkLight: '#c9f4ff', duo: ['#74f2ff', '#ff5aa8'], glow: '#5df0ff', good: '#7dffd8', bad: '#ff5d8f', exposure: 1.15, key: '#a9d8ff', keyPower: 0.55, players: NEONS },
        }[this.id];
        Object.assign(this, look);
        document.documentElement.dataset.tableStyle = this.id;
    }

    playerColor(i) { return this.players[i % this.players.length]; }
    player(i) { return this.mat(PLAYER_NAMES[i % PLAYER_NAMES.length]); }

    mat(role) {
        if (!this.materials.has(role)) {
            const material = this[this.id](role === 'rail' && this.id !== 'atelier' ? 'frame' : role);
            material.userData.role = role;
            this.materials.set(role, material);
        }
        return this.materials.get(role);
    }

    wood(name, { coat = 0, bump = 0.6, repeat, env = 1 } = {}) {
        const spec = typeof name === 'string' ? WOODS[name] : name;
        const { map, surface } = this.textures.get('wood', spec);
        const Type = coat ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
        const m = new Type({ map, roughnessMap: surface, bumpMap: surface, bumpScale: bump, roughness: 1, metalness: 0, envMapIntensity: env });
        if (coat) { m.clearcoat = coat; m.clearcoatRoughness = 0.16; }
        return m;
    }

    stone(a, b, c, { rings = 1.6, warp = 1.6, pore = 0.6, rough = 0.16, seed = 2, coat = 0.6 } = {}) {
        const { map, surface } = this.textures.get('marble', { a, b, c, rings, warp, pore, rough, seed });
        return new THREE.MeshPhysicalMaterial({ map, roughnessMap: surface, roughness: 1, clearcoat: coat, clearcoatRoughness: 0.08 });
    }

    cloth(a, b) {
        const { map, surface } = this.textures.get('felt', { a, b });
        return new THREE.MeshStandardMaterial({ map, bumpMap: surface, bumpScale: 0.5, roughness: 0.97, envMapIntensity: 0.35 });
    }

    metal(color, rough = 0.24) { return new THREE.MeshStandardMaterial({ color, metalness: 1, roughness: rough }); }

    /** Fresnel-lit translucent body with slow scan lines. */
    holo(color, { opacity = 0.42, rim = 1.6, core = 0.18, scan = 0.25, solid = false } = {}) {
        const m = new THREE.MeshStandardMaterial({
            color: new THREE.Color(color).multiplyScalar(0.16), emissive: color, emissiveIntensity: core,
            roughness: 0.25, metalness: 0.1, transparent: !solid, opacity: solid ? 1 : opacity, depthWrite: true,
        });
        m.onBeforeCompile = shader => {
            shader.uniforms.uTime = this.time;
            shader.uniforms.uRim = { value: rim }; shader.uniforms.uScan = { value: scan };
            shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vHoloY;')
                .replace('#include <project_vertex>', '#include <project_vertex>\nvHoloY = (modelMatrix * vec4(transformed, 1.0)).y;');
            shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', '#include <common>\nvarying float vHoloY; uniform float uTime, uRim, uScan;')
                .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                    float holoF = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.8);
                    float holoS = 0.5 + 0.5 * sin(vHoloY * 90.0 - uTime * 2.2);
                    totalEmissiveRadiance += emissive * (holoF * uRim + holoS * uScan * 0.35);
                    diffuseColor.a = clamp(diffuseColor.a + holoF * 0.55, 0.0, 1.0);`);
        };
        m.customProgramCacheKey = () => 'holo';
        return m;
    }

    light(color, power = 1.4) { return new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), toneMapped: false }); }

    atelier(role) {
        const player = PLAYER_NAMES.indexOf(role);
        if (player >= 0) return this.wood({ a: STAINS[player][0], b: STAINS[player][1], c: '#1c0f08', rings: 22, warp: 0.1, figure: 0.05, pore: 0.3, rough: 0.34, seed: 3 + player }, { coat: 0.55 });
        switch (role) {
            case 'table': return this.wood({ ...WOODS.walnutDark, size: 2048, seed: 5 }, { bump: 0.9, env: 0.32 });
            case 'frame': return this.wood({ ...WOODS.rosewood, seed: 4 }, { coat: 0.7 });
            case 'rail': return this.wood({ ...WOODS.rosewood, seed: 4 }, { coat: 0.35, env: 0.42 });
            case 'plinth': return this.wood({ ...WOODS.walnut, seed: 8 }, { coat: 0.35 });
            case 'light': return this.wood('maple', { coat: 0.25 });
            case 'dark': return this.wood('walnut', { coat: 0.25 });
            case 'field': return this.wood({ ...WOODS.cherry, seed: 6 }, { coat: 0.25 });
            case 'goban': return this.wood({ a: '#e6bd74', b: '#cf9a4c', c: '#a06f33', rings: 44, warp: 0.05, figure: 0.02, pore: 0.15, rough: 0.5, seed: 9 }, { coat: 0.1 });
            case 'pieceA': return this.wood('boxwood', { coat: 0.55 });
            case 'pieceB': return this.wood('ebony', { coat: 0.6 });
            case 'accent': return this.metal('#c99a4a');
            case 'line': return new THREE.MeshStandardMaterial({ color: '#2b160a', roughness: 0.7 });
            case 'lineLight': return this.metal('#d8b26a', 0.35);
            case 'felt': return this.cloth('#255a3c', '#0f3322');
            case 'baize': return this.cloth('#22805a', '#125238');
            case 'leather': { const t = this.textures.get('leather', { a: '#6b2a20', b: '#2c0f0b', rough: 0.55 }); return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.surface, bumpScale: 1.2, roughnessMap: t.surface, roughness: 1 }); }
            case 'hole': return new THREE.MeshStandardMaterial({ color: '#120905', roughness: 0.9 });
            case 'ivory': return new THREE.MeshPhysicalMaterial({ color: '#f4e9d2', roughness: 0.32, clearcoat: 0.5, clearcoatRoughness: 0.2 });
            case 'stoneA': return new THREE.MeshPhysicalMaterial({ color: '#16181b', roughness: 0.36, clearcoat: 0.35, clearcoatRoughness: 0.3 });
            case 'stoneB': return new THREE.MeshPhysicalMaterial({ color: '#f3efe4', roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12 });
            case 'mark': return this.light('#ffc766', 1.1);
        }
        return this.wood('walnut');
    }

    palazzo(role) {
        const player = PLAYER_NAMES.indexOf(role);
        if (player >= 0) { const c = new THREE.Color(GEMS[player]); return this.stone(`#${c.getHexString()}`, `#${c.clone().multiplyScalar(0.45).getHexString()}`, '#f0d9a0', { rings: 1.2, pore: 0.28, seed: 11 + player, rough: 0.12, coat: 1 }); }
        switch (role) {
            case 'table': { const m = this.stone('#1b2422', '#0a100f', '#b69a5e', { rings: 1.5, warp: 2.2, pore: 0.3, seed: 7, rough: 0.6, coat: 0 }); m.envMapIntensity = 0.16; return m; }
            case 'frame': return this.stone('#181615', '#060606', '#c8a45a', { rings: 2.6, pore: 0.4, seed: 21, rough: 0.12, coat: 1 });
            case 'plinth': return this.metal('#c69a45', 0.22);
            case 'light': return this.stone('#efebe3', '#b9b4ad', '#8c8478', { rings: 1.9, pore: 0.35, seed: 3 });
            case 'dark': return this.stone('#1a4634', '#0c2219', '#8fb296', { rings: 1.9, pore: 0.4, seed: 5 });
            case 'field': return this.stone('#d9c7a6', '#a98e66', '#7a5f3d', { rings: 1.7, pore: 0.35, seed: 14 });
            case 'goban': return this.stone('#e5dccb', '#c3b69e', '#97886d', { rings: 1.6, pore: 0.25, seed: 16 });
            case 'pieceA': return this.stone('#f6f1e6', '#cfc6b6', '#a89b86', { rings: 1.3, pore: 0.3, seed: 8, rough: 0.14, coat: 1 });
            case 'pieceB': return this.stone('#20201f', '#070707', '#b8975a', { rings: 1.3, pore: 0.4, seed: 9, rough: 0.1, coat: 1 });
            case 'accent': return this.metal('#e0b455', 0.18);
            case 'line': return this.metal('#9c7a34', 0.35);
            case 'lineLight': return this.metal('#e6c472', 0.25);
            case 'felt': return this.cloth('#671c2a', '#3a0c15');
            case 'baize': return this.cloth('#1f5f86', '#0f3850');
            case 'leather': { const t = this.textures.get('leather', { a: '#1d3a31', b: '#0a1713', rough: 0.45 }); return new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.surface, bumpScale: 1.2, roughnessMap: t.surface, roughness: 1 }); }
            case 'hole': return new THREE.MeshStandardMaterial({ color: '#0a0908', roughness: 0.6 });
            case 'ivory': return new THREE.MeshPhysicalMaterial({ color: '#fbf6ea', roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08 });
            case 'stoneA': return this.mat('pieceB').clone();
            case 'stoneB': return this.mat('pieceA').clone();
            case 'mark': return this.light('#ffd87a', 1.1);
        }
        return this.stone('#ddd', '#aaa', '#777');
    }

    orbital(role) {
        const player = PLAYER_NAMES.indexOf(role);
        if (player >= 0) return this.holo(NEONS[player], { opacity: 0.6, rim: 1.5, core: 0.34 });
        switch (role) {
            case 'table': return new THREE.MeshPhysicalMaterial({ color: '#050a14', roughness: 0.55, metalness: 0.3, envMapIntensity: 0.4 });
            case 'frame': return new THREE.MeshStandardMaterial({ color: '#141d2c', roughness: 0.3, metalness: 0.85 });
            case 'plinth': return new THREE.MeshStandardMaterial({ color: '#0d1420', roughness: 0.4, metalness: 0.8, emissive: '#0b4f66', emissiveIntensity: 0.25 });
            case 'light': return this.holo('#2f8fb8', { opacity: 0.5, rim: 0.25, core: 0.3, scan: 0, solid: true });
            case 'dark': return this.holo('#0d2f55', { opacity: 0.6, rim: 0.25, core: 0.3, scan: 0, solid: true });
            case 'field': case 'goban': return this.holo('#0f3a5c', { rim: 0.2, core: 0.28, scan: 0, solid: true });
            case 'pieceA': case 'stoneB': return this.holo('#74f2ff', { opacity: 0.55, rim: 1.5, core: 0.3 });
            case 'pieceB': case 'stoneA': return this.holo('#ff5aa8', { opacity: 0.55, rim: 1.5, core: 0.26 });
            case 'accent': case 'lineLight': return this.light('#4fe3ff', 1.1);
            case 'line': return this.light('#35b9dd', 0.8);
            case 'felt': case 'baize': return new THREE.MeshStandardMaterial({ color: '#071426', roughness: 0.55, metalness: 0.3, emissive: '#06304a', emissiveIntensity: 0.35 });
            case 'leather': return new THREE.MeshStandardMaterial({ color: '#0a1322', roughness: 0.6, metalness: 0.4 });
            case 'hole': return new THREE.MeshStandardMaterial({ color: '#01040a', roughness: 0.4, emissive: '#0a5f7a', emissiveIntensity: 0.25 });
            case 'ivory': return this.holo('#bff6ff', { opacity: 0.8, rim: 1.0, core: 0.3, scan: 0 });
            case 'mark': return this.light('#5df0ff', 1.2);
        }
        return this.holo('#3aa7c8');
    }

    /** Reflection surroundings: a dark room with a few large soft lights. */
    environment() {
        const scene = new THREE.Scene();
        const add = (color, power, w, h, x, y, z) => {
            const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
            m.position.set(x, y, z); m.lookAt(0, 0, 0); scene.add(m);
        };
        const room = { atelier: ['#4a3424', '#1c120b'], palazzo: ['#4b4a48', '#191919'], orbital: ['#0f1c33', '#050912'] }[this.id];
        const box = new THREE.Mesh(new THREE.BoxGeometry(30, 16, 30), [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshBasicMaterial({ color: i === 3 ? room[1] : room[0], side: THREE.BackSide })));
        scene.add(box);
        if (this.id === 'orbital') {
            add('#39c8ff', 7, 14, 0.7, 0, 6, -10); add('#ff4fa3', 5, 0.7, 9, -12, 2, 0); add('#5df0ff', 5, 0.7, 9, 12, 2, 3); add('#a8d8ff', 1.2, 7, 5, 2, 7.6, 4);
        } else {
            const warm = this.id === 'atelier' ? '#ffd9a6' : '#fff4e2';
            add(warm, 5.5, 6, 3, -4, 7.6, -4); add('#e6efff', 3, 3, 5, -13, 2, -5); add('#e6efff', 1.8, 3, 4, -13, 2, 5);
            add(warm, 4, 5, 3, 12, 5, 6); add(warm, 3, 9, 1.4, 2, 5, 13);
        }
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const target = pmrem.fromScene(scene, 0.03);
        scene.traverse(o => { o.geometry?.dispose(); [].concat(o.material || []).forEach(m => m.dispose()); });
        pmrem.dispose();
        this.envTarget = target;
        return target.texture;
    }

    dispose() {
        this.materials.forEach(m => m.dispose());
        this.materials.clear();
        this.envTarget?.dispose();
    }
}
