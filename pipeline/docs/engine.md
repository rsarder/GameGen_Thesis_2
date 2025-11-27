# Engine Documentation

## Purpose & Guarantees

This document is the authoritative reference for generating 2D platformer games
using the deterministic Phaser‑based engine bundled in this repository.  The
engine enforces **determinism**: given the same pack and seed it will produce
identical behaviour on every run.  It also enforces **sandboxing**: custom
level code and behaviours can only call a curated API, and all randomness
must come from a seeded pseudo‑random generator.  These guarantees allow
large‑language models (LLMs) to author games safely and reproducibly.

> **Note on usage:** This engine is intended as a *supplementary toolkit* to
> accelerate level design and game logic.  You can use it to place pre‑built
> entities, behaviours and systems, but you are not limited to its schema.
> Agents are encouraged to write bespoke JavaScript modules (e.g. under
> `generated/`) that implement mechanics outside of the engine when it better
> serves the creative intent.  Treat the engine as a helpful library rather
> than the sole source of truth.

The engine runs in one of two modes, selected via `pack.meta.mode` or a
`?testMode=1` URL parameter:

* **Test** – permissive mode used during development.  The validator logs
  warnings and attempts to continue with safe fallbacks.  `Math.random()` is
  replaced with a seeded PRNG so that internal Phaser calls remain
  deterministic.  Custom modules must use `ctx.rand()` for randomness.
* **Public** – strict mode for publishing or evaluation.  The validator
  treats warnings as errors and may refuse to load an invalid pack.  Use
  this mode to measure true playability rates.

All physics runs at a fixed 120 fps and a fixed timestep; no part of the
engine uses real time.  The engine exposes a deterministic automation API
via `window.__GAME.TEST` (see below) so that solvers and playtest agents can
press keys, advance the simulation and take snapshots without affecting
gameplay.

## Quickstart

To run the engine locally you only need a JSON pack file.  The loader
automatically reads `generated/pack.runtime.json`.  A minimal pack looks
like this:

```json
{
  "meta": { "name": "Demo Pack", "seed": 1234, "mode": "test" },
  "levels": [
    {
      "meta": { "name": "Level 1" },
      "spawn": { "x": 64, "y": 64 },
      "goal":  { "x": 512, "y": 64 },
  "platforms": [ { "x": 0, "y": 200, "w": 640, "h": 24 } ],
      "player": { "preset": "classic" }
    }
  ],
  "level": { ... identical to levels[0] for compatibility }
}
```

Place this file in `pipeline/generated/pack.runtime.json` and open
`index.html` in a browser or run the pipeline via a static server.  When the
player reaches the goal the engine will display “Goal reached!”; if
additional levels are present the scene will restart with the next one.

## Pack Schema

The pack is a JSON object with the following top‑level fields:

| Field       | Type    | Required | Description |
|------------|---------|----------|-------------|
| `meta`     | object  | ❌       | Metadata for the entire pack.  Recommended fields: `name` (string), `seed` (integer), `mode` (`"test"` or `"public"`), `controls` (see below). |
| `levels`   | array   | ✅       | Ordered list of levels.  Each level must contain at minimum a `spawn` and `goal`.  Multi‑level packs allow progression; the engine persists progress across levels. |
| `level`    | object  | ❌       | A convenience alias for the current level.  If present the engine will use this object instead of `levels[0]` when loading the first level. |
| `gdd`      | object  | ❌       | Optional game design document used by policy hooks. |

Each level object may contain the following fields:

| Field         | Type      | Required | Description |
|--------------|-----------|----------|-------------|
| `meta`       | object    | ❌       | Per‑level metadata.  At least `name` is recommended. |
| `spawn`      | object    | ✅       | The player start position `{ x, y }`.  If the spawn lies inside a kill zone the engine will snap the player just above it. |
| `goal`       | object    | ✅       | Coordinates of the goal door `{ x, y }`.  When the player overlaps this door the engine calls `onGoalReached()` and either loads the next level or ends the game. |
| `platforms`  | array     | ❌       | Rectangular static platforms `{ x, y, w, h }`.  A floor is automatically added if omitted. |
| `layoutIntents` | array | ❌ | High‑level layout patterns.  Each intent expands into one or more platform definitions before validation.  Currently supported intents are:
  - `staircase`: `{ "kind": "staircase", "steps": 5, "width": 80, "height": 40, "start": { "x": 0, "y": 300 } }` will place a diagonal staircase of `steps` platforms with the given dimensions starting at (`start.x`, `start.y`).
  - `gap`: `{ "kind": "gap", "left": 0, "y": 300, "platformWidth": 80, "gapWidth": 80 }` will create two platforms with a gap between them.  Use this to express simple pits without enumerating individual rectangles.
  Intents are processed only in test mode and ignored in public mode.  They are a convenience for generation and may be extended in the future. |
| `killZones`  | array     | ❌       | Rectangles that kill the player on overlap.  The engine respawns the player at the last checkpoint. |
| `checkpoints`| array     | ❌       | Rectangles that set the respawn point. |
| `doors`      | array     | ❌       | Door gates with `{ id, x, y, w, h }`.  Doors can be opened/closed/toggled via triggers. |
| `triggers`   | array     | ❌       | Rectangles that fire actions when the player overlaps them.  Each trigger has an `id`, a list of `targets` (door ids) and an `action` (`"open"`, `"close"`, `"toggle"`, `"unlockAbility"`, `"setFlag"`).  Use triggers to create puzzles and unlock mechanics. |
| `movers`     | array     | ❌       | Moving platforms.  See movers system below. |
| `enemies`    | array     | ❌       | Enemy definitions.  The default engine supports static, patrol and chase behaviours. |
| `collectibles` | array   | ❌       | Items such as coins.  When collected they increment the progress counters. |
| `player`     | object    | ❌       | Movement parameters.  You can specify a `preset` (see below) or override individual properties like `runSpeed`, `jumpSpeed`, `maxAirJumps`, and `abilities`.  See movement presets for details. |
| `physics`    | object    | ❌       | Overrides for the physics engine.  `engine` may be `"arcade"` (default) or `"matter"`.  `gravityY` sets the global gravity. |

Additional fields are ignored by the engine but preserved for external tools.

## Entities & Systems

The engine spawns and manages several types of entities.  Most are hidden
behind helper functions in `game_engine/entities`:

* **Player** – Spawned via `spawnPlayer(x, y, params)`.  The player sprite
  supports running, jumping, wall sliding and dashing.  Abilities can be
  unlocked at runtime via triggers.
* **Static Platform** – Spawned via `spawnStaticPlatform(x, y, w, h)`.  The
  player collides with these rectangular bodies.
* **Goal Door** – Spawned via `spawnGoalDoor(x, y)`.  Overlap triggers a
  goal event.  Assign `this.__goal` to the returned object if you need
  direct access.
* **Checkpoint** – Spawned via `spawnCheckpoint(x, y, w, h)`.  Updates the
  respawn point when touched.
* **Kill Zone** – Spawned via `spawnKillZone(x, y, w, h)`.  Causes the
  player to die and respawn when overlapped.
* **Door Gate** – Spawned via `spawnDoorGate(x, y, { width, height })`.
  Doors are inert until they are opened or closed by triggers.
* **Enemy** – Spawned via `spawnEnemy(type, x, y, opts)`.  Built‑in enemy
  types include `static` (stationary hazard), `patrol` (moves between
  bounds), and `chase` (follows the player).  You can add new behaviours via
  the modding API.
* **Collectible** – Spawned via `spawnCollectible(id, x, y, { w, h })`.  When
  collected they increment progress counters and disappear.

