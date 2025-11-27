/**
 * Matter.js physics adapter for Phaser 3.80+
 * Mirrors the Arcade adapter interface where possible.
 */
export function createMatterAdapter(scene) {
  const matter = scene.matter; // Phaser Matter Physics
  const world = matter.world;

  const bodies = [];
  const overlaps = []; // store pairs with callbacks we simulate via collisionstart

  function addSensorRect(x, y, w, h, label='sensor') {
  const rect = scene.add.rectangle(x + w/2, y + h/2, w, h, 0xffaa00, 0.35).setOrigin(0.5);
  matter.add.gameObject(rect, { isStatic: true });
  rect.body.isSensor = true;
  rect.name = label; rect.body.label = label;
  return rect;
}
function addStaticRect(x, y, w, h, label='static') {
    const rect = scene.add.rectangle(x + w/2, y + h/2, w, h, 0x666666, 0.6).setOrigin(0.5);
    const body = matter.add.gameObject(rect, { isStatic: true });
    rect.name = label;
    rect.body.label = label;
    // tracker not used; rely on scene for cleanup
    return rect;
  }

  function addDynamicRect(x, y, w, h, label='dynamic', color=0x00bbff) {
    const rect = scene.add.rectangle(x + w/2, y + h/2, w, h, color, 0.9).setOrigin(0.5);
    matter.add.gameObject(rect);
    rect.setFriction(0.1, 0.0, 0.0);
    rect.setBounce(0);
    rect.setFixedRotation();
    rect.name = label;
    rect.body.label = label;
    return rect;
  }

  function setVelocity(obj, vx, vy) { obj.setVelocity(vx, vy); }

  function collides(a, b, cb) {
    // Matter collision callback is global; we'll filter by bodies
    const handler = (event) => {
      for (const pair of event.pairs) {
        const { bodyA, bodyB } = pair;
        if ((bodyA === a.body && bodyB === b.body) || (bodyA === b.body && bodyB === a.body)) {
          cb && cb(a, b);
        }
      }
    };
    scene.matter.world.on('collisionstart', handler);
    return { destroy: () => scene.matter.world.off('collisionstart', handler) };
  }

  function overlapsFn(a, b, cb) {
    // Matter doesn't distinguish overlap vs collide unless sensors; treat b as sensor
    if (b.body) b.body.isSensor = true;
    return collides(a, b, cb);
  }

  function addSlopePoly(points, label='slope') {
    // Points: [{x,y}...] in world space; create from vertices
    const verts = points.map(p=>({ x:p.x, y:p.y }));
    const centerX = verts.reduce((s,p)=>s+p.x,0)/verts.length;
    const centerY = verts.reduce((s,p)=>s+p.y,0)/verts.length;
    const path = verts.map(v=>({x:v.x-centerX, y:v.y-centerY}));
    const poly = scene.add.polygon(centerX, centerY, path, 0x888888, 0.6).setOrigin(0.5);
    matter.add.gameObject(poly, { isStatic: true, shape: { type: 'fromVertices', verts: path } });
    poly.name = label;
    poly.body.label = label;
    return poly;
  }

  function raycast(origin, direction, length=256) {
    // simple step raycast using Matter.Query.ray
    const end = { x: origin.x + direction.x*length, y: origin.y + direction.y*length };
    const bodies = (scene.matter.world.localWorld && scene.matter.world.localWorld.bodies) || scene.matter.world.engine.world.bodies;
    const hits = Phaser.Physics.Matter.Matter.Query.ray(bodies, origin, end);
    return hits;
  }

  function destroy() {
    // No-op for now; rely on scene shutdown
  }

  return {
    kind: 'matter',
    world,
    addStaticRect, addSensorRect, addDynamicRect, setVelocity, collides, overlaps: overlapsFn, addSlopePoly, raycast, destroy
  };
}
