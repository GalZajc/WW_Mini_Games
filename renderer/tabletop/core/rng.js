/** Deterministic random numbers (mulberry32), usable as a stream or stored in a game state. */
export function makeRng(seed = 1) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Draw from the generator kept in `state.rng`, so a saved or networked game stays reproducible. */
export function draw(state) {
    const value = makeRng(state.rng)();
    state.rng = (state.rng + 0x6D2B79F5) >>> 0;
    return value;
}

export const drawInt = (state, n) => Math.floor(draw(state) * n);

export function shuffle(items, random) {
    const out = [...items];
    for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

export const gaussian = random => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
