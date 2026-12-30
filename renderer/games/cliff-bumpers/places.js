/**
 * Cliff Bumpers: the places, one for each level, then from the start again. No drawing here.
 * `deep`: m from the rock down to where a fall is heard; `end`: what happens there. splash: the car is gone; rest: it
 * sinks in by `sink` m and stays; melt: the lava slowly swallows it, `sink` m; gone: it falls on for `far` m. `wall`: m from the rock to a wall that stops the cars.
 * `shape`: outline of the arena for shape.js, a circle without it; `steps`: the sides are stairs, so a car tumbles down them. `patrol`: saucers (guards.js).
 * `deck`: on the ship the floor behind this share of its half length is `rise` m higher.
 * `settle`: how quickly a car sinks in (less in clear water, where it is seen until it lies on the bottom).
 * `beams`: how bright the lamps of the cars are on the ground, where it is dark.
 * `lift`: m the camera looks higher, where everything around is above the arena. `into` chooses the sound and the look, `air` is the
 * sound of the place [volume, pitch in Hz].
 */
export const PLACES = Object.freeze([
    { key: 'volcano', name: 'Volcano Stadium', deep: 0.45, lift: 2.6, end: 'melt', sink: 1.9, beams: 0.6, into: 'lava', air: [0.05, 120] },
    { key: 'city', name: 'Skyscraper', shape: { sides: 6 }, deep: 70, end: 'gone', far: 330, beams: 0.75, into: 'air', air: [0.07, 210] },
    { key: 'dome', name: 'Underwater Stadium', deep: 3, wall: 11, lift: 1.6, end: 'rest', sink: 5.6, settle: 7, beams: 0.4, into: 'water', air: [0.05, 90] },
    { key: 'desert', name: 'Desert Pyramid', shape: { sides: 4, turn: Math.PI / 4 }, steps: { tread: 2.1, rise: 2.1 }, deep: 42, lift: 0.8, end: 'rest', sink: 0.55, into: 'sand', air: [0.07, 320] },
    { key: 'cavern', name: 'Underground City', shape: { sides: 8 }, deep: 14, lift: 2.2, end: 'splash', beams: 0.95, into: 'water', air: [0.06, 150] },
    { key: 'jungle', name: 'Jungle River', shape: { rock: 28, seed: 5, long: 1.55 }, deep: 0.75, end: 'splash', into: 'water', air: [0.11, 620] },
    { key: 'ship', name: 'Pirate Ship', shape: { hull: 2.9 }, deck: { from: 0.56, rise: 1.9 }, deep: 4.6, end: 'splash', into: 'water', air: [0.09, 420] },
    { key: 'ice', name: 'Antarctica', shape: { rock: 11, seed: 8 }, deep: 0.9, end: 'splash', beams: 0.3, into: 'water', air: [0.09, 260] },
    { key: 'station', name: 'Space Station', shape: { band: 0.75 }, patrol: true, deep: 70, end: 'gone', far: 1500, beams: 0.55, into: 'space', air: [0.04, 70] },
    { key: 'factory', name: 'Christmas Factory', shape: { grow: 1.18 }, deep: 1.5, end: 'rest', sink: 0.6, beams: 0.9, into: 'snow', air: [0.04, 240] },
].map(Object.freeze));
/** The place of a level, or always the same one when the settings name it. */
export const placeOf = (level, scenery) => PLACES.find(p => p.key === scenery) || PLACES[(level - 1) % PLACES.length];
