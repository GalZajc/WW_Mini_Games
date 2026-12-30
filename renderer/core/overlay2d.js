import { message, stats } from './scenery2d.js';

/** Thin 2D layer above a WebGL game for the score plate and messages. */
export class Overlay2D {
    constructor(z = 760) { this.canvas = document.createElement('canvas'); this.canvas.style.cssText = `position:fixed;inset:0;width:100%;height:100%;z-index:${z};pointer-events:none`; this.ctx = this.canvas.getContext('2d'); this.last = ''; document.body.appendChild(this.canvas); }
    /** Repaints only when the contents change. draw(ctx, w, h) may add anything else; key describes it. */
    show(rows, note = null, draw = null, key = '') {
        const w = window.innerWidth, h = window.innerHeight, state = JSON.stringify([rows, note, key, w, h]); if (state === this.last) return; this.last = state; const r = Math.min(2, window.devicePixelRatio || 1), c = this.ctx; this.canvas.width = w * r; this.canvas.height = h * r; c.setTransform(r, 0, 0, r, 0, 0); c.clearRect(0, 0, w, h); draw?.(c, w, h); if (rows) stats(c, rows); if (note) message(c, w, h, note[0], note[1], note[2]);
    }
    dispose() { this.canvas.remove(); }
}
