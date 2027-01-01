/**
 * Tabletop hub: one entry in the main menu for every board, card and dice game.
 * It owns the 3D stage, the lobby, the turn loop, LAN play and the settings;
 * the games themselves are the modules in renderer/tabletop/rules and /views.
 */
import { BaseGame } from '../../core/BaseGame.js';
import { SessionLobby } from '../../core/SessionLobby.js';
import { modeGalleryMarkup, bindModeGallery } from '../../components/ModeGallery.js';
import { requireFiniteNumber, requireInteger } from '../../core/SettingsValidation.js';
import { loadAllRules, loadView, GAME_IDS } from '../../tabletop/registry.js';
import { Stage } from '../../tabletop/core/stage.js';
import { STYLES } from '../../tabletop/core/theme.js';
import { Hud } from '../../tabletop/core/hud.js';
import { AiClient } from '../../tabletop/core/ai-client.js';

const RULES = await loadAllRules();
const COMMON = [
    { key: 'tableStyle', label: 'Table style', type: 'select', options: STYLES.map(s => ({ ...s })), default: 'atelier', group: 'Table' },
    { key: 'aiDelay', label: 'Computer pause before a move [s]', type: 'number', domainMin: 0, default: 0.35, group: 'Table' },
];
const hasAi = r => r.computer !== false;
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

function settingsSchema() {
    const list = [{ key: 'mode', type: 'hidden', label: 'Game', default: 'chess' }, ...COMMON];
    for (const id of GAME_IDS) {
        const r = RULES[id], own = { modes: [id], group: r.title };
        if (hasAi(r)) list.push({ key: `${id}_level`, label: 'Computer skill (1–10)', type: 'number', domainMin: 1, domainMax: 10, domainStep: 1, default: 6, ...own });
        if (r.sides) list.push({ key: `${id}_side`, label: 'You play', type: 'select', options: [{ value: 'first', label: r.names?.[0] ?? 'First' }, { value: 'second', label: r.names?.[1] ?? 'Second' }, { value: 'random', label: 'Random' }], default: 'first', ...own });
        for (const s of r.settings || []) list.push({ ...s, key: `${id}_${s.key}`, ...own });
    }
    return list;
}
const SCHEMA = settingsSchema();

export default class TabletopGame extends BaseGame {
    static getSettingsSchema() { return SCHEMA; }
    static getControlsSchema() { return []; }

    constructor() { super(); this.supportsModeSelection = true; }

    init() {
        this.wantsPointerLock = false;
        this.stage = new Stage(this.canvas, this.settings.tableStyle);
        this.hud = new Hud(); this.hud.show(false);
        this.ai = new AiClient();
        this.epoch = 0;
        this._keys = e => this._key(e);
        window.addEventListener('keydown', this._keys);
        this.network.clearCallbacks();
        this.network.onConnect(info => this.lobby?.handleConnect(info));
        this.network.onDisconnect(info => { if (this.lobby) this.lobby.handleDisconnect(info); else this._peerLeft(info); });
        this.network.onMessage((message, info) => { if (!this.lobby?.handleMessage(message)) this._onMessage(message, info); });
        this.returnToModeSelector();
    }

    destroy() {
        this.epoch++;
        window.removeEventListener('keydown', this._keys);
        this.network.clearCallbacks();
        this.lobby?.destroy(); this.lobby = null; this.modeSelector?.remove(); this.modeSelector = null;
        this.view?.dispose(); this.view = null;
        this.ai.destroy(); this.hud.destroy(); this.stage.dispose();
    }

    /** Applying settings restarts the same game instead of going back to the gallery. */
    restart() {
        this.stage.setStyle(this.settings.tableStyle);
        const session = this.session;
        if (this.phase === 'playing' && session?.mode === 'lan') { if (session.isHost) this._newGame(); else { this.view?.dispose(); this.stage.clear(); this._mount(this.state); } return; }
        if (this.phase === 'playing') this._newGame();
        else if (this.phase === 'lobby') this._openLobby();
        else this.returnToModeSelector();
    }

    /* ── Settings ───────────────────────────────────────────── */

    get rules() { return RULES[this.mode]; }

    rulesSettings(id = this.mode, source = this.settings) {
        return Object.fromEntries((RULES[id].settings || []).map(s => [s.key, source[`${id}_${s.key}`] ?? s.default]));
    }