The engine has several systems that run every tick:

* **Movement System** – Handles player input (left/right/jump/dash),
  implements coyote time, jump buffering, variable jump height, double jump,
  dash, and wall slide/jump if the corresponding abilities are enabled.
* **Trigger System** – Checks the player against trigger rectangles and
  dispatches actions such as opening doors or unlocking abilities.
* **Respawn System** – Detects collisions with kill zones and enemies,
  respawns at the last checkpoint and increments the death counter.
* **Goal System** – Detects overlap with the goal door and emits a
  `goal_reached` event.  The scene listens for this event and calls
  `onGoalReached()` to progress.
* **Mover System** – Drives moving platforms along their paths using
  deterministic interpolation.  Standing on a mover carries the player.
* **Enemy System** – Updates enemy positions using finite state machines.
* **Collectible System** – Handles collection and removal of collectibles.

## Testing & Debugging Tools

When working in **test mode**, the engine offers several quality‑of‑life
features to help iterate on incomplete or procedurally generated
content:

* **Fallback floors:** If a level omits the `platforms` array entirely,
  the engine will insert a full‑width floor across the bottom of the
  viewport.  This ensures that early drafts of packs from LLMs still
  load and run without the player falling into a void.
* **Layout intents:** As described in the pack schema table, the
  optional `layoutIntents` array allows you to specify high‑level
  structures like `staircase` or `gap`.  These patterns are expanded
  into concrete platform definitions at runtime in test mode.  In
  public mode layout intents are ignored for stricter control.
* **Debug HUD:** You can enable a lightweight heads‑up display that
  shows the player’s position, velocity and the deterministic tick
  counter.  Set `engineConfig.debugHud = true` or append
  `?debugHud=1` (or `?debugHud=true`) to the URL.  The HUD also
  surfaces validation errors and warnings so you can quickly see what
  the validator flagged without checking the browser console.


## Movement & Abilities

Movement presets are defined in `game_engine/content/movementPresets.js`.
You can set `player.preset` to one of the following names or override
individual parameters:

| Preset       | Description |
|-------------|-------------|
| `classic`   | Basic run and jump with coyote time and jump buffer. |
| `dashy`     | Adds a dash ability (`dash`) that can be triggered while on
  the ground or in the air. |
| `doublejump`| Adds the ability to perform one extra jump while airborne. |
| `walljump`  | Enables wall slide and wall jump.  When the player is
  touching a wall and moving down they will slide slowly; pressing jump
  will launch them away from the wall. |

You can fine‑tune the jump feel by specifying `player.jump`:

```json
"player": {
  "preset": "dashy",
  "jump": {
    "mode": "variable",
    "holdMaxMs": 150,
    "cutGravityMul": 2.0,
    "fallGravityMul": 1.5,
    "bufferMs": 100,
    "coyoteMs": 80,
    "maxAirJumps": 1
  }
}
```

### Movement Preset Details

Each movement preset encapsulates a default set of values for run speed, jump strength and advanced jump behaviour.  The presets live in `game_engine/content/movementPresets.js` and are referenced via `player.preset`.  You can override individual fields by specifying them directly on the `player` object.  The built‑in presets are summarised below:

| Preset | runSpeed | jumpSpeed | maxAirJumps | Abilities | Jump settings (defaults) |
|-------|---------|-----------|-------------|-----------|---------------------------|
| **classic** | 360 px/s | 600 px/s | 0 | None | `mode: "variable"`, `holdMaxMs: 140`, `cutGravityMul: 2.0`, `fallGravityMul: 1.3`, `bufferMs: 120`, `coyoteMs: 90` |
| **dashy** | 360 px/s | 580 px/s | 0 | `dash` | `mode: "variable"`, `holdMaxMs: 120`, `cutGravityMul: 2.0`, `fallGravityMul: 1.4`, `bufferMs: 110`, `coyoteMs: 90` |
| **doublejump** | 340 px/s | 560 px/s | 1 | None | `mode: "variable"`, `holdMaxMs: 130`, `cutGravityMul: 2.0`, `fallGravityMul: 1.25`, `bufferMs: 120`, `coyoteMs: 100` |
| **wallslide** | 340 px/s | 560 px/s | 0 | `wallSlide` | `mode: "variable"`, `holdMaxMs: 140`, `cutGravityMul: 2.0`, `fallGravityMul: 1.35`, `bufferMs: 120`, `coyoteMs: 100` |

To tweak a preset you may supply one or more of the fields.  For example, to make the classic preset faster you could write:

```json
"player": {
  "preset": "classic",
  "runSpeed": 400,
  "jumpSpeed": 620,
  "tags": ["player"]
}
```

If no `preset` is provided the `player` object **must** include numeric `w` and `h` to define the hitbox.  Unknown keys on the player are ignored by the engine.

## Triggers & Actions

Triggers allow you to respond to the player reaching a location.  Each
trigger object has `x, y, w, h` plus:

* `targets` – array of door ids to act upon.
* `action` – one of `"open"`, `"close"`, `"toggle"`, `"unlockAbility"`,
  `"setFlag"`.  If you specify `"unlockAbility"` provide `ability` (e.g.,
  `"doubleJump"`).  If you specify `"setFlag"` provide `flag` and `value`.
* `durationMs` (optional) – time in milliseconds for a timed toggle.  The
  `TimedToggle` behaviour toggles its targets every `durationMs` while
  active.

You can register additional trigger actions via the modding API (see below).

## Tags & Interaction Policy

The engine uses **tags** to determine how entities interact with each other.  Tags are simple strings that you assign to objects in your level definitions via a `tags` array.  If you omit `tags` for an object the engine will assign sensible defaults: the player is tagged as `"player"`, static and moving platforms as `"solid"`, enemies as `"enemy"`, checkpoints as `"checkpoint"`, kill zones as `"hazard"` and the goal door as `"goal"`.  Custom entities default to `"custom"` unless you specify tags explicitly.

Interaction between tags is governed by an **interaction policy** consisting of two lists of rules:

* **collide** – rules that register physics colliders between two tags.  Colliders cause bodies to block each other (e.g. enemies walking on platforms).  Collide rules typically have no effects.
* **overlap** – rules that register physics overlaps between two tags.  When two tagged objects overlap the effects specified on the rule are executed (e.g. the player touching an enemy causes damage).

Each rule has an `id`, `a` and `b` specifying the tags, a numeric `priority` used to order rules deterministically, and an array of `effects`.  Effects are small actions that run immediately when the overlap occurs.  Supported effects include:

* `damage` – emits a damage event on the scene.  Use `amount` to control how much health is lost.
* `heal` – emits a heal event on the scene.  Use `amount` to control how much health is restored.
* `win` – calls `onGoalReached()` causing the level to complete.
* `destroyA`/`destroyB` – destroys the overlapping object A or B.

### Choosing a Policy

The pack’s `meta` object may include `interactionPolicyPreset` to pick one of the predefined policies in `game_engine/content/interactionPolicies.js`.  The default is `"classic_platformer"`, which collides enemies against solids and deals damage when the player touches an enemy while allowing enemies to be non‑blocking.  It also completes the level when the player touches the goal.  See `content/interactionPolicies.js` for full definitions.

### Overriding the Policy

You can customise the interaction policy by specifying `meta.policyOverrides`.  Overrides are objects with `add`, `replace` and `disable` arrays.  `add` entries append new rules; `replace` entries replace a rule with a matching `targetId`; `disable` entries remove a rule by id.  For example, to double enemy damage and disable enemy/enemy collisions in a level:

