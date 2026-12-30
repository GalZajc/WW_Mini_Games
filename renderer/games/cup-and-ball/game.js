import { BaseGame } from '../../core/BaseGame.js';
import { bindModeGallery, modeGalleryMarkup } from '../../components/ModeGallery.js';
import CupAndBall2DGame from './game-2d.js';
import { CupAndBall3DGame } from './game-3d.js';

const CUP_MODES = Object.freeze({
    '2d': {
        label: 'Mouse 2D',
        artKey: 'cup-ball-2d',
        description: 'Move the handle with the mouse; hold left or right to rotate it in either direction.',
        prefix: 'twoD',
        GameClass: CupAndBall2DGame,
        excludedRecordSettings: Object.freeze(['angularSpeedDegrees', 'viewHeightFactor']),
    },
    '3d': {
        label: 'Phone Tilt 3D',
        artKey: 'cup-ball-3d',
        description: 'Swing the phone like the real toy: the cup leans exactly as the phone does.',
        prefix: 'threeD',
        GameClass: CupAndBall3DGame,
        excludedRecordSettings: Object.freeze([]),
    },
});

function prefixedSettings(mode, info) {
    return info.GameClass.getSettingsSchema().map(setting => ({
        ...setting,
        key: `${info.prefix}_${setting.key}`,
        group: `${info.label}${setting.group ? ` · ${setting.group}` : ''}`,
        modes: [mode],
    }));
}

export default class CupAndBallGame extends BaseGame {

    init() {
        this.wantsPointerLock = false;
        this.supportsModeSelection = true;
        this.mode = null;
        this.child = null;
        this.phase = 'mode-select';
        if (this._modeChosenForSession && CUP_MODES[this.settings.mode]) {
            this._startMode(this.settings.mode);
        } else {
            this._showModeSelector();
        }
    }

    _showModeSelector() {
        this.modeSelector?.remove();
        this.modeSelector = document.createElement('div');
        this.modeSelector.className = 'ww-mode-select';
        const selectedMode = CUP_MODES[this.settings.mode] ? this.settings.mode : '2d';
        this.modeSelector.innerHTML = modeGalleryMarkup({
            gameName: 'Cup and Ball',
            prompt: 'Choose control style',
            selectedMode,
            modes: Object.entries(CUP_MODES).map(([key, info]) => ({
                key,
                title: info.label,
                description: info.description,
                artKey: info.artKey,
            })),
        });
        document.body.appendChild(this.modeSelector);
        this._selectorClick = bindModeGallery(this.modeSelector, {
            onMode: mode => {
                this._modeChosenForSession = true;
                this._startMode(mode);
            },
            onBack: () => this.endGame(),
        });
    }

    _childSettings(mode) {
        const info = CUP_MODES[mode];
        return Object.fromEntries(info.GameClass.getSettingsSchema().map(setting => [
            setting.key,
            this.settings[`${info.prefix}_${setting.key}`] ?? setting.default,
        ]));
    }

    _startMode(mode) {
        const info = CUP_MODES[mode];
        if (!info) return false;
        const childSettings = this._childSettings(mode);
        try {
            new info.GameClass().preparePauseSettings(childSettings);
        } catch (error) {
            let message = this.modeSelector?.querySelector('[data-size-error]');
            if (!message && this.modeSelector) {
                message = document.createElement('div');
                message.dataset.sizeError = 'true';
                this.modeSelector.appendChild(message);
            }
            if (message) {
                message.textContent = error.message;
                message.style.cssText = 'margin:10px 0;color:#b3261e;font-weight:800;font-size:12px;';
            }
            return false;
        }
        this._destroyChild();
        this.settings.mode = mode;
        this.app.currentSettings = { ...this.settings };
        this.app.settingsManager.save('cup-and-ball', this.settings).catch(() => {});
        this._selectorClick = null;
        this.modeSelector?.remove();
        this.modeSelector = null;
        this.mode = mode;
        this.phase = 'playing';

        let canvas = this.canvas;
        let context = null;
        if (mode === '2d') {
            this.modeCanvas = document.createElement('canvas');
            this.modeCanvas.style.cssText = 'position:fixed;inset:0;z-index:700;width:100%;height:100%;display:block;';
            this.modeCanvas.width = window.innerWidth;
            this.modeCanvas.height = window.innerHeight;
            document.body.appendChild(this.modeCanvas);
            canvas = this.modeCanvas;
            context = canvas.getContext('2d');
        }

        const recordSettings = this.getRecordSettings({ ...this.settings, mode });
        this.child = new info.GameClass();
        const childApp = {
            ...this.app,
            currentSettings: childSettings,
            records: {
                getBest: (_legacyId, _legacySettings, resultKey, direction = 'max') =>
                    this.app.records.getBest('cup-and-ball', recordSettings, resultKey, direction),
            },
        };
        this.child._setup(
            canvas,
            context,
            this.input,
            this.audio,
            childSettings,
            results => this.submitScore({ ...results, mode }),
            () => this.endGame(),
            this.network,
            childApp,
            this.mobile,
        );
        return true;
    }

