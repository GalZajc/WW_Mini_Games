import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { accelerateCollapse } from '../collapse-kernel.js';
import { Contact } from '../vendor/planck/dist/planck.mjs';
import { createCollapseSimulation } from '../collapse-physics.js';
import { analyzeStructuralStability as analyze } from '../structural-stability.js';
import { rockingGeometry } from '../rocking-physics.js';
import { PhysicsRunner } from '../physics-runner.js';

const kernel = await WebAssembly.compile(await readFile(new URL('../collapse-kernel.wasm', import.meta.url)));
const physics = { pieceFriction: .5, platformFriction: 1, wallFriction: .5, walls: true };
const frame = { angle: .03, omega: .04, alpha: -.015, originX: 4, originY: 6 };
const pile = (rows, cols) => Array.from({ length: rows }, (_, r) =>
    Int32Array.from({ length: cols }, (_, c) => (r >> 1) * cols + (c >> 1) * 2 + 1 + Number(c % 2 && !(r % 2))));

test('specialized contact iterations track stock Planck at every step', () => {
    const grid = pile(6, 8);
    const cells = grid.flatMap((line, row) => Array.from(line, (bodyId, column) => ({ row, column, bodyId, value: 1 })))
        .filter(c => c.bodyId !== grid[5][0] && c.bodyId !== grid[4][3]);
    for (const rocking of [false, true]) {
        const options = { cells, rows: 6, columns: 8, physics: rocking ? physics : { walls: true },
            rockingState: frame, rockingShape: rocking ? rockingGeometry(2.4, 80, 20) : null, rollingFriction: .01 };
        const fast = createCollapseSimulation(options);
        const accelerated = createCollapseSimulation(options);
        assert.equal(accelerateCollapse(accelerated.world, kernel), true);
        const reference = createCollapseSimulation(options);
        reference.world.on('pre-solve', contact => {
            contact.solveVelocityConstraint = Contact.prototype.solveVelocityConstraint;
            contact.solvePositionConstraint = Contact.prototype.solvePositionConstraint;
        });
        for (let i = 0; i < 80; i++) {
            const dt = i % 2 ? 1/60 : 1/103;
            const a = fast.step(dt, { contacts: false }), b = reference.step(dt, { contacts: false });
            assert.deepEqual(a, b);
            assert.deepEqual(accelerated.step(dt, { contacts: false }), b);
            assert.equal(a.bodies[0].cells, fast.snapshot({ contacts: false }).bodies[0].cells);
        }
        assert.deepEqual(fast.snapshot(), reference.snapshot());
        assert.deepEqual(accelerated.snapshot(), reference.snapshot());
    }
});

test('WASM tracks moving contact pairs, off-deck falls, sleeping and rolling without changing recovery', () => {
    const cells = Array.from({ length: 5 }, (_, i) => ({ row: 0, column: 3+i, bodyId: 1, value: 1 }));
    const scenarios = [
        { columns: 5, rows: 1, cells, rockingShape: rockingGeometry(1.5, 60, 1000),
            physics: { platformFriction: 1 } },
        { columns: 8, rows: 8, cells: cells.map((c,i) => ({ ...c, row: i, column: 3, bodyId: i+1 })),
            physics: { ...physics, pieceFriction: 0, wallFriction: 0 } },
        { columns: 8, rows: 7, cells, rockingShape: rockingGeometry(2.4, 45, 50),
            rockingState: { angle: .5, omega: .12 }, physics, rollingFriction: .02 },
    ];
    for (const opts of scenarios) {
        const original = createCollapseSimulation({ ...opts, stopWhenSettled: false });
        const accelerated = createCollapseSimulation({ ...opts, stopWhenSettled: false });
        assert.ok(accelerateCollapse(accelerated.world, kernel));
        for (let i=0; i<200; i++) {
            const expected = original.step(1/60, { contacts: false });
            const actual = accelerated.step(1/60, { contacts: false });
            assert.deepEqual(actual, expected, 'state diverged on frame ' + i);
            assert.equal(accelerated.world.m_contactCount, original.world.m_contactCount);
            for (const [id,body] of accelerated.bodies) assert.equal(body.isAwake(), original.bodies.get(id).isAwake());
        }
    }
});

test('moving column certificate agrees with coupled equilibrium and rejects unsupported loads', () => {
    const grid = pile(6, 8);
    for (const walls of [false, true]) for (const angle of [-.04, .03, .4, -.8]) {
        const p = { ...physics, walls, frame: { ...frame, angle } };
        const fast = analyze(grid, p, {});
        assert.equal(fast.stable, analyze(grid, { ...p, forceCoupled: true, reuseReactions: false }).stable);
        if (walls) assert.equal(fast.solver, 'moving-columns');
    }
    const p = { ...physics, frame, floorMinColumn: 3, floorMaxColumn: 6, walls: false };
    assert.notEqual(analyze(grid, p, {}).solver, 'moving-columns');
    grid[3][0] = 0;
    assert.notEqual(analyze(grid, { ...physics, frame }, {}).solver, 'moving-columns');
});

test('sparse reaction reuse above 120 bodies checks force balance and rejects changed loading', () => {
    const grid = pile(12, 22), workspace = {};
    const p = { ...physics, forceCoupled: true, frame: { ...frame, originX: 11, originY: 12 } };
    assert.equal(analyze(grid, p, workspace).stable, true);
    p.frame.angle += .00001;
    assert.equal(analyze(grid, p, workspace).reusedReactions, true);
    assert.equal(analyze(grid, { ...p, reuseReactions: false }).stable, true);
    p.frame.ay = 20;
    const inverted = analyze(grid, p, workspace);
    assert.notEqual(inverted.reusedReactions, true);
    assert.equal(inverted.stable, analyze(grid, { ...p, reuseReactions: false }).stable);
});

test('a late response cannot advance an abandoned collapse', async () => {
    const runner = new PhysicsRunner();
    runner.disabled = false;
    const calls = [];
    runner.request = data => new Promise(resolve => calls.push({ data, resolve }));
    const sim = runner.collapse({ cells: Array(200) });
    for (let i = 0; i < 100; i++) assert.equal(sim.step(.1), null);
    assert.equal(calls.length, 1);
    calls[0].resolve({ elapsed: 0, bodies: [] });
    await Promise.resolve();
    assert.equal(calls.length, 4);
    assert.ok(calls[1].data.dt <= 1 / 60);
    sim.close();
    calls[1].resolve({ snapshot: { elapsed: .01 }, poses: [], ms: 1 });
    await Promise.resolve();
    assert.equal(calls.length, 4);
    assert.equal(sim.snapshot().elapsed, 0);
});
