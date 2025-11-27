// NpcHealer entity type
//
// Registers an entity type `NpcHealer` that spawns a static
// rectangle acting as a friendly NPC.  When the player overlaps
// with the NPC and presses the specified key, the player gains
// health via the built‑in HealPlayer action.  The NPC is then
// optionally removed (consumed).
//
// Usage in a level:
//   {
//     "type": "NpcHealer",
//     "x": 300, "y": 220, "w": 16, "h": 24,
//     "amount": 3,        // amount to heal (default 3)
//     "useKey": "E",      // key to press while overlapping (default E)
//     "consumeSelf": true  // if true, NPC disappears after use
//   }

export function register(registry, adapter) {
  registry.registerEntityType('NpcHealer', {
    factory(scene, adapter, def = {}) {
      const w = Number.isFinite(def.w) ? def.w : 16;
      const h = Number.isFinite(def.h) ? def.h : 24;
      // Use adapter to create a static rectangle.  Label it and set a
      // custom colour for identification.  The adapter function
      // signature is (x,y,w,h,label,color).
      const rect = adapter.addStaticRect(def.x || 0, def.y || 0, w, h, 'npcHealer', 0x22dd88);
      // Add some visual fill style if available.  Not all adapters
      // expose setFillStyle, but for Arcade rectangles this exists.
      if (rect && typeof rect.setFillStyle === 'function') {
        rect.setFillStyle(0x22dd88, 0.8);
      }
      // Determine key to use for activation.  Accept both single
      // letter keys (e.g. 'E') or full codes ('KeyE').
      const keyCode = def.useKey || 'E';
      const useKey = scene.input.keyboard.addKey(keyCode);
      const amount = Number.isFinite(def.amount) ? def.amount : 3;
      const consume = def.consumeSelf !== undefined ? !!def.consumeSelf : true;
      let used = false;
      // Overlap detection: when the player overlaps the NPC, check
      // whether the use key is currently down.  If so, emit a heal
      // action and optionally destroy the NPC.  The registry will
      // dispatch the built‑in HealPlayer action via runAction.
      adapter.overlaps(scene.player, rect, () => {
        if (used) return;
        if (useKey.isDown) {
          try {
            registry.runAction('HealPlayer', scene, { amount });
          } catch (e) {
            console.warn('[MODDING] HealPlayer action failed', e);
          }
          used = true;
          if (consume && rect && rect.destroy) {
            try { rect.destroy(); } catch {}
          }
        }
      });
      return rect;
    }
  });
}