import { engineConfig } from '../core/config.js';
import { warn, error } from '../core/log.js';

// Light validators (no heavy JSON-schema lib in the browser).
export function validateSchemaLike(pack) {
  const errs = [];
  if (!pack || typeof pack !== 'object') errs.push('Pack must be an object');
  const lvl = pack?.level;
  if (!lvl) errs.push('Missing level object');
  const need = (obj, fields, where) => fields.forEach(k => { if (typeof obj?.[k] !== 'number') errs.push(`Missing numeric ${where}.${k}`); });
  if (lvl) {
    need(lvl.spawn, ['x','y'], 'spawn');
    need(lvl.goal, ['x','y'], 'goal');
    const arrCheck = (arr, name) => {
      if (arr && !Array.isArray(arr)) errs.push(`${name} must be an array`);
      if (Array.isArray(arr)) {
        arr.forEach((o,i)=>{
          ['x','y','w','h'].forEach(k => {
            if (typeof o?.[k] !== 'number') errs.push(`${name}[${i}].${k} must be number`);
          });
        });
      }
    };
    arrCheck(lvl.platforms, 'platforms');
    arrCheck(lvl.checkpoints, 'checkpoints');
    arrCheck(lvl.killZones, 'killZones');
    arrCheck(lvl.doors, 'doors');
    arrCheck(lvl.triggers, 'triggers');
    arrCheck(lvl.collectibles, 'collectibles');
    arrCheck(lvl.enemies, 'enemies');
    // Cross-refs
    const doorIds = new Set();
    (lvl.doors || []).forEach((d, di) => {
      if (d.id) {
        if (doorIds.has(d.id)) {
          errs.push(`Duplicate door id: ${d.id}`);
        }
        doorIds.add(d.id);
      } else {
        errs.push(`Door[${di}] missing id`);
      }
    });
    (lvl.triggers || []).forEach((t, ti) => {
      (t.targets || []).forEach(id => {
        if (!doorIds.has(id)) {
          errs.push(`Trigger[${ti}] references unknown door id: ${id}`);
        }
      });
    });

    // Ensure the player definition has either a preset or explicit dimensions.
    const player = lvl.player;
    if (player) {
      const hasPreset = typeof player.preset === 'string' && player.preset.length > 0;
      if (!hasPreset) {
        if (typeof player.w !== 'number' || typeof player.h !== 'number') {
          errs.push('player must have either a preset or numeric w and h');
        }
      }
      // Warn if tags is not an array
      if (player.tags && !Array.isArray(player.tags)) {
        errs.push('player.tags must be an array of strings');
      }
    }

  }
  return errs;
}

export function validatePlacements(pack) {
  const errs = [];
  const lvl = pack.level;
  // Basic positives
  if (lvl.platforms) {
    lvl.platforms.forEach((p,i)=>{
      if (p.w <= 0 || p.h <= 0) errs.push(`platforms[${i}] has non-positive size`);
    });
  }
  // Spawn/goal sanity
  if (Number.isNaN(lvl.spawn.x) || Number.isNaN(lvl.spawn.y)) errs.push('spawn is NaN');
  if (Number.isNaN(lvl.goal.x) || Number.isNaN(lvl.goal.y)) errs.push('goal is NaN');
  return errs;
}

// Simple reachability heuristic: check if there is at least one platform not below kill margin
export function validateReachability(pack) {
  const warns = [];
  const lvl = pack.level;
  const plats = lvl.platforms ?? [];
  if (plats.length === 0) warns.push('No platforms defined');
  // Heuristic example: ensure goal is not far below spawn by > 2000px
  if (lvl.goal.y - lvl.spawn.y > 2000) warns.push('Goal is far below spawn; may be unreachable');
  return warns;
}

export function runValidation(pack) {
  const schemaErrs = validateSchemaLike(pack);
  const placementErrs = schemaErrs.length ? [] : validatePlacements(pack);
  const reachabilityWarns = (schemaErrs.length || placementErrs.length) ? [] : validateReachability(pack);

  return { schemaErrs, placementErrs, reachabilityWarns };
}

export function handleValidationOutcome(outcome) {
  const { schemaErrs, placementErrs, reachabilityWarns } = outcome;
  if (schemaErrs.length) {
    schemaErrs.forEach(e => error(e));
    if (!engineConfig.testMode) throw new Error('Critical schema errors');
  }
  if (placementErrs.length) {
    placementErrs.forEach(e => error(e));
    if (!engineConfig.testMode) throw new Error('Critical placement errors');
  }
  reachabilityWarns.forEach(w => warn(w));
}
