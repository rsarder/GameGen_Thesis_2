// BouncePad behaviour: launches the player upwards when touched.
// Registers with the engine via world modules.  Attach this
// behaviour to any rectangular platform in the level by adding
// `{ "name": "BouncePad", "vy": -520, "cooldownTicks": 10 }` to
// the platform's `behaviours` array.  When the player overlaps the
// platform the player's vertical velocity is set to `vy`.  A
// cooldown prevents repeated triggers every frame.

export function register(registry, adapter) {
  registry.registerBehaviour('BouncePad', (scene, entity, params) => {
    const vy = (params && Number.isFinite(params.vy)) ? params.vy : -460;
    const cdTicks = (params && Number.isFinite(params.cooldownTicks)) ? params.cooldownTicks : 8;
    let cooldown = 0;
    return () => {
      if (cooldown > 0) {
        cooldown--;
        return;
      }
      const player = scene.player;
      if (!player || !player.body) return;
      // Axis‑aligned bounding boxes
      const px1 = player.x - player.displayWidth * 0.5;
      const px2 = px1 + player.displayWidth;
      const py1 = player.y - player.displayHeight * 0.5;
      const py2 = py1 + player.displayHeight;
      const ex1 = entity.x - (entity.displayWidth || 0) * 0.5;
      const ex2 = ex1 + (entity.displayWidth || 0);
      const ey1 = entity.y - (entity.displayHeight || 0) * 0.5;
      const ey2 = ey1 + (entity.displayHeight || 0);
      const overlap = (px1 < ex2 && px2 > ex1 && py1 < ey2 && py2 > ey1);
      if (overlap) {
        // Launch the player upward; preserve horizontal velocity.
        const vx = player.body.velocity.x;
        adapter.setVelocity(player, vx, vy);
        cooldown = cdTicks;
      }
    };
  });
}