    returnToModeSelector() {
        this._destroyChild();
        this._modeChosenForSession = false;
        this.mode = null;
        this.phase = 'mode-select';
        this._showModeSelector();
    }

    _destroyChild() {
        this.child?.destroy?.();
        this.child = null;
        this.modeCanvas?.remove();
        this.modeCanvas = null;
    }

    update(dt) { this.child?.update?.(dt); }
    render() { this.child?.render?.(); }
    onPause() { this.child?.onPause?.(); }
    onResume() { this.child?.onResume?.(); }
    onResize(width, height) {
        if (this.modeCanvas) {
            this.modeCanvas.width = width;
            this.modeCanvas.height = height;
        }
        this.child?.onResize?.(width, height);
    }
    wantsPointerLockNow() { return this.child?.wantsPointerLockNow?.() ?? false; }

    preparePauseSettings(settings) {
        const requestedMode = settings?.mode ?? this.mode ?? '3d';
        if (!CUP_MODES[requestedMode]) throw new Error(`Cup and Ball mode is invalid: ${requestedMode}.`);
        const mode = requestedMode;
        const info = CUP_MODES[mode];
        const childSettings = Object.fromEntries(info.GameClass.getSettingsSchema().map(setting => [
            setting.key,
            settings?.[`${info.prefix}_${setting.key}`] ?? setting.default,
        ]));
        const validator = new info.GameClass();
        validator.preparePauseSettings(childSettings);
        return settings;
    }

    destroy() {
        this._selectorClick = null;
        this.modeSelector?.remove();
        this.modeSelector = null;
        this._destroyChild();
        this.mode = null;
    }

    getRecordSettings(settings = this.settings) {
        const mode = settings?.mode ?? this.mode ?? '3d';
        if (!CUP_MODES[mode]) throw new Error(`Cup and Ball mode is invalid: ${mode}.`);
        const info = CUP_MODES[mode];
        const excluded = new Set(info.excludedRecordSettings);
        return {
            mode,
            ...Object.fromEntries(info.GameClass.getSettingsSchema()
                .filter(setting => !excluded.has(setting.key))
                .map(setting => [
                    setting.key,
                    settings[`${info.prefix}_${setting.key}`] ?? setting.default,
                ])),
        };
    }

    static getSettingsSchema() {
        return [
            { key: 'mode', label: 'Mode', type: 'hidden', default: '2d' },
            ...Object.entries(CUP_MODES).flatMap(([mode, info]) => prefixedSettings(mode, info)),
            { key: 'cupProfileVersion', label: 'Settings profile version', type: 'hidden', default: 3 },
        ];
    }

    static migrateSettings(settings) {
        const version = Number(settings.cupProfileVersion ?? 0); if (version >= 3) return settings;
        const migrated = { ...settings, cupProfileVersion: 3 };
        for (const { key } of CupAndBall3DGame.getSettingsSchema()) {
            if (version < 2 && settings[key] !== undefined) migrated[`threeD_${key}`] = settings[key];
            delete migrated[key];
        }
        delete migrated.threeD_ropeStiffness; // The string no longer stretches.
        return migrated;
    }

    static getControlsSchema() {
        const controls = Object.values(CUP_MODES).flatMap(info => info.GameClass.getControlsSchema());
        return [...new Map(controls.map(control => [control.action, control])).values()];
    }
}
