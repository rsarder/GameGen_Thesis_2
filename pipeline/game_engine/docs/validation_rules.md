# Validation Rules (Phase 0)

## Critical (hard-fail in public mode)
- Schema invalid (missing level/spawn/goal, wrong types).
- Placement invalid (non-positive platform size, NaNs).
- Loader integrity issues (future).

## Non-critical (warnings in test mode)
- Potential reachability issues (heuristic only).
- Missing optional assets (sprites, SFX, music).
- Cosmetic misalignments.

Behavior switches with `engineConfig.testMode`:
- **testMode = true** → warn + continue.
- **testMode = false** → critical errors throw and block level load.