```json
"meta": {
  "interactionPolicyPreset": "classic_platformer",
  "policyOverrides": {
    "replace": [
      { "targetId": "player-enemy",
        "with": { "id": "player-enemy", "kind": "overlap", "a": "player", "b": "enemy", "priority": 100, "effects": [ { "action": "damage", "amount": 2 } ] } }
    ],
    "disable": [ "enemy-solid" ]
  }
}
```

When a policy override is present it is merged into the base policy deterministically: first disabled rules are removed, then replacements are applied, and finally additions are appended.  Unknown ids cause validation errors.

### Tagging Objects

To supply custom tags in your level definitions simply add a `tags` array.  For example, to create a friendly NPC that does not harm the player you might tag it as `"npc"` and then add a policy rule to heal on contact:

```json
"customEntities": [
  { "type": "NpcHealer", "x": 600, "y": 208, "amount": 4, "consumeSelf": true, "useKey": "KeyE", "tags": ["npc"] }
],
"meta": {
  "policyOverrides": {
    "add": [
      { "id": "player-npc", "kind": "overlap", "a": "player", "b": "npc", "priority": 150, "effects": [ { "action": "heal", "amount": 4 }, { "action": "destroyB" } ] }
    ]
  }
}
```

This rule heals the player by 4 HP when touching the NPC and then removes the NPC from the world.  Without such an override the default policy will ignore the tag entirely.


## Modding & Behaviours
The engine exposes a **modding registry** via
`game_engine/modding/registry.js`.  World modules can register new
entity types, behaviours, actions, per‑tick systems, HUD elements and
cutscenes.  These extensions run deterministically and within the
engine's sandbox.  Modules are loaded at runtime from the
`generated/` folder; see the next section for details.

Built‑in behaviours include:

* **TimedToggle** – Attach to a door to have it open and close every
  `periodMs`.  Provide `{ "name":"TimedToggle", "periodMs":1500 }` in
  the door's `behaviours` array.
* **Patrol** – Enemies move between `minX` and `maxX` bounds.  Provide
  `type:"patrol", minX, maxX, speed` in the enemy definition.
* **ChasePlayer** – Enemies move towards the player's x‑coordinate with
  constant speed while on screen.

To add new behaviours, entity types, actions or systems the LLM must
write a module into `generated/`.  A module exports a single
function `register(registry, adapter)` which is called during
loading.  Registration functions:

| Function | Purpose |
| -------- | ------- |
| `registry.registerBehaviour(name, factory)` | Attach per‑entity logic.  `factory(scene, entity, params)` returns a per‑tick callback. |
| `registry.registerAction(name, fn)` | Register a named action callable from triggers or code.  `fn(scene, params)` is invoked when the action runs. |
| `registry.registerSystem(name, spec)` | Register a global system with `init(scene, config)`, `step(scene)` and `dispose(scene)` hooks.  Systems can implement combat, health, inventory, cutscene management, etc. |
| `registry.registerHudElement(name, factory)` | Add a custom HUD element.  `factory(scene, adapter)` may return a per‑tick update callback. |
| `registry.registerEntityType(name, spec)` | Register a new entity factory.  `spec.factory(scene, adapter, params)` must return a GameObject.  Entity definitions can be spawned via the `level.entities` array. |
| `registry.registerCutscene(name, script)` | Register a cutscene script.  Cutscene execution must be implemented via a system (e.g., `CutsceneSystem`). |

Use `registry.runAction(name, scene, params)` to invoke a custom action
from trigger definitions or code.

Registered functions have no access to `window`, `document` or
Phaser internals; all interactions must go through the adapter and
registry.  Avoid reading global state or using real time.  See the
world modules section for a complete example.

## Sandbox API (Levels‑as‑Code)

Instead of data‑driven JSON levels you can specify `levels[i].impl` with a
module and export name.  The engine will `import()` the module in a
deterministic sandbox and call `build(scene, ctx)`.  The context `ctx`
contains:

* `rand()` / `randInt(a,b)` – Seeded pseudo‑random number generator.  Use
  these for procedural placement.  Never call `Math.random()`.
* `spawn(type, config)` – Spawn an entity by type name; types correspond
  to those in `entities/index.js`.
* `progress` – The current progress object (coins collected, deaths,
  abilities).
* `flags` – Persistent flags set by triggers.
* `abilities` – Unlocked abilities (e.g., `doubleJump: true`).

The sandbox forbids access to `window`, `document`, `Phaser` and real
time; any attempt to call them throws an error.  All loops must be
bounded; infinite or long‑running loops are rejected by the validator.

## Validation & Determinism

The engine validates packs on load.  In test mode it logs warnings and
attempts to continue with safe defaults; in public mode warnings become
errors.  Validation checks include:

* **Schema** – Required fields present and of correct type.
* **Values** – Coordinates and sizes are finite numbers; widths and heights
  are positive; ids are non‑empty and unique.
* **References** – Trigger targets refer to existing door ids; behaviours
  reference known names.
* **Range** – No platforms or doors extend beyond ±10000 units; kill zones
  cover only the intended space.

For deterministic behaviour the engine patches `Math.random()` with a
seeded PRNG in test mode.  Your code must **never call `Math.random()`** or
any time‑based API (`Date.now`, `performance.now`, `setTimeout` etc.).
Use `ctx.rand()` and rely on the fixed tick rate for timing.

## Programmable Input API

Automated playtesting and solvers can drive the engine via
`window.__GAME.TEST`.  Available methods:

* `press(sceneKey, action)` – Start pressing `left`, `right`, `jump` or
  `dash` on the specified scene (`"Level"` by default).
* `release(sceneKey, action)` – Release a previously pressed action.
* `clear(sceneKey)` – Release all actions.
* `step(sceneKey, count)` – Advance the game loop by `count` ticks.  Each
  tick is 1/120 s; advancing 120 ticks advances one second of game time.
* `snapshot(sceneKey)` – Returns a snapshot: `{ tick, position:{x,y},
  velocity:{x,y}, progress:{ coins,deaths,abilities } }`.
* `status()` – Returns the list of active scenes and their tick counts.

Use these methods to build deterministic solvers and to record metrics like
time‑to‑goal and deaths.

## Troubleshooting & Common Errors

* **Missing level object** – The pack must contain either `level` or a
  non‑empty `levels[]` array.  If none are found the engine will pause
  immediately and show an error message.
* **Cannot read properties of undefined (reading 'meta')** – This occurs
  when `pack.level` is undefined.  Include a `level` field or set
  `pack.level = pack.levels[0]`.
* **Duplicate door id** – All door ids across all levels must be unique.  Use
  a consistent naming scheme (e.g., `doorA`, `doorB`).
* **Trigger targets unknown** – A trigger references a door id that does
  not exist.  Fix the id or remove the trigger.
* **Math.random() is disabled in test mode** – Use the seeded RNG
  (`ctx.rand()`) in your code.  Internal engine uses a seeded PRNG.

## Rule Presets and Overrides

Rule presets offer a quick way to configure common gameplay archetypes
without writing custom systems.  Set `pack.meta.rulesPreset` to one of
the names defined in `game_engine/content/rulePresets.js` and the
engine will automatically merge its suggestions into
`pack.meta.systems` and `pack.meta.hud`.  Presets are **suggestions**
only; you can override or extend them by defining your own
`meta.systems` array or loading world modules.  Current presets include:

