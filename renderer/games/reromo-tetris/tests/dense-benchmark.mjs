import assert from 'node:assert/strict';
import { accelerateCollapse } from '../collapse-kernel.js';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { analyzeStructuralStability, normalizeStructuralPhysics } from '../structural-stability.js';
import { createCollapseSimulation, COLLAPSE_NUMERICS } from '../collapse-physics.js';
import { rockingGeometry } from '../rocking-physics.js';
import { observeRecoveryRest } from '../collapse-recovery.js';

const kernel = await WebAssembly.compile(await readFile(new URL('../collapse-kernel.wasm', import.meta.url)));
const parameters = {
    experiment: 'dense-tetris', seed: null, node: process.version,
    dimensions: [[10, 20], [24, 18], [40, 32]], warmup: 4, samples: 16,
    physics: normalizeStructuralPhysics({ walls: true, pieceFriction: .5, platformFriction: 1, wallFriction: .5 }),
    frame: { angle: .03, omega: .04, alpha: -.015 }, angleAmplitude: .0001,
    arcDegrees: 80, platformMass: 20, rollingFriction: 0, dt: 1 / 60,
    numerics: COLLAPSE_NUMERICS, grids: [], maxSeconds: null, stopWhenSettled: false,
};
const dir = new URL(`./OUTPUT/${parameters.experiment}_${new Date().toISOString().replace(/[:.]/g, '-')}/`, import.meta.url);
await mkdir(dir, { recursive: true });
const timings = ['columns,rows,test,sample,milliseconds,cacheHit'], results = [];
const p = parameters;
for (const [columns, rows] of p.dimensions) {
    const grid = Array.from({ length: rows }, () => Array(columns).fill(0));
    let id = 1;
    for (let r = 0; r < rows; r += 2) for (let c = 0; c < columns; c += 2) {
        grid[r][c] = grid[r + 1][c] = grid[r + 1][c + 1] = id++;
        grid[r][c + 1] = id++;
    }
    p.grids.push(grid);
    const frame = { ...p.frame, originX: columns / 2, originY: rows };
    function measure(tests) {
        const records = tests.map(([test, run]) => ({ test, run, samples: [], hits: 0 }));
        for (let i = 0; i < p.samples + p.warmup; i++) {
            // Alternate which solver goes first, compare outside the timer.
            const snapshots = [];
            for (const record of records) {
                const start = performance.now();
                const result = record.run(i);
                const ms = performance.now() - start;
                const hit = result === true;
                if (records.length > 1) snapshots.push(result);
                if (!i) record.first = ms;
                if (i >= p.warmup) record.samples.push(ms);
                record.hits += Number(hit);
                timings.push([columns, rows, record.test, i, ms, hit].join(','));
            }
            if (snapshots.length) assert.deepEqual(snapshots[0], snapshots[1]);
            records.reverse();
        }
        for (const { test, samples, first, hits } of records) {
            samples.sort((a,b) => a - b);
            const mean = samples.reduce((a,b) => a + b, 0) / samples.length;
            const summary = { columns, rows, test, first, mean,
                median: samples[p.samples / 2], max: samples.at(-1), hits,
                realtimeRatio: records.length > 1 ? 1000*p.dt/mean : undefined };
            results.push(summary);
            console.log(`[${'='.repeat(results.length).padEnd(p.dimensions.length * 5)}] `, JSON.stringify(summary));
        }
    }
    const workspace = {};
    measure([['equilibrium', i => {
        const result = analyzeStructuralStability(grid, { ...p.physics, frame: {
            ...frame, angle: frame.angle + p.angleAmplitude * Math.sin(i) } }, workspace);
        if (!result.stable) throw Error('Unexpected instability');
        return result.reusedReactions;
    }]]);
    // Remove the lower left support to start a real fall.
    const cells = grid.flatMap((line, row) => line.map((bodyId, column) => ({ row, column, bodyId, value: 1 })))
        .filter(cell => cell.bodyId !== grid[rows - 1][0]);
    for (const rocking of [false, true]) {
        const options = { rows, columns, cells, physics: p.physics,
            rockingShape: rocking ? rockingGeometry(columns * p.physics.cellSizeMeters, p.arcDegrees, p.platformMass) : null,
            rockingState: frame, rollingFriction: p.rollingFriction, maxSeconds: p.maxSeconds, stopWhenSettled: p.stopWhenSettled };
        const test = rocking ? 'rocking-collapse' : 'fixed-collapse';
        measure(['js', 'wasm'].map(mode => {
            const sim = createCollapseSimulation(options);
            if (mode === 'wasm') assert.equal(accelerateCollapse(sim.world, kernel), true);
            let rest;
            return [test + '-' + mode, () => {
                const snapshot = sim.step(p.dt, { contacts: false });
                rest = observeRecoveryRest(snapshot, rest, p.physics.cellSizeMeters);
                return snapshot;
            }];
        }));
    }
}
await writeFile(new URL('parameters.json', dir), JSON.stringify(p, null, 2));
await writeFile(new URL('timings.csv', dir), timings.join('\n') + '\n');
await writeFile(new URL('summary.json', dir), JSON.stringify(results, null, 2));
console.log(dir.href);
