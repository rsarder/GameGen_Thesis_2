// Interaction policy presets.  These policies define how tags on entities
// interact via collisions and overlaps.  A policy contains two arrays:
//
//   - collide: rules that register physics colliders between objects.  When
//     two tagged objects should block each other (e.g. enemies walking
//     against platforms) use a collide rule.  Collide rules never fire
//     effects – they only enable collision resolution.
//   - overlap: rules that register physics overlaps between objects.  When
//     two tagged objects should trigger an event (e.g. player touching
//     enemy causes damage, player touching goal completes the level) use
//     an overlap rule.  Overlap rules may specify effects which run
//     immediately when the overlap occurs.
//
// A rule has the shape:
//   { id, a, b, priority, effects }
// where `a` and `b` are tag names, `priority` is an integer used to
// deterministically sort rules (lowest numbers run first), and
// `effects` is an array of effect objects.  See policies/interaction.js
// for effect implementation details.

export const interactionPolicies = {
  /**
   * The classic_platformer preset is a conservative set of rules that
   * implement basic platformer interactions:
   *
   *  - Enemies collide with solid platforms so they do not fall through
   *    floors.
   *  - The player colliding with enemies uses overlaps rather than
   *    colliders so enemies do not block the player but touching them
   *    deals damage.
   *  - The player overlapping the goal triggers a win condition.
   *
   * Note that the player/platform collision is handled separately in
   * LevelScene by manually registering colliders; therefore this policy
   * omits a player-solid collide rule to avoid duplicate collider
   * registrations.  Additional rules can be merged via
   * meta.policyOverrides (add, replace, disable).
   */
  classic_platformer: {
    collide: [
      // Enemies walk on solid surfaces
      { id: 'enemy-solid', a: 'enemy', b: 'solid', priority: 100, effects: [] },
      // Player collides with enemies?  Omitted: handled via overlap for damage
    ],
    overlap: [
      // Player takes damage when touching an enemy
      { id: 'player-enemy', a: 'player', b: 'enemy', priority: 100, effects: [ { action: 'damage', amount: 1 } ] },
      // Player wins when touching the goal
      { id: 'player-goal', a: 'player', b: 'goal', priority: 100, effects: [ { action: 'win' } ] }
    ]
  }
};