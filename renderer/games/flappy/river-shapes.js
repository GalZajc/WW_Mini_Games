/** Sculptures that stand along the planned canyon (river-route.js), ready to be put together. */
import { model } from '../../models/load.js';
import IDOL from '../../models/idol.js';
import FACE from '../../models/face.js';
import GRIFFIN from '../../models/griffin.js';
import GREAT_TREE from '../../models/great-tree.js';
import FLAMINGO from '../../models/flamingo.js';
import HIPPO from '../../models/hippo.js';
import ELEPHANT from '../../models/elephant.js';
import CROCODILE from '../../models/crocodile.js';
import TIGER from '../../models/tiger.js';
import BRACHIOSAUR from '../../models/brachiosaur.js';
import TRICERATOPS from '../../models/triceratops.js';

/** Only positions, normals and colours, without an index, so that different sculptures join into one. */
const plain = data => { let g = model(data); if (g.index) g = g.toNonIndexed(); for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(name)) g.deleteAttribute(name); if (!g.attributes.normal) g.computeVertexNormals(); return g; };
export const SHAPES = new Map(Object.entries({ idol: IDOL, face: FACE, griffin: GRIFFIN, 'great-tree': GREAT_TREE, flamingo: FLAMINGO, hippo: HIPPO, elephant: ELEPHANT, crocodile: CROCODILE, tiger: TIGER, brachiosaur: BRACHIOSAUR, triceratops: TRICERATOPS }).map(([name, data]) => [name, plain(data)]));
