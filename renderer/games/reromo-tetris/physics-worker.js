// Classic worker so the pinned, non-module HiGHS bundle can use importScripts.
// The worker starts loading collision code while pieces are being placed.
let simulation;
const dynamics = import('./collapse-physics.js');
const kernel = import('./collapse-kernel.js').then(async api => {
    const module = await api.loadCollapseKernel();
    const install = world => api.accelerateCollapse(world, module);
    const { createCollapseSimulation, COLLAPSE_NUMERICS } = await dynamics;
    // Exercise both contact blocks before the first collapse, off the UI
    // thread. Retain the JS solver if this runtime disagrees with Planck.
    const options = {
        rows: 8, columns: 8, physics: { walls: true, pieceFriction: .5, platformFriction: 1 },
        cells: Array.from({ length: 63 }, (_, i) => ({
            row: i >> 3, column: i & 7, bodyId: 1 + (i >> 1), value: 1,
        })),
    };
    const check = createCollapseSimulation(options);
    if (!install(check.world)) throw new Error('Unsupported contact model');
    const reference = createCollapseSimulation(options);
    const dt = COLLAPSE_NUMERICS.stepSeconds;
    for (let i = 0; i < 4; i++) {
        const a = check.step(dt, { contacts: false }), b = reference.step(dt, { contacts: false });
        if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error('Contact kernel self-test failed');
    }
    check.step(32 * dt, { contacts: false });
    return install;
}).catch(error => {
    console.warn('Using Planck contact solver', error);
    return () => false;
});
self.onmessage = async ({ data }) => {
    try {
        if (data.type === 'release') {
            simulation = null;
            self.postMessage(true);
        } else if (data.type === 'equilibrium') {
            if (!self.Module) importScripts('./vendor/highs/highs.js');
            const { analyzeStructuralStability } = await import('./structural-stability.js');
            const workspace = { exportForces: true };
            const { stable, instability, virtualWork, solver, minimumMarginCells } =
                analyzeStructuralStability(data.grid, { ...data.physics, forceCoupled: true, reuseReactions: false }, workspace);
            const forces = workspace.forces;
            self.postMessage({ result: { stable, instability, virtualWork, solver, minimumMarginCells }, forces },
                forces ? [forces.buffer] : []);
        } else if (data.type === 'start') {
            const { createCollapseSimulation } = await dynamics;
            simulation = createCollapseSimulation(data.options);
            const accelerated = (await kernel)(simulation.world);
            self.postMessage({ ...simulation.snapshot({ contacts: false }), accelerated });
        } else {
            const start = performance.now();
            const snapshot = simulation.step(data.dt, { contacts: false });
            // Local cell coordinates and body order never change.
            const poses = new Float64Array(6 * snapshot.bodies.length);
            let i = 0;
            for (const body of snapshot.bodies) {
                poses[i++] = body.x; poses[i++] = body.y; poses[i++] = body.angle;
                poses[i++] = body.vx; poses[i++] = body.vy; poses[i++] = body.omega;
            }
            delete snapshot.bodies;
            self.postMessage({ snapshot, poses, ms: performance.now() - start }, [poses.buffer]);
        }
    } catch (error) {
        self.postMessage({ error: String(error?.stack || error) });
    }
};
