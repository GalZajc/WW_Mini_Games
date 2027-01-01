/** The canyon of Multi-Lane 3D: always the same way of 100 hoops in eight parts, then it begins again. Everything can be changed here. */
const ALL = [-1, 1];

/** Parts of the way from hoop `from`. wide, water: width of the canyon and of the river; falls: chance of a waterfall on each side, fall: half of its width in metres; arch: a natural bridge at every so many hoops; plants: how dense; trees: only these. */
const PARTS = Object.freeze([
    { from: 0, name: 'gate', wide: 1, water: 1, falls: 0.3, fall: [3, 5], arch: 9, plants: 1.1 },
    { from: 10, name: 'lake of falls', wide: 1.75, water: 2.1, falls: 0.75, fall: [3, 8], arch: 0, plants: 1.1 },
    { from: 24, name: 'temple', wide: 1.25, water: 0.95, falls: 0.12, fall: [3, 5], arch: 0, plants: 1.25 },
    { from: 36, name: 'blossom', wide: 1.15, water: 1, falls: 0.3, fall: [2.5, 5], arch: 0, plants: 1.5, trees: ['tree2', 'tree2', 'bush1', 'tree2', 'palm0'] },
    { from: 48, name: 'giant trees', wide: 1.6, water: 1, falls: 0.2, fall: [3, 5], arch: 0, plants: 1.35 },
    { from: 62, name: 'gorge', wide: 1, water: 1.15, falls: 0.35, fall: [2, 4], arch: 2, plants: 1.5 },
    { from: 74, name: 'hall of falls', wide: 1.4, water: 1.5, falls: 1, fall: [6, 11], arch: 0, plants: 1.1 },
    { from: 88, name: 'old world', wide: 1.65, water: 1.1, falls: 0.25, fall: [3, 6], arch: 0, plants: 1.3, trees: ['palm0', 'palm1', 'tree0', 'palm1'] },
]);

/** What stands at hoop `row`: side -1 left, 1 right; out: 0 at the water, 1 at the cliff; size: scale of the sculpture; turn: from facing the bird towards the river; many: a group of so many. */
const pair = (row, what, size, out, turn = 0.5) => ALL.map(side => ({ row, what, size, out, turn, side }));
const THINGS = Object.freeze([
    ...pair(5, 'idol', 17, 0.72), { row: 2, what: 'flamingo', size: 2, side: 1, out: -0.1, turn: 1.2, many: 7 }, { row: 7, what: 'elephant', size: 2.1, side: -1, out: 0.4, turn: 1.1, many: 2 },
    { row: 11, what: 'flamingo', size: 2.2, side: -1, out: -0.25, turn: 1, many: 12 }, { row: 13, what: 'hippo', size: 1.9, side: 1, out: -0.3, turn: 0.9, many: 3 }, { row: 15, what: 'flamingo', size: 2.2, side: 1, out: -0.3, turn: 1.4, many: 12 }, { row: 17, what: 'brachiosaur', size: 2, side: -1, out: -0.2, turn: 0.7 }, { row: 18, what: 'crocodile', size: 2.3, side: 1, out: 0.1, turn: 1.1, many: 3 }, { row: 20, what: 'flamingo', size: 2.2, side: -1, out: -0.3, turn: 0.6, many: 12 }, { row: 22, what: 'hippo', size: 1.9, side: -1, out: -0.3, turn: 1.3, many: 3 },
    ...pair(25, 'griffin', 11, 0.5), ...pair(27, 'idol', 15, 0.75), { row: 29, what: 'face', size: 23, side: -1 }, ...pair(30, 'griffin', 11, 0.5), { row: 32, what: 'face', size: 23, side: 1 }, ...pair(33, 'idol', 20, 0.75), ...pair(35, 'griffin', 11, 0.5), { row: 31, what: 'tiger', size: 2, side: -1, out: 0.3, turn: 1.1 },
    { row: 38, what: 'elephant', size: 2.1, side: 1, out: 0.3, turn: 1, many: 3 }, { row: 41, what: 'flamingo', size: 2, side: -1, out: -0.1, turn: 1.2, many: 9 }, { row: 44, what: 'tiger', size: 2, side: 1, out: 0.25, turn: 1.1, many: 2 }, { row: 46, what: 'crocodile', size: 2.2, side: -1, out: 0.05, turn: 1.2, many: 2 },
    ...[[49, -1], [51, 1], [53, -1], [55, 1], [57, -1], [59, 1]].map(([row, side]) => ({ row, side, what: 'great-tree', size: 1.05, out: 0.62, turn: row })), { row: 50, what: 'elephant', size: 2.3, side: 1, out: 0.35, turn: 0.9, many: 4 }, { row: 56, what: 'tiger', size: 2, side: -1, out: 0.25, turn: 1.2, many: 2 },
    { row: 64, what: 'face', size: 21, side: 1 }, { row: 70, what: 'face', size: 21, side: -1 }, { row: 67, what: 'crocodile', size: 2.2, side: 1, out: 0.1, turn: 1.1, many: 3 },
    ...pair(76, 'griffin', 12, 0.35), { row: 80, what: 'flamingo', size: 2.2, side: 1, out: -0.3, turn: 1, many: 12 }, { row: 84, what: 'hippo', size: 1.9, side: -1, out: -0.2, turn: 1, many: 4 },
    { row: 89, what: 'brachiosaur', size: 2.5, side: 1, out: 0.45, turn: 0.8 }, { row: 91, what: 'triceratops', size: 1.9, side: -1, out: 0.4, turn: 0.9, many: 3 }, { row: 93, what: 'brachiosaur', size: 2.8, side: -1, out: 0.5, turn: 0.7 }, { row: 95, what: 'triceratops', size: 1.9, side: 1, out: 0.4, turn: 1.1, many: 2 }, { row: 96, what: 'brachiosaur', size: 2.1, side: 1, out: 0.3, turn: 1.1 }, ...pair(98, 'idol', 22, 0.75),
]);

const ROWS = 100, SEED = 4711, TAU = Math.PI * 2, part = row => PARTS.findLast(p => p.from <= row), wrap = row => ((Math.round(row) % ROWS) + ROWS) % ROWS;
const soft = (row, key) => { let t = 0, n = 0; for (let i = -3; i <= 3; i++) { const g = 4 - Math.abs(i); t += g * part(wrap(row + i))[key]; n += g; } return t / n; };
export const ROUTE = Object.freeze({
    rows: ROWS, start: 12.3, wrap, part: row => part(wrap(row)), wide: row => soft(row, 'wide'), water: row => soft(row, 'water'),
    /** How far the river bends aside at a hoop; the birds fly straight on. */
    aside: row => { const r = wrap(row); return (5 + 9 * (soft(r, 'wide') - 1)) * Math.sin(r / ROWS * TAU * 7); },
    things: row => THINGS.filter(t => t.row === wrap(row)),
    /** The same numbers for the same hoop every time. */
    dice: row => { let s = (SEED + wrap(row) * 7919) % 2147483647; for (let i = 0; i < 5; i++) s = (s * 16807) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; },
});
