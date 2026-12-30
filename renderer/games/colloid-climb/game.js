/** Colloid Climb: one card in the menu, two ways to climb against the falling stream and one to survive in the crowd. */
import { ModeCollection } from '../../core/ModeCollection.js';
import FreeColloid from './free.js';
import MicrobeColloid from './microbe.js';
import CrowdColloid from './crowd.js';

export default class ColloidClimbGame extends ModeCollection {
    static gameId = 'colloid-climb'; static title = 'Colloid Climb'; static prompt = 'Choose how to play';
    static modes = {
        free: { label: 'Free Leap', artKey: 'colloid-free', description: 'You are a particle: look and leap in every direction.', GameClass: FreeColloid, prefix: 'free' },
        microbe: { label: 'Microbe', artKey: 'colloid-microbe', description: 'Walk around your particle, leap from its top and do not get squashed.', GameClass: MicrobeColloid, prefix: 'microbe' },
        crowd: { label: 'Crowd', artKey: 'colloid-crowd', description: 'No leaping: keep out of the way on one particle while it gets more and more crowded.', GameClass: CrowdColloid, prefix: 'crowd' },
    };
}
