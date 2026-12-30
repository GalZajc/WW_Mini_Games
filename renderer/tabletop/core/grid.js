/** Ready-made square board used by several games. */
import * as kit from './kit.js';

/**
 * Builds a framed board of columns x rows cells centred at the origin.
 * pattern: 'checker' | 'plain'; role: material of a plain board.
 */
export function squareBoard(view, columns, rows, { pattern = 'checker', role = 'field', frame = 0.62, pitch = 0.86, h = 0.5, holes = null, floor = kit.FLOOR, extra = 0, margin, labels = false } = {}) {
    const at = (c, r) => ({ x: c - (columns - 1) / 2, z: r - (rows - 1) / 2 });
    view.stage.setup({ w: columns + frame * 2 + extra * 2, d: rows + frame * 2, h, pitch, floor, margin });
    const sets = [[], []];
    for (let r = 0; r < rows; r++) for (let c = 0; c < columns; c++) if (!holes?.(c, r)) sets[pattern === 'checker' ? (r + c) % 2 : 0].push({ ...at(c, r), w: 1, d: 1 });
    const scale = Math.max(6, Math.max(columns, rows));
    if (sets[0].length) view.add(kit.tiles(sets[0], view.mat(pattern === 'checker' ? 'light' : role), { scale }));
    if (sets[1].length) view.add(kit.tiles(sets[1], view.mat('dark'), { scale, alternate: true }));
    view.add(kit.box(columns + 0.3, 0.12, rows + 0.3, view.mat('hole'), { radius: 0 })).position.y = -0.072;
    const w = columns / 2 + 0.035, d = rows / 2 + 0.035;
    view.add(kit.flat([kit.strip([-w, -d], [w, -d], 0.05), kit.strip([w, -d], [w, d], 0.05), kit.strip([w, d], [-w, d], 0.05), kit.strip([-w, d], [-w, -d], 0.05)], view.mat('accent')));
    view.add(kit.frame(columns + 0.14, rows + 0.14, view.mat('frame'), { width: frame, base: floor, scale }));
    view.addCells(Array.from({ length: rows * columns }, (_, i) => ({ id: i, ...at(i % columns, Math.floor(i / columns)) })).filter((_, i) => !holes?.(i % columns, Math.floor(i / columns))));
    if (labels) for (let i = 0; i < Math.max(columns, rows); i++) for (const s of [-1, 1]) {
        const put = (text, x, z) => { const l = view.label(text, { size: 0.24, color: view.theme.inkLight }); l.position.set(x, 0.165, z); view.add(l); };
        if (i < columns) put(String.fromCharCode(97 + i), i - (columns - 1) / 2, s * (rows / 2 + 0.07 + frame * 0.6));
        if (i < rows) put(String(rows - i), s * (columns / 2 + 0.07 + frame * 0.6), i - (rows - 1) / 2);
    }
    return { at, cell: i => at(i % columns, Math.floor(i / columns)) };
}
