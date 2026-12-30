import assert from 'node:assert/strict';
import { DEFAULT_GAME_ORDER, sortGamesByPriority } from '../renderer/core/GameLoader.js';

// 1. Verify exact length and IDs of DEFAULT_GAME_ORDER
assert.equal(DEFAULT_GAME_ORDER.length, 28);
assert.equal(DEFAULT_GAME_ORDER[0], 'reromo-tetris');
assert.equal(DEFAULT_GAME_ORDER[1], 'eggo-mania');
assert.equal(DEFAULT_GAME_ORDER[2], 'cliff-bumpers');
assert.equal(DEFAULT_GAME_ORDER[3], 'flappy');
assert.equal(DEFAULT_GAME_ORDER[4], 'pogo-cloud-jump');
assert.equal(DEFAULT_GAME_ORDER[5], 'tabletop');
assert.equal(DEFAULT_GAME_ORDER[6], 'rubiks-cuboid');
assert.equal(DEFAULT_GAME_ORDER[7], 'flow-lines');
assert.equal(DEFAULT_GAME_ORDER[8], 'dino-runner');
assert.equal(DEFAULT_GAME_ORDER[9], 'cup-shuffle');
assert.equal(DEFAULT_GAME_ORDER[10], 'sky-pilot-3d');
assert.equal(DEFAULT_GAME_ORDER[11], 'bulkhead');
assert.equal(DEFAULT_GAME_ORDER[12], 'rhythm-memory');
assert.equal(DEFAULT_GAME_ORDER[13], 'curve-memory');
assert.equal(DEFAULT_GAME_ORDER[14], 'wheelie-balance');
assert.equal(DEFAULT_GAME_ORDER[15], 'rod-balance');
assert.equal(DEFAULT_GAME_ORDER[16], 'ice-run');
assert.equal(DEFAULT_GAME_ORDER[17], 'robot-island');
assert.equal(DEFAULT_GAME_ORDER[18], 'reaction-time');
assert.equal(DEFAULT_GAME_ORDER[19], 'sudoku');
assert.equal(DEFAULT_GAME_ORDER[20], 'number-memory');
assert.equal(DEFAULT_GAME_ORDER[21], 'click-speed');
assert.equal(DEFAULT_GAME_ORDER[22], 'lava-path-tilt');
assert.equal(DEFAULT_GAME_ORDER[23], 'colloid-climb');
assert.equal(DEFAULT_GAME_ORDER[24], 'tarzan-swing');
assert.equal(DEFAULT_GAME_ORDER[25], 'cup-and-ball');
assert.equal(DEFAULT_GAME_ORDER[26], 'spherical-bowl-balance');
assert.equal(DEFAULT_GAME_ORDER[27], 'standing-swing-jump');

// 2. Test sorting a shuffled array of all games
const shuffled = [...DEFAULT_GAME_ORDER]
    .map(id => ({ _id: id, name: id }))
    .sort(() => Math.random() - 0.5);

sortGamesByPriority(shuffled);
assert.deepEqual(
    shuffled.map(g => g._id),
    [...DEFAULT_GAME_ORDER],
    'Shuffled games must be sorted exactly to DEFAULT_GAME_ORDER',
);

// 3. Test that unranked / untested games appear at the end in alphabetical order
const withUntested = [
    { _id: 'zebra-test', name: 'Zebra Test' },
    { _id: 'pogo-cloud-jump', name: 'Pogo Jump' },
    { _id: 'alpha-prototype', name: 'Alpha Prototype' },
    { _id: 'reromo-tetris', name: 'ReRoMo Tetris' },
];

sortGamesByPriority(withUntested);
assert.deepEqual(
    withUntested.map(g => g._id),
    [
        'reromo-tetris',
        'pogo-cloud-jump',
        'alpha-prototype',
        'zebra-test',
    ],
    'Untested/unranked games must be placed at the end sorted alphabetically',
);

console.log('Game order logic tests passed.');
