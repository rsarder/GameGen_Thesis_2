// FILE: pipeline/game_engine/policies/index.js
import { events } from '../core/events.js';
import { engineConfig } from '../core/config.js';
import { warn, error, info } from '../core/log.js';

/**
 * Built-in registry. Add more built-ins as you grow.
 * Handlers receive: (ctx) where ctx can include scene, api, options, etc.
 */
const registry = {
  death: {
    default: (ctx) => { /* respawn handled by systems; placeholder */ }
  },
  goal: {
    default: (ctx) => { /* placeholder */ }
  },
  damage: {
    default: (ctx) => { /* placeholder */ }
  }
};

/**
 * Normalize a module path so dynamic import() can find it in the browser.
 * We assume impl.module is relative to the page (recommended).
 */
function normalizeModulePath(modPath) {
  if (!modPath) return null;
  // If it already looks relative ("./" or "../") use as-is; else prefix "./"
  if (modPath.startsWith('./') || modPath.startsWith('../') || modPath.startsWith('http')) {
    return modPath;
  }
  return './' + modPath;
}

/**
 * Attempt to import a module and fetch the named export.
 * Returns null on failure (testMode), or throws (public mode).
 */
async function loadImpl(kind, impl) {
  const path = normalizeModulePath(impl?.module);
  const exp  = impl?.export || 'default';
  if (!path) return null;

  try {
    const mod = await import(/* @vite-ignore */ path);
    const fn = mod?.[exp];
    if (typeof fn !== 'function') {
      const msg = `Policy ${kind} impl export "${exp}" not found or not a function in ${path}`;
      if (engineConfig.testMode) { warn(msg); return null; }
      throw new Error(msg);
    }
    info(`Loaded policy ${kind} from ${path}::${exp}`);
    return fn;
  } catch (e) {
    const msg = `Failed to load policy ${kind} module: ${path}`;
    if (engineConfig.testMode) { warn(msg, e?.message); return null; }
    throw e instanceof Error ? e : new Error(msg);
  }
}

/**
 * Apply policies from GDD.
 * - Non-blocking: we resolve built-ins immediately, then try to upgrade to custom impls asynchronously.
 * - On success, we overwrite the stored handler with the loaded impl.
 * - On failure, testMode keeps defaults (warn), public mode throws.
 */
export function applyPoliciesFromGDD(scene, gdd = {}) {
  const policies = gdd.policies ?? {};
  const picks = {};

  function pick(kind) {
    const spec = policies[kind] ?? { id: 'default', options: {} };
    const builtIn = (registry[kind] && registry[kind][spec.id]) || registry[kind]?.default;
    const options = spec.options ?? {};
    return { handler: builtIn, spec, options };
  }

  // Initial (built-in) handlers so systems have something immediately.
  const death  = pick('death');
  const goal   = pick('goal');
  const damage = pick('damage');

  // Persist immediately (built-ins or existing)
  scene.registry.set('__policy_death__',  { fn: death.handler,  options: death.options,  spec: death.spec });
  scene.registry.set('__policy_goal__',   { fn: goal.handler,   options: goal.options,   spec: goal.spec });
  scene.registry.set('__policy_damage__', { fn: damage.handler, options: damage.options, spec: damage.spec });

  // Try to upgrade to custom implementations (if present) asynchronously.
  (async () => {
    // k -> current registry key to update when loaded
    const entries = [
      ['death',  death,  '__policy_death__' ],
      ['goal',   goal,   '__policy_goal__'  ],
      ['damage', damage, '__policy_damage__']
    ];

    for (const [kind, current, key] of entries) {
      const impl = current.spec?.impl;
      if (!impl) continue; // no custom module referenced

      try {
        const fn = await loadImpl(kind, impl);
        if (fn) {
          // Overwrite with loaded impl
          scene.registry.set(key, { fn, options: current.options, spec: current.spec });
          info(`Policy ${kind} upgraded to custom impl.`);
        }
      } catch (e) {
        // public mode throws upstream; in practice this async block will surface next tick
        error(`Policy ${kind} failed to load`, e?.message || e);
        if (!engineConfig.testMode) {
          // escalate to stop the scene hard in public mode
          scene.scene.stop();
          throw e;
        }
      }
    }

    events.emit('policies_applied', { policies: Object.keys(policies) });
  })();
}
