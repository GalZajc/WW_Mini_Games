import { COLLAPSE_NUMERICS, createCollapseSimulation } from './collapse-physics.js';

const SCHEDULING = Object.freeze({
    minimumBodies: 12, minimumCells: 16, targetSeconds: 1 / 60,
    maxBufferedSeconds: 0.1, maxPendingBatches: 3, minimumBlendMs: 16, maximumBlendMs: 250,
});
const tick = COLLAPSE_NUMERICS.stepSeconds;

// Statically coupled solves and collapse never overlap. Keep one worker per
// run, and bound the number of outstanding integration batches.
export class PhysicsRunner {
    constructor() {
        this.minimumBodies = SCHEDULING.minimumBodies;
        this.queue = [];
        this.disabled = typeof Worker === 'undefined';
    }

    prepare() {
        if (this.disabled || this.worker) return;
        try {
            const worker = new Worker(new URL('./physics-worker.js', import.meta.url));
            this.worker = worker;
            const fail = error => {
                if (worker !== this.worker) return;
                for (const job of this.queue.splice(0)) job.reject(error);
                this.disable(error);
            };
            worker.onerror = event => fail(new Error(event.message));
            worker.onmessageerror = () => fail(new Error('Physics message failed'));
            worker.onmessage = ({ data }) => {
                if (worker !== this.worker) return;
                const job = this.queue.shift();
                if (data.error) job.reject(new Error(data.error));
                else job.resolve(data);
            };
        } catch (error) {
            this.disable(error);
        }
    }

    request(message) {
        return new Promise((resolve, reject) => {
            this.prepare();
            this.worker.postMessage(message);
            this.queue.push({ resolve, reject });
        });
    }

    dispose() {
        this.queue.length = 0;
        this.worker?.terminate();
        this.worker = null;
    }

    disable(error) {
        console.warn('Using local Tetris physics', error);
        this.dispose();
        this.disabled = true;
    }

    workspace() {
        if (this.disabled) return {};
        return { minimumBodies: this.minimumBodies,
            solve: (grid, physics) => this.request({ type: 'equilibrium', grid, physics }) };
    }

    collapse(options) {
        if (this.disabled || options.cells.length < SCHEDULING.minimumCells) return createCollapseSimulation(options);
        return new BackgroundCollapse(this, options);
    }
}

class BackgroundCollapse {
    constructor(runner, options) {
        this.runner = runner;
        this.options = options;
        this.buffer = 0;
        this.batch = Math.round(SCHEDULING.targetSeconds / tick);
        this.inFlight = 0;
        this.pendingTime = 0;
        this.latest = null;
        this.runner.request({ type: 'start', options }).then(initial => {
            if (this.closed) return;
            this.accelerated = initial.accelerated;
            this.latest = initial;
            this.pump();
        }).catch(error => this.fallback(error));
    }

    fallback(error) {
        if (this.closed || this.local) return;
        this.runner.disable(error);
        this.local = createCollapseSimulation(this.options);
        // Replay the same fixed steps if a running worker failed.
        const ticks = Math.round((this.latest?.elapsed || 0) / tick);
        this.latest = this.local.step(ticks * tick + this.buffer + this.pendingTime, { contacts: false });
        this.buffer = 0;
    }

    close() {
        if (this.closed) return;
        this.closed = true;
        if (this.runner.worker) this.runner.request({ type: 'release' }).catch(() => this.runner.dispose());
    }

    snapshot() { return this.latest; }

    step(dt) {
        if (this.local) return this.local.step(dt, { contacts: false });
        // Backpressure: slow down simulated time under sustained overload
        // instead of producing an ever-growing queue of catch-up work.
        this.buffer = Math.min(SCHEDULING.maxBufferedSeconds - this.pendingTime, this.buffer + dt);
        this.pump();
        return this.latest;
    }

    pump() {
        // Only step requests are pipelined. They execute synchronously in
        // FIFO order in the worker, even if a paint blocks the main thread.
        if (this.closed || !this.latest || this.local) return;
        while (this.inFlight < SCHEDULING.maxPendingBatches && this.buffer + 1e-12 >= tick) {
            const steps = Math.min(this.batch, Math.floor((this.buffer + 1e-12) / tick));
            const dt = tick * steps;
            this.inFlight++;
            this.pendingTime += dt;
            this.buffer = Math.max(0, this.buffer - dt);
            this.advance(dt);
        }
    }

    advance(dt) {
        this.runner.request({ type: 'step', dt }).then(({ snapshot, poses, ms }) => {
            if (this.closed || this.local) return;
            this.inFlight--;
            this.pendingTime -= dt;
            this.cpuMs = (this.cpuMs || 0) + ms;
            const bodies = this.latest.bodies.map(({ id, cells }, i) => {
                const j = 6 * i;
                return { id, cells, x: poses[j], y: poses[j+1], angle: poses[j+2],
                    vx: poses[j+3], vy: poses[j+4], omega: poses[j+5] };
            });
            this.latest = { ...snapshot, bodies };
            this.pump();
        }).catch(error => this.fallback(error));
    }

    // Only the renderer interpolates. Recovery, diagnostics and the manual
    // check always use an actual completed simulation step.
    display(snapshot, dt) {
        if (this.local) return snapshot;
        if (snapshot !== this.target) {
            this.source = this.target;
            this.target = snapshot;
            this.duration = Math.max(SCHEDULING.minimumBlendMs,
                Math.min(SCHEDULING.maximumBlendMs, (this.age || 0) * 1000)) / 1000;
            this.age = 0;
        }
        this.age += dt;
        if (!this.source || this.age >= this.duration) return snapshot;
        const t = this.age / this.duration;
        const blend = (from, to) => ({
            x: from.x + t * (to.x - from.x), y: from.y + t * (to.y - from.y),
            angle: from.angle + t * (to.angle - from.angle), cells: to.cells, id: to.id,
        });
        return { platform: snapshot.platform && blend(this.source.platform, snapshot.platform),
            bodies: snapshot.bodies.map((body, i) => blend(this.source.bodies[i], body)) };
    }
}