    preparePauseSettings(settings) {
        const id = settings.mode, rules = RULES[id];
        requireFiniteNumber(settings.aiDelay, 'Computer pause', { minimum: 0 });
        if (!rules) return settings;
        if (hasAi(rules)) requireInteger(settings[`${id}_level`], 'Computer skill', { minimum: 1, maximum: 10 });
        const own = this.rulesSettings(id, settings);
        for (const s of rules.settings || []) if (s.type === 'number') (s.real ? requireFiniteNumber : requireInteger)(own[s.key], s.label, { ...(s.domainMin !== undefined && { minimum: s.domainMin }), ...(s.domainMax !== undefined && { maximum: s.domainMax }) });
        rules.validate?.(own);
        return settings;
    }

    getRecordSettings(settings = this.settings) {
        const id = this.mode;
        return Object.fromEntries([['mode', id], ...Object.entries(settings).filter(([k]) => k.startsWith(`${id}_`) && !k.endsWith('_side'))]);
    }

    async _save(patch) {
        Object.assign(this.settings, patch);
        this.app.currentSettings = { ...this.settings };
        await this.app.settingsManager.save(this.app.currentConfig._id, this.settings);
    }

    /* ── Gallery and lobby ──────────────────────────────────── */

    openModeSelector() { this.returnToModeSelector(); return true; }

    returnToModeSelector() {
        this.epoch++; this.ai.cancel();
        if (this.session?.mode === 'lan') this.network.close();
        this.session = null; this.state = null; this.phase = 'mode-select'; this.handlesPause = false;
        this.lobby?.destroy(); this.lobby = null;
        this.view?.dispose(); this.view = null; this.stage.clear(); this.hud.show(false);
        this.modeSelector?.remove();
        this.modeSelector = document.createElement('div');
        this.modeSelector.className = 'ww-mode-select tt-gallery';
        this.modeSelector.innerHTML = modeGalleryMarkup({
            gameName: 'Tabletop Games', prompt: 'Choose a game', selectedMode: this.settings.mode,
            modes: GAME_IDS.map(id => ({ key: id, title: RULES[id].title, description: RULES[id].description, artKey: `tabletop-${id}`, group: RULES[id].group })),
        });
        bindModeGallery(this.modeSelector, { onMode: id => this._choose(id), onBack: () => this.endGame() });
        document.body.appendChild(this.modeSelector);
    }

    async _choose(id) {
        this.mode = id;
        await this._save({ mode: id });
        this.modeSelector?.remove(); this.modeSelector = null;
        await this._openLobby();
    }

    async _openLobby() {
        const rules = this.rules, epoch = ++this.epoch, own = this.rulesSettings();
        this.phase = 'lobby'; this.handlesPause = true; this.session = null;
        this.hud.show(false); this.lobby?.destroy(); this.lobby = null;
        try { this.preparePauseSettings(this.settings); } catch (error) { console.warn('Tabletop settings were reset:', error.message); this._resetSettings(); }
        await this._mount(rules.create(this.rulesSettings(), 7), { preview: true });
        if (epoch !== this.epoch) return;
        const seats = rules.seats(own);
        if (seats === 1) { this._start({ mode: 'solo', seat: 0, peerSeats: {} }); return; }
        this.lobby = new SessionLobby(this, {
            title: rules.title, description: rules.description, players: seats,
            allowHotseat: rules.hotseat !== false, allowLan: rules.lan !== false, allowSolo: hasAi(rules),
            level: hasAi(rules) ? this.settings[`${this.mode}_level`] : null, onLevel: level => this._save({ [`${this.mode}_level`]: level }),
            style: this.settings.tableStyle, styles: STYLES,
            onStyle: async style => { await this._save({ tableStyle: style }); this.stage.setStyle(style); this._mount(rules.create(this.rulesSettings(), 7), { preview: true }); },
            onBack: () => this.returnToModeSelector(),
            onStart: session => this._start(session),
        });
    }

    _resetSettings() { for (const s of SCHEMA) if (s.modes?.includes(this.mode)) this.settings[s.key] = s.default; }

    /* ── Session ────────────────────────────────────────────── */

    _start(session) {
        this.lobby = null; this.session = session; this.phase = 'playing'; this.handlesPause = false;
        if (session.mode === 'lan' && !session.isHost) { if (this.pendingState) { this._receive(this.pendingState); this.pendingState = null; } else this.hud.set({ title: this.rules.title, message: 'Waiting for the host…', seats: [] }); return; }
        this._newGame();
    }

