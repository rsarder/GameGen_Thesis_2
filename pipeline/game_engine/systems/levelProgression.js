import { events } from '../core/events.js';
export function createLevelProgressionSystem(scene) {
  // Placeholder: real progression is owned by runtime/pack loader.
  events.on('goal_reached', () => {
    // Scene could signal runtime to load next level.
  });
  return {};
}
