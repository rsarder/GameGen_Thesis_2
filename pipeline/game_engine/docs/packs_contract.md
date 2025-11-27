# Packs Contract (Engine Runtime Schema, Phase 0)

The engine consumes a **pack** object:
```jsonc
{
  "level": {
    "spawn": { "x": 64, "y": 64 },
    "goal":  { "x": 512, "y": 64 },
    "platforms": [{ "x":0, "y":200, "w":400, "h":24 }],
    "checkpoints": [{ "x": 256, "y": 180, "w": 16, "h": 16 }],
    "killZones": [{ "x": -1000, "y": 600, "w": 4000, "h": 200 }],
    "physics": { "gravityY": 1300 },
    "player": { "runSpeed": 360, "jumpSpeed": 600, "maxAirJumps": 0, "abilities": ["dash","doubleJump"] },
    "meta": { "name": "Level 1" }
  },
  "gdd": { "policies": { "death": { "id":"default" } } } // optional
}
```
See `validation/runtime_schema.json` for reference.


## Optional: Doors & Triggers (Phase 2)
```jsonc
{
  "level": {
    "doors": [ { "id":"door1","x":640,"y":420,"w":24,"h":48 } ],
    "triggers": [ { "id":"sw1","x":300,"y":420,"w":16,"h":16,"targets":["door1"],"action":"open"} ]
  }
}
```
- **doors** become solid rectangles until opened.
- **triggers** (sensors) overlap with player; `action` currently supports "open".


### Doors vs Goal (Phase 3 prep)
- `level.goal` uses `spawnGoalDoor()`; `level.doors[]` use `spawnDoorGate()`.


### Ability Defaults Override (Phase 3)
Optional pack-level overrides:
```jsonc
{
  "level": {
    "abilitiesDefaults": {
      "dash": { "speedMult": 2.5, "cooldownMs": 350 }
    }
  }
}
```
- Merged into `engineConfig.abilities` at load time.
- Use responsibly; validation may warn if out-of-bounds in a later phase.


### Collectibles
```jsonc
{ "level": { "collectibles": [ { "x":120, "y":400, "w":12, "h":12 } ] } }
```

### Movers (Simple Tween Platforms)
```jsonc
{ "level": { "movers": [ { "x":200,"y":440,"w":60,"h":12,"toX":360,"toY":440,"durationMs":2000,"yoyo":true } ] } }
```

### Enemies (Minimal FSM)
```jsonc
{ "level": { "enemies": [ { "x":300,"y":420,"kind":"patrol","w":20,"h":20,"patrol":{"speed":60,"dx":50} } ] } }
```
