// Run with Node. The isolated Electron window never accesses launcher data.
if (!process.versions.electron) {
    const { spawnSync } = require('node:child_process');
    const { mkdtempSync, rmSync } = require('node:fs');
    const { join } = require('node:path');
    const profile = mkdtempSync(join(__dirname, 'dense-profile-'));
    try {
        const child = spawnSync(require('electron'), [__filename, '--user-data-dir=' + profile, ...process.argv.slice(2)],
            { windowsHide: true, stdio: 'inherit' });
        process.exitCode = child.status ?? 1;
    } finally {
        rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    }
    return;
}
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs/promises');
const path = require('node:path');
// The hidden test should run with the foreground priority of an open game.
app.commandLine.appendSwitch('disable-renderer-backgrounding');
const experiment = 'dense-electron';
const grid = process.argv.includes('--narrow') ? { columns: 10, rows: 20 } : { columns: 24, rows: 18 };
const config = { experiment, pieces: process.argv.includes('--squares') ? 'squares' : 'triominoes-and-singles',
    seed: null, ...grid, width: 1280, height: 720,
    fixedPhysics: process.argv.includes('--frictionless-fixed')
        ? { walls: true, pieceFriction: 0, platformFriction: 0, wallFriction: 0 } : null,
    warmup: 15, samples: 120, dt: 1 / 60, arc: 80, mass: 20,
    angle: .03, omega: .04, alpha: -.015, rollingFriction: 0,
    physics: { walls: true, pieceFriction: .5, platformFriction: 1, wallFriction: .5 },
    rendering: 'Electron offscreen 60 Hz, renderer backgrounding disabled', versions: process.versions };
const dir = path.join(__dirname, 'OUTPUT', experiment + '_' + new Date().toISOString().replace(/[:.]/g, '-'));


