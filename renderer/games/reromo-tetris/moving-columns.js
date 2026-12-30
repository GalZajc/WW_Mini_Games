import { gridFrameLoad } from './rocking-physics.js';

// Sufficient equilibrium test for solid columns. Treating every square as
// independent is conservative: internal forces cancel on each rigid piece.
// No shared edges, holes or overhangs may act as fictional supports.
export function prepareMovingColumns(grid) {
    const rows = grid.length, columns = grid[0]?.length;
    const tops = new Int32Array(columns);
    const ids = new Set();
    let fullFrom = 0;
    for (let c = 0; c < columns; c++) {
        let r = 0;
        while (r < rows && !grid[r][c]) r++;
        tops[c] = r;
        fullFrom = Math.max(fullFrom, r);
        for (; r < rows; r++) {
            if (!grid[r][c]) return null;
            ids.add(grid[r][c]);
        }
    }
    const bodies = Array.from(ids, id => ({ id }));
    return physics => {
        if (physics.floorMinColumn > 0 || physics.floorMaxColumn < columns) return null;
        const { gravity, cellSizeMeters: s, frame } = physics;
        const { originX = 0, originY = 0, omega = 0, alpha = 0 } = frame;
        const base = gridFrameLoad(1, s * s / 6, 0, 0, gravity, frame);
        const radial = omega * omega * s, angular = alpha * s;
        const intrinsic = base.torque / s;
        let margin = Infinity;
        for (let c = 0; c < columns; c++) {
            let fx = 0, fy = 0, moment = 0;
            const x = c + 0.5 - originX;
            for (let r = tops[c]; r < rows; r++) {
                const y = r + 0.5 - originY;
                const horizontal = base.fx + angular * y + radial * x;
                fy += base.fy - angular * x + radial * y;
                if (!(fy > 0)) return null;
                // A wall-to-wall row can transmit arbitrary horizontal loads
                // through its midline. Add the same compression to every
                // interface until all prefix sums (including walls) are >= 0.
                // The normal reactions then produce zero moment about each
                // cell centre. Otherwise transmit shear through the base.
                const shear = physics.walls && r >= fullFrom ? 0 : fx + horizontal;
                moment += intrinsic + 0.5 * (fx + shear);
                fx = shear;
                const mu = r + 1 === rows ? physics.platformFriction : physics.pieceFriction;
                if (!(Math.abs(fx) <= mu * fy && Math.abs(moment) <= 0.5 * fy)) return null;
                margin = Math.min(margin, 0.5 - Math.abs(moment) / fy);
            }
        }
        return { stable: true, physics, bodies, minimumMarginCells: margin,
            instability: null, solver: 'moving-columns' };
    };
}
