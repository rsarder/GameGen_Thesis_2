// Combat system for shooting projectiles at enemies.
//
// This module registers a new system called `CombatSystem`.  When
// loaded via pack.meta.worldModules, the system allows the player to
// fire projectiles using a configurable key.  Bullets travel in the
// direction the player is moving and destroy enemies on impact.
//
// Config options (via pack.meta.systems):
//   {
//     "name": "CombatSystem",
//     "config": {
//       "fireKey": "KeyK",         // Keyboard code to fire (default "KeyK")
//       "cooldownTicks": 12,         // Minimum ticks between shots
//       "projectileSpeed": 200,       // Horizontal speed of bullets (pixels/sec)
//       "bulletSize": { "w": 8, "h": 4 } // Optional bullet width/height
//     }
//   }

export function register(registry, adapter) {
  // Capture adapter so we can spawn bullets inside the system.  The
  // system spec below closes over this adapter.
  registry.registerSystem('CombatSystem', {
    // Initialise the combat state on the scene.  We store the
    // keyboard key, cooldown and a list of active bullets in
    // scene.__combatState.  Return value is unused.
    init(scene, cfg = {}) {
      const fireKeyCode = cfg.fireKey || 'KeyK';
      // Phaser recognises key codes like 'K' or 'KeyK'; both map to
      // the same key.  Use addKey so repeated calls don't create
      // duplicate listeners.
      const fireKey = scene.input.keyboard.addKey(fireKeyCode);
      const cooldownTicks = Number.isFinite(cfg.cooldownTicks) ? cfg.cooldownTicks : 12;
      const projectileSpeed = Number.isFinite(cfg.projectileSpeed) ? cfg.projectileSpeed : 200;
      const sizeCfg = cfg.bulletSize || {};
      const bulletSize = {
        w: Number.isFinite(sizeCfg.w) ? sizeCfg.w : 8,
        h: Number.isFinite(sizeCfg.h) ? sizeCfg.h : 4
      };
      // State: store cooldown counter, bullets list and previous key
      scene.__combatState = {
        fireKey,
        cooldown: 0,
        cooldownTicks,
        projectileSpeed,
        bulletSize,
        bullets: [],
        prevDown: false
      };
      return null;
    },
    // Step is called every tick by the engine.  We handle firing
    // bullets, update existing bullets and check for collisions with
    // enemies.  Bullets are removed when off‑screen or on hit.
    step(scene, _instance) {
      const state = scene.__combatState;
      if (!state) return;
      // Cooldown timer decreases each tick.
      if (state.cooldown > 0) state.cooldown--;
      const key = state.fireKey;
      // Determine if the fire key was just pressed.  We emulate
      // Phaser.JustDown by comparing current key down state against
      // the previous tick.  This avoids relying on global Phaser.
      const isDown = key.isDown;
      const justPressed = isDown && !state.prevDown;
      state.prevDown = isDown;
      if (justPressed && state.cooldown <= 0) {
        const player = scene.player;
        if (player && player.body) {
          // Determine facing direction based on player velocity.  If
          // stationary, default to right.
          let facing = 1;
          if (Math.abs(player.body.velocity.x) > 0.1) {
            facing = player.body.velocity.x < 0 ? -1 : 1;
          }
          const w = state.bulletSize.w;
          const h = state.bulletSize.h;
          const x = player.x + facing * (player.displayWidth / 2 + w / 2 + 2);
          const y = player.y;
          // Spawn a dynamic rectangle as the projectile.  Colour it
          // red for visibility.  The addDynamicRect signature is
          // (x, y, w, h, label, color).
          const bullet = adapter.addDynamicRect(x - w / 2, y - h / 2, w, h, 'bullet', 0xff4444);
          // Disable gravity on the bullet and set horizontal velocity.
          if (bullet.body) {
            bullet.body.setAllowGravity(false);
            bullet.body.setVelocityX(facing * state.projectileSpeed);
          }
          // Tag bullet with direction; store for cleanup.
          bullet.__direction = facing;
          state.bullets.push(bullet);
          // Reset cooldown
          state.cooldown = state.cooldownTicks;
        }
      }
      // Fetch world bounds once (may be undefined in some adapters).
      const bounds = adapter.world && adapter.world.bounds;
      // Update bullets list backwards to allow removal.
      for (let i = state.bullets.length - 1; i >= 0; i--) {
        const b = state.bullets[i];
        // Skip inactive or destroyed bullets
        if (!b.active || !b.body) {
          state.bullets.splice(i, 1);
          continue;
        }
        // Remove bullet if it has left the extended world bounds.
        if (bounds) {
          if (b.x < bounds.x - 32 || b.x > bounds.x + bounds.width + 32 || b.y < bounds.y - 32 || b.y > bounds.y + bounds.height + 32) {
            b.destroy();
            state.bullets.splice(i, 1);
            continue;
          }
        }
        // Check collisions with enemies via simple AABB overlap.  We
        // iterate backwards through enemies to allow removal.
        const enemies = scene.enemies || [];
        for (let j = enemies.length - 1; j >= 0; j--) {
          const e = enemies[j];
          if (!e || !e.body) continue;
          // Compute axis‑aligned bounding boxes for both objects.
          const bx1 = b.x - (b.displayWidth  || 0) * 0.5;
          const bx2 = bx1 + (b.displayWidth  || 0);
          const by1 = b.y - (b.displayHeight || 0) * 0.5;
          const by2 = by1 + (b.displayHeight || 0);
          const ex1 = e.x - (e.displayWidth  || 0) * 0.5;
          const ex2 = ex1 + (e.displayWidth  || 0);
          const ey1 = e.y - (e.displayHeight || 0) * 0.5;
          const ey2 = ey1 + (e.displayHeight || 0);
          const overlap = (bx1 < ex2 && bx2 > ex1 && by1 < ey2 && by2 > ey1);
          if (overlap) {
            // Destroy both bullet and enemy
            try { e.destroy(); } catch {}
            enemies.splice(j, 1);
            try { b.destroy(); } catch {}
            state.bullets.splice(i, 1);
            break;
          }
        }
      }
    },
    // Dispose cleans up any remaining bullets when the scene
    // unloads.  It does not need to remove keys, as Phaser handles
    // input objects automatically.
    dispose(scene, _instance) {
      const state = scene.__combatState;
      if (!state) return;
      state.bullets.forEach(b => {
        try { b.destroy(); } catch {}
      });
      state.bullets.length = 0;
    }
  });
}