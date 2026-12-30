export class AiClient {
    constructor() { this.ticket = 0; this.waiting = new Map(); }

    _start() {
        this.worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
        this.worker.onmessage = ({ data }) => {
            const entry = this.waiting.get(data.ticket); if (!entry) return;
            this.waiting.delete(data.ticket);
            data.error ? entry.reject(new Error(data.error)) : entry.resolve(data.action);
        };
        this.worker.onerror = e => { for (const entry of this.waiting.values()) entry.reject(new Error(e.message || 'AI worker failed')); this.waiting.clear(); };
    }

    think(request) {
        if (!this.worker) this._start();
        const ticket = ++this.ticket;
        return new Promise((resolve, reject) => { this.waiting.set(ticket, { resolve, reject }); this.worker.postMessage({ ...request, ticket }); });
    }

    /** Drop pending work, e.g. when the player leaves the game. */
    cancel() { if (this.waiting.size) { this.worker?.terminate(); this.worker = null; this.waiting.clear(); } }
    destroy() { this.worker?.terminate(); this.worker = null; this.waiting.clear(); }
}