    async _newGame() {
        const rules = this.rules, session = this.session, epoch = ++this.epoch; this.ai.cancel();
        const own = this.rulesSettings(), seed = session.seed ?? randomSeed(); session.seed = undefined;
        this.level = Number(this.settings[`${this.mode}_level`] ?? 6);
        if (session.mode === 'solo') {
            const side = this.settings[`${this.mode}_side`];
            session.seat = rules.sides && (side === 'second' || (side === 'random' && seed & 1)) ? 1 : 0;
        }
        this.seed = seed; this.submitted = false; this.thinkCount = 0; this.wait = 0;
        this.state = rules.create(own, seed, { humans: this._humans(own), level: this.level });
        await this._mount(this.state);
        if (epoch !== this.epoch) return;
        if (rules.prepare) { this.view.interactive = false; await rules.prepare(p => this.hud.set({ message: `Loading the dictionary… ${Math.round(p * 100)} %` })); if (epoch !== this.epoch) return; }
        this._broadcast(null); this._turn();
    }

    _humans(own = this.rulesSettings()) {
        const s = this.session, seats = this.rules.seats(own);
        if (s.mode === 'hotseat') return Array.from({ length: seats }, (_, i) => i);
        if (s.mode === 'solo') return [s.seat];
        return [0, ...Object.values(s.peerSeats)];
    }

    async _mount(state, { preview = false } = {}) {
        const rules = this.rules, epoch = this.epoch, View = await loadView(rules);
        if (epoch !== this.epoch) return;
        this.view?.dispose(); this.stage.clear();
        const seat = this.session?.seat ?? 0;
        this.view = new View({ stage: this.stage, rules, settings: this.rulesSettings(), seat, preview, audio: this.audio, hud: this.hud, play: action => this.play(action), mobile: this.mobile, session: this.session, level: this.level });
        this.view.build(state); this.topped = false;
        this.hud.show(!preview); this.hud.extra = [];
        await this.view.show(state, null, false);
        if (!preview) this._status();
    }

    _isMine(seat) { return this.session?.mode === 'hotseat' || seat === this.session?.seat; }
    _hosting() { return this.session && (this.session.mode !== 'lan' || this.session.isHost); }
    _isRemote(seat) { return this.session?.mode === 'lan' && Object.values(this.session.peerSeats).includes(seat); }

    /** A local player's action. */
    play(action, seat = this.session?.mode === 'hotseat' ? this.state.turn : this.session?.seat) {
        if (!this.state || this.phase !== 'playing') return;
        if (!this._hosting()) { this.network.send({ type: 'tt-action', action }); return; }
        return this._apply(action, seat);
    }

    async _apply(action, seat) {
        const epoch = this.epoch;
        if (!this.rules.apply(this.state, action, seat)) { this.view?.refused?.(this.state, action); return false; }
        this._broadcast(action);
        await this._present(action);
        if (epoch === this.epoch) this._turn();
        return true;
    }

    async _present(action) {
        this.view.interactive = Boolean(this.rules.anytime && this.state.winner === null); this._status();
        await this.view.show(structuredClone(this.state), action, true);
    }

    /** Decide who acts next: a local person, a remote one or the computer. */
    async _turn() {
        const { state, rules, session } = this, epoch = this.epoch;
        if (!state || this.phase !== 'playing') return;
        this._status();
        const over = state.winner !== null, mine = !over && (rules.anytime || this._isMine(state.turn));
        this.view.interactive = mine; this.view.refresh();
        if (over) { this._finish(); return; }
        const due = this._hosting() && rules.forced?.(state); // steps nobody decides: collecting a trick, the next round ...
        if (due) { this.view.interactive = Boolean(due.open); await this._wait(due.wait); if (epoch === this.epoch) this._apply(due.action, state.turn); return; }
        if (rules.anytime || !this._hosting() || mine || this._isRemote(state.turn)) return;
        const begun = performance.now(), seat = state.turn;
        let action;
        try {
            const forced = rules.automatic?.(state);
            action = forced ?? await this.ai.think({ id: this.mode, state: rules.view_for ? rules.view_for(state, seat) : state, settings: this.rulesSettings(), seat, level: this.level, seed: (this.seed + 7919 * ++this.thinkCount) >>> 0 });
        } catch (error) { console.error('Computer player failed:', error); return; }
        await this._wait(Number(this.settings.aiDelay ?? 0.35) - (performance.now() - begun) / 1000);
        if (epoch !== this.epoch) return;
        if (!await this._apply(action, seat)) console.error('Computer proposed an illegal move', this.mode, JSON.stringify(action));
    }

    _wait(seconds) { return this.stage.tween(Math.max(0, seconds), () => {}); }

    _finish() {
        const { state, session } = this;
        this.hud.extra = this._hosting() ? [{ label: this.rules.againLabel || 'New game', key: 'n', primary: true, run: () => this._newGame() }] : [];
        this.view.refresh();
        if (this.submitted) return; this.submitted = true;
        const won = this._isMine(state.winner) && session.mode !== 'hotseat';
        won ? this.audio.playSuccess() : this.audio.playTone(260, 0.5, 'sine', 0.16);
        this.submitScore({ mode: this.mode, winner: state.winner, won, level: this.level, players: session.mode, seed: this.seed, ...(this.rules.result?.(state, session.seat) || {}) });
    }

