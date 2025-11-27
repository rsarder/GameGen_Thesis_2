// sandbox.js
export function makeMulberry32(seed){ let t=seed>>>0; return function(){ t+=0x6D2B79F5; let r=Math.imul(t^t>>>15,1|t); r^=r+Math.imul(r^r>>>7,61|r); return ((r^r>>>14)>>>0)/4294967296; }; }
import { spawnStaticPlatform, spawnDoorGate, spawnGoalDoor, spawnCollectible } from '../entities/index.js';

export function makeSandboxContext({ seed=1337, fixedDelta=1/120, scene=null, adapter=null, progress=null }={}){
  const rng = makeMulberry32(seed>>>0);
  const ctx = {
    seed, fixedDelta,
    rand: () => rng(),
    randInt: (a, b) => (a + Math.floor(rng() * (b - a + 1))),
    time: { fixedDelta },
    progress: progress || { coins: 0, flags: {}, abilities: {} },
    /**
     * Spawn an entity during procedural level generation.  The provided
     * ``type`` string is mapped to the appropriate factory function from
     * the engine.  Both ``"Goal"`` and ``"GoalDoor"`` create the level exit.
     * Unknown types return ``null``.
     *
     * A valid ``scene`` and ``adapter`` must be supplied when
     * constructing the sandbox context (these are injected from
     * ``LevelScene``).  Without either, spawns are no‑ops.
     *
     * @param {string} type The entity type to spawn.  Supported values are
     *   ``"StaticPlatform"``, ``"DoorGate"``, ``"Goal"``, ``"GoalDoor"`` and
     *   ``"Collectible"``.
     * @param {object} params Parameters required by the spawn helper.  Must
     *   include ``x`` and ``y`` for all types, plus ``w``/``h`` where
     *   applicable.  ``Collectible`` requires an ``id``.
     * @returns {object|null} The created game object, or ``null`` if not created.
     */
    spawn: (type, params) => {
      if (!scene || !adapter) return null;
      switch (type) {
        case 'StaticPlatform':
          return spawnStaticPlatform(scene, adapter, params.x, params.y, params.w, params.h);
        case 'DoorGate':
          return spawnDoorGate(scene, adapter, params.x, params.y, params.w, params.h);
        case 'Goal':
        case 'GoalDoor':
          return spawnGoalDoor(scene, adapter, params.x, params.y);
        case 'Collectible':
          return spawnCollectible(
            scene,
            adapter,
            params.x,
            params.y,
            params.w || 12,
            params.h || 12
          );
        default:
          return null;
      }
    },
  };
  return ctx;
}
