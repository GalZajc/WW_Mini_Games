/** Computer opponents think here, away from the rendering thread. */
import { loadRules } from '../registry.js';
import { makeRng } from './rng.js';

self.onmessage = async ({ data }) => {
    const { ticket, id, state, settings, seat, level, seed } = data;
    try {
        const rules = await loadRules(id); await rules.prepare?.();
        const action = await rules.think(state, { level, seat, settings, random: makeRng(seed) });
        self.postMessage({ ticket, action });
    } catch (error) {
        self.postMessage({ ticket, error: String(error?.stack || error) });
    }
};
