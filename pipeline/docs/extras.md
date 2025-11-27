# Extras: Examples, Glossary & Error Catalog

This appendix contains additional reference material that may be useful when
designing or troubleshooting packs.  It complements the main
[`engine.md`](./engine.md) document and the agent prompts.

## Example Packs

These examples illustrate common patterns in JSON packs and levels‑as‑code
modules.  Each is self‑contained and can be used as a starting point for
experiments.

### Minimal Single‑Level Pack

The simplest valid pack has a single level with a spawn and goal.  In
test mode the engine will automatically add a floor if the `platforms`
array is missing.  However, explicitly providing at least one platform
or using a `layoutIntents` entry is recommended when publishing.

```json
{
  "meta": { "name": "Demo", "seed": 1234, "mode": "test" },
  "levels": [
    {
      "meta": { "name": "Level 1" },
      "spawn": { "x": 64, "y": 64 },
      "goal":  { "x": 512, "y": 64 },
      "platforms": [ { "x": 0, "y": 200, "w": 640, "h": 24 } ],
      "player": { "preset": "classic" }
    }
  ],
  "level": {
    "meta": { "name": "Level 1" },
    "spawn": { "x": 64, "y": 64 },
    "goal":  { "x": 512, "y": 64 },
    "platforms": [ { "x": 0, "y": 200, "w": 640, "h": 24 } ],
    "player": { "preset": "classic" }
  }
}
```

### Two‑Level Pack with Door and Trigger

This example demonstrates multi‑level progression and door/trigger
mechanics.  In the first level the player presses a trigger to open a
door.  After reaching the goal, the engine loads the second level.

```json
{
  "meta": { "name": "Two‑Level Demo", "seed": 5678, "mode": "test" },
  "levels": [
    {
      "meta": { "name": "Level 1" },
      "spawn": { "x": 64, "y": 64 },
      "goal":  { "x": 928, "y": 64 },
      "platforms": [
        { "x": 0, "y": 200, "w": 960, "h": 24 },
        { "x": 400, "y": 150, "w": 120, "h": 24 }
      ],
      "doors": [ { "id": "doorA", "x": 600, "y": 172, "w": 32, "h": 52 } ],
      "triggers": [
        { "x": 350, "y": 180, "w": 16, "h": 16, "targets": ["doorA"], "action": "toggle" }
      ],
      "player": { "preset": "classic" }
    },
    {
      "meta": { "name": "Level 2" },
      "spawn": { "x": 64, "y": 64 },
      "goal":  { "x": 928, "y": 64 },
      "platforms": [ { "x": 0, "y": 300, "w": 960, "h": 24 } ],
      "player": { "preset": "classic" }
    }
  ],
  "level": { ...first level repeated... }
}
```

### Levels‑as‑Code Example

To procedurally generate a level, specify an `impl` module in the level
definition.  The module will run in a sandbox and has access only to
`ctx.spawn()` and `ctx.rand()` for deterministic randomness.  Below is a
simple level module that places platforms in a staircase pattern and a
moving platform:

````javascript
// file: levels/staircase.js
export function build(scene, ctx) {
  const startX = 0;
  const startY = 300;
  // Place 10 platforms diagonally up to the right
  for (let i = 0; i < 10; i++) {
    ctx.spawn('StaticPlatform', { x: startX + i * 80, y: startY - i * 40, w: 80, h: 16 });
  }
  // Place the goal at the end of the staircase
  ctx.spawn('GoalDoor', { x: startX + 10 * 80, y: startY - 10 * 40 });
  // Spawn the player at the start
  ctx.spawn('Player', { x: startX, y: startY - 40, preset: 'classic' });
  // Add a moving platform that goes up and down
  ctx.spawn('Mover', {
    id: 'm1', x: 400, y: 200, w: 64, h: 16,
    path: [ { x: 400, y: 200 }, { x: 400, y: 100 } ],
    speed: 60
  });
}
````

And the corresponding level definition:

```json
{
  "meta": { "name": "Procedural Staircase" },
  "impl": { "module": "levels/staircase.js", "export": "build" }
}
```

### Custom Behaviours, Systems & Entities Example (Combat & Bounce Pad)