| Preset              | Systems & HUD                                     |
|--------------------|----------------------------------------------------|
| `classic_mario`    | No health bar; one‑hit kills; lives not yet built. |
| `metroidvania_health` | Adds `HealthSystem` with 6 HP and a `HealthBar` HUD. |
| `one_hit_hero`     | Sets max health to 1; includes `HealthBar`.        |
| `soulslite`        | Health bar with 6 HP; no extra lives.              |

Example:

```json
"meta": {
  "rulesPreset": "metroidvania_health",
  "name": "My Game",
  "seed": 4321,
  "mode": "test"
}
```

This will cause the engine to load the built‑in `HealthSystem` and
`HealthBar` HUD element.  You can still add your own systems or
override the configuration via `meta.systems`.

## World Modules & Custom Extensions

World modules allow LLMs to extend the engine from the `generated/`
directory without modifying engine code.  A module is a JavaScript
file that exports a single `register(registry, adapter)` function.  At
startup the engine will import each path listed in
`pack.meta.worldModules`, then after the physics adapter is created it
invokes each module’s `register` function with the registry and the
current adapter.  Within `register(registry, adapter)` you can:

* **Register new behaviours** via `registry.registerBehaviour(name,
  factory)`.  The factory receives `(scene, entity, params)` and
  returns a per‑tick function.  Use behaviours for things like
  bounce pads, timed switches, or AI patterns.
* **Register new actions** via `registry.registerAction(name, fn)`.
  Actions can be invoked from triggers or other scripts.  For
  example, a `DamagePlayer` action can emit a `'damage'` event to
  reduce health.
* **Register new systems** via `registry.registerSystem(name, spec)`.
  Systems have `init(scene, config)`, `step(scene)` and `dispose()`
  hooks.  Use systems to implement health bars, combat, inventory,
  cutscene managers, weather patterns, etc.
* **Register new HUD elements** via `registry.registerHudElement(name,
  factory)`.  HUD factories run once after the built‑in HUD is
  created and may return an update callback.  Use HUD elements for
  health bars, ammo counters, timers, ability icons, etc.
* **Register new entity types** via `registry.registerEntityType(name,
  spec)`.  Supply a factory that returns a GameObject.  Level
  definitions can then spawn these via the `entities` array.
* **Register cutscenes** via `registry.registerCutscene(name,
  script)`.  Combine this with a `CutsceneSystem` to run
  interactive story sequences.

To load world modules, list their relative paths (from the
`generated/` folder) in `pack.meta.worldModules`:

```json
"meta": {
  "worldModules": [
    "systems/health.js",
    "behaviours/bouncePad.js",
    "entities/npcHealer.js",
    "actions/healthRefill.js"
  ]
}
```

Each module may register any combination of systems, entities,
behaviours, actions, HUD elements and cutscenes.  All registration
happens before the level is instantiated.  Note that world modules
cannot access engine internals; they must use the registry and the
adapter for safe interactions.  Loops must be bounded, and
randomness must come from `ctx.rand()`.

## Custom HUD & Cutscenes

You can add your own HUD elements via world modules.  Use
`registry.registerHudElement(name, factory)`.  Factories receive the
scene and adapter and may return a per‑tick update function.  Built‑in
elements include `HealthBar`, which displays `scene.__health.current` and
`scene.__health.max` at a fixed screen position.  You can spawn
additional bars or icons as needed:

```js
export function register(registry, adapter) {
  registry.registerHudElement('AmmoCounter', (scene, adapter) => {
    const label = scene.add.text(8, 24, '', { fontSize:'12px', color:'#66ff66' });
    label.setScrollFactor(0);
    return () => {
      const ammo = scene.__ammo ?? 0;
      label.text = `Ammo: ${ammo}`;
    };
  });
}
```

Cutscenes can be implemented by combining `registry.registerCutscene()` with
a custom `CutsceneSystem` registered via `registry.registerSystem()`.  A
cutscene script is an arbitrary object that your system interprets to
display dialogs, pan the camera, spawn temporary actors, etc.  See
`docs/extras.md` for an example.

## Asset Loading & Fallbacks

The engine supports loading external assets (images, audio, atlases)
from the `generated/assets/` directory.  Specify an array
`pack.meta.assets` with objects like `{ key:'npcSprite', src:'npc.png',
type:'image' }`.  Supported types are `image`, `audio` and `atlas`
(requires a `.json` file).  Assets must be present in
`generated/assets/`.  If an asset is missing the engine will log a
warning and continue; entities that expect a sprite will fall back to
simple coloured rectangles or circles.  This allows LLMs to describe
sprites symbolically while still producing playable levels.

Example:

```json
"meta": {
  "assets": [
    { "key": "hero", "src": "hero.png", "type": "image" },
    { "key": "coin", "src": "coin.png" }
  ]
}
```

Entities can reference these assets via their own definitions (e.g.,
`{ type:'NpcHealer', x:100, y:100, sprite:'hero' }`) provided the
factory uses the adapter to create a sprite using the key.

---

This completes the engine documentation.  See `docs/extras.md` for
examples and extended reference material.  For pipeline orchestration
and agent prompts, consult the files in `docs/prompts/`.

## Pack Schema Reference

This section defines the **canonical pack schema** used by the engine.  A pack is a JSON object with specific fields and constraints.  Use this as a contract when generating packs programmatically.

### Top‑level fields

| Field | Type | Required | Description |
|------|------|----------|-------------|
| `meta` | object | ✅ | Metadata for the entire pack.  Must include at least `name` (string), `seed` (integer) and `mode` (`"test"` or `"public"`).  Optional: `controls`, `rulesPreset`, `interactionPolicyPreset`, `policyOverrides`, `worldModules`, `systems`, `gdd`. |
| `levels` | array | ✅ | Ordered list of level objects.  Each level must contain at minimum a `spawn` and `goal`. |
| `level` | object | ❌ | Convenience alias for the first level.  If provided, the engine loads this instead of `levels[0]`.  Use `{ "__use": "levels[0]" }` when referencing the first level. |
| `gdd` | object | ❌ | Optional game design document used by pipeline policies.  Ignored by the engine. |

The `meta` object may include the following properties:

| Meta field | Type | Description |
|-----------|------|-------------|
| `name` | string | Human‑friendly title of the game. |
| `seed` | integer | Seed for the deterministic RNG. |
| `mode` | string | Either `"test"` (warnings continue) or `"public"` (strict validation). |
| `controls` | object | Maps actions (`left`, `right`, `jump`, `dash`) to arrays of key codes.  If omitted, defaults are applied. |
| `rulesPreset` | string | Name of a preset from `rulePresets.js` to merge default systems and HUD elements. |
| `interactionPolicyPreset` | string | Name of a policy from `content/interactionPolicies.js`.  Defaults to `"classic_platformer"`. |
| `policyOverrides` | object | An object with optional `add`, `replace` and `disable` arrays.  See *Interaction Policy Specification* below. |
| `worldModules` | array of strings | Relative paths to custom modules under `generated/` that register new entities, behaviours or systems. |
| `systems` | array | Additional systems to initialise.  Each entry is `{ name: string, config: object }`. |

### Level fields

Each level object has the following fields.  Only `spawn` and `goal` are strictly required; the validator will insert a default floor if no platforms are provided.  Unknown fields are ignored but preserved for tooling.

