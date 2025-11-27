# Engine Public API (Phase 0)

## Modules
- `game_engine/index.js` re-exports the following:

```js
import { engineConfig, events, BootScene, LevelScene, Entities } from './pipeline/game_engine/index.js';
```

## Config Flags
- `engineConfig.testMode: boolean` — dev/test warnings only; public mode hard-fails on critical validation.
- `engineConfig.physics: "arcade" | "matter"` — adapter seam (Arcade implemented).
- `engineConfig.hud.debugBadges: boolean` — show corner badges for warnings/errors.
- `engineConfig.fallbacks.enabled: boolean` — global kill-switch for fallbacks.

## Events
- `ready`, `level_loaded`, `goal_reached`, `death`, `respawn`, `validation_warning`, `validation_error`.

## Scenes
- `BootScene`: trivial preloader; jumps to `Level`.
- `LevelScene`: accepts a `pack` with `level` (see `packs_contract.md`).

## Entities API (LLM-facing)
- `Entities.spawnPlayer(scene, adapter, x, y, params?)`
- `Entities.spawnStaticPlatform(scene, adapter, x, y, w, h, params?)`
- `Entities.spawnGoalDoor(scene, adapter, x, y, params?)`
- `Entities.spawnCheckpoint(scene, adapter, x, y, w, h, params?)`
- `Entities.spawnKillZone(scene, adapter, x, y, w, h, params?)`
```

Use these internally in `LevelScene` or expose them to LLM packs via a curated `api` wrapper if you allow `worldModule` code.


## Movement Options (Phase 1)
- `engineConfig.defaults.coyoteTimeMs` (ms)
- `engineConfig.defaults.jumpBufferMs` (ms)
- `engineConfig.defaults.variableJump` (bool)
- Automated test input can be injected via `scene.registry.set('__testInput__', {left,right,jump,dash})` or `__GAME_TEST_API.press(...)`.


## Physics Adapters (Phase 2)
- Arcade (default) via `createArcadeAdapter`
- Matter (optional) via `createMatterAdapter` — enable by setting `engineConfig.physics = "matter"` or providing `pack.level.physics.engine = "matter"` (planned)

## Doors & Triggers (Phase 2)
- Optional `level.doors[]` and `level.triggers[]` with ids and targets.

- **Entities:** `spawnDoorGate(x,y,w,h)` for `level.doors[]`; `spawnGoalDoor()` for the win condition.


### Policies with required modules
- GDD can specify `{ impl: { module, export, required: true } }` to require module load before `ready`.
- In public mode or if `required: true`, a failed import throws and blocks the scene.

### Ability parameter overrides
- `engineConfig.abilities` defines defaults for abilities (dash/doubleJump/wallJump/etc.).
- A pack may provide `level.abilitiesDefaults` to override per run.

- UI overlays (Start/Pause/Win) via `UIScene` (stub; replaceable with rexUI).
- Collectibles system increments `__progress.coins`.
- Basic enemy FSM (`static`/`patrol`/`chase`) + damage -> respawn.
- Simple movers (tween platforms).
