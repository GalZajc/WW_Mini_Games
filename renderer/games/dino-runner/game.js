/** Dino Runner: one card in the menu, two ways to run. */
import { ModeCollection } from '../../core/ModeCollection.js';
import { DINO_LANES_DEFAULTS } from './rules.js';
import { DinoRunner } from './runner.js';

export { DINO_LANES_DEFAULTS, DINO_RUNNER_DEFAULTS, nextDinoObstacleGap, readDinoRunnerSettings, validateDinoRunnerSettings } from './rules.js';

export class ClassicRun extends DinoRunner { static title = 'Classic Run'; }
export class LaneRun extends DinoRunner { static title = 'Canyon Run 3D'; static lanes = true; static defaults = DINO_LANES_DEFAULTS; static nonRecordSettings = ['sfxVolume', 'das', 'arr']; }

export default class DinoRunnerGame extends ModeCollection {
    static gameId = 'dino-runner'; static title = 'Dino Runner'; static prompt = 'Choose how to run';
    static modes = {
        side: { label: 'Classic Run', artKey: 'dino-classic', description: 'From the side: jump over cacti, duck under birds, sprint over chasms.', GameClass: ClassicRun, prefix: 'side' },
        lanes: { label: 'Canyon Run 3D', artKey: 'dino-lanes', description: 'From behind, on several lanes: also dodge left and right, sprint over chasms and cling to the cliff.', GameClass: LaneRun, prefix: 'lane' },
    };
    /** Records from before there were two modes and flocks count where the rules are still the same: from the side, without flocks and chasms. */
    selectMode(mode) { const chosen = super.selectMode(mode); if (chosen && mode === 'side' && Number(this.child.settings.duckOnlyBirds) === 0 && Number(this.child.settings.chasmEvery) === 0) this._oldBest(this.child); return chosen; }
    async _oldBest(child) {
        const { runningSpeed, gravity, jumpSpeed, meanObstacleGap, obstacleGapDeviation, jumpBufferTime } = child.settings, old = { runningSpeed, gravity, jumpSpeed, meanObstacleGap, obstacleGapDeviation };
        for (const settings of [old, { ...old, jumpBufferTime }]) { const r = await this.app.records.getBest('dino-runner', settings, 'distance').catch(() => null); child.best = Math.max(child.best, Number(r?.results?.distance) || 0); }
    }
}