| Field | Type | Required | Description |
|------|------|----------|-------------|
| `meta` | object | ❌ | Per‑level metadata.  Should include `name`. |
| `spawn` | object | ✅ | Player start position `{ x:number, y:number }`. |
| `goal` | object | ✅ | Goal door `{ x:number, y:number, w?:number, h?:number }`.  Width and height default to engine values if omitted. |
| `platforms` | array | ❌ | Static rectangular platforms.  Each element is `{ x:number, y:number, w:number, h:number, tags?:string[], behaviours?:[...] }`.  If omitted entirely, the validator inserts a default ground at `y=200`.  Default tag: `"solid"`. |
| `killZones` | array | ❌ | Hazardous rectangles `{ x,y,w,h }`.  Contact kills the player.  Default tag: `"hazard"`. |
| `checkpoints` | array | ❌ | Rectangles `{ x,y,w,h }` that update the respawn point.  Default tag: `"checkpoint"`. |
| `doors` | array | ❌ | Door gates `{ id:string, x,y,w,h }`.  Doors are inert until a trigger opens or closes them. |
| `triggers` | array | ❌ | Regions that fire actions when overlapped by the player.  `{ x,y,w,h, targets:[doorId], action:string, durationMs?:number }`.  `action` must be one of `"open"`, `"close"`, `"toggle"`, `"unlockAbility"`, `"setFlag"`. |
| `movers` | array | ❌ | Moving platforms.  Each mover is `{ id:string, x,y,w,h, path:[{x,y},...], speed:number }`.  Movers carry players and enemies while remaining immovable. |
| `enemies` | array | ❌ | Enemy definitions.  Required fields: `type:string` (`"static"|"patrol"|"chase"`), `x`, `y`, `w`, `h`.  Optional: `opts` for behaviour parameters.  Default tag: `"enemy"`. |
| `collectibles` | array | ❌ | Collectible items `{ id:string, x,y,w,h }`.  On overlap they increment counters and disappear. |
| `customEntities` | array | ❌ | Entities defined by world modules.  Each entry must include `type` and at minimum `x` and `y`.  Additional parameters depend on the module.  You can optionally supply a `tags` array.  If omitted, the default tag is `"custom"`. |
| `player` | object | ❌ | Player configuration.  If provided, it must either define a `preset` (string) or numeric `width` and `height`.  You may override preset values such as `runSpeed`, `jumpSpeed`, `gravityY`, `abilities`, and `jump` settings.  Unknown keys are ignored. |
| `physics` | object | ❌ | Physics overrides.  Supported fields: `engine` (`"arcade"` or `"matter"`), `gravityY` (number). |

Validation enforces that all numeric fields (`x`, `y`, `w`, `h`, `speed`, `durationMs`, etc.) are finite and that sizes are positive.  Missing critical fields (spawn, goal) or non‑numeric sizes cause fatal errors in public mode.

### Built‑in Entities

| Entity type | Required fields | Optional fields | Default tags | Notes |
|-------------|----------------|----------------|-------------|-------|
| **StaticPlatform** | `x`, `y`, `w`, `h` | `tags`, `behaviours` | `"solid"` | Rectangular floor/wall.  Players and enemies collide with solids. |
| **Mover** (moving platform) | `id`, `x`, `y`, `w`, `h`, `path[]`, `speed` | `tags` | `"solid"` | Moves between waypoints.  Platforms remain immovable (they carry objects but do not respond to forces). |
| **GoalDoor** | `x`, `y` | `w`, `h`, `tags` | `"goal"` | Overlap triggers the win condition.  Width and height default to 28×42. |
| **Checkpoint** | `x`, `y`, `w`, `h` | `tags` | `"checkpoint"` | Updates respawn point on contact. |
| **KillZone** | `x`, `y`, `w`, `h` | `tags` | `"hazard"` | Kills the player when overlapped.  Uses overlap rules; does not block. |
| **DoorGate** | `id`, `x`, `y`, `w`, `h` | `tags` | – | Controlled by triggers.  Doors are closed by default. |
| **Enemy** | `type`, `x`, `y`, `w`, `h` | `opts`, `tags` | `"enemy"` | Built‑in types: `static` (stationary), `patrol` (moves between `opts.left` and `opts.right`), `chase` (follows the player within `opts.range`).  Custom enemy types can be registered via modules. |
| **Trigger** | `x`, `y`, `w`, `h`, `targets[]`, `action` | `durationMs` | – | Invokes an action on the specified doors or flag when overlapped by the player. |
| **Collectible** | `id`, `x`, `y`, `w`, `h` | `tags` | `"collectible"` | Increments counters (e.g. coins). |
| **Custom Entity** | `type`, `x`, `y` | any module‑specific fields, `tags` | `"custom"` | Entities provided by world modules.  Must register a factory via `registerEntityType`. |


## Player Movement Presets Reference

Movement presets define default values for the player’s speed, jump and abilities.  You can select a preset via `player.preset` and override individual fields.  If you do not provide a preset, you must specify numeric `width` (`w`) and `height` (`h`).

| Preset | runSpeed | jumpSpeed | width × height | gravityY | maxAirJumps | Abilities | Default jump settings |
|-------|---------|-----------|----------------|----------|-------------|-----------|------------------------|
| **classic** | `360` | `600` | `24 × 32` | `1300` | `0` | None | `mode: "variable"`, `holdMaxMs: 140`, `cutGravityMul: 2.0`, `fallGravityMul: 1.3`, `bufferMs: 120`, `coyoteMs: 90` |
| **dashy** | `360` | `580` | `24 × 32` | `1300` | `0` | `dash` | Same as classic except `holdMaxMs: 120`, `fallGravityMul: 1.4`, `bufferMs: 110` |
| **doublejump** | `340` | `560` | `24 × 32` | `1300` | `1` | None | `mode: "variable"`, `holdMaxMs: 130`, `cutGravityMul: 2.0`, `fallGravityMul: 1.25`, `bufferMs: 120`, `coyoteMs: 100` |
| **wallslide** | `340` | `560` | `24 × 32` | `1300` | `0` | `wallSlide` | Same jump settings as classic except `fallGravityMul: 1.35` |

You may override any of these numeric fields directly on the `player` object.  Unknown keys are ignored.  For example:

```json
"player": {
  "preset": "classic",
  "runSpeed": 400,
  "jumpSpeed": 620,
  "gravityY": 1400,
  "abilities": ["doubleJump"]
}
```


## Interaction Policy Specification

The **interaction policy** controls how tagged entities interact.  Policies live in `game_engine/content/interactionPolicies.js` and are selected via `meta.interactionPolicyPreset`.  A policy is an object with two arrays: `collide` and `overlap`.  Each entry is a **rule** with the structure:

```json
{
  "id": "player-enemy",
  "kind": "overlap",    // "collide" or "overlap"
  "a": "player",        // tag name on object A
  "b": "enemy",         // tag name on object B
  "priority": 100,        // lower numbers run first
  "effects": [           // effects to apply when the overlap occurs
    { "action": "damage", "amount": 1 }
  ]
}
```

### Effects

Effects are small actions that run when an overlap occurs:

| Action | Parameters | Behaviour |
|-------|-----------|-----------|
| `damage` | `amount` (number) | Emits a damage event on the scene.  The health system listens for this and reduces the player’s health. |
| `heal` | `amount` (number) | Emits a heal event, restoring health. |
| `win` | – | Calls `onGoalReached()` causing the level to complete. |
| `destroyA` | – | Destroys the overlapping object A. |
| `destroyB` | – | Destroys the overlapping object B. |

You may register additional actions via the modding API and use them in policies.

### Base presets

`content/interactionPolicies.js` defines built‑in policies.  The default `classic_platformer` contains:

```json
{
  "collide": [ { "id": "enemy-solid", "a": "enemy", "b": "solid", "priority": 100, "effects": [] } ],
  "overlap": [
    { "id": "player-enemy", "a": "player", "b": "enemy", "priority": 100, "effects": [ { "action": "damage", "amount": 1 } ] },
    { "id": "player-goal",  "a": "player", "b": "goal",  "priority": 100, "effects": [ { "action": "win" } ] }
  ]
}
```