    _status() {
        const { state, rules, session } = this; if (!state) return;
        const own = this.rulesSettings(), scores = rules.scores?.(state) || [], n = rules.seats(own), theme = this.stage.theme;
        const name = i => { const base = rules.names?.[i] ?? `Player ${i + 1}`; if (session.mode === 'hotseat') return base; const who = i === session.seat ? 'You' : (session.mode === 'solo' ? (n > 2 ? `Computer ${i > session.seat ? i : i + 1}` : 'Computer') : null); return who ? (rules.names ? `${who} · ${base}` : who) : base; };
        this.hud.set({
            title: rules.title, message: this._say(this.view?.status?.(state) ?? rules.status?.(state, session.seat) ?? state.message ?? '', name),
            seats: n > 1 ? Array.from({ length: n }, (_, i) => ({ name: name(i), color: this.view.seatColor(i), score: scores[i], active: state.winner === null && !rules.anytime && state.turn === i, out: state.out?.[i] })) : (scores.length ? [{ name: rules.scoreLabel ?? 'Score', color: theme.glow, score: scores[0] }] : []),
        });
    }

    /** "Player 2 takes" becomes "You take" or "Computer takes". */
    _say(text, name) {
        if (this.session.mode === 'hotseat') return text;
        return text.replace(/Player (\d+)(:?)( (?:is|has|\w+s)\b)?/g, (_, n, colon, verb = '') => {
            const who = name(n - 1); if (who !== 'You' || !verb) return who + colon + verb;
            const v = verb.trim(); return `You${colon} ${{ is: 'are', has: 'have' }[v] ?? v.replace(/(ss|sh|x|ch)es$/, '$1').replace(/([^s])s$/, '$1')}`;
        }).replace(/^You to (move|play|act)/, 'Your turn to $1');
    }

    /* ── LAN ────────────────────────────────────────────────── */

    _broadcast(action) {
        if (this.session?.mode !== 'lan' || !this.session.isHost) return;
        this.network.send({ type: 'tt-state', mode: this.mode, settings: this.rulesSettings(), state: this.state, action });
    }

    _onMessage(message, info) {
        if (message?.type === 'tt-state' && !this.session?.isHost) { if (this.phase === 'playing') this._receive(message); else this.pendingState = message; }
        else if (message?.type === 'tt-action' && this.session?.isHost) this._apply(message.action, this.session.peerSeats?.[info.peerId]);
    }

    async _receive({ mode, settings, state, action }) {
        this.queue = (this.queue || Promise.resolve()).then(async () => {
            const fresh = !this.state || !action || mode !== this.mode;
            this.mode = mode; for (const [k, v] of Object.entries(settings)) this.settings[`${mode}_${k}`] = v;
            this.state = state;
            if (fresh) await this._mount(state); else await this._present(action);
            this._turn();
        }).catch(error => console.error('Could not show the received position:', error));
    }

    _peerLeft(info) {
        if (!this.session || this.session.mode !== 'lan') return;
        if (this.session.isHost) { if (info?.peerId) delete this.session.peerSeats[info.peerId]; this._turn(); } // the computer takes over the seat
        else this.hud.set({ message: 'The host has left the game.' });
    }

    /* ── Frame ──────────────────────────────────────────────── */

    _key(e) {
        if (e.target.matches?.('input, select, textarea')) return;
        if (e.key === 'Escape' && this.phase === 'lobby' && !this.app.pauseMenu.isVisible) { e.stopPropagation(); this.input.consumeKey('Escape'); this.returnToModeSelector(); return; }
        if (this.app.pauseMenu?.isVisible || this.phase !== 'playing') return;
        if (e.code === 'KeyV') { this.topped = !this.topped; this.topped ? this.stage.topView() : this.stage.resetView(); }
    }

    update(dt) {
        if (this.phase === 'playing' && this.state && this.rules.anytime && this._hosting() && this.state.winner === null) {
            for (const { seat, action } of this.rules.tick?.(this.state, dt, { humans: this._humans(), level: this.level }) || []) this._apply(action, seat);
        }
        this.view?.tick(dt);
        this.stage.update(dt);
    }

    render() { if (this.phase !== 'mode-select') this.stage.render(); }
    onResize(w, h) { this.stage?.resize(w, h); this.view?.resized?.(); }
    onPause() { this.view?.paused?.(true); }
    onResume() { this.view?.paused?.(false); }
}