async function run(p) {
    const { default: Game } = await import('../game.js');
    const { createDefaultSettings } = await import('../settings.js');
    const { rockingGeometry } = await import('../rocking-physics.js');
    const { PhysicsRunner } = await import('../physics-runner.js');
    const { COLLAPSE_NUMERICS } = await import('../collapse-physics.js');
    const { normalizeStructuralPhysics, analyzeStructuralStability } = await import('../structural-stability.js');
    const { columns, rows, width, height, angle, omega, alpha } = p;
    const physics = normalizeStructuralPhysics(p.physics);
    const frame = { angle, omega, alpha, originX: columns / 2, originY: rows };
    const runner = new PhysicsRunner();
    console.log('Checking background physics');
    const probeGrid = Array.from({ length: 6 }, (_, r) => Int32Array.from({ length: 6 },
        (_, c) => (r >> 1) * 6 + (c >> 1) * 2 + 1 + Number(c % 2 && !(r % 2))));
    const ws = runner.workspace();
    const probe = { ...physics, frame: { ...frame, originX: 3, originY: 6 }, forceCoupled: true };
    const first = await analyzeStructuralStability(probeGrid, probe, ws);
    probe.frame.angle += .00001;
    const second = await analyzeStructuralStability(probeGrid, probe, ws);
    if (!first.stable || !second.reusedReactions) throw Error('Background equilibrium failed');
    console.log('Checking rendering');
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    document.body.append(canvas);
    const game = new Game();
    Object.assign(game, { canvas, ctx: canvas.getContext('2d'), rows, columns, state: 'playing',
        settings: { ...createDefaultSettings(), mode: 'rocking', rockingRollingFriction: p.rollingFriction },
        rockingShape: rockingGeometry(columns * physics.cellSizeMeters, p.arc, p.mass),
        rocking: { angle, omega, alpha, tipped: false }, structuralPhysics: physics,
        grid: Array.from({ length: rows }, () => new Int32Array(columns)),
        structuralBodyGrid: Array.from({ length: rows }, () => new Int32Array(columns)),
        _gameOver() { this.state = 'gameover'; }, horizontal: {}, overhangGrid: new Map(), physicsRunner: runner, currentPiece: null, lineClear: null });
    let id = 1;
    for (let r = 0; r < rows; r += 2) for (let c = 0; c < columns; c += 2) {
        for (const [dr,dc] of [[0,0],[1,0],[1,1],[0,1]]) {
            const bodyId = p.pieces !== 'squares' && dr === 0 && dc === 1 ? id + 1 : id;
            game._storeLockedCell({ row: r+dr, column: c+dc, bodyId, value: 1 + bodyId % 7 });
        }
        id += 2;
    }
    const cells = game._lockedCells();
    game._refreshRockingMass();
    game._rebuildProjectionCache();
    const data = [], summary = [];
    async function measure(test, tick) {
        let start, previous, startSim, startCpu;
        const times = [];
        for (let i = -p.warmup; i < p.samples; i++) {
            if (i === -p.warmup) console.log('Starting ' + test);
            await new Promise(resolve => requestAnimationFrame(resolve));
            const now = performance.now();
            tick(previous === undefined ? p.dt : (now - previous) / 1000);
            if (i === -1) {
                start = now;
                startCpu = game.collapseSimulation?.cpuMs || 0;
                startSim = game.collapseSnapshot?.elapsed || 0;
            }
            game.render();
            const elapsed = performance.now() - now;
            if (i >= 0) {
                times.push(elapsed);
                data.push([test, i, now - previous, elapsed, game.collapseSnapshot?.elapsed || 0]);
            }
            previous = now;
            if (test !== 'rocking' && game.state !== 'toppling') break;
        }
        if (!times.length) throw Error('Collapse finished before measurement');
        times.sort((a,b) => a-b);
        const wallSeconds = (previous - start) / 1000;
        const simulatedSeconds = game.collapseSnapshot && game.collapseSnapshot.elapsed - startSim;
        const row = { test, wallSeconds, frames: times.length, fps: 1000*times.length/(previous-start), medianMs: times[Math.floor(times.length/2)],
            p95Ms: times[Math.floor(times.length*.95)], maxMs: times.at(-1), simulatedSeconds, realtimeRatio: simulatedSeconds && simulatedSeconds / wallSeconds,
            atlas: Boolean(game.collapseSprites),
            solverMs: game.collapseSimulation && (game.collapseSimulation.cpuMs || 0) - startCpu,
            accelerated: game.collapseSimulation?.accelerated };
        console.log(JSON.stringify(row));
        summary.push(row);
    }
    await measure('rocking', () => game._updateRocking(p.dt));
    if (game.state !== 'playing' || !game.structuralAnalysis.stable) throw Error('Unexpected collapse');
    game.rocking = { angle, omega, alpha, tipped: false };
    const removed = game.structuralBodyGrid[rows-1][0];
    for (const cell of cells) if (cell.bodyId === removed) game._storeLockedCell(cell, true);
    game._beginCollapse('topple');
    await measure('collapse', dt => { if (game.state === 'toppling') game._updateToppling(dt); });
    if (runner.disabled || !game.collapseSimulation.accelerated || !(game.collapseSnapshot?.elapsed > 0)) throw Error('Background collapse failed');
    game.collapseSimulation.close();
    game.gridRecovery = null;
    game.collapseSnapshot = game.collapseDisplay = game.toppling = null;
    game.rocking = game.rockingShape = null;
    game.settings.mode = 'structural';
    const fixedPhysics = p.fixedPhysics ? normalizeStructuralPhysics(p.fixedPhysics) : physics;
    game.structuralPhysics = fixedPhysics;
    game.state = 'playing';
    game._rebuildProjectionCache();
    game._beginCollapse('topple');
    await measure('fixed-collapse', dt => { if (game.state === 'toppling') game._updateToppling(dt); });
    if (runner.disabled || !game.collapseSimulation.accelerated || !(game.collapseSnapshot?.elapsed > 0)) throw Error('Fixed collapse failed');
    game.destroy();
    return { data, summary, parameters: { ...p, physics, fixedPhysics, numerics: COLLAPSE_NUMERICS, cells, removed } };
}

app.whenReady().then(async () => {
    setTimeout(() => { console.error('Test timed out'); app.exit(1); }, 45000);
    const win = new BrowserWindow({ show: false, width: config.width, height: config.height, webPreferences: { offscreen: true, backgroundThrottling: false } });
    win.webContents.setFrameRate(60);
    win.webContents.on('paint', () => {});
    win.webContents.on('console-message', (_, level, text) => console.log(text));
    const file = path.join(__dirname, 'dense-test.html');
    await win.loadFile(file);
    const { summary, parameters, data } = await win.webContents.executeJavaScript(
        '(' + run.toString() + ')(' + JSON.stringify(config) + ')');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'parameters.json'), JSON.stringify(parameters, null, 2));
    await fs.writeFile(path.join(dir, 'summary.json'), JSON.stringify(summary, null, 2));
    await fs.writeFile(path.join(dir, 'timings.csv'), 'test,sample,frameMs,cpuMs,simulatedSeconds\n' + data.map(row => row.join(',')).join('\n'));
    console.log(dir);
    app.exit(0);
}).catch(error => { console.error(error); app.exit(1); });
