/** Pictures of sculptures for the 2D games, made by tools/models/sprites.js. w, h: size of the part shown, in units of the model; x, y: its middle. */
export const BIRD = Object.freeze({ w: 4.3, h: 4.9, x: 0, y: 0.15, frames: 16 }); // 1 = radius of the body
export const HOPPER = Object.freeze({ w: 2.5, h: 2.1, x: 0.3, y: 0.7 }); // 0, 0: middle of the hips; made by tools/models/hopper.py
export const CAR = Object.freeze({ w: 2.7, h: 0.9, x: 0, y: 0.38, tail: { from: 0.99, keep: 0.3, up: 0.14 } }); // m of Cliff Bumpers; x to the front, y above the road
export const TYRE = Object.freeze({ w: 0.46, h: 0.46, x: 0, y: 0 });

const loaded = new Map();
/** The picture `name`; until it is there, its width is 0. */
export function sprite(name) {
    let p = loaded.get(name); if (!p) { p = new Image(); p.src = new URL(`../assets/sprites/${name}.webp`, import.meta.url).href; loaded.set(name, p); } return p;
}
/** Draws cell `i` of a picture so that the origin of the model lies at 0, 0 and one unit is `k` long. */
export function drawSprite(ctx, name, part, k, i = 0) {
    const p = sprite(name); if (!p.naturalWidth) return; const n = part.frames || 1, w = p.naturalWidth / n; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(p, i * w, 0, w, p.naturalHeight, (part.x - part.w / 2) * k, -(part.y + part.h / 2) * k, part.w * k, part.h * k);
}
