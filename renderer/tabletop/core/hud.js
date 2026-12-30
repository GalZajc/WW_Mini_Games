/** Compact heads-up display: status, players and the few buttons a game needs. */
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export class Hud {
    constructor() {
        this.element = document.createElement('div');
        this.element.className = 'tt-hud';
        this.element.innerHTML = '<div class="tt-status"><b></b><span></span></div><div class="tt-seats"></div><div class="tt-buttons"></div>';
        [this.status, this.seats, this.bar] = this.element.children;
        this._key = e => {
            if (e.repeat || e.target.matches?.('input, select, textarea') || document.getElementById('pause-overlay')?.classList.contains('active')) return;
            const b = this.current?.find(x => x.key && x.key.toLowerCase() === e.key.toLowerCase());
            if (b && !b.disabled) { e.preventDefault(); b.run(); }
        };
        window.addEventListener('keydown', this._key);
        document.body.appendChild(this.element);
    }

    set({ title, message, seats }) {
        if (title !== undefined) this.status.firstChild.textContent = title;
        if (message !== undefined) this.status.lastChild.textContent = message;
        if (seats) this.seats.innerHTML = seats.map(s => `<div class="tt-seat${s.active ? ' is-active' : ''}${s.out ? ' is-out' : ''}"><i style="background:${esc(s.color)}"></i><span>${esc(s.name)}</span>${s.score !== undefined && s.score !== null ? `<b>${esc(s.score)}</b>` : ''}</div>`).join('');
    }

    /** buttons: [{ label, key?, run, primary?, disabled? }] */
    buttons(list) {
        const all = [...list, ...(this.extra || [])];
        const signature = JSON.stringify(all.map(b => [b.label, b.key, b.primary, b.disabled]));
        this.current = all;
        if (signature === this.signature) return;
        this.signature = signature;
        this.bar.replaceChildren(...all.map((b, i) => {
            const el = document.createElement('button');
            el.className = `tt-button${b.primary ? ' is-primary' : ''}`; el.disabled = Boolean(b.disabled);
            el.innerHTML = `${esc(b.label)}${b.key ? `<kbd>${esc(b.key === ' ' ? 'Space' : b.key.toUpperCase())}</kbd>` : ''}`;
            el.addEventListener('click', () => { el.blur(); this.current[i]?.run(); });
            return el;
        }));
    }

    /** Small modal choice next to the board; resolves with the chosen value or null. */
    choose(title, options) {
        this.dialog?.remove();
        return new Promise(resolve => {
            const el = this.dialog = document.createElement('div'); el.className = 'tt-choice';
            el.innerHTML = `<div><b>${esc(title)}</b><section>${options.map((o, i) => `<button data-i="${i}" style="${o.color ? `--c:${o.color}` : ''}">${o.html ?? esc(o.label)}</button>`).join('')}</section></div>`;
            const done = v => { el.remove(); if (this.dialog === el) this.dialog = null; resolve(v); };
            el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) done(options[b.dataset.i].value); else if (e.target === el) done(null); });
            document.body.appendChild(el);
        });
    }

    show(on) { this.element.style.display = on ? '' : 'none'; if (!on) { this.dialog?.remove(); this.dialog = null; } }
    destroy() { window.removeEventListener('keydown', this._key); this.dialog?.remove(); this.element.remove(); }
}
