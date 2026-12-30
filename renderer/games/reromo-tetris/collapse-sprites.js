import { POLYOMINO_CATALOG } from './polyominoes.js';

// Rasterize each distinct shape and colour once. One padded tile contains
// both the cells and the outline. Its origin is the first cell's corner,
// independent of the exact (often fractional) rigid body's centre of mass.
const ATLAS = Object.freeze({ minimumBodies: 48, maxSide: 2048, supersample: 2, padding: 2 });

export function createCollapseSprites(bodies, size, pixels, outline, boundary) {
    if (bodies.length < ATLAS.minimumBodies || typeof OffscreenCanvas === 'undefined') return null;
    const tiles = new Map(), sprites = [];
    const pad = Math.ceil(outline * ATLAS.supersample / 2) + ATLAS.padding;
    const unit = pixels * ATLAS.supersample;
    let x = 0, y = 0, height = 0, width = 0;
    for (const body of bodies) {
        const first = body.cells[0];
        if (!first) return null;
        const cells = body.cells.map(c => ({ row: Math.round((c.y-first.y)/size),
            column: Math.round((c.x-first.x)/size), value: c.value }));
        const key = cells.map(c => c.row + ',' + c.column + ',' + c.value).join('|');
        let tile = tiles.get(key);
        if (!tile) {
            let left = 0, top = 0, right = 0, bottom = 0;
            for (const c of cells) {
                left = Math.min(left, c.column); right = Math.max(right, c.column);
                top = Math.min(top, c.row); bottom = Math.max(bottom, c.row);
            }
            const w = Math.ceil((right-left+1)*unit) + 2*pad;
            const h = Math.ceil((bottom-top+1)*unit) + 2*pad;
            if (x + w > ATLAS.maxSide) { x = 0; y = height; }
            if (w > ATLAS.maxSide || y+h > ATLAS.maxSide) return null;
            tile = { cells, x, y, w, h, dx: pad-left*unit, dy: pad-top*unit };
            tiles.set(key, tile);
            x += w;
            width = Math.max(width, x);
            height = Math.max(height, y+h);
        }
        sprites.push({ tile, x: (first.x - size / 2) * pixels / size - tile.dx / ATLAS.supersample,
            y: (first.y - size / 2) * pixels / size - tile.dy / ATLAS.supersample });
    }
    const atlas = new OffscreenCanvas(width, height);
    const ctx = atlas.getContext('2d');
    if (!ctx) return null;
    ctx.strokeStyle = '#17171d';
    ctx.lineWidth = outline * ATLAS.supersample;
    for (const tile of tiles.values()) {
        const x = tile.x + tile.dx, y = tile.y + tile.dy;
        for (const cell of tile.cells) {
            ctx.fillStyle = POLYOMINO_CATALOG.all[cell.value - 1]?.color || '#ccc';
            ctx.fillRect(x + cell.column * unit, y + cell.row * unit, unit, unit);
        }
        if (outline > 0) ctx.stroke(boundary(tile.cells, unit, x, y));
    }
    return (target, index) => {
        const { tile, x, y } = sprites[index];
        target.drawImage(atlas, tile.x, tile.y, tile.w, tile.h, x, y,
            tile.w / ATLAS.supersample, tile.h / ATLAS.supersample);
    };
}
