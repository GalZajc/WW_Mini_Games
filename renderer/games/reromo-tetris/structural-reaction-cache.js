// A failed certificate is inconclusive and must fall back to the LP.
// Bound sparse fill-in for pathological interlocked contact graphs.
const NUMERICS = Object.freeze({ maximumTerms: 500000, pivotTolerance: 1e-10,
    activeForceTolerance: 1e-10, residualTolerance: 1e-9 });

function loadsOf(bodies) {
    const loads = new Float64Array(3 * bodies.size);
    let i = 0;
    for (const body of bodies.values()) {
        loads[i++] = body.forceX;
        loads[i++] = body.forceY;
        loads[i++] = body.momentLoad;
    }
    return loads;
}

function system(bodies, points) {
    const entries = [...bodies.values()];
    const indices = new Map(entries.map((body, i) => [body.id, i * 3]));
    const loads = loadsOf(bodies);
    const columns = points.map(point => {
        const terms = [];
        for (const [id, sign] of [[point.a, 1], [point.b, -1]]) {
            const body = bodies.get(id);
            if (!body) continue;
            const row = indices.get(id);
            terms.push([row, sign * point.nx], [row + 1, sign * point.ny],
                [row + 2, sign * (point.ny * (point.x - body.comX) - point.nx * (point.y - body.comY))]);
        }
        return terms;
    });
    return { loads, columns, points };
}

function feasible({ loads, columns }, forces) {
    const residual = Float64Array.from(loads);
    for (let j = 0; j < columns.length; j++) {
        if (!Number.isFinite(forces[j]) || forces[j] < 0) return false;
        for (const [row, value] of columns[j]) residual[row] -= value * forces[j];
    }
    let scale = 1;
    for (const load of loads) scale = Math.max(scale, Math.abs(load));
    const tolerance = NUMERICS.residualTolerance * scale;
    return residual.every(value => Number.isFinite(value) && Math.abs(value) <= tolerance);
}

// Keep only the elimination operations, never an n-by-n inverse. Each
// contact starts with at most six terms. Partial pivoting leaves free
// columns unchanged. Redundant rows are checked in feasible() above.
function factor(columns, forces, n) {
    const rows = Array.from({ length: n }, () => new Map());
    const incidence = new Map();
    const pivots = [];
    let terms = 0;
    for (let j = 0; j < columns.length; j++) {
        if (forces[j] <= NUMERICS.activeForceTolerance) continue;
        const indices = new Set();
        for (const [i, value] of columns[j]) if (value) {
            rows[i].set(j, value);
            indices.add(i);
            terms++;
        }
        incidence.set(j, indices);
    }
    for (const [column, indices] of incidence) {
        let row = -1, pivot = 0;
        for (const i of indices) {
            const value = rows[i].get(column);
            if (Math.abs(value) > Math.abs(pivot)) { row = i; pivot = value; }
        }
        if (Math.abs(pivot) <= NUMERICS.pivotTolerance) continue;
        for (const j of rows[row].keys()) incidence.get(j).delete(row);
        rows[row].delete(column);
        const upper = [...rows[row]], lower = [];
        for (const i of indices) {
            const target = rows[i], multiplier = target.get(column) / pivot;
            lower.push([i, multiplier]);
            target.delete(column);
            for (const [j, value] of upper) {
                if (!target.has(j)) {
                    if (++terms > NUMERICS.maximumTerms) return null;
                    incidence.get(j).add(i);
                }
                target.set(j, (target.get(j) || 0) - multiplier * value);
            }
        }
        pivots.push({ column, row, pivot, upper, lower });
    }
    return pivots;
}

// Pack sparse triples once. Walking nested arrays of pairs here on every
// tilt creates many short-lived iterators on dense interlocked boards.
function pack(rows) {
    const offsets = new Uint32Array(rows.length + 1);
    for (let i = 0; i < rows.length; i++) offsets[i+1] = offsets[i] + rows[i].length;
    const indices = new Uint32Array(offsets[rows.length]), values = new Float64Array(indices.length);
    let at = 0;
    for (const row of rows) for (const [index, value] of row) {
        indices[at] = index;
        values[at++] = value;
    }
    return { offsets, indices, values };
}

function subtract(vector, terms, row, scale) {
    for (let k = terms.offsets[row]; k < terms.offsets[row+1]; k++) {
        vector[terms.indices[k]] -= terms.values[k] * scale;
    }
}

function sameColumns(a, b) {
    if (a.length !== b.length) return false;
    return a.every((col, j) => col.length === b[j].length &&
        col.every(([row, value], i) => row === b[j][i][0] && value === b[j][i][1]));
}

export class StructuralReactionCache {
    constructor() { this.entry = null; }

    solve(bodies, points) {
        const cached = this.entry;
        if (!cached) return null;
        // Only a prepared board can reuse the same immutable points array.
        // For independent calls compare the complete contact matrix.
        if (cached.points !== points && (cached.ids !== [...bodies.keys()].join(',')
            || !sameColumns(cached.columns, system(bodies, points).columns))) {
            this.entry = null;
            return null;
        }
        const loads = loadsOf(bodies);
        if (loads.length !== cached.loads.length) return null;
        const delta = loads.map((value, i) => value - cached.loads[i]);
        for (let k = 0; k < cached.pivots.length; k++) {
            subtract(delta, cached.lower, k, delta[cached.pivots[k].row]);
        }
        const change = new Float64Array(points.length);
        const forces = cached.forces.slice();
        for (let k = cached.pivots.length - 1; k >= 0; k--) {
            const { row, column, pivot } = cached.pivots[k], upper = cached.upper;
            let value = delta[row];
            for (let i = upper.offsets[k]; i < upper.offsets[k+1]; i++) {
                value -= upper.values[i] * change[upper.indices[i]];
            }
            change[column] = value / pivot;
            forces[column] += change[column];
            if (forces[column] < -NUMERICS.residualTolerance) return null;
            forces[column] = Math.max(0, forces[column]);
        }
        // Independently check Newton balance, including non-pivot rows.
        let scale = 1;
        for (let i = 0; i < loads.length; i++) scale = Math.max(scale, Math.abs(loads[i]));
        for (let j = 0; j < forces.length; j++) {
            if (forces[j] !== 0) subtract(loads, cached.matrix, j, forces[j]);
        }
        const tolerance = NUMERICS.residualTolerance * scale;
        for (let i = 0; i < loads.length; i++) if (!(Math.abs(loads[i]) <= tolerance)) return null;
        return forces;
    }

    remember(bodies, points, forces) {
        this.entry = null;
        const current = system(bodies, points);
        if (!feasible(current, forces)) return;
        const pivots = factor(current.columns, forces, current.loads.length);
        if (!pivots) return;
        this.entry = { ...current, ids: [...bodies.keys()].join(','), forces: Float64Array.from(forces),
            matrix: pack(current.columns), lower: pack(pivots.map(p => p.lower)), upper: pack(pivots.map(p => p.upper)),
            pivots: pivots.map(({ row, column, pivot }) => ({ row, column, pivot })) };
    }
}
