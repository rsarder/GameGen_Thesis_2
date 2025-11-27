# Events & Metrics (Phase 0)

Engine emits structured events via `events` bus:
- `ready` — scene initialized and running
- `level_loaded` — level scene created
- `goal_reached` — player overlapped goal door
- `death` — reserved for damage system (Phase 2)
- `respawn` — player returned to checkpoint
- `validation_warning` / `validation_error` — validation pipeline messages

**Recommended:** capture these events in your test harness or pipeline and write JSONL for evaluation (time-to-first-playable, pass/fail).