Beyond simple packs, you can extend the engine with custom behaviours,
entities and systems via **world modules**.  These are JavaScript files
that register new logic using the modding API.  Place them under
`pipeline/generated/` and list them in `pack.meta.worldModules`.  Below
is a complete example that adds a bounce pad behaviour, a simple combat
system and a healing NPC.

**bouncePad.js** – a behaviour that launches the player upward when
overlapped by a platform:

````javascript
// file: generated/behaviours/bouncePad.js
export function register(registry, adapter) {
  registry.registerBehaviour('BouncePad', (scene, entity, params) => {
    const strength = Number(params.strength) || 600;
    return () => {
      // Check overlap with player; if grounded then launch
      const player = scene.player;
      if (!player) return;
      if (adapter.overlaps(player, entity) && player.body.blocked.down) {
        player.setVelocityY(-strength);
      }
    };
  });
}
````

**combat.js** – a system that allows the player to shoot projectiles and
damage enemies.  It uses a `scene.__ammo` counter and listens for a
key press (`K` by default) to fire:

````javascript
// file: generated/systems/combat.js
export function register(registry, adapter) {
  registry.registerSystem('CombatSystem', {
    init(scene, cfg) {
      scene.__ammo = cfg.ammo || 5;
      scene.__projectiles = [];
      // Key binding (defaults to K)
      scene.input.keyboard.on('keydown-' + (cfg.key || 'K'), () => {
        if (scene.__ammo <= 0) return;
        scene.__ammo--;
        // Spawn a projectile facing right
        const proj = adapter.createRectangle(scene.player.x + 16, scene.player.y, 8, 4, 0xffaaaa);
        adapter.setVelocity(proj, 400, 0);
        scene.__projectiles.push(proj);
      });
    },
    step(scene) {
      // Destroy projectiles that hit enemies
      scene.__projectiles = scene.__projectiles.filter(proj => {
        let alive = true;
        for (const enemy of scene.enemies || []) {
          if (adapter.overlaps(proj, enemy)) {
            // Remove enemy on hit
            enemy.destroy();
            alive = false;
            break;
          }
        }
        if (!alive) proj.destroy();
        return alive;
      });
    }
  });
}
````

**npcHealer.js** – a custom entity that refills the player’s health when
overlapped and then disappears:

````javascript
// file: generated/entities/npcHealer.js
export function register(registry, adapter) {
  registry.registerEntityType('NpcHealer', {
    factory(scene, adapter, params) {
      const x = params.x || 0;
      const y = params.y || 0;
      // Represent the healer as a small green square
      const sprite = adapter.createRectangle(x, y, 16, 16, 0x66ff66);
      // Heal the player on overlap
      scene.physics.add.overlap(scene.player, sprite, () => {
        scene.__health.current = scene.__health.max;
        sprite.destroy();
      });
      return sprite;
    }
  });
}
````

**Sample pack using these modules**:

```json
{
  "meta": {
    "name": "Combat Demo",
    "seed": 42,
    "mode": "test",
    "worldModules": [
      "behaviours/bouncePad.js",
      "systems/combat.js",
      "entities/npcHealer.js"
    ],
    "systems": [ { "name": "CombatSystem", "config": { "ammo": 3, "key": "K" } } ]
  },
  "levels": [
    {
      "meta": { "name": "Level 1" },
      "spawn": { "x": 64, "y": 64 },
      "goal": { "x": 512, "y": 64 },
      "platforms": [
        { "x": 0, "y": 300, "w": 640, "h": 24, "behaviours": [ { "name": "BouncePad", "strength": 800 } ] }
      ],
      "enemies": [ { "x": 400, "y": 268, "preset": "chase" } ],
      "entities": [ { "type": "NpcHealer", "x": 200, "y": 284 } ],
      "player": { "preset": "classic" }
    }
  ],
  "level": { "__use": "levels[0]" }
}
```

To run this demo:

1. Create the three module files under `pipeline/generated/behaviours/`,
   `pipeline/generated/systems/` and `pipeline/generated/entities/` as shown.
2. Create the JSON pack at `pipeline/generated/pack.runtime.json` with the
   contents above.
