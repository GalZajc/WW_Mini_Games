/**
 * Cliff Bumpers: how much work the picture may be. Only the look differs, never the game. `light` runs on a laptop, `high` wants a strong graphics card.
 *   ratio    pixels per point of the screen, at most (`sharp`: at least, also on a coarse screen); least: how far it may go down when the computer does not keep up (0: never); points: so many in the whole picture to begin with
 *   shadow   pixels of the shadows; around: m around the player that have them; whole: on a ring buildings cast and get them, too, this many m around the middle
 *   near     m from the camera up to which a car has all its triangles (left out: always)
 *   standing pixels of the shadows of all that stands still, taps: how often they are read for soft edges
 *   ground   pixels across the surface of the arena, marks: across the tyre marks, sky: across the sky, clear: how sharp surfaces stay when seen flat
 *   air      share of the snow, dust and steam; plain: rock and leaves with less grain; mirror: water shows the sky; glow: bright things shine beyond their edges
 */
export const GRAPHICS = Object.freeze({
    light: { ratio: 1, sharp: 0, least: 0.55, points: 1.1e6, shadow: 1024, around: 16, near: 13, standing: 2048, taps: 1, whole: 0, ground: 2048, marks: 1024, sky: 2048, clear: 2, air: 0.5, plain: true, mirror: false, glow: 0 },
    high: { ratio: 2, sharp: 1.5, least: 0, shadow: 4096, around: 18, standing: 4096, taps: 4, whole: 95, ground: 4096, marks: 4096, sky: 2560, clear: 16, air: 2.2, mirror: true, glow: 0.55 },
});
export const graphicsOf = better => better ? GRAPHICS.high : GRAPHICS.light;
