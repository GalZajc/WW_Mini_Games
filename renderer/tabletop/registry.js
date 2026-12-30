/** All tabletop games in display order. Rules live in rules/<id>.js, visuals in views/<view>.js. */
export const GAME_IDS = Object.freeze([
    'chess', 'checkers', 'reversi', 'go', 'gomoku', 'tictactoe', 'nrow', 'hex', 'morris', 'mancala', 'halma', 'dots', 'sixteen', 'corners', 'callisto',
    'billiards',
    'backgammon', 'ludo', 'fivedice',
    'memory', 'words', 'dominoes', 'battleship', 'codebreaker', 'totem',
    'holdem', 'blackjack', 'briskula', 'hearts', 'whist', 'eights', 'clash', 'solitaire', 'war',
]);

export const loadRules = id => {
    if (!GAME_IDS.includes(id)) return Promise.reject(new Error(`Unknown tabletop game: ${id}`));
    return import(`./rules/${id}.js`).then(m => m.default);
};
export const loadAllRules = async () => Object.fromEntries(await Promise.all(GAME_IDS.map(async id => [id, await loadRules(id)])));
export const loadView = rules => import(`./views/${rules.view || rules.id}.js`).then(m => m.default);