3. Launch a static server in the `pipeline/` directory (e.g., `python -m
   http.server`) and open `index.html` in a browser.

The player starts with three shots.  Press **K** to fire projectiles at
the enemy; the bounce pad on the ground launches the player upward,
allowing creative movement.  Touching the green healer restores
health.  Reaching the goal completes the level.

## Glossary & Conventions

| Term             | Definition |
|------------------|-----------|
| **Pack**         | Top‑level JSON object that contains `meta`, `levels` and optional `level` (alias).  Specifies seeds, controls and global mode. |
| **Level**        | A JSON object describing one playable area.  Must include `spawn`, `goal` and at least one platform.  May also define `doors`, `triggers`, `movers`, `enemies`, `collectibles`, `checkpoints`, `killZones`, `player` and `physics`. |
| **Spawn**        | Coordinates where the player starts the level.  `{ x, y }` must be finite numbers. |
| **Goal**         | Coordinates of the goal door.  Overlapping this door triggers `onGoalReached()` and progresses to the next level or ends the pack. |
| **Platform**     | Static rectangle (`x,y,w,h`) that the player can stand on. |
| **Door**         | A rectangular gate controlled by triggers.  Has an `id` used by triggers to reference it.  Doors are closed by default; triggers can open, close or toggle them. |
| **Trigger**      | A region that fires an action when the player overlaps it.  Contains `targets` (door ids) and an `action` (`open`, `close`, `toggle`, `unlockAbility`, `setFlag`). |
| **Mover**        | A moving platform.  Defined by an `id`, position, size, a `path` array of waypoints and a `speed`.  Movers carry the player if grounded. |
| **Enemy**        | An entity that harms or challenges the player.  Default behaviours are `static`, `patrol` and `chase`.  Additional behaviours can be registered via the modding API. |
| **Collectible**  | An item that can be collected.  When collected it increments counters in `progress`. |
| **Preset**       | A named set of movement parameters for the player (e.g., `classic`, `dashy`, `doublejump`, `walljump`). |
| **Ability**      | A movement upgrade (e.g., `dash`, `doubleJump`, `wallJump`).  Abilities can be unlocked via triggers. |
| **Sandbox API**  | Restricted environment for procedural modules.  Provides `ctx.spawn()`, `ctx.rand()`, `ctx.randInt()`, `ctx.progress`, `ctx.flags` and `ctx.abilities`.  Forbids access to global objects like `window` and real time. |

Coordinate system uses **pixels**; `0,0` is the top-left corner of the level.  Positive `y` goes downward.  Units are free-floating; however, aligning positions and sizes on multiples of 8 makes collision resolution cleaner.

## Validator Error Catalog

During pack loading the engine performs validation.  The following messages
may appear in the console.  For each message we describe the likely cause
and suggest a fix.

| Error message                              | Cause & Resolution |
|-------------------------------------------|--------------------|
| **Missing level object**                  | The pack does not contain `level` or `levels` with at least one element.  Add a valid level object to `levels[]` or set `pack.level`. |
| **Cannot read properties of undefined (reading 'meta')** | `level` is undefined.  Ensure that `pack.level` exists or set `level = levels[0]`. |
| **Duplicate door id**                     | Two doors in the same level share the same `id`.  Give each door a unique `id`. |
| **Trigger targets unknown**               | A trigger references a door `id` that does not exist.  Fix the `targets` array or add a matching door. |
| **NaN/Infinity values**                   | One of `x`, `y`, `w`, `h` is not a finite number.  Remove or correct the offending entity. |
| **Negative or zero sizes**                | Width or height of a platform, door or mover is ≤ 0.  Set positive `w` and `h`. |
| **Spawn inside kill zone**                | The spawn coordinates lie within a kill zone.  Move the spawn outside or rely on the engine to snap it just above the kill zone. |
| **No platforms**                          | A level has no platforms.  Add at least one or rely on the Validator/Fix agent to insert a default floor. |
| **Math.random() is disabled in test mode**| You attempted to use `Math.random()` in a sandbox module.  Use the seeded `ctx.rand()` instead. |

This catalog is not exhaustive; consult the validator output for details.