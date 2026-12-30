/** Cliff Bumpers: people, sculpted in tools/models: three that sit and three that stand. White cloth gets the colour of the copy. */
import { ORDER, THREE, World, seeded } from './kit.js';
import { model } from '../../../models/load.js';
import CALM from '../../../models/fan-calm.js';
import CALM_ from '../../../models/fan-calm-far.js';
import CALM__ from '../../../models/fan-calm-tiny.js';
import WILD from '../../../models/fan-wild.js';
import WILD_ from '../../../models/fan-wild-far.js';
import WILD__ from '../../../models/fan-wild-tiny.js';
import CAP from '../../../models/fan-cap.js';
import CAP_ from '../../../models/fan-cap-far.js';
import CAP__ from '../../../models/fan-cap-tiny.js';
import WORKER from '../../../models/person-worker.js';
import WORKER_ from '../../../models/person-worker-far.js';
import WORKER__ from '../../../models/person-worker-tiny.js';
import ROBE from '../../../models/person-robe.js';
import ROBE_ from '../../../models/person-robe-far.js';
import ROBE__ from '../../../models/person-robe-tiny.js';
import WAVE from '../../../models/person-wave.js';
import WAVE_ from '../../../models/person-wave-far.js';
import WAVE__ from '../../../models/person-wave-tiny.js';

const SITTING = [[CALM, CALM_, CALM__], [WILD, WILD_, WILD__], [CAP, CAP_, CAP__]], STANDING = [[ROBE, ROBE_, ROBE__], [WAVE, WAVE_, WAVE__], [WORKER, WORKER_, WORKER__]];
/** A person with `own`: 0 where the cloth takes the colour of the copy, 1 where skin, hair and shoes keep theirs. */
function figure(text) { const G = model(text), C = G.attributes.color, own = new Float32Array(C.count); for (let i = 0; i < C.count; i++) { const v = [C.getX(i), C.getY(i), C.getZ(i)], t = (Math.max(...v) - Math.min(...v)) / (Math.max(...v) + 1e-6); own[i] = Math.max(0, Math.min(1, (t - 0.18) / 0.34)); } G.setAttribute('own', new THREE.BufferAttribute(own, 1)); return G; }

/** People on round rows of [distance, height] that jump now and then, with a wave that goes around; `full` is the share of taken seats. */
World.prototype.crowd = function (rows, { tone = ['#e8463c', '#f2b632', '#2f9be0', '#f4f1e8', '#46b86a', '#a45be0', '#ff7f3f', '#3f5fa8'], full = 0.6, gap = null, step = 1.05 } = {}) {
    const r = seeded(33), L = []; for (const [e, h] of rows) { const m = Math.floor(6.283 * e / step); for (let i = 0; i < m; i++) if (r() < full) { const a = (i + 0.3 * r()) / m * 6.283185; if (gap && gap(a, e, h)) continue; const s = 0.94 + 0.16 * r(); L.push([Math.sin(a) * e, h, Math.cos(a) * e, s, s * (0.92 + 0.18 * r()), s, a + (r() - 0.5) * 0.5, tone[Math.floor(r() * tone.length)]]); } } return this.fans(L);
};
/** People that jump and wave: list as for `many`; `wild` 0 to 1 is how many of them move; `standing` ones have their feet at y, the others sit on y - 0.45. `kinds`: which of the three. All look to -z. */
World.prototype.fans = function (list, wild = 0.45, standing = false, kinds = [0, 1, 2]) {
    const M = new THREE.MeshLambertMaterial({ vertexColors: true }), group = new THREE.Group(), r = seeded(list.length + 7), S = [[], [], []]; for (const p of list) S[kinds[Math.floor(r() * kinds.length)]].push(p);
    M.onBeforeCompile = s => { s.uniforms.time = this.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; attribute float own;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor = mix(vColor, color * (0.5 + 0.62 * fract(sin(instanceMatrix[3][2] * 41.3) * 91.7)), own);').replace('#include <begin_vertex>', `#include <begin_vertex>\nfloat one = fract(sin(instanceMatrix[3][0] * 12.9 + instanceMatrix[3][2] * 78.2) * 437.5), wave = atan(instanceMatrix[3][0], instanceMatrix[3][2]); transformed.y += 0.32 * abs(sin(time * (3.0 + 2.0 * one) + one * 40.0)) * step(${(1 - wild).toFixed(2)}, one) + 0.7 * pow(max(0.0, sin(wave - time * 0.8)), 24.0); transformed.x += 0.05 * position.y * sin(time * (1.1 + one) + one * 30.0);`); };
    // Those further away than about 30 times their size are simpler figures.
    const away = p => Math.hypot(p[0], p[2]) - this.radius > (this.fine.plain ? 13 : 75) * p[3] ? 1 : 0; (standing ? STANDING : SITTING).forEach((kind, i) => { for (const k of [0, 1]) { const L = S[i].filter(p => away(p) === k); if (L.length) group.add(this.many(figure(kind[k + (this.fine.plain ? 1 : 0)]), M, L, ORDER.slopes)); } }); this.scene.add(group); return group;
};