### Policy overrides

Packs may extend or modify the base policy via `meta.policyOverrides`:

| Key | Description |
|----|-------------|
| `add` | Array of rules to append.  Each rule must specify `id`, `kind`, `a`, `b` and optionally `priority` and `effects`. |
| `replace` | Array of replacements.  Each entry is `{ "targetId": string, "with": rule }`.  The rule in `with` must have `id` and `kind`. |
| `disable` | Array of rule ids to remove from the base policy. |

Rules are merged deterministically: disables are applied first, then replacements, then additions.  Unknown ids cause validation errors.

### Tagging guidelines

Assign tags via a `tags` array on an entity definition.  If omitted, the engine assigns sensible defaults:

- Player → `"player"`
- Platforms & movers → `"solid"`
- Enemies → `"enemy"`
- Kill zones → `"hazard"`
- Goal → `"goal"`
- Checkpoints → `"checkpoint"`
- Custom entities → `"custom"`

Use tags to categorise new entities and control interactions via policies.  For instance, to create a friendly healer NPC, tag it `"npc"` and add a policy rule that heals the player on contact:

```json
"customEntities": [
  { "type": "NpcHealer", "x": 600, "y": 208, "tags": ["npc"], "amount": 4, "consumeSelf": true, "useKey": "KeyE" }
],
"meta": {
  "policyOverrides": {
    "add": [
      { "id": "player-npc", "kind": "overlap", "a": "player", "b": "npc", "priority": 150, "effects": [ { "action": "heal", "amount": 4 }, { "action": "destroyB" } ] }
    ]
  }
}
```

## Modding API Reference

World modules register new behaviours, entities, actions, systems, HUD elements and cutscenes via the **modding registry**.  Modules live under `generated/` and must export a single function `register(registry, adapter)`.

### registerEntityType(name, factory)

Register a new entity type.  `factory(scene, adapter, params)` must return a Phaser GameObject.  Use `adapter` methods (`addStaticRect`, `addDynamicRect`, etc.) to create bodies.  Example:

```js
// generated/entities/spikePlatform.js
export function register(registry, adapter) {
  registry.registerEntityType('SpikePlatform', {
    factory(scene, adapter, cfg) {
      const rect = adapter.addStaticRect(cfg.x, cfg.y, cfg.w, cfg.h, 'spike', 0xff4444);
      // Tag as both solid and hazard
      rect.__tags = new Set(['solid','hazard']);
      return rect;
    }
  });
}
```

### registerBehaviour(name, factory)

Attach per‑entity logic.  `factory(scene, entity, params)` returns a callback that runs every tick.  Use behaviours for bounce pads, timed switches, or AI patterns.

### registerAction(name, fn)

Create a named action callable from triggers or code.  `fn(scene, params)` runs when invoked.  Use this to implement `HealPlayer`, `DamagePlayer`, `ToggleVisibility`, etc.

### registerSystem(name, spec)

Register a global system with `init(scene, config)`, `step(scene)` and `dispose(scene)` hooks.  Systems run every tick.  Examples include combat, inventory and cutscene managers.

### registerHudElement(name, factory)

Add a custom HUD element.  `factory(scene, adapter)` may return a per‑tick callback.  Use to draw gauges, timers, ability icons, etc.

### registerCutscene(name, script)

Register a cutscene script.  Cutscenes must be orchestrated by a separate system (e.g., `CutsceneSystem`) and triggered by events.


## Running, Validation & Testing

To test your pack locally:

1. **Serve** the `pipeline/` directory using a static server (e.g. `python -m http.server`) or by opening `index.html` directly in a modern browser.  The loader reads `generated/pack.runtime.json` by default.
2. **Choose test/public mode** via `pack.meta.mode` or the `?testMode=1` query parameter.  In test mode, validation warnings are logged and the engine attempts to continue.  In public mode, warnings become fatal errors.
3. **Observe validation output** in the browser console.  Fatal errors show as `[ENGINE ERROR] …` and prevent loading.  Warnings show as `[ENGINE WARN] …` when in test mode.
4. Use the programmable testing API via `window.__GAME.TEST` to automate playtesting: `press(sceneKey, action)`, `release(sceneKey, action)`, `clear(sceneKey)`, `step(sceneKey, n)`, `snapshot(sceneKey)`, `status()`.

Validation checks include:

- Required fields present and of correct type.
- Finite numbers for all coordinates and sizes.
- Positive widths and heights.
- Unique ids for doors and movers.
- Trigger targets refer to existing door ids.
- Unknown tags or effect names in policies cause fatal errors.
- No unbounded loops or calls to `Math.random()` in sandbox code.

In public mode, any warning (e.g. missing sizes) halts loading.  In test mode, the engine applies safe fallbacks (e.g., inserts a ground or clamps invalid values) and logs a warning.

## Pack Schema Reference (Detailed)

This section formalises the contract for every part of a pack.  The engine
expects packs to conform exactly to this schema; unknown keys are ignored
but missing required keys produce validation errors.  All coordinates and
sizes are **pixels** measured from the top‑left origin (`0,0`).

### Top‑level Pack

| Field | Type | Required | Notes |
|------|------|----------|-------|
| `meta` | object | ✅ | Metadata for the pack.  See below. |
| `levels` | array of level | ✅ | Ordered list of levels.  Each level must contain at least one platform. |
| `level` | object | ❌ | If present, acts as an alias for the current level.  Should be identical to `levels[0]`. |
| `gdd` | object | ❌ | Optional design document, ignored by the engine. |

#### `meta` fields

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `name` | string | ✅ | – | Human‑readable title. |
| `seed` | integer | ✅ | – | Seed for the deterministic RNG. |
| `mode` | string | ❌ | `"test"` | `"test"` or `"public"`.  `public` treats warnings as fatal errors. |
| `controls` | object | ❌ | default key bindings | Maps actions (`left`, `right`, `jump`, `dash`) to arrays of keyboard codes (e.g. `["ArrowLeft","KeyA"]`). |
| `rulesPreset` | string | ❌ | – | Name of a rule preset (see Rule Presets section).  Suggests systems and HUD elements to load. |
| `interactionPolicyPreset` | string | ❌ | `"classic_platformer"` | Base interaction policy controlling collisions and overlaps between tags. |
| `policyOverrides` | object | ❌ | – | Contains `add`, `replace` and `disable` arrays to modify the chosen interaction policy. |
| `worldModules` | array of strings | ❌ | – | List of world module paths to import from `generated/`.  Modules register custom entity types, behaviours, actions, systems, HUD elements or cutscenes. |
| `systems` | array of objects | ❌ | – | Additional systems to initialise.  Each entry `{ "name": "SystemName", "config": {...} }` passes config to `registerSystem`. |
| `hud` | array of objects | ❌ | – | Additional HUD elements to initialise. |

### Level Object

