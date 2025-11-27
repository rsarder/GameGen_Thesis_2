// Built‑in modding primitives.  These registrations provide a
// baseline health system, actions for dealing damage and healing, and
// a simple HUD element to display the player's health pool.  World
// modules may override these definitions by registering their own
// systems/actions/HUD elements of the same name.

import { Registry } from './registry.js';

let _registered = false;

/**
 * Register built‑in systems, actions and HUD elements.  This
 * function is idempotent: repeated calls will not duplicate
 * registrations.  It should be invoked once per scene before
 * loading world modules so that modules may override built‑ins if
 * necessary.
 */
export function registerBuiltins() {
  if (_registered) return;
  _registered = true;
  // Health system maintains a health pool and lives counter on the
  // scene.  It listens for 'damage' and 'heal' events to modify
  // current health.  When health reaches zero, the player dies and
  // respawns at the last checkpoint via the respawn system.
  Registry.registerSystem('HealthSystem', {
    init(scene, cfg = {}) {
      const max = Number.isFinite(cfg.max) ? cfg.max : 3;
      const lives = Number.isFinite(cfg.lives) ? cfg.lives : 0;
      scene.__health = { current: max, max, lives };
      // Listen for damage and heal events.  Use scene.events so
      // multiple systems can dispatch these events safely.
      scene.events.on('damage', (amt) => {
        const health = scene.__health;
        if (!health) return;
        health.current = Math.max(0, health.current - (amt | 0));
        if (health.current <= 0) {
          if (health.lives > 0) {
            health.lives--;
            health.current = health.max;
          }
          // Let respawn system handle actual death logic
          scene.events.emit('player_dead', {});
        }
      });
      scene.events.on('heal', (amt) => {
        const health = scene.__health;
        if (!health) return;
        health.current = Math.min(health.max, health.current + (amt | 0));
      });
      return null;
    },
    step(scene) {
      // Health system does not need a per‑tick update beyond event
      // listeners.
    },
    dispose(scene) {
      // Cleanup listeners
      scene.events.off('damage');
      scene.events.off('heal');
    }
  });
  // DamagePlayer action: emit a damage event with the given amount
  Registry.registerAction('DamagePlayer', (scene, params = {}) => {
    const amt = Number.isFinite(params.amount) ? params.amount : 1;
    scene.events.emit('damage', amt);
  });
  // HealPlayer action: emit a heal event with the given amount
  Registry.registerAction('HealPlayer', (scene, params = {}) => {
    const amt = Number.isFinite(params.amount) ? params.amount : 1;
    scene.events.emit('heal', amt);
  });
  // Health bar HUD element.  Renders a simple bar that scales with
  // current health.  The config controls position and size.
  Registry.registerHudElement('HealthBar', (scene, adapter, cfg = {}) => {
    // Determine position/size from config with sensible defaults.
    const x = Number.isFinite(cfg.x) ? cfg.x : 8;
    const y = Number.isFinite(cfg.y) ? cfg.y : 8;
    const w = Number.isFinite(cfg.width) ? cfg.width : 80;
    const h = Number.isFinite(cfg.height) ? cfg.height : 8;
    // Create a container with a background and fill bar.  Using
    // Phaser graphics ensures the bar can be redrawn efficiently.
    const bg = scene.add.graphics().setScrollFactor(0);
    bg.fillStyle(0x000000, 0.4).fillRect(x - 1, y - 1, w + 2, h + 2);
    const bar = scene.add.graphics().setScrollFactor(0);
    // Draw the bar initially; it will be updated each tick.
    const draw = () => {
      bar.clear();
      const health = scene.__health;
      if (!health) return;
      const pct = health.max > 0 ? (health.current / health.max) : 0;
      bar.fillStyle(0xff4444, 1).fillRect(x, y, w * pct, h);
    };
    draw();
    // Return per‑tick update function
    return () => {
      draw();
    };
  });
}