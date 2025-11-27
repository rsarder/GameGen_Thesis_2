/**
 * Trigger system: switches can open doors.
 * Pack shape (optional):
 *   level.triggers: [{ id, x, y, w, h, targets: [doorId,...], action: "open" }]
 *   level.doors:    [{ id, x, y, w, h }]
 */
import { Registry } from '../modding/registry.js';

/**
 * Trigger system: executes actions when the player overlaps trigger
 * rectangles.  Each trigger may define an array `actions` of
 * arbitrary objects, or a single `action` string for backwards
 * compatibility.  Actions of type "open", "close" or "toggle"
 * operate on door targets; unknown types are dispatched to the
 * Registry's action handlers.  Triggers also support
 * "unlockAbility" and "setFlag" built‑in types.
 *
 * Pack shape (optional):
 *   level.triggers: [ { id, x,y,w,h,
 *                      targets: [doorId,...],
 *                      actions: [ { type:"open" }, { type:"MyCustomAction", foo:1 } ] } ]
 */
export function createTriggerSystem(scene, adapter, player, triggers, doors) {
  const doorMap = new Map(doors.map(d => [d.__id, d]));
  const registry = Registry;
  triggers.forEach(t => {
    adapter.overlaps(player, t, () => {
      const actions = [];
      // Normalise: push the single action string into an object
      if (t.action) actions.push({ type: t.action, targets: t.targets, ability: t.ability, flag: t.flag, value: t.value, durationMs: t.durationMs });
      if (Array.isArray(t.actions)) actions.push(...t.actions);
      actions.forEach(act => {
        const type = act.type;
        // Door operations
        if (type === 'open' || type === 'close' || type === 'toggle') {
          const ids = Array.isArray(act.targets) ? act.targets : (t.targets || []);
          ids.forEach(id => {
            const door = doorMap.get(id);
            if (door && door.body) {
              const doToggle = type === 'toggle';
              const makeOpen = type === 'open' || (doToggle && door.body.enable !== false && door.body.isSensor !== true);
              if (makeOpen) {
                if (door.body.setEnable) { door.body.setEnable(false); }
                else if (door.body.isSensor !== undefined) { door.body.isSensor = true; }
                door.setFillStyle(0x90ee90, 0.3);
              } else {
                if (door.body.setEnable) { door.body.setEnable(true); }
                else if (door.body.isSensor !== undefined) { door.body.isSensor = false; }
                door.setFillStyle(0xadd8e6, 0.4);
              }
            }
          });
        } else if (type === 'unlockAbility') {
          const ability = act.ability;
          if (ability) {
            const prog = scene.registry.get('__progress') || {};
            prog.abilities = prog.abilities || {};
            prog.abilities[ability] = true;
            scene.registry.set('__progress', prog);
            scene.game.registry.set('__progress', prog);
          }
        } else if (type === 'setFlag') {
          const flag = act.flag;
          if (flag) {
            const prog = scene.registry.get('__progress') || {};
            prog.flags = prog.flags || {};
            prog.flags[flag] = act.value;
            scene.registry.set('__progress', prog);
            scene.game.registry.set('__progress', prog);
          }
        } else {
          // Dispatch to registered actions.  Pass the entire act object
          // so custom actions can read arbitrary parameters.
          try {
            registry.runAction(type, scene, act);
          } catch (e) {
            console.warn('[MODDING] Trigger action error', type, e);
          }
        }
      });
    });
  });
}
