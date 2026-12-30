const escapeHtml = value => String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');

/** Compact launcher for computer, same-screen and LAN play. Styled by styles/tabletop.css. */
export class SessionLobby {
    constructor(game, options = {}) {
        this.game = game;
        this.options = { title: 'Tabletop game', players: 2, allowSolo: true, allowHotseat: true, allowLan: true, ...options };
        this.phase = 'menu';
        this.message = '';
        this.peerIds = [];
        this.element = document.createElement('div');
        this.element.className = 'session-lobby';
        this._click = event => this._onClick(event);
        this._change = event => this._onChange(event);
        this._key = event => { if (event.key === 'Escape' && this.phase !== 'menu') { event.stopImmediatePropagation(); this._toMenu(); } };
        this.element.addEventListener('click', this._click);
        this.element.addEventListener('change', this._change);
        window.addEventListener('keydown', this._key, true);
        document.body.appendChild(this.element);
        this.render();
    }

    async _toMenu(message = '') { this.phase = 'menu'; this.message = message; this.peerIds = []; this.render(); await this.game.network.close(); }

    render() {
        const { options: o } = this;
        const button = (action, label, primary = false) => `<button class="tt-button${primary ? ' is-primary' : ''}" data-action="${action}">${label}</button>`;
        let content = '';
        if (this.phase === 'menu') {
            content = `
                ${o.description ? `<p>${escapeHtml(o.description)}</p>` : ''}
                <div class="session-actions">
                    ${o.allowSolo ? button('solo', 'Play against the computer', true) : ''}
                    ${o.allowHotseat ? button('hotseat', o.players > 2 ? `${o.players} players on this screen` : 'Two players on this screen', !o.allowSolo) : ''}
                    ${o.allowLan ? button('host', window.api?.webReady ? 'Host online' : 'Host a LAN game') + button('join', window.api?.webReady ? 'Join online' : 'Join a LAN game') : ''}
                </div>
                <div class="session-options">
                    ${o.level ? `<label>Computer skill <input type="range" min="1" max="10" step="1" value="${o.level}" data-level><output>${o.level}</output></label>` : ''}
                    ${o.styles ? `<label>Table style <select data-style>${o.styles.map(s => `<option value="${s.value}" ${s.value === o.style ? 'selected' : ''}>${escapeHtml(s.label)}</option>`).join('')}</select></label>` : ''}
                </div>`;
        } else if (this.phase === 'hosting') {
            const n = this.peerIds.length;
            content = `
                <p>Host code</p><div class="session-code">${escapeHtml(this.game.network.code || '…')}</div>
                <p>${n} player${n === 1 ? '' : 's'} connected${o.allowSolo ? ' · the computer fills empty seats' : ''}</p>
                <div class="session-actions is-row">${button('copy', 'Copy code')}${button('start-host', 'Start', true)}${button('cancel', 'Back')}</div>`;
        } else if (this.phase === 'joining') {
            content = `
                <p>${window.api?.webReady ? 'Enter the host’s room code.' : 'Enter the host’s address and port.'}</p>
                <input class="session-input" data-join-code spellcheck="false" autocomplete="off" placeholder="${window.api?.webReady ? 'Room code' : '192.168.1.20:4827'}">
                <div class="session-actions is-row">${button('connect', 'Connect', true)}${button('cancel', 'Back')}</div>`;
        } else content = `<p>${escapeHtml(this.message || 'Waiting for the host…')}</p><div class="session-actions is-row">${button('cancel', 'Cancel')}</div>`;
        this.element.innerHTML = `<section class="session-panel"><h1>${escapeHtml(o.title)}</h1>${content}${this.message && this.phase !== 'waiting' ? `<div class="session-message">${escapeHtml(this.message)}</div>` : ''}</section>`;
        if (this.phase === 'joining') this.element.querySelector('[data-join-code]')?.focus();
    }

    _onChange(event) {
        if (event.target.matches('[data-level]')) { this.options.level = Number(event.target.value); event.target.nextElementSibling.textContent = event.target.value; this.options.onLevel?.(this.options.level); }
        if (event.target.matches('[data-style]')) { this.options.style = event.target.value; this.options.onStyle?.(event.target.value); }
    }

    async _onClick(event) {
        const action = event.target.closest('[data-action]')?.dataset.action;
        if (!action) return;
        this.game.audio.playClick?.();
        if (action === 'solo') return this._start({ mode: 'solo', seat: 0, peerSeats: {} });
        if (action === 'hotseat') return this._start({ mode: 'hotseat', seat: 0, peerSeats: {} });
        if (action === 'join') { this.phase = 'joining'; this.message = ''; this.render(); return; }
        if (action === 'host') {
            this.phase = 'waiting'; this.message = 'Opening a room…'; this.render();
            const result = await this.game.network.host(0, Math.max(1, this.options.players - 1));
            if (!result.success) { this.phase = 'menu'; this.message = result.error || 'The room could not be opened.'; } else { this.phase = 'hosting'; this.message = ''; }
            this.render(); return;
        }
        if (action === 'connect') {
            const code = this.element.querySelector('[data-join-code]')?.value.trim();
            if (!code) return;
            this.phase = 'waiting'; this.message = 'Connecting…'; this.render();
            const result = await this.game.network.join(code);
            if (!result.success) { this.phase = 'joining'; this.message = result.error || 'The connection failed.'; } else this.message = 'Connected. Waiting for the host to start…';
            this.render(); return;
        }
        if (action === 'start-host') {
            if (!this.options.allowSolo && this.peerIds.length < this.options.players - 1) { this.message = 'This game needs another connected player.'; this.render(); return; }
            return this._startHost();
        }
        if (action === 'copy') { await navigator.clipboard.writeText(this.game.network.code || '').catch(() => {}); this.message = 'Code copied.'; this.render(); return; }
        if (action === 'cancel') this._toMenu();
    }

    handleConnect({ peerId } = {}) {
        if (this.game.network.isHost && peerId && !this.peerIds.includes(peerId)) this.peerIds.push(peerId);
        if (this.phase === 'hosting') this.render();
    }

    handleDisconnect({ peerId } = {}) {
        this.peerIds = this.peerIds.filter(id => id !== peerId);
        if (this.phase === 'hosting') this.render();
        else if (this.phase === 'waiting') { this.phase = 'joining'; this.message = 'The connection was lost.'; this.render(); }
    }

    handleMessage(message) {
        if (message?.type !== 'session-start') return false;
        this._start({ mode: 'lan', seat: message.seat, state: message.state, seed: message.seed, peerSeats: {}, isHost: false });
        return true;
    }

    _startHost() {
        const seed = globalThis.crypto?.getRandomValues ? globalThis.crypto.getRandomValues(new Uint32Array(1))[0] : Date.now() >>> 0;
        const peerSeats = {};
        this.peerIds.forEach((peerId, index) => { peerSeats[peerId] = index + 1; this.game.network.sendTo(peerId, { type: 'session-start', seat: index + 1, seed }); });
        this._start({ mode: 'lan', seat: 0, seed, peerSeats, isHost: true });
    }

    _start(session) { this.destroy(); this.options.onStart?.(session); }

    destroy() {
        this.element?.removeEventListener('click', this._click);
        this.element?.removeEventListener('change', this._change);
        window.removeEventListener('keydown', this._key, true);
        this.element?.remove(); this.element = null;
    }
}
