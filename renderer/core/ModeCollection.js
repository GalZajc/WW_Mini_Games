/**
 * ModeCollection — one card in the menu, several ways to play.
 *
 * A subclass names its parts:
 *   static gameId = 'bulkhead', title = 'Bulkhead', prompt = 'Choose flight mode'
 *   static modes = { key: { label, artKey, description, GameClass, prefix } }
 * Each mode is a complete game with its own settings (stored as <prefix>_<key>) and its own records.
 * GameClass.nonRecordSettings lists settings that do not separate records; GameClass.flat asks for a 2D canvas.
 */
import { BaseGame } from './BaseGame.js';
import { bindModeGallery, modeGalleryMarkup } from '../components/ModeGallery.js';

export class ModeCollection extends BaseGame {
    static gameId = ''; static title = ''; static prompt = 'Choose a mode'; static modes = {};
    get _modes() { return this.constructor.modes; }
    static _known(mode) { return this.modes[mode] ? mode : Object.keys(this.modes)[0]; }

    init() { this.wantsPointerLock = false; this.supportsModeSelection = true; this.mode = null; this.child = null; this._showModeSelector(); }

    _showModeSelector() {
        this.phase = 'mode-select'; this.modeSelector?.remove(); this.modeSelector = document.createElement('div'); this.modeSelector.className = 'ww-mode-select';
        this.modeSelector.innerHTML = modeGalleryMarkup({
            gameName: this.constructor.title, prompt: this.constructor.prompt, selectedMode: this.constructor._known(this.settings.mode),
            modes: Object.entries(this._modes).map(([key, info]) => ({ key, title: info.label, description: info.description, artKey: info.artKey })),
        });
        document.body.appendChild(this.modeSelector); bindModeGallery(this.modeSelector, { onMode: mode => this.selectMode(mode), onBack: () => this.endGame() });
    }
    _childSettings(mode, settings = this.settings) {
        const info = this._modes[mode]; return Object.fromEntries(info.GameClass.getSettingsSchema().map(s => [s.key, settings?.[`${info.prefix}_${s.key}`] ?? s.default]));
    }
    selectMode(mode) {
        const info = this._modes[mode]; if (!info) return false;
        this._destroyChild(); this.settings.mode = mode; this.app.currentSettings = { ...this.settings }; this.app.settingsManager.save(this.constructor.gameId, this.settings).catch(() => {});
        this.modeSelector?.remove(); this.modeSelector = null; this.mode = mode; this.phase = 'playing';
        this.modeCanvas = document.createElement('canvas'); this.modeCanvas.style.cssText = 'position:fixed;inset:0;z-index:700;width:100%;height:100%;display:block;'; this.modeCanvas.width = window.innerWidth; this.modeCanvas.height = window.innerHeight; document.body.appendChild(this.modeCanvas);
        const recordSettings = this.getRecordSettings({ ...this.settings, mode });
        const childApp = { ...this.app, records: { getBest: (_id, _settings, key, direction = 'max') => this.app.records.getBest(this.constructor.gameId, recordSettings, key, direction) } };
        this.child = new info.GameClass();
        this.child._setup(this.modeCanvas, info.GameClass.flat ? this.modeCanvas.getContext('2d') : null, this.input, this.audio, this._childSettings(mode), results => this.submitScore({ ...results, mode }), () => this.endGame(), this.network, childApp, this.mobile);
        return true;
    }
    returnToModeSelector() { this._destroyChild(); this.mode = null; this._showModeSelector(); }
    /** Applying settings starts the same mode again instead of going back to the gallery. */
    restart() { const mode = this.mode; this.destroy(); this.init(); if (mode) this.selectMode(mode); }
    _destroyChild() { this.child?.destroy?.(); this.child = null; this.modeCanvas?.remove(); this.modeCanvas = null; }

    wantsPointerLockNow() { return this.child?.wantsPointerLockNow?.() ?? false; }
    update(dt) { this.child?.update(dt); }
    render() { this.child?.render(); }
    onPause() { this.child?.onPause(); }
    onResume() { this.child?.onResume(); }
    onResize(w, h) { this.child?.onResize(w, h); }
    destroy() { this.modeSelector?.remove(); this.modeSelector = null; this._destroyChild(); }

    preparePauseSettings(settings) { const mode = this.constructor._known(settings?.mode); new this._modes[mode].GameClass().preparePauseSettings(this._childSettings(mode, settings)); return settings; }
    getRecordSettings(settings = this.settings) {
        const mode = this.constructor._known(settings.mode), ignored = this._modes[mode].GameClass.nonRecordSettings || [];
        return { mode, ...Object.fromEntries(Object.entries(this._childSettings(mode, settings)).filter(([key]) => !ignored.includes(key))) };
    }
    static getSettingsSchema() {
        return [{ key: 'mode', label: 'Mode', type: 'hidden', default: Object.keys(this.modes)[0] }, ...Object.entries(this.modes).flatMap(([mode, info]) => info.GameClass.getSettingsSchema().map(s => ({ ...s, key: `${info.prefix}_${s.key}`, group: info.label, modes: [mode] })))];
    }
    /** Controls of all modes; an action that several modes share appears once. */
    static getControlsSchema() { const seen = new Set(); return Object.values(this.modes).flatMap(info => info.GameClass.getControlsSchema()).filter(c => !seen.has(c.action) && seen.add(c.action)); }
}
