/**
 * GameLoader — Discovers and dynamically imports game modules.
 *
 * 1. Asks the main process to scan renderer/games/ for subdirectories
 *    with a valid config.json.
 * 2. On demand, dynamically imports the game class from game.js.
 */
export const DEFAULT_GAME_ORDER = Object.freeze([
    'reromo-tetris',           // tetris
    'eggo-mania',              // eggo mania
    'cliff-bumpers',           // bumper cars on a round rock
    'flappy',                  // flappy collection
    'pogo-cloud-jump',         // pogo jump
    'tabletop',                // board, card, dice and billiard games
    'rubiks-cuboid',           // rubik
    'flow-lines',              // connect the color pairs
    'dino-runner',             // dino runner
    'cup-shuffle',             // cup shuffle
    'sky-pilot-3d',            // ski pilot 3D
    'bulkhead',                // cube or shapes of cubes through walls, 3D tunnel and 2D river
    'rhythm-memory',           // rhythm memory
    'curve-memory',            // curve memory
    'wheelie-balance',         // wheelie balance
    'rod-balance',             // rod balance
    'ice-run',                 // bobsled against the computed perfect run
    'robot-island',            // robot island
    'reaction-time',           // reaction time
    'sudoku',                  // sudoku
    'number-memory',           // number memory
    'click-speed',             // click speed
    // Not fun yet; may be reworked.
    'lava-path-tilt',          // lava path tilt
    'colloid-climb',           // microscopic climb over colloid particles
    'tarzan-swing',            // tarzan swing
    'cup-and-ball',            // cup and ball
    'spherical-bowl-balance',  // spherical bowl
    'standing-swing-jump',     // swing jump
]);

/**
 * Sorts games by user-curated priority order.
 * Games not in the list (e.g. untested / WIP) appear at the end sorted alphabetically.
 * @param {Array<Object>} games
 * @param {readonly string[]} order
 * @returns {Array<Object>}
 */
export function sortGamesByPriority(games, order = DEFAULT_GAME_ORDER) {
    const orderMap = new Map(order.map((id, index) => [id, index]));
    return games.sort((a, b) => {
        const indexA = orderMap.has(a._id) ? orderMap.get(a._id) : Number.MAX_SAFE_INTEGER;
        const indexB = orderMap.has(b._id) ? orderMap.get(b._id) : Number.MAX_SAFE_INTEGER;
        if (indexA !== indexB) {
            return indexA - indexB;
        }
        return (a.name || a._id || '').localeCompare(b.name || b._id || '');
    });
}

export class GameLoader {

    constructor() {
        /** @type {Array<Object>} — list of game configs (populated by scan) */
        this.games = [];
    }

    /** Scan for available games via IPC. */
    async scan() {
        this.games = await window.api.scanGames();
        sortGamesByPriority(this.games);
        return this.games;
    }

    /**
     * Dynamically import a game class.
     * @param {Object} gameConfig — one of the objects in this.games
     * @returns {typeof import('./BaseGame.js').BaseGame} — the game class (default export)
     */
    async loadGame(gameConfig) {
        // Use relative import from this module's location (core/) to games/<id>/game.js
        const relativePath = `../games/${gameConfig._id}/game.js`;
        const module = await import(relativePath);
        return module.default;
    }
}
