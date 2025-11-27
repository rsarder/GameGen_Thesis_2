import { events } from '../core/events.js';

export function createRespawnSystem(scene, adapter, player, killZones, checkpoints) {
  let respawnPoint = { x: player.x, y: player.y };

  // Update respawn on checkpoint overlap
  checkpoints.forEach(cp => {
    adapter.overlaps(player, cp, () => {
      respawnPoint = { x: player.x, y: player.y - 4 };
    });
  });

  // Death on kill zone collision
  killZones.forEach(kz => {
    adapter.overlaps(player, kz, () => {
      // Teleport back
      player.body.setVelocity(0, 0);
      player.setPosition(respawnPoint.x, respawnPoint.y);
      events.emit('respawn', { level: scene.scene.key, at: { ...respawnPoint } });
    });
  });

  return { getRespawnPoint: () => ({ ...respawnPoint }) };
}