| Field | Type | Required | Notes |
|------|------|----------|-------|
| `meta` | object | ❌ | Optional per‑level metadata (e.g., `name`). |
| `spawn` | { x:number, y:number } | ✅ | Player spawn point.  Must be finite numbers. |
| `goal` | { x:number, y:number, w:number, h:number } | ✅ | Goal door rectangle.  Width and height must be positive. |
| `platforms` | array of platform | ❌ | Static rectangular bodies the player stands on.  At least one is required; otherwise the validator inserts a floor in test mode. |
| `killZones` | array of killZone | ❌ | Rectangles that kill the player on overlap. |
| `checkpoints` | array of checkpoint | ❌ | Rectangles that update the respawn location when touched. |
| `doors` | array of door | ❌ | Door gates controlled by triggers.  Each door has a unique `id` within the level. |
| `triggers` | array of trigger | ❌ | Regions that fire actions when the player overlaps them. |
| `movers` | array of mover | ❌ | Moving platforms with a path and speed. |
| `enemies` | array of enemy | ❌ | Enemy instances.  Each entry must specify a behaviour or preset. |
| `collectibles` | array of collectible | ❌ | Items that increment counters when collected. |
| `customEntities` | array of custom | ❌ | Entities spawned via `registerEntityType`. |
| `player` | object | ❌ | Player configuration.  Either specify `preset` or numeric `w` and `h`.  Additional movement fields may override preset defaults. |
| `physics` | object | ❌ | Per‑level physics overrides.  Fields: `engine` (`"arcade"` or `"matter"`), `gravityY` (number). |
| `impl` | { module:string, export:string } | ❌ | Use a procedural module instead of declarative definitions.  See Sandbox API section. |
| `flags` | object | ❌ | Persistent flags initial values. |

### Entity Definitions

The following tables describe each built‑in entity type.  You may spawn these via JSON or via the sandbox API by their type name.

#### Platform

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `x` | number | ✅ | – | X coordinate of top‑left corner. |
| `y` | number | ✅ | – | Y coordinate of top‑left corner. |
| `w` | number | ✅ | – | Width in pixels.  Must be > 0. |
| `h` | number | ✅ | – | Height in pixels.  Must be > 0. |
| `tags` | array of strings | ❌ | `[ "solid" ]` | Tags used by the interaction policy. |
| `behaviours` | array of objects | ❌ | – | List of behaviours to attach.  Each entry `{ "name": string, ...params }`. |

#### Kill Zone

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `x` | number | ✅ | – | Top‑left X. |
| `y` | number | ✅ | – | Top‑left Y. |
| `w` | number | ✅ | – | Width (> 0). |
| `h` | number | ✅ | – | Height (> 0). |
| `tags` | array of strings | ❌ | `[ "hazard" ]` | Tags controlling overlaps. |

Kill zones never collide; they only overlap with players and enemies.

#### Checkpoint

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `x` | number | ✅ | – | X coordinate. |
| `y` | number | ✅ | – | Y coordinate. |
| `w` | number | ✅ | – | Width. |
| `h` | number | ✅ | – | Height. |
| `tags` | array of strings | ❌ | `[ "checkpoint" ]` | Tags controlling interactions. |

Checkpoints update the respawn point when touched.

#### Door (Goal & Gate)

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `id` | string | ✅ | – | Unique identifier used by triggers. |
| `x` | number | ✅ | – | Top‑left X. |
| `y` | number | ✅ | – | Top‑left Y. |
| `w` | number | ✅ | – | Width. |
| `h` | number | ✅ | – | Height. |
| `tags` | array of strings | ❌ | For goal: `[ "goal" ]`; for gates: `[ "door" ]` | Tags used by policy.  Goal doors should have `"goal"` so that default policies detect wins. |
| `behaviours` | array | ❌ | – | Behaviours attached to doors (e.g. TimedToggle). |

Use goal doors for level completion; use gate doors to be opened/toggled via triggers.

#### Trigger

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `x` | number | ✅ | – | X coordinate. |
| `y` | number | ✅ | – | Y coordinate. |
| `w` | number | ✅ | – | Width. |
| `h` | number | ✅ | – | Height. |
| `targets` | array of strings | ✅ | – | Door ids affected by the action. |
| `action` | string | ✅ | – | `"open"`, `"close"`, `"toggle"`, `"unlockAbility"`, `"setFlag"`, or any registered custom action name. |
| `ability` | string | Required when action=`"unlockAbility"` | – | Ability to unlock (e.g., `"doubleJump"`). |
| `flag` | string | Required when action=`"setFlag"` | – | Name of persistent flag. |
| `value` | any | Required when action=`"setFlag"` | – | Value to assign to the flag. |
| `durationMs` | number | Optional | – | For timed toggles; number of milliseconds to keep the door in its toggled state. |
| `tags` | array | ❌ | `[ "trigger" ]` | Tag used by policy. |

Triggers emit actions when the player overlaps them; they do not block movement.

#### Mover (Moving Platform)

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `id` | string | ✅ | – | Unique identifier for the mover. |
| `x` | number | ✅ | – | Starting X. |
| `y` | number | ✅ | – | Starting Y. |
| `w` | number | ✅ | – | Width. |
| `h` | number | ✅ | – | Height. |
| `path` | array of { x:number, y:number } | ✅ | – | Sequence of waypoints to move through.  The mover loops through waypoints. |
| `speed` | number | ✅ | – | Movement speed in pixels per second. |
| `tags` | array | ❌ | `[ "solid" ]` | Tags controlling collisions (players stand on movers). |
| `behaviours` | array | ❌ | – | Additional behaviours. |

Movers carry players and enemies standing on them; they never fall due to gravity.

#### Enemy

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `type` | string | ✅ | – | `"static"`, `"patrol"`, `"chase"` or a registered behaviour name. |
| `x` | number | ✅ | – | X position. |
| `y` | number | ✅ | – | Y position. |
| `w` | number | ✅ | – | Width (hitbox). |
| `h` | number | ✅ | – | Height. |
| `opts` | object | ✅ for patrol & chase | – | Behaviour options.  `patrol` needs `minX`, `maxX`, `speed`; `chase` needs `speed`. |
| `tags` | array | ❌ | `[ "enemy" ]` | Tags for policy. |

Enemies may attach additional behaviours via the `behaviours` array (e.g., `TimedToggle`, `Patrol`).

#### Collectible

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `id` | string | ✅ | – | Unique identifier; stored in `progress` on pickup. |
| `x` | number | ✅ | – | X coordinate. |
| `y` | number | ✅ | – | Y coordinate. |
| `w` | number | ✅ | 16 | Width. |
| `h` | number | ✅ | 16 | Height. |
| `tags` | array | ❌ | `[ "collectible" ]` | Tags controlling interactions. |

Collectibles disappear on pickup and increment the `coins` counter in `progress`.

#### Custom Entity

To spawn an entity defined by a world module, add an entry to `customEntities`:

| Field | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| `type` | string | ✅ | – | Name registered via `registerEntityType`. |
| `x` | number | ✅ | – | X coordinate. |
| `y` | number | ✅ | – | Y coordinate. |
| `tags` | array | ❌ | `[ "custom" ]` | Tags for interaction policy. |
| other fields | any | ❌ | – | Passed verbatim to the module’s factory. |

Custom entities can be used to spawn NPCs, pickups, traps or UI elements.

### Player Object

The player must specify **either** a movement `preset` or explicit numeric `w` and `h` fields.  Movement presets are defined in `movementPresets.js` (see Movement Preset Details).  The following fields may be provided on the player to override preset defaults:

| Field | Type | Description |
|------|------|-------------|
| `preset` | string | Name of a built‑in preset (`classic`, `dashy`, `doublejump`, `wallslide`, etc.). |
| `x`,`y` | number | Starting coordinates (for levels‑as‑code these are provided via `spawn`). |
| `w`,`h` | number | Hitbox size.  Required if no preset. |
| `runSpeed` | number | Horizontal movement speed (pixels per second). |
| `jumpSpeed` | number | Initial vertical velocity on jump. |
| `maxAirJumps` | integer | Number of extra jumps allowed mid‑air. |
| `abilities` | object | Flags controlling abilities (`dash`, `doubleJump`, `wallSlide`, `wallJump`).  Boolean values; preset sets defaults. |
| `jump` | object | Advanced jump settings: `mode` (`"variable"` or `"fixed"`), `holdMaxMs`, `cutGravityMul`, `fallGravityMul`, `bufferMs`, `coyoteMs`. |
| `tags` | array | Custom tags; defaults to `[ "player" ]`. |

