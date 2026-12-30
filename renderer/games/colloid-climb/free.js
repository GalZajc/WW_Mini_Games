/** Colloid Climb, free version: you are the particle and look out of it in every direction. */
import { ColloidView } from './view.js';
import { FREE } from './world.js';

export default class FreeColloid extends ColloidView {
    static title = 'Free Leap';
    help() { return ['Look around with the mouse; there is no up or down limit.', 'Click any particle you can see to leap to it.', 'The higher you are, the faster everything sinks. Stay out of the pipes.']; }
    static getSettingsSchema() { return ColloidView.settings(FREE); }
}
