// Lightweight event bus using Phaser.Events.EventEmitter if available.
class SimpleEmitter {
  constructor() {
    this._listeners = new Map();
  }
  on(evt, fn) {
    if (!this._listeners.has(evt)) this._listeners.set(evt, new Set());
    this._listeners.get(evt).add(fn);
    return () => this.off(evt, fn);
  }
  off(evt, fn) {
    const s = this._listeners.get(evt);
    if (s) s.delete(fn);
  }
  emit(evt, ...args) {
    const s = this._listeners.get(evt);
    if (s) for (const fn of [...s]) try { fn(...args); } catch(e){ console.error(e); }
  }
}

export const events = new SimpleEmitter();
// Standard events: "ready", "death", "respawn", "goal_reached", "level_loaded", "validation_warning", "validation_error"