Unknown keys on the player object are ignored with a warning.

## Interaction Policy Specification

An **interaction policy** is a declarative list of rules that determines how tagged entities interact.  It consists of `collide` rules (blocking) and `overlap` rules (non‑blocking).  Rules apply globally within a level; ordering and merge behaviour are deterministic.

### Rule structure

Each rule is an object with the following fields:

| Field | Type | Required | Description |
|------|------|----------|-------------|
| `id` | string | ✅ | Unique identifier used for replacement and disable operations. |
| `kind` | string | ✅ | `"collide"` or `"overlap"`. |
| `a` | string | ✅ | Tag name of the first party. |
| `b` | string | ✅ | Tag name of the second party. |
| `priority` | number | ✅ | Determines evaluation order; lower numbers run first.  Ties break lexicographically on `id` and then `a:b`. |
| `effects` | array | ✅ for `overlap` | List of effect objects.  Ignored for `collide` rules. |

### Effects

Effects describe what happens when two entities overlap.  Each effect has an `action` and optional parameters.  The built‑in actions are:

| Action | Parameters | Description |
|-------|-----------|-------------|
| `damage` | `{ amount:number }` | Emits a `damage` event on the scene.  The scene’s health system decrements health by `amount`. |
| `heal` | `{ amount:number }` | Emits a `heal` event.  The health system restores health by `amount`. |
| `win` | `{}` | Invokes `onGoalReached()`, marking the level as complete. |
| `destroyA` | `{}` | Immediately destroys the object tagged as `a`. |
| `destroyB` | `{}` | Immediately destroys the object tagged as `b`. |

Custom effects can be registered as actions via the modding API (`registerAction`) and then referenced by their names.

### Choosing and overriding policies

Set `meta.interactionPolicyPreset` to choose one of the presets defined in `game_engine/content/interactionPolicies.js`.  The default policy, `classic_platformer`, typically:

* Collides enemies with solids (`enemy` vs `solid`) so that they walk on platforms.
* Collides players with solids (`player` vs `solid`) so that the player stands on platforms.
* Overlaps player and enemy (`player` vs `enemy`) and applies `{ action:"damage", amount:1 }`.
* Overlaps player and goal (`player` vs `goal`) and applies `{ action:"win" }`.

Use `meta.policyOverrides` to add, replace or remove rules.  See the Tagging guidelines earlier for an example.

### Validation

Unknown tags, actions, or rule ids produce fatal errors.  Duplicate rule ids are not allowed.  Rules must specify all fields.  Policies are merged deterministically at load time.

## Coordinate System & Spawn Positioning

All objects in the arcade adapter use **top‑left coordinates**.  When you specify `x` and `y` for a platform, mover, enemy or trigger, those numbers refer to the **top‑left corner** of the object's axis‑aligned bounding box.  The physics engine then creates a body centered at `(x + w/2, y + h/2)` and sized `(w, h)`.  This means that if you want an object to appear at the bottom of another, you must account for its height:

```
// Place a 16×16 collectible centered on top of a 32‑pixel‑tall platform at (px, py):
collectible.x = px + (platform.w - collectible.w) / 2
collectible.y = py - collectible.h    // because y measures downwards
```

The player spawn position follows the same convention: `spawn.x` and `spawn.y` are the top‑left of the player's hitbox.  If you need to align the **feet** of the player to a platform edge, subtract the player's height from the y coordinate.

### Mathematical considerations

* **Centre vs. bottom:**  
  For any rectangle with top‑left `(x,y)` and size `(w,h)`, the centre is `(x + w/2, y + h/2)` and the bottom centre is `(x + w/2, y + h)`.  
  Use these formulas when calculating overlaps, camera focus or procedural placement.

* **Grid alignment:**  
  Keep positions snapped to a grid (e.g. 8 or 16 pixels) to avoid sub‑pixel movement and round‑off errors.

## Reachability & Level Tuning

To ensure that jumps are possible, consider the relationship between jump velocity, gravity and horizontal speed.  The default presets define `jumpSpeed` (a negative number for upward velocity), `runSpeed`, and gravity in `movementPresets.js` and `config.js`.  The maximum vertical reach is approximately:

```
maxHeight ≈ (jumpSpeed ** 2) / (2 * gravity)
```

For example, with `jumpSpeed = -260` and `gravity = 600`, the player can reach about `maxHeight ≈ (260²) / (2×600) ≈ 56` pixels above the jump start.  The total air time is roughly `t_air ≈ 2 × |jumpSpeed| / gravity`.  The maximum horizontal distance while holding run is therefore:

```
maxHorizontal ≈ runSpeed × t_air
```

Use these approximations to choose platform spacing: the horizontal gap between ledges should not exceed `maxHorizontal`, and the vertical difference should be less than `maxHeight` for a single jump.  When enabling double jumps, add another `maxHeight` to the vertical reach.

## Custom Tags, Entities & Mechanics

The engine encourages creativity: you can extend it by **defining new entity types, behaviours, actions, systems or HUD elements** via world modules.  Each module exports a `register(registry, adapter)` function.  The registry API includes:

* `registerEntityType(name, factory)`: create a new entity class that spawns using `adapter` helpers.  The factory receives `(scene, cfg)` and should set `obj.tags = new Set(cfg.tags || [])` to assign custom tags.
* `registerBehaviour(name, factory)`: attach update functions or stateful logic to existing entities.
* `registerAction(name, fn)`: define reusable effects that can be referenced in interaction policies or triggers.
* `registerSystem(def)`: introduce a new system with deterministic `update(dt)` logic.

You can also create **custom tags** by adding a `tags` array to any entity in your pack.  Tags drive the **interaction policy**; for example, tagging a new enemy as `["enemy","boss"]` allows you to define a separate overlap rule for `"player"` vs `"boss"`.  To make a mechanic such as a grappling hook, you might:

1. Define a new entity type `GrappleAnchor` that draws a point and has tag `"grapple"`.
2. Register a system that listens for a key press and spawns a rope entity attached to the player.
3. Add policy rules so that ropes collide with `"solid"` and attach the player when overlapping `"grapple"`.

Remember to list your module file in `meta.worldModules` so the engine loads it.

## Using the Engine vs. Independent Programming

The deterministic engine is a **tool** to help you build 2D platformers.  It provides a physics loop, entity spawning helpers, validation and a sandbox environment—but it does **not** restrict your creativity.  You can program almost any mechanic yourself as a world module, as long as you obey the core invariants: deterministic updates, seeded randomness, and sandboxed APIs.  Alternatively, you can rely on built‑in presets and entities to generate a game quickly without writing code.

When writing custom modules, treat the engine like a library: call `adapter.addStaticRect()`, `adapter.addDynamicSprite()`, `registry.register*()` and use the `events` API to communicate.  You do not need to use presets if you want complete control; presets exist to cover common patterns such as classic Mario movement, dash abilities or health systems.

Similarly, the level designer can choose between **data‑driven levels** (lists of objects) and **levels‑as‑code** by specifying `impl` with a module and export.  Code levels can call `ctx.spawn()` directly and compute positions algorithmically using `ctx.rand()` for reproducible randomness.
