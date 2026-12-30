/** Colloid Climb, crowd version: one particle, no leaping; dodge the others while their concentration keeps growing. */
import { ColloidView } from './view.js';
import MicrobeColloid from './microbe.js';
import { CROWD } from './world.js';

export default class CrowdColloid extends MicrobeColloid {
    static title = 'Crowd';
    static crowd = true;
    static scoreKey = 'seconds';
    get score() { return this.world.time; }
    scoreText(v) { return `${v.toFixed(1)} s`; }
    help() { return ['W A S D: walk around your particle. Mouse: look around.', 'Do not get squashed; there are more and more particles.', 'A white arc shows where the next one comes from. Walk or click to start.']; }
    rows() { return [['Time', this.scoreText(this.world.time)], ['Best', this.scoreText(this.best)], ['Concentration', `${(100 * (this.world.filled ?? this.world.concentration)).toFixed(1)} %`]]; }
    summary() { return `Concentration ${(100 * (this.world.filled ?? this.world.concentration)).toFixed(1)} %. `; }
    results() { const w = this.world; return { seconds: Number(w.time.toFixed(1)), concentration: Number((100 * (w.filled ?? w.concentration)).toFixed(2)) }; }
    press() { this.phase = 'playing'; }
    static getSettingsSchema() { return ColloidView.settings(CROWD); }
}
