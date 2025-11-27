// Arcade physics adapter wrapper.
// Assumes global Phaser is loaded (no bundler). Uses scene.physics.
export function createArcadeAdapter(scene) {
  const physics = scene.physics;
  const world = physics.world;
  world.gravity.y = scene.registry.get('gravityY') ?? 1300;
  world.setBounds(0, 0, scene.scale.width * 4, scene.scale.height * 3); // generous bounds; update per level if provided

  const colliders = [];

  function addStaticRect(x, y, w, h, label = 'static') {
    const rect = scene.add.rectangle(x + w/2, y + h/2, w, h, 0x666666, 0.6).setOrigin(0.5);
    scene.add.existing(rect);
    physics.add.existing(rect, true); // static
    rect.name = label;
    return rect;
  }

  function addDynamicRect(x, y, w, h, label = 'dynamic', color = 0x00bbff) {
    const rect = scene.add.rectangle(x + w/2, y + h/2, w, h, color, 0.9).setOrigin(0.5);
    physics.add.existing(rect, false);
    const body = rect.body;
    body.setCollideWorldBounds(true);
    body.setBounce(0); // configurable later
    rect.name = label;
    return rect;
  }

  function setVelocity(obj, vx, vy) {
    obj.body.setVelocity(vx, vy);
  }

  function overlaps(a, b, cb) {
    const h = physics.add.overlap(a, b, cb);
    colliders.push(h);
    return h;
  }

  function collides(a, b, cb) {
    const h = physics.add.collider(a, b, cb);
    colliders.push(h);
    return h;
  }

  function destroy() {
    colliders.forEach(c => c.destroy());
    colliders.length = 0;
  }

  // Placeholder slope poly (Arcade can't do slopes; we fallback to AABBs for now).
  function addSlopePoly(points, label='slope') {
    // Create an approximate AABB to block.
    const xs = points.map(p=>p.x), ys = points.map(p=>p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    return addStaticRect(minX, minY, (maxX-minX)||1, (maxY-minY)||1, label);
  }

  function raycast() {
    // Not supported in Arcade; return null for now.
    return null;
  }

  return {
    kind: 'arcade',
    world,
    addStaticRect, addDynamicRect, setVelocity, overlaps, collides, addSlopePoly, raycast, destroy,
  };
}
