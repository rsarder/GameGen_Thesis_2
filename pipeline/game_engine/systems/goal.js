import { events } from '../core/events.js';

export function wireGoalSystem(scene, adapter, player, goalDoor) {
  if (!player || !goalDoor) return;
  adapter.overlaps(player, goalDoor, () => {
    events.emit('goal_reached', { level: scene.scene.key });
  });
}
