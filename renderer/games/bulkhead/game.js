/** Bulkhead: one card in the menu, four ways to fly. */
import { ModeCollection } from '../../core/ModeCollection.js';
import Tunnel3D from './tunnel-3d.js';
import River2D from './river-2d.js';
import { ShapeTunnel, SolidTunnel } from './shapes-3d.js';

export default class BulkheadGame extends ModeCollection {
    static gameId = 'bulkhead'; static title = 'Bulkhead'; static prompt = 'Choose flight mode';
    static modes = {
        grid3d: { label: 'Starship Tunnel 3D', artKey: 'bulkhead-3d', description: 'Four directions, closed bulkheads, one hole of exactly your size.', GameClass: Tunnel3D, prefix: 'grid3' },
        shapes: { label: 'Polyomino Tunnel', artKey: 'bulkhead-shapes', description: 'A shape of several cubes: turn it so it fits, and beware of the traps.', GameClass: ShapeTunnel, prefix: 'poly' },
        solids: { label: 'Polycube Tunnel', artKey: 'bulkhead-solids', description: 'Shapes with depth: turn them about all three axes.', GameClass: SolidTunnel, prefix: 'cube' },
        grid2d: { label: 'River 2D', artKey: 'bulkhead-2d', description: 'The same rules from above: only left and right.', GameClass: River2D, prefix: 'grid2' },
    };
}
