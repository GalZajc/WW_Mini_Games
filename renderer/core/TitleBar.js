/**
 * Moves the header of the launcher and of every mode gallery into the title bar of the window. The headers stay in the
 * page, unseen, and go on doing their work; the title bar is a page of its own (titlebar.html) that mirrors the one in use.
 */
export class TitleBar {
    constructor() {
        this.api = window.api?.titleBar;
        if (!this.api) return;
        document.documentElement.classList.add('has-title-bar');
        this.menu = document.getElementById('main-menu');
        this.header = undefined;
        this.id = 0;
        this.sent = '';
        this.api.onAction(action => this._act(action));
    }

    /** Called in every picture; tells the window only what has changed. */
    sync() {
        if (!this.api) return;
        const header = document.querySelector('.ww-mode-select .ww-mode-header')
            || (this.menu.style.display !== 'none' ? this.menu.querySelector('#menu-header') : null);
        // Back from a game the search is ready for typing, as it always was.
        const focus = this.header === null && header?.id === 'menu-header';
        if (header !== this.header) { this.header = header; this.id++; }
        const text = selector => header.querySelector(selector)?.textContent || '';
        const state = header && {
            id: this.id,
            back: Boolean(header.querySelector('[data-mode-back]')),
            placeholder: header.querySelector('input').placeholder,
            value: header.querySelector('input').value,
            context: text('.ww-mode-context'),
            count: text('#game-count, [data-mode-count]'),
        };
        const key = JSON.stringify(state);
        if (key === this.sent) return;
        this.sent = key;
        this.api.show(state, focus);
    }

    _act({ type, value }) {
        const header = this.header;
        if (!header) return;
        if (type === 'back') header.querySelector('[data-mode-back]')?.click();
        else if (type === 'search') {
            const field = header.querySelector('input');
            field.value = value;
            field.dispatchEvent(new Event('input', { bubbles: true }));
        } else if (type === 'cards') {
            (header.closest('.ww-mode-select') || this.menu).querySelector('.game-card:not([hidden])')?.focus();
        }
    }
}
