import { PolyView } from '../core/polyview.js';
import { startCell, tileSet } from '../rules/corners.js';
import * as kit from '../core/kit.js';

export default class CornersView extends PolyView {
    build(s) { this.set = tileSet(s.max); this.board(s); for (let i = 0; i < s.players; i++) { const [r, c] = startCell(s, i), p = this.at(r, c); this.add(kit.flat([kit.ring(p.x, p.z, 0.2, 0.34, 0.004)], this.mat(`p${i}`)), kit.flat([kit.dot(p.x, p.z, 0.12)], this.mat('accent'))); } }
    shape(t) { return this.set[t]; }
}
