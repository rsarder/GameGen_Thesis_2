# Assets Fallback Policy (Phase 0)

| Asset Type | Fallback | Blocks Game? | Notes |
|-----------:|:---------|:-------------|:------|
| Sprite (player/platform/door/enemy/collectible) | Colored AABB rectangle (with label) | No | Full collisions intact |
| Tilemap/Tileset | Procedural rectangles approximating solids | If geometry cannot be inferred in public mode | Test mode warns and continues |
| Music | Do not play; show warning | No | Never blocks |
| SFX | Skip playback; show warning | No | Never blocks |
| Font | System default | No | Warn only |
| Scene hooks | Disable hooks | No | Safe default |
| External asset URL | Treat as missing asset; apply same policy | Depends | |

Global switch: `engineConfig.fallbacks.enabled` (true by default).
