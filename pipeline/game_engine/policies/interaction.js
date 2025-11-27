// Interaction policy utilities.  These functions load a base policy
// preset, apply overrides from a pack and compile colliders and
// overlaps for all tagged entities in a scene.  Policies are
// deterministic: rules are sorted by priority then id so that the
// ordering of collider/overlap registration is reproducible across
// runs.

import { interactionPolicies } from '../content/interactionPolicies.js';

/**
 * Deep clone a policy object.  Policies contain only plain objects,
 * arrays and primitives so JSON.parse/stringify is sufficient.
 */
function clonePolicy(policy) {
  return JSON.parse(JSON.stringify(policy || { collide: [], overlap: [] }));
}

/**
 * Return a base interaction policy for a given meta config.  If
 * meta.interactionPolicyPreset (or interactionPreset) is provided and
 * exists in the presets list, that preset is used.  Otherwise the
 * classic_platformer preset is returned.  The returned policy is
 * deep‑cloned so that callers may mutate it safely.
 */
export function getBaseInteractionPolicy(meta) {
  const presetName = meta?.interactionPolicyPreset || meta?.interactionPreset || 'classic_platformer';
  const base = interactionPolicies[presetName] || interactionPolicies.classic_platformer;
  return clonePolicy(base);
}

/**
 * Apply override directives to a policy.  Overrides are an object
 * containing optional `add`, `replace` and `disable` arrays.  The
 * arrays are processed in order: disables remove rules by id, replaces
 * swap a rule by id with the given rule object, and adds append new
 * rules.  Replace objects must specify `targetId` and a `with`
 * property containing a rule with at least `id`, `kind`, `a` and `b`.
 * Rules being added or replaced must specify a `kind` (`collide` or
 * `overlap`) so that they are placed in the correct list.
 */
export function mergeInteractionPolicy(basePolicy, overrides) {
  const policy = clonePolicy(basePolicy);
  if (!overrides) return policy;
  const add = Array.isArray(overrides.add) ? overrides.add : [];
  const replace = Array.isArray(overrides.replace) ? overrides.replace : [];
  const disable = Array.isArray(overrides.disable) ? overrides.disable : [];
  // Disable rules by id
  disable.forEach(id => {
    ['collide','overlap'].forEach(kind => {
      const list = policy[kind];
      if (!Array.isArray(list)) return;
      const idx = list.findIndex(r => r.id === id);
      if (idx >= 0) list.splice(idx, 1);
    });
  });
  // Replace rules
  replace.forEach(rep => {
    const targetId = rep?.targetId;
    const replacement = rep?.with;
    if (!targetId || !replacement || !replacement.id || !replacement.kind) return;
    const kind = replacement.kind;
    const list = policy[kind];
    if (!Array.isArray(list)) return;
    const idx = list.findIndex(r => r.id === targetId);
    if (idx >= 0) {
      list[idx] = replacement;
    }
  });
  // Add new rules
  add.forEach(rule => {
    if (!rule || !rule.id || !rule.kind) return;
    const kind = rule.kind;
    const list = policy[kind];
    if (!Array.isArray(list)) return;
    list.push(rule);
  });
  return policy;
}

/**
 * Sort the rules of a policy in place by ascending priority then id.
 */
function sortPolicy(policy) {
  ['collide','overlap'].forEach(kind => {
    const list = policy[kind];
    if (!Array.isArray(list)) return;
    list.sort((a, b) => {
      const pa = a.priority ?? 0;
      const pb = b.priority ?? 0;
      if (pa !== pb) return pa - pb;
      const idA = a.id || '';
      const idB = b.id || '';
      return idA.localeCompare(idB);
    });
  });
  return policy;
}

/**
 * Compile an interaction policy into physics colliders and overlaps.
 *
 * The tagGroups parameter is a dictionary mapping tag names to arrays
 * of Phaser GameObjects.  The scene and adapter must both be
 * provided; the adapter must implement `collides(a,b,cb)` and
 * `overlaps(a,b,cb)` like the Arcade adapter.  After calling this
 * function the appropriate colliders/overlaps will be registered on
 * the physics world, and effects will be invoked when overlaps
 * occur.
 */
export function compileInteractions(scene, adapter, tagGroups, policy) {
  // Sort once for deterministic ordering
  sortPolicy(policy);
  // Helper to apply effects when a rule fires
  function applyEffects(effects, objA, objB) {
    for (const eff of effects || []) {
      const action = eff?.action;
      if (!action) continue;
      switch (action) {
        case 'damage':
          // Damage always applies to the player.  Emit on scene.events so
          // that the HealthSystem can respond.  Default damage is 1.
          scene.events.emit('damage', eff.amount ?? 1);
          break;
        case 'heal':
          scene.events.emit('heal', eff.amount ?? 1);
          break;
        case 'win':
          if (typeof scene.onGoalReached === 'function') {
            scene.onGoalReached();
          } else {
            scene.events.emit('goal_reached', { level: scene.scene.key });
          }
          break;
        case 'destroyA':
          if (objA && typeof objA.destroy === 'function') objA.destroy();
          break;
        case 'destroyB':
          if (objB && typeof objB.destroy === 'function') objB.destroy();
          break;
        default:
          // Unknown effects are ignored for now
          break;
      }
    }
  }
  // Helper to register pairs for a given rule
  function registerRule(rule, kind) {
    const groupA = tagGroups[rule.a] || [];
    const groupB = tagGroups[rule.b] || [];
    // Iterate all pairs.  This is O(n*m) but levels are small.  If
    // performance becomes an issue we can batch by groups.
    groupA.forEach(objA => {
      groupB.forEach(objB => {
        if (kind === 'collide') {
          adapter.collides(objA, objB, () => {
            applyEffects(rule.effects, objA, objB);
          });
        } else {
          adapter.overlaps(objA, objB, () => {
            applyEffects(rule.effects, objA, objB);
          });
        }
      });
    });
  }
  // Register all collide rules
  (policy.collide || []).forEach(rule => registerRule(rule, 'collide'));
  // Register all overlap rules
  (policy.overlap || []).forEach(rule => registerRule(rule, 'overlap'));
